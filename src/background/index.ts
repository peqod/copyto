import {
  createQuoteArtifact,
  isSelectionCaptureMessage,
  localDateFileName,
  normalizeQuote,
  validHttpUrl,
} from '../core/artifact';
import { FORMAT_VERSION } from '../core/format';
import { database } from '../core/database';
import { appendArtifactOperation, drainVaultOperations, getOrCreateAuthorId } from '../core/vault';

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
    showTransientError(error),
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
    await showTransientError('No active page to capture');
    return;
  }
  try {
    await injectSelectionCapture(tab);
  } catch (error) {
    await showTransientError(error);
  }
}

async function injectSelectionCapture(tab: chrome.tabs.Tab, frameId?: number): Promise<void> {
  if (!tab.url || !validHttpUrl(tab.url))
    throw new Error('CopyTo captures HTTP and HTTPS pages only');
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
    await showTransientError(!text ? 'Select text before capturing' : 'Unsupported page URL');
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
    await showTransientError(error);
    await openDashboard();
  }
}

async function resumePendingCaptures(): Promise<void> {
  try {
    const result = await drainVaultOperations(database);
    if (result.pending > 0) await showPending(result.pending);
  } catch (error) {
    console.error('CopyTo could not resume pending captures.', error);
  }
}

async function showSuccess(): Promise<void> {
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

async function showTransientError(error: unknown): Promise<void> {
  console.warn('CopyTo capture failed.', error);
  const revision = ++badgeRevision;
  await chrome.action.setBadgeBackgroundColor({ color: '#b91c1c' });
  await chrome.action.setBadgeText({ text: '!' });
  setTimeout(() => {
    if (badgeRevision === revision) void chrome.action.setBadgeText({ text: '' });
  }, 2_500);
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
