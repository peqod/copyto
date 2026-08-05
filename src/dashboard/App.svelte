<script lang="ts">
  import { onMount } from 'svelte';
  import { normalizeCommentary, type FeedProjection, type RuntimeMessage } from '../core/artifact';
  import { database } from '../core/database';
  import {
    clearCaptureFailure,
    commentaryUpdateOperation,
    drainVaultOperations,
    getVaultHandle,
    readCaptureFailure,
    reconcileFeed,
    requestVaultPermission,
    setVaultHandle,
    vaultPermission,
    type CaptureFailure,
    type CaptureStage,
  } from '../core/vault';

  let loading = true;
  let busy = false;
  let vault: FileSystemDirectoryHandle | undefined;
  let permission: PermissionState | 'missing' = 'missing';
  let pending = 0;
  let quotes: FeedProjection[] = [];
  let warning = '';
  let error = '';
  let editingId: string | null = null;
  let commentaryDraft = '';
  let savingId: string | null = null;
  let captureFailure: CaptureFailure | undefined;

  /** What went wrong, in the user's terms rather than the call stack's. */
  const failureHeadings: Record<CaptureStage, string> = {
    shortcut: 'The keyboard shortcut could not capture that page',
    'context-menu': 'The context menu could not capture that page',
    save: 'That selection could not be saved',
    write: 'A quote could not be written to your vault',
    resume: 'Queued work could not be finished',
  };

  onMount(() => {
    const listener = (message: RuntimeMessage) => {
      if (message.type === 'vault:changed') void refresh();
    };
    chrome.runtime.onMessage.addListener(listener);
    void initialize();
    return () => chrome.runtime.onMessage.removeListener(listener);
  });

  async function initialize(): Promise<void> {
    try {
      quotes = await database.listFeed();
      await refresh();
    } catch (cause) {
      error = messageFor(cause);
    } finally {
      loading = false;
    }
  }

  async function refresh(): Promise<void> {
    error = '';
    warning = '';
    captureFailure = await readCaptureFailure(database);
    vault = await getVaultHandle(database);
    pending = await database.countPending();
    if (!vault) {
      permission = 'missing';
      return;
    }

    permission = await vaultPermission(vault);
    if (permission !== 'granted') return;
    await drainAndReconcile();
  }

  async function chooseVault(): Promise<void> {
    busy = true;
    error = '';
    try {
      const selected = await window.showDirectoryPicker({ id: 'copyto-vault', mode: 'readwrite' });
      await setVaultHandle(selected, database);
      vault = selected;
      permission = 'granted';
      await drainAndReconcile();
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError'))
        error = messageFor(cause);
    } finally {
      busy = false;
    }
  }

  async function reconnect(): Promise<void> {
    if (!vault) return;
    busy = true;
    error = '';
    try {
      permission = await requestVaultPermission(vault);
      if (permission === 'granted') await drainAndReconcile();
      else error = 'CopyTo still does not have permission to write to this folder.';
    } catch (cause) {
      error = messageFor(cause);
    } finally {
      busy = false;
    }
  }

  async function drainAndReconcile(): Promise<void> {
    if (!vault) return;
    const drained = await drainVaultOperations(database);
    pending = drained.pending;
    if (drained.error) error = drained.error;
    const reconciled = await reconcileFeed(vault, database);
    quotes = reconciled.quotes;
    if (reconciled.malformedBlocks > 0) {
      const suffix = reconciled.malformedBlocks === 1 ? '' : 's';
      warning =
        String(reconciled.malformedBlocks) +
        ' malformed CopyTo block' +
        suffix +
        ' could not be indexed. Your files were not changed.';
    }
    if (pending === 0) await chrome.action.setBadgeText({ text: '' });
  }

  async function dismissFailure(): Promise<void> {
    captureFailure = undefined;
    await clearCaptureFailure(database);
    await chrome.action.setBadgeText({ text: pending > 0 ? String(pending) : '' });
  }

  function editThought(quote: FeedProjection): void {
    editingId = quote.id;
    commentaryDraft = quote.commentary ?? '';
  }

  function cancelThought(): void {
    editingId = null;
    commentaryDraft = '';
  }

  async function saveThought(quote: FeedProjection): Promise<void> {
    savingId = quote.id;
    error = '';
    try {
      await database.enqueue(
        commentaryUpdateOperation(quote.id, quote.fileName, normalizeCommentary(commentaryDraft)),
      );
      cancelThought();
      await drainAndReconcile();
      if (pending > 0 && error) error = `Your thought is queued safely. ${error}`;
    } catch (cause) {
      error = messageFor(cause);
    } finally {
      savingId = null;
    }
  }

  function displayDate(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.valueOf())
      ? value
      : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
          date,
        );
  }

  function sourceDomain(value: string): string {
    try {
      return new URL(value).hostname;
    } catch {
      return value;
    }
  }

  function messageFor(cause: unknown): string {
    return cause instanceof Error
      ? cause.message
      : 'Something went wrong while accessing the vault.';
  }
