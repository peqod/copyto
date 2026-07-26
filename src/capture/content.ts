import type { RuntimeMessage, SelectionCapture } from '../core/artifact';

const sourceUrl = location.href;
const canonicalElement = document.querySelector<HTMLLinkElement>('link[rel~="canonical"]');
let sourceCanonical = sourceUrl;
if (canonicalElement?.href) {
  try {
    const canonical = new URL(canonicalElement.href, document.baseURI);
    if (canonical.protocol === 'http:' || canonical.protocol === 'https:')
      sourceCanonical = canonical.href;
  } catch {
    // A malformed canonical URL is metadata noise; the visible page URL remains valid.
  }
}

const capture: SelectionCapture = {
  text: window.getSelection()?.toString() ?? '',
  sourceUrl,
  sourceTitle: document.title,
  sourceCanonical,
};
const message: RuntimeMessage = { type: 'capture:selection', capture };
void chrome.runtime.sendMessage(message).catch(() => undefined);
