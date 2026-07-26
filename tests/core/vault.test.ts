import { describe, expect, it } from 'vitest';
import type { FeedProjection, PendingCapture } from '../../src/core/artifact';
import type { CopyToStore } from '../../src/core/database';
import { startMarker } from '../../src/core/markdown';
import {
  drainPendingCaptures,
  getOrCreateAuthorId,
  pendingCapture,
  reconcileFeed,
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
  readonly queue = new Map<string, PendingCapture>();
  readonly feed = new Map<string, FeedProjection>();
  failNextFeedWrite = false;

  async getSetting<T>(key: string): Promise<T | undefined> {
    return this.settings.get(key) as T | undefined;
  }
  async setSetting(key: string, value: unknown): Promise<void> {
    this.settings.set(key, value);
  }
  async enqueue(capture: PendingCapture): Promise<void> {
    this.queue.set(capture.id, capture);
  }
  async claimNext(now = Date.now()): Promise<PendingCapture | undefined> {
    const capture = [...this.queue.values()].find(
      (candidate) => candidate.state === 'pending' || (candidate.leaseUntil ?? 0) <= now,
    );
    if (!capture) return undefined;
    const claimed: PendingCapture = {
      ...capture,
      state: 'writing',
      leaseUntil: now + 30_000,
      attempts: capture.attempts + 1,
    };
    this.queue.set(claimed.id, claimed);
    return claimed;
  }
  async release(id: string, error: string): Promise<void> {
    const capture = this.queue.get(id);
    if (capture) {
      this.queue.set(id, { ...capture, state: 'pending', leaseUntil: null, lastError: error });
    }
  }
  async complete(id: string): Promise<void> {
    this.queue.delete(id);
  }
  async countPending(): Promise<number> {
    return this.queue.size;
  }
  async listPending(): Promise<PendingCapture[]> {
    return [...this.queue.values()];
  }
  async putFeed(item: FeedProjection): Promise<void> {
    if (this.failNextFeedWrite) {
      this.failNextFeedWrite = false;
      throw new Error('simulated crash');
    }
    this.feed.set(item.id, item);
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
    await store.enqueue(pendingCapture(artifact, '2026-07-26.md'));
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
    await store.enqueue(pendingCapture(quoteArtifact(), '2026-07-26.md'));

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
    await store.enqueue(pendingCapture(first, '2026-07-26.md'));
    await store.enqueue(pendingCapture(second, '2026-07-26.md'));

    await Promise.all([drainPendingCaptures(store), drainPendingCaptures(store)]);

    const content = directory.files.get('2026-07-26.md')?.content ?? '';
    expect(content).toContain(startMarker(first));
    expect(content).toContain(startMarker(second));
    expect(await store.countPending()).toBe(0);
  });
});
