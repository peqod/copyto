# CopyTo

Clip what you read. Keep it as plain Markdown on your own disk.

> **Status: pre-alpha.** The first usable vertical slice captures selected text
> into a local Markdown vault and shows saved quotes in the extension dashboard.
> Image capture, full-article capture, and publishing are not built.

## What works

- Choose one local vault folder through Chrome.
- Capture selected text with `Ctrl+Shift+S` or **Save quote to CopyTo** in the
  selection context menu.
- Append quotes to a local `YYYY-MM-DD.md` daily note.
- Add, edit, or remove commentary from saved quote cards.
- Queue captures safely when folder permission needs attention.
- Rebuild the dashboard feed from the Markdown files on disk.

CopyTo has no account, cloud storage, analytics, or remote processing. This
slice makes no network requests.

## Run the extension

Requirements: Node.js 20 or newer and desktop Google Chrome 120 or newer.

```powershell
npm ci
npm run build
```

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**,
and select this repository's `dist/` folder.

Click the CopyTo toolbar button and choose a vault folder. Then select text on
an HTTP or HTTPS page and use the shortcut or context-menu action. Chrome may
assign a different shortcut if `Ctrl+Shift+S` conflicts; inspect or change it at
`chrome://extensions/shortcuts`.

## Vault format

Quotes are ordinary Markdown blockquotes surrounded by versioned HTML comment
markers. A hidden metadata comment carries the stable artifact ID, local author
ID, source, collection, content hash, and privacy defaults. The visible Markdown
remains readable without CopyTo, while the markers make interrupted writes
idempotent and let the dashboard rebuild its cache.

The format is currently version 1. Old versions must remain readable after a
future format bump.

## Development

```powershell
npm run dev
npm run typecheck
npm test
npm run format:check
```

The build produces three extension bundles in `dist/`: the MV3 service worker,
an explicitly injected content script, and the Svelte dashboard.

## Principles and design history

See [CHARTER.md](CHARTER.md) for the durable product commitments and
[LICENSING.md](LICENSING.md) for the per-component licensing model.

The recovered long-form MVP, platform, licensing, and economics documents live
under [docs/design](docs/design/README.md). They describe direction rather than
current shipping scope.

Contributions use the [Developer Certificate of Origin](https://developercertificate.org/);
sign commits with `git commit -s`. There is no CLA.
