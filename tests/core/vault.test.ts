import { describe, expect, it } from 'vitest';
import type { FeedProjection, VaultOperation } from '../../src/core/artifact';
import type { CopyToStore } from '../../src/core/database';
import { parseDailyNote, serializeQuote, startMarker } from '../../src/core/markdown';
import {
  appendArtifactOperation,
  clearCaptureFailure,
  commentaryUpdateOperation,
  drainPendingCaptures,
  getOrCreateAuthorId,
  readCaptureFailure,
  recordCaptureFailure,
  reconcileFeed,
  updateCommentary,
  writeQuote,
} from '../../src/core/vault';
import { quoteArtifact } from './fixtures';

class MemoryFile {
  readonly kind = 'file';

  constructor(
    readonly name: string,
    public content = '',
  ) {}

  asHandle(): FileSystemFileHandle {
    const file = this;
    return {
      kind: 'file',
      name: this.name,
      async getFile() {
        return { text: async () => file.content } as File;
      },
      async createWritable() {
        let draft = file.content;
        return {
          async write(value: FileSystemWriteChunkType) {
            draft = String(value);
          },
          async close() {
            file.content = draft;
          },
          async abort() {},
        } as FileSystemWritableFileStream;
      },
    } as FileSystemFileHandle;
  }
}

class MemoryDirectory {
  readonly name = 'Vault';
  readonly files = new Map<string, MemoryFile>();
  permission: PermissionState = 'granted';

  asHandle(): FileSystemDirectoryHandle {
    const directory = this;
    return {
      kind: 'directory',
      name: this.name,
      async queryPermission() {
        return directory.permission;
      },
      async requestPermission() {
        return directory.permission;
      },
      async getFileHandle(name: string, options?: FileSystemGetFileOptions) {
        let file = directory.files.get(name);
        if (!file && options?.create) {
          file = new MemoryFile(name);
          directory.files.set(name, file);
        }
        if (!file) throw new DOMException('Missing file', 'NotFoundError');
        return file.asHandle();
      },
      async *values() {
        for (const file of directory.files.values()) yield file.asHandle();
      },
    } as unknown as FileSystemDirectoryHandle;
  }
}

class MemoryStore implements CopyToStore {
  readonly settings = new Map<string, unknown>();
  readonly queue = new Map<string, VaultOperation>();
  readonly feed = new Map<string, FeedProjection>();
  failNextFeedWrite = false;

  async getSetting<T>(key: string): Promise<T | undefined> {
    return this.settings.get(key) as T | undefined;
  }
  async setSetting(key: string, value: unknown): Promise<void> {
    this.settings.set(key, value);
  }
  async enqueue(operation: VaultOperation): Promise<void> {
    this.queue.set(operation.id, operation);
  }
  async claimNext(now = Date.now()): Promise<VaultOperation | undefined> {
    const operation = [...this.queue.values()]
      .sort(
        (left, right) =>
          left.enqueuedAt.localeCompare(right.enqueuedAt) || left.id.localeCompare(right.id),
      )
      .find((candidate) => candidate.state === 'pending' || (candidate.leaseUntil ?? 0) <= now);
    if (!operation) return undefined;
    const claimed: VaultOperation = {
      ...operation,
      state: 'writing',
      leaseUntil: now + 30_000,
      attempts: operation.attempts + 1,
    };
    this.queue.set(claimed.id, claimed);
    return claimed;
  }
  async release(id: string, error: string): Promise<void> {
    const operation = this.queue.get(id);
    if (operation) {
      this.queue.set(id, { ...operation, state: 'pending', leaseUntil: null, lastError: error });
    }
  }
  async complete(id: string): Promise<void> {
    this.queue.delete(id);
  }
  async countPending(): Promise<number> {
    return this.queue.size;
  }
  async listPending(): Promise<VaultOperation[]> {
    return [...this.queue.values()];
  }
  async putFeed(item: FeedProjection): Promise<void> {
    if (this.failNextFeedWrite) {
      this.failNextFeedWrite = false;
      throw new Error('simulated crash');
    }
    this.feed.set(item.id, item);
  }
  async updateFeedCommentary(id: string, commentary: string | null): Promise<void> {
    if (this.failNextFeedWrite) {
      this.failNextFeedWrite = false;
      throw new Error('simulated crash');
    }
    const item = this.feed.get(id);
    if (item) this.feed.set(id, { ...item, commentary });
  }
  async replaceFeed(items: FeedProjection[]): Promise<void> {
    this.feed.clear();
    for (const item of items) this.feed.set(item.id, item);
  }
  async listFeed(): Promise<FeedProjection[]> {
    return [...this.feed.values()];
  }
}

