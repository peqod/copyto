// Service worker entry.
//
// Note for WP2/WP3: this context cannot touch the filesystem. The File System
// Access API is not exposed to workers, so captures originating here must be
// enqueued and drained from a page context. Do not add write logic to this file.

import { FORMAT_VERSION } from '../core/format';

chrome.runtime.onInstalled.addListener(() => {
  console.info(`CopyTo installed. Vault format v${FORMAT_VERSION}.`);
});

chrome.action.onClicked.addListener(() => {
  void openDashboard();
});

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
