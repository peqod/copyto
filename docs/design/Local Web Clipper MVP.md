  # CopyTo: Local Web Clipper MVP

  ## Summary

  Build a private Manifest V3 Chrome extension that captures:

  - Selected text as quotes.
  - Right-clicked web images.
  - Clean, reader-style copies of complete articles with local images.

  Everything is saved as portable Markdown inside one user-approved local folder that Obsidian, Tolaria, and similar tools can
  index. The toolbar opens a local dashboard containing the combined feed and an offline article reader.

  No accounts, cloud storage, analytics, remote processing, or AI services.

This is a guarantee about v1, not a permanent ceiling. A later publishing platform is planned (see PLATFORM.md). Its boundary is
fixed now: publishing is opt-in per artifact on a separate signed-in surface, clipped article bodies never leave the local disk,
and the clipper itself never gains a background network path. Several inert schema fields ship in v1 to make that possible
without a later migration of files sitting on users' disks.

  ## Capture and Storage

  ### Capture actions

  Provide three context-menu commands:

  - “Save quote to CopyTo”
  - “Save image to CopyTo”
  - “Save clean page to CopyTo”

  A configurable keyboard shortcut captures the current text selection. The extension uses activeTab and injects extraction logic
  only after an explicit user action.

  ### Commentary

  Every capture offers an optional commentary field: the user's own words about what they just saved. Skipping it is always
  allowed and never blocks a capture.

  Intent: commentary is what the platform will eventually publish and paywall, and the auto-extracted excerpt never will be.
  Shipping the field in v1 costs a text box and builds the writing habit before anything depends on it. Introducing it later,
  once vaults are full of commentary-less artifacts, would mean asking users to retroactively annotate their own history.

  ### Quotes and standalone images

  Append captures to the local daily note YYYY-MM-DD.md:

  - Quote entries contain the selected text, page title, source URL, and local capture time.
  - Image entries save the original file under assets/YYYY-MM-DD/ and append a relative Markdown embed with page and image-source
    metadata.

  - Every entry receives a stable UUID and machine-readable start/end markers.

  ### Full-page articles

  - Use a locally bundled reader extractor such as Mozilla Readability, followed by HTML-to-Markdown conversion.
  - Preserve title, author and publication date when available, headings, paragraphs, links, lists, blockquotes, tables, code
    blocks, hero image, and relevant inline images.

  - Remove navigation, advertising, cookie banners, scripts, forms, comments, and unrelated sidebars.
  - Resolve lazy-loaded images, srcset, relative links, and canonical source URLs.
  - Choose the hero graphic from og:image, structured metadata, or the first substantial article image, in that order.
  - Save the article separately as:
      - articles/YYYY-MM-DD/<title-slug>--<short-id>.md
      - assets/articles/<artifact-id>/...

  - Use portable YAML frontmatter containing the artifact ID, format version, source URL, title, author/date, capture timestamp,
    collection ID, word count, and approximate token count.

  - Include the following platform-ready fields. V1 writes them and reads none of them; they exist because the vault lives on
    disks we do not control, so a field missing at v1 can never be backfilled:
      - authorId — UUID generated on first extension run and stored in extension storage. Stamped on every artifact. No account
        and no network involved. This is the anchor that later binds an existing vault to a CopyTo account.
      - visibility — private | stub | public. V1 always writes private.
      - contentHash — hash of the Markdown body. Also strengthens idempotent retry (see the write-queue rules below).
      - license — applies to user-authored text only; null for clipped material.
      - sourceCanonical — the page's rel=canonical URL when present, alongside the source URL.
      - publish — null in v1. Later carries remote ID, publish time, and revision.
      - commentary — the user's own words about this artifact, distinct from any auto-extracted excerpt. Optional in v1 and
        written whenever the user supplies it. Intent: this is the only text ever published from a clip, and the only content
        the platform can legally sell, so the field must predate the platform that depends on it.
      - inReplyTo — canonical URL of an artifact this one answers. Null in v1.
      - replyDepth — 0 for a top-level artifact. Stamped at creation. Intent: it exists so a later cooldown, depth cap, or
        reply cost can be introduced as a server-side rule without recomputing anything across vaults we do not control.

  - Append only a compact preview entry to the daily note:
      - Hero image when available.
      - Article title.
      - First meaningful paragraph, truncated to approximately 280 characters.
      - Word count and clearly labeled approximate token count.
      - Relative link to the saved article and link to the original page.

  - Estimate tokens locally using a documented model-neutral approximation and display the result with ~ so it is never presented
    as an exact model-specific count.

  - Limit article downloads to 40 relevant images, 5 MB per image, and 50 MB total. Preserve the article text and insert an
    omission marker when an image fails or exceeds a limit.

  ### Stub projection

  Define — but do not build — the stub: the deterministic public projection of an artifact.

  A stub contains the title, canonical source URL, source domain, the user's own excerpt or commentary, and the capture date. It
  contains no clipped body text and no rehosted image; a thumbnail of someone else's hero image is still their image.

  The local vault always keeps the complete article. Defining the stub now constrains the daily-note preview block to already be
  a superset of it, so a future publish is a projection over data on hand and never a re-extraction.

  ## Privacy, Reliability, and Permissions

  - Ask the user to choose one folder through Chrome’s File System Access API and persist the directory handle in IndexedDB.
    Reauthorization occurs only when Chrome no longer grants access. Chrome File System Access
    (https://developer.chrome.com/docs/capabilities/web-apis/file-system-access)

  - Declare HTTP and HTTPS as optional host permissions. For images hosted on third-party domains, request only the required
    origins at capture time. For an article containing several image hosts, group the required origins into one contextual
    permission request. Chrome optional permissions (https://developer.chrome.com/docs/extensions/reference/api/permissions)

  - If image permission is declined, save the text immediately, omit remote image loading, and add a retryable warning to the
    artifact. Never leave remote image embeds that could contact the source when the local article is opened.

  - Persist every capture request to an IndexedDB write queue before touching the filesystem.
  - Serialize filesystem writes and remove a queued item only after its Markdown and assets are confirmed.
  - Use artifact markers to detect completed writes and make retries idempotent after browser or service-worker interruption.
  - Show a brief success badge after capture and an amber pending count when permission, download, or folder access requires
    attention.

  - The only external network requests are downloads of images explicitly selected by the user or included in a page the user
    explicitly clips.

  - Clicking the toolbar icon opens or focuses a full CopyTo dashboard tab.
  - Show a newest-first feed with separate card styles for quotes, images, and articles.
  - Article cards contain the hero thumbnail, title, three-line excerpt, source domain, capture time, word count, and approximate
    token count.

  - Provide All and Inbox tabs in v1.
  - Show pending-download, missing-image, and folder-permission states directly on affected cards.
  - Clicking an article card opens a clean local reader route inside the dashboard:
      - Render the saved Markdown with local image assets.
      - Sanitize rendered HTML before insertion.
      - Provide Back, Open original page, and Copy local path actions.
      - Never load remote images or scripts.

  - Keep a rebuildable IndexedDB feed cache for fast startup. Treat Markdown and assets as the durable source of truth and reconcile the cache in the background whenever folder access is available.

  - Keep an append-only local event log in IndexedDB recording captured, opened, and collectionAssigned events. Local-only and never transmitted in v1. Behavioural history not recorded at v1 is gone for good, and recording it commits us to no particular later mechanism.

  - Feed and reader are read-only in v1; editing, deletion, search, annotations, and moving are deferred.

  ## Collection-Ready Design

  Define collections as { id, name, relativePath, slug, visibility, access }. V1 contains one collection:

  - ID: inbox
  - Name: Inbox
  - Relative path: chosen folder root
  - Slug: inbox
  - Visibility: private
  - Access: null

  The slug is URL-safe, stable, and validated against a reserved-word list. It later becomes a path segment on a public profile,
  so slug rules and handle reservation must be settled in v1 even though no server exists yet. Visibility uses the same
  private | stub | public enum as artifacts. Access is null in v1 and later carries a subscription tier.

  Every artifact and Markdown marker records its collectionId. Future collection tabs will map to real subfolders, each with its
  own daily notes, articles/, and assets/ directories.

  The storage layer must expose collection-aware operations from the beginning so a later move feature can:

  - Extract a marked quote/image preview block from a daily note.
  - Move its local assets.
  - Move a dedicated article and its asset directory.
  - Append the entry to the destination collection’s corresponding daily note.
  - Update the feed index without changing artifact IDs.

  No create-collection or move UI ships in this MVP, but adding it must not require a storage migration.

  ## Core Interfaces

  - Artifact: ID, format version, quote | image | article | note, collection ID, timestamps, source metadata, preview data,
    local paths, counts, and status.

  - The note type is user-authored original Markdown with no source URL. No capture path or UI ships in v1, but the storage,
    marker, and feed layers must handle it, and it must be in the enum from the start: a parser meeting an unknown type in an
    old vault has no safe fallback, and widening an enum across vaults on other people's disks is not a migration we can run.

  - ArticleDraft: extracted metadata, clean content, hero candidate, inline image candidates, and source URL.
  - Collection: stable ID, display name, and root-relative path.
  - CaptureRequest: selected text, image URL, or page capture plus active-tab metadata.
  - ArtifactRepository: enqueue, list, update, remove, and rebuild-index operations.
  - MarkdownStore: idempotent append, article creation, asset writing, marker scanning, and permission verification.
  - ArticleExtractor: reader extraction, sanitization, Markdown conversion, excerpt generation, and content statistics.
  - ImageFetcher: URL normalization, optional-origin permission, MIME/size validation, and local download.
  - FeedService: cache reconciliation, card projections, pending-state reporting, and article lookup.

  Keep Chrome-specific APIs behind adapters so extraction, formatting, storage rules, and feed behavior can be tested independently.

  ## Test Plan

  - Test quote formatting, Unicode, multiline blockquotes, Markdown escaping, local date boundaries, source links, and marker parsing.

  - Test article extraction against fixtures containing normal articles, relative URLs, lazy images, srcset, missing metadata, code, tables, hostile HTML, navigation clutter, and no suitable hero image.

  - Verify deterministic excerpts, word counts, approximate token labeling, safe title slugs, frontmatter, and relative asset links.

  - Verify reader sanitization prevents scripts, event handlers, unsafe URLs, and captured HTML from executing.
  - Test same-origin images, grouped cross-origin permission requests, denial and retry, invalid MIME types, failed downloads, and image size/count limits.

  - Verify queue recovery, permission revocation, concurrent captures, browser restart, and duplicate retries.
  - Verify feed ordering, All/Inbox filtering, all three card types, cached offline display, pending states, and local reader navigation.

  - Manually validate the unpacked extension in desktop Chrome with Obsidian and Tolaria:
      - Quote, image, and complete-article capture.
      - Hero and inline images available offline.
      - Daily preview links resolve to dedicated article notes.
      - Revoked folder access queues captures and reconnection flushes each exactly once.
      - Opening the dashboard or reader causes no remote requests.

  ## Assumptions

  - Product name is CopyTo.
  - V1 targets current desktop Google Chrome on Windows, macOS, and Linux.
  - Chrome Web Store submission, Firefox, Brave, mobile browsers, PDF capture, authenticated-page archiving beyond visible DOM
    content, editing, deletion, search, and collection management are excluded.

  - The selected directory is inside—or itself serves as—a Markdown knowledge base.
  - CopyTo markers remain HTML comments and do not affect Markdown rendering.
  - Token counts are approximate and model-neutral; exact tokenizer-specific counts are deferred.
  - Platform-ready fields (authorId, visibility, contentHash, license, sourceCanonical, publish, collection slug/access,
    inReplyTo, replyDepth) are written but never read in v1, and no field among them requires a network call to populate.
  - The note artifact type exists in the schema but has no capture path in v1.
  - Commentary is the one platform-ready field with a v1 UI, because the habit it builds is the thing that cannot be
    retrofitted. Everything else in that list is inert.
  - A companion Claude skill ships alongside v1. It is a `SKILL.md` operating on the local vault through ordinary file tools —
    no server, no auth, no network path added to the extension. Out of scope for the extension itself; see `PLATFORM.md`.
  - Source code licensing is per-component and settled in `LICENSING.md`; the extension is Apache-2.0.