describe('vault writes and recovery', () => {
  it('creates one stable local author ID across concurrent captures', async () => {
    const store = new MemoryStore();
    const [first, second] = await Promise.all([
      getOrCreateAuthorId(store),
      getOrCreateAuthorId(store),
    ]);

    expect(first).toBe(second);
    expect(store.settings.get('authorId')).toBe(first);
  });

  it('writes once when a retry follows a crash between file and cache completion', async () => {
    const directory = new MemoryDirectory();
    const handle = directory.asHandle();
    const store = new MemoryStore();
    const artifact = quoteArtifact();
    store.settings.set('vaultHandle', handle);
    await store.enqueue(appendArtifactOperation(artifact, '2026-07-26.md'));
    store.failNextFeedWrite = true;

    expect((await drainPendingCaptures(store)).error).toBe('simulated crash');
    expect(await store.countPending()).toBe(1);
    expect((await drainPendingCaptures(store)).pending).toBe(0);

    const content = directory.files.get('2026-07-26.md')?.content ?? '';
    expect(content.split(startMarker(artifact))).toHaveLength(2);
    expect(await store.listFeed()).toHaveLength(1);
  });

  it('preserves existing notes and rebuilds the feed from dated files', async () => {
    const directory = new MemoryDirectory();
    const handle = directory.asHandle();
    directory.files.set('notes.md', new MemoryFile('notes.md', 'Ignore me'));
    directory.files.set('2026-07-26.md', new MemoryFile('2026-07-26.md', '# Existing\r\n'));
    const artifact = quoteArtifact();

    expect(await writeQuote(handle, artifact, '2026-07-26.md')).toBe(true);
    expect(await writeQuote(handle, artifact, '2026-07-26.md')).toBe(false);

    const store = new MemoryStore();
    const reconciled = await reconcileFeed(handle, store);
    expect(reconciled).toMatchObject({ malformedBlocks: 0 });
    expect(reconciled.quotes.map((quote) => quote.id)).toEqual([artifact.id]);
    expect(directory.files.get('notes.md')?.content).toBe('Ignore me');
  });

  it('retains queued data while permission is unavailable', async () => {
    const directory = new MemoryDirectory();
    directory.permission = 'prompt';
    const store = new MemoryStore();
    store.settings.set('vaultHandle', directory.asHandle());
    await store.enqueue(appendArtifactOperation(quoteArtifact(), '2026-07-26.md'));

    expect(await drainPendingCaptures(store)).toMatchObject({
      saved: 0,
      pending: 1,
      needsPermission: true,
    });
  });

  it('serializes concurrent drains so daily-note appends cannot overwrite each other', async () => {
    const directory = new MemoryDirectory();
    const store = new MemoryStore();
    store.settings.set('vaultHandle', directory.asHandle());
    const first = quoteArtifact();
    const second = quoteArtifact({
      id: '123e4567-e89b-42d3-a456-426614174002',
      text: 'Another quote',
    });
    await store.enqueue(appendArtifactOperation(first, '2026-07-26.md'));
    await store.enqueue(appendArtifactOperation(second, '2026-07-26.md'));

    await Promise.all([drainPendingCaptures(store), drainPendingCaptures(store)]);

    const content = directory.files.get('2026-07-26.md')?.content ?? '';
    expect(content).toContain(startMarker(first));
    expect(content).toContain(startMarker(second));
    expect(await store.countPending()).toBe(0);
  });

  it('updates and removes commentary idempotently while preserving CRLF notes', async () => {
    const directory = new MemoryDirectory();
    const artifact = quoteArtifact();
    const original = `# Existing\r\n\r\n${serializeQuote(artifact, '\r\n')}\r\n\r\nAfter.\r\n`;
    directory.files.set('2026-07-26.md', new MemoryFile('2026-07-26.md', original));
    const handle = directory.asHandle();

    expect(await updateCommentary(handle, artifact.id, '2026-07-26.md', 'First\n\nZażółć')).toBe(
      true,
    );
    const added = directory.files.get('2026-07-26.md')?.content ?? '';
    expect(added.replace(/\r\n/gu, '').includes('\n')).toBe(false);
    expect(parseDailyNote(added).quotes[0]?.commentary).toBe('First\n\nZażółć');
    expect(await updateCommentary(handle, artifact.id, '2026-07-26.md', 'First\n\nZażółć')).toBe(
      false,
    );

    expect(await updateCommentary(handle, artifact.id, '2026-07-26.md', null)).toBe(true);
    const removed = directory.files.get('2026-07-26.md')?.content ?? '';
    expect(parseDailyNote(removed).quotes[0]?.commentary).toBeNull();
    expect(removed).toContain('After.\r\n');
  });

  it('keeps an interrupted commentary update queued and retries without duplication', async () => {
    const directory = new MemoryDirectory();
    const artifact = quoteArtifact();
    directory.files.set(
      '2026-07-26.md',
      new MemoryFile('2026-07-26.md', `${serializeQuote(artifact)}\n`),
    );
    const store = new MemoryStore();
    store.settings.set('vaultHandle', directory.asHandle());
    await store.putFeed({
      id: artifact.id,
      type: 'quote',
      collectionId: 'inbox',
      capturedAt: artifact.capturedAt,
      sourceUrl: artifact.sourceUrl,
      sourceTitle: artifact.sourceTitle,
      text: artifact.text,
      commentary: null,
      fileName: '2026-07-26.md',
    });
    await store.enqueue(
      commentaryUpdateOperation(
        artifact.id,
        '2026-07-26.md',
        'A queued thought',
        new Date('2026-07-26T10:16:00.000Z'),
        '123e4567-e89b-42d3-a456-426614174003',
      ),
    );
    store.failNextFeedWrite = true;

    expect((await drainPendingCaptures(store)).error).toBe('simulated crash');
    expect(await store.countPending()).toBe(1);
    expect((await drainPendingCaptures(store)).error).toBeNull();

    const content = directory.files.get('2026-07-26.md')?.content ?? '';
    expect(content.match(/\*\*Commentary\*\*/gu)).toHaveLength(1);
    expect(parseDailyNote(content).quotes[0]?.commentary).toBe('A queued thought');
    expect((await store.listFeed())[0]?.commentary).toBe('A queued thought');
  });

  it('leaves missing and malformed commentary targets queued and untouched', async () => {
    const artifact = quoteArtifact();
    const operation = () =>
      commentaryUpdateOperation(
        artifact.id,
        '2026-07-26.md',
        'Do not lose this',
        new Date('2026-07-26T10:16:00.000Z'),
      );

    const missingDirectory = new MemoryDirectory();
    const missingStore = new MemoryStore();
    missingStore.settings.set('vaultHandle', missingDirectory.asHandle());
    await missingStore.enqueue(operation());
    expect((await drainPendingCaptures(missingStore)).pending).toBe(1);
    expect(missingDirectory.files.size).toBe(0);

    const malformedDirectory = new MemoryDirectory();
    const malformed = serializeQuote(artifact).replace('<!-- copyto:meta ', '<!-- broken:meta ');
    malformedDirectory.files.set('2026-07-26.md', new MemoryFile('2026-07-26.md', malformed));
    const malformedStore = new MemoryStore();
    malformedStore.settings.set('vaultHandle', malformedDirectory.asHandle());
    await malformedStore.enqueue(operation());
    expect((await drainPendingCaptures(malformedStore)).pending).toBe(1);
    expect(malformedDirectory.files.get('2026-07-26.md')?.content).toBe(malformed);
  });

  it('orders concurrent append and commentary operations without losing the artifact', async () => {
    const directory = new MemoryDirectory();
    const store = new MemoryStore();
    const artifact = quoteArtifact();
    store.settings.set('vaultHandle', directory.asHandle());
    await store.enqueue(appendArtifactOperation(artifact, '2026-07-26.md'));
    await store.enqueue(
      commentaryUpdateOperation(
        artifact.id,
        '2026-07-26.md',
        'Written after append',
        new Date('2026-07-26T10:16:00.000Z'),
      ),
    );

    await Promise.all([drainPendingCaptures(store), drainPendingCaptures(store)]);

    const parsed = parseDailyNote(directory.files.get('2026-07-26.md')?.content ?? '');
    expect(parsed.quotes).toHaveLength(1);
    expect(parsed.quotes[0]).toMatchObject({
      id: artifact.id,
      commentary: 'Written after append',
    });
    expect(await store.countPending()).toBe(0);
  });

  it('remembers a capture failure with its stage until it is cleared', async () => {
    const store = new MemoryStore();
    expect(await readCaptureFailure(store)).toBeUndefined();

    await recordCaptureFailure(
      'shortcut',
      new Error('No active page to capture'),
      store,
      new Date('2026-08-05T09:00:00.000Z'),
    );

    expect(await readCaptureFailure(store)).toEqual({
      stage: 'shortcut',
      message: 'No active page to capture',
      at: '2026-08-05T09:00:00.000Z',
    });

    await clearCaptureFailure(store);
    expect(await readCaptureFailure(store)).toBeUndefined();
  });

  it('records a readable message for a thrown value that is not an Error', async () => {
    const store = new MemoryStore();
    await recordCaptureFailure('context-menu', 'not an error object', store);
    expect((await readCaptureFailure(store))?.message).toBe('Unknown vault error');
  });
});
