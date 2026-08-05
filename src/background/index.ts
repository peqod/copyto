import {
  createQuoteArtifact,
  isSelectionCaptureMessage,
  localDateFileName,
  normalizeQuote,
  validHttpUrl,
} from '../core/artifact';
import { FORMAT_VERSION } from '../core/format';
import { database } from '../core/database';
import {
  appendArtifactOperation,
  clearCaptureFailure,
  drainVaultOperations,
  getOrCreateAuthorId,
  recordCaptureFailure,
  type CaptureStage,
} from '../core/vault';

const QUOTE_MENU_ID = 'copyto-save-quote';
let badgeRevision = 0;

chrome.runtime.onInstalled.addListener(() => {
  console.info(`CopyTo installed. Vault format v${FORMAT_VERSION}.`);
  void installContextMenus();
  void resumePendingCaptures();
});

chrome.runtime.onStartup.addListener(() => {
  void resumePendingCaptures();
});

chrome.action.onClicked.addListener(() => {
  void openDashboard();
});

chrome.commands.onCommand.addListener((command) => {
  if (command !== 'capture-selection') return;
  void captureFromActiveTab();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== QUOTE_MENU_ID || tab?.id === undefined) return;
  void injectSelectionCapture(tab, info.frameId).catch((error: unknown) =>
    reportFailure('context-menu', error),
  );
});

chrome.runtime.onMessage.addListener((message: unknown) => {
  if (!isSelectionCaptureMessage(message)) return;
  void saveSelection(message.capture);
});

async function installContextMenus(): Promise<void> {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: QUOTE_MENU_ID,
    title: 'Save quote to CopyTo',
    contexts: ['selection'],
  });
}

async function captureFromActiveTab(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id === undefined) {
    await reportFailure('shortcut', new Error('No active page to capture'));
    return;
  }
  try {
    await injectSelectionCapture(tab);
  } catch (error) {
    await reportFailure('shortcut', error);
  }
}

async function injectSelectionCapture(tab: chrome.tabs.Tab, frameId?: number): Promise<void> {
  // An absent url is not a rejected url: it means Chrome withheld the tab from
  // this extension, which is a different fault with a different remedy.
  if (!tab.url) {
    throw new Error(
      'Chrome did not grant CopyTo access to this tab. Capture from an ordinary web page, ' +
        'not a browser or extension page.',
    );
  }
  if (!validHttpUrl(tab.url)) throw new Error('CopyTo captures HTTP and HTTPS pages only');
  await chrome.scripting.executeScript({
    target: {
      tabId: tab.id as number,
      ...(frameId === undefined ? {} : { frameIds: [frameId] }),
    },
    files: ['content.js'],
  });
}

async function saveSelection(capture: Parameters<typeof createQuoteArtifact>[0]): Promise<void> {
  const text = normalizeQuote(capture.text);
  const sourceUrl = validHttpUrl(capture.sourceUrl);
  if (!text || !sourceUrl) {
    await reportFailure(
      'save',
      new Error(!text ? 'Select text before capturing' : 'Unsupported page URL'),
    );
    return;
  }

  try {
    const now = new Date();
    const authorId = await getOrCreateAuthorId(database);
    const artifact = await createQuoteArtifact({ ...capture, text, sourceUrl }, authorId, now);
    await database.enqueue(appendArtifactOperation(artifact, localDateFileName(now)));
    const result = await drainVaultOperations(database);
    if (result.pending > 0 || result.error) {
      await showPending(result.pending);
      await openDashboard();
      return;
    }
    await showSuccess();
    await chrome.runtime.sendMessage({ type: 'vault:changed' }).catch(() => undefined);
  } catch (error) {
    await reportFailure('write', error);
  }
}

async function resumePendingCaptures(): Promise<void> {
  try {
    const result = await drainVaultOperations(database);
    if (result.pending > 0) await showPending(result.pending);
  } catch (error) {
    await reportFailure('resume', error, false);
  }
}

async function showSuccess(): Promise<void> {
  await clearCaptureFailure(database);
  const revision = ++badgeRevision;
  await chrome.action.setBadgeBackgroundColor({ color: '#16803a' });
  await chrome.action.setBadgeText({ text: '✓' });
  setTimeout(() => {
    if (badgeRevision === revision) void chrome.action.setBadgeText({ text: '' });
  }, 1_500);
}

async function showPending(count: number): Promise<void> {
  badgeRevision += 1;
  await chrome.action.setBadgeBackgroundColor({ color: '#b45309' });
  await chrome.action.setBadgeText({ text: count > 99 ? '99+' : Math.max(1, count).toString() });
}

/**
 * Records the failure and marks the toolbar, then opens the dashboard so the
 * reason is legible without DevTools. The badge does not clear itself: a
 * capture that never reached disk is not transient information, and the badge
 * is invisible anyway while the extension sits unpinned.
 */
async function reportFailure(
  stage: CaptureStage,
  error: unknown,
  showDashboard = true,
): Promise<void> {
  console.warn(`CopyTo capture failed at the ${stage} stage.`, error);
  await recordCaptureFailure(stage, error, database);
  badgeRevision += 1;
  await chrome.action.setBadgeBackgroundColor({ color: '#b91c1c' });
  await chrome.action.setBadgeText({ text: '!' });
  // Only surface the page when the user just asked for a capture. A failure
  // found while resuming at browser startup must not seize a tab.
  if (showDashboard) await openDashboard();
}

/** Opens the dashboard, focusing the existing tab rather than opening a second. */
async function openDashboard(): Promise<void> {
  const url = chrome.runtime.getURL('dashboard/index.html');
  const [existing] = await chrome.tabs.query({ url });

  if (existing?.id !== undefined) {
    await chrome.tabs.update(existing.id, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
    return;
  }

  await chrome.tabs.create({ url });
}