</script>

<svelte:head><title>CopyTo</title></svelte:head>

<header>
  <div class="header-inner">
    <div>
      <h1>CopyTo</h1>
      <p>Quotes kept as Markdown on your disk.</p>
    </div>
    {#if vault}
      <button class="secondary" onclick={chooseVault} disabled={busy}>Change vault</button>
    {/if}
  </div>
</header>

<main>
  {#if captureFailure}
    <section class="failure" role="alert">
      <p class="eyebrow">Last capture failed</p>
      <h2>{failureHeadings[captureFailure.stage]}</h2>
      <p class="failure-message">{captureFailure.message}</p>
      {#if captureFailure.stage === 'shortcut'}
        <p>
          Chrome may not have assigned Ctrl+Shift+S to CopyTo. Check what it is bound to at
          <code>chrome://extensions/shortcuts</code>.
        </p>
      {/if}
      <p class="muted">{displayDate(captureFailure.at)}</p>
      <button class="secondary" onclick={dismissFailure}>Dismiss</button>
    </section>
  {/if}

  {#if loading}
    <p class="muted">Opening your vault…</p>
  {:else if permission === 'missing'}
    <section class="setup">
      <p class="eyebrow">One-time setup</p>
      <h2>Choose your Markdown vault</h2>
      <p>
        CopyTo will append selected quotes to dated notes in this folder. The folder handle stays in
        this browser.
      </p>
      {#if pending > 0}<p class="pending">
          {pending} capture{pending === 1 ? '' : 's'} waiting.
        </p>{/if}
      <button onclick={chooseVault} disabled={busy}>{busy ? 'Opening…' : 'Choose vault'}</button>
    </section>
  {:else if permission !== 'granted'}
    <section class="setup">
      <p class="eyebrow">Vault access needed</p>
      <h2>Reconnect {vault?.name}</h2>
      <p>Chrome needs your confirmation before CopyTo can resume writing to this folder.</p>
      {#if pending > 0}<p class="pending">
          {pending} capture{pending === 1 ? '' : 's'} waiting safely.
        </p>{/if}
      <button onclick={reconnect} disabled={busy}
        >{busy ? 'Reconnecting…' : 'Reconnect vault'}</button
      >
    </section>
  {:else}
    <section class="vault-status" aria-label="Vault status">
      <span><span class="dot"></span>{vault?.name}</span>
      <span>{quotes.length} quote{quotes.length === 1 ? '' : 's'}</span>
      {#if pending > 0}<span class="pending">{pending} pending</span>{/if}
    </section>

    {#if quotes.length === 0}
      <section class="empty">
        <h2>Your inbox is empty</h2>
        <p>
          Select text on a web page, then use Ctrl+Shift+S or “Save quote to CopyTo” from the
          context menu.
        </p>
      </section>
    {:else}
      <section class="feed" aria-label="Saved quotes">
        {#each quotes as quote (quote.id)}
          <article>
            <blockquote>{quote.text}</blockquote>
            {#if editingId === quote.id}
              <div class="thought-editor">
                <label for={'thought-' + quote.id}>Thought</label>
                <textarea
                  id={'thought-' + quote.id}
                  bind:value={commentaryDraft}
                  rows="5"
                  placeholder="What did this make you think?"
                  disabled={savingId === quote.id}
                ></textarea>
                <div class="thought-actions">
                  <button onclick={() => saveThought(quote)} disabled={savingId === quote.id}
                    >{savingId === quote.id ? 'Saving…' : 'Save'}</button
                  >
                  <button class="secondary" onclick={cancelThought} disabled={savingId === quote.id}
                    >Cancel</button
                  >
                </div>
              </div>
            {:else}
              {#if quote.commentary !== null}
                <section class="commentary" aria-label="Commentary">
                  <h3>Commentary</h3>
                  <p>{quote.commentary}</p>
                </section>
              {/if}
              <div class="thought-actions">
                <button class="thought-control" onclick={() => editThought(quote)}
                  >{quote.commentary === null ? 'Add thought' : 'Edit thought'}</button
                >
              </div>
            {/if}
            <footer>
              <a href={quote.sourceUrl} target="_blank" rel="noreferrer noopener"
                >{quote.sourceTitle}</a
              >
              <span>{sourceDomain(quote.sourceUrl)} · {displayDate(quote.capturedAt)}</span>
              <span>{quote.fileName}</span>
            </footer>
          </article>
        {/each}
      </section>
    {/if}
  {/if}

  {#if warning}<p class="notice warning" role="status">{warning}</p>{/if}
  {#if error}<p class="notice error" role="alert">{error}</p>{/if}
</main>

<style>
  :global(*) {
    box-sizing: border-box;
  }
  :global(body) {
    margin: 0;
    background: #f7f5f0;
    color: #25231f;
    font-family: Inter, ui-sans-serif, system-ui, sans-serif;
    line-height: 1.5;
  }
  header {
    border-bottom: 1px solid #ded9ce;
    background: #fffdf8;
  }
  .header-inner,
  main {
    width: min(48rem, calc(100% - 2rem));
    margin: 0 auto;
  }
  .header-inner {
    min-height: 6rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }
  h1,
  h2,
  p {
    margin-top: 0;
  }
  h1 {
    margin-bottom: 0.1rem;
    font:
      700 1.45rem/1.2 Georgia,
      serif;
  }
  header p {
    margin: 0;
    color: #706b62;
    font-size: 0.9rem;
  }
  main {
    padding: 2rem 0 4rem;
  }
  button {
    border: 0;
    border-radius: 0.45rem;
    padding: 0.7rem 1rem;
    background: #2e5d46;
    color: white;
    font: inherit;
    font-weight: 650;
    cursor: pointer;
  }
  button.secondary {
    border: 1px solid #cbc4b7;
    background: transparent;
    color: #49443c;
  }
  button.thought-control {
    padding: 0.35rem 0;
    background: transparent;
    color: #285941;
    font-size: 0.82rem;
  }
  button:disabled {
    cursor: wait;
    opacity: 0.65;
  }
  .setup,
  .empty {
    margin-top: 2rem;
    padding: 2.5rem;
    border: 1px solid #ded9ce;
    border-radius: 0.8rem;
    background: #fffdf8;
  }
  .failure {
    margin-bottom: 1.5rem;
    border: 1px solid #e3b4ae;
    border-left: 4px solid #b91c1c;
    border-radius: 0.65rem;
    padding: 1.25rem 1.5rem;
    background: #fce6e3;
    color: #6f231c;
  }
  .failure h2 {
    margin-bottom: 0.5rem;
    font-size: 1.05rem;
  }
  .failure .eyebrow {
    color: #8d2820;
  }
  .failure-message {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.85rem;
    overflow-wrap: anywhere;
  }
  .failure code {
    font-size: 0.85rem;
  }
  .failure .muted {
    margin-bottom: 0.8rem;
    font-size: 0.8rem;
  }
  .setup {
    max-width: 38rem;
  }
  .setup p:not(.eyebrow, .pending) {
    color: #625d54;
  }
  .eyebrow {
    margin-bottom: 0.5rem;
    color: #2e5d46;
    font-size: 0.75rem;
    font-weight: 750;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .pending {
    color: #9a4d06;
    font-weight: 650;
  }
  .vault-status {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem 1.25rem;
    margin-bottom: 1rem;
    color: #706b62;
    font-size: 0.85rem;
  }
  .dot {
    display: inline-block;
    width: 0.55rem;
    height: 0.55rem;
    margin-right: 0.4rem;
    border-radius: 50%;
    background: #2f8c57;
  }
  .feed {
    display: grid;
    gap: 0.9rem;
  }
  article {
    padding: 1.4rem 1.5rem;
    border: 1px solid #ded9ce;
    border-radius: 0.65rem;
    background: #fffdf8;
  }
  blockquote {
    margin: 0 0 1rem;
    border-left: 3px solid #9db6a7;
    padding-left: 1rem;
    white-space: pre-wrap;
    font:
      1.08rem/1.65 Georgia,
      serif;
  }
  .commentary,
  .thought-editor {
    margin: 0 0 1rem 1rem;
    border-left: 3px solid #d8b97e;
    padding-left: 1rem;
  }
  .commentary h3,
  .thought-editor label {
    display: block;
    margin: 0 0 0.35rem;
    font-size: 0.78rem;
    font-weight: 750;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .commentary p {
    margin: 0;
    white-space: pre-wrap;
  }
  .thought-editor textarea {
    width: 100%;
    resize: vertical;
    border: 1px solid #cbc4b7;
    border-radius: 0.4rem;
    padding: 0.65rem;
    background: #fff;
    color: inherit;
    font: inherit;
  }
  .thought-actions {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }
  .thought-editor .thought-actions {
    margin: 0.6rem 0 0;
  }
  .thought-actions button:not(.thought-control) {
    padding: 0.45rem 0.75rem;
    font-size: 0.82rem;
  }
  article footer {
    display: grid;
    gap: 0.18rem;
    color: #777168;
    font-size: 0.8rem;
  }
  article a {
    color: #285941;
    font-weight: 650;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.15em;
  }
  .notice {
    margin-top: 1rem;
    padding: 0.8rem 1rem;
    border-radius: 0.4rem;
  }
  .warning {
    background: #fff1d7;
    color: #76400c;
  }
  .error {
    background: #fce6e3;
    color: #8d2820;
  }
  .muted,
  .empty p {
    color: #706b62;
  }
  @media (max-width: 36rem) {
    .header-inner {
      align-items: flex-start;
      padding: 1.1rem 0;
    }
    .setup,
    .empty {
      padding: 1.5rem;
    }
  }
  @media (prefers-color-scheme: dark) {
    :global(body) {
      background: #191a18;
      color: #ece9e1;
    }
    header,
    .setup,
    .empty,
    article {
      background: #22231f;
      border-color: #3d3e38;
    }
    header {
      border-color: #3d3e38;
    }
    header p,
    .setup p:not(.eyebrow, .pending),
    .vault-status,
    article footer,
    .muted,
    .empty p {
      color: #aaa79e;
    }
    button.secondary {
      border-color: #55564e;
      color: #dedbd3;
    }
    article a {
      color: #9bc7ad;
    }
    button.thought-control {
      color: #9bc7ad;
    }
    .thought-editor textarea {
      border-color: #55564e;
      background: #191a18;
    }
    .failure {
      border-color: #6b3a34;
      border-left-color: #d9534a;
      background: #2b1e1c;
      color: #f2cfca;
    }
    .failure .eyebrow,
    .failure .muted {
      color: #e0a49c;
    }
    .failure .secondary {
      border-color: #7a4a43;
      color: #f2cfca;
    }
  }
</style>
