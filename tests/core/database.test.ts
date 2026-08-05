import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { projectionFromArtifact } from '../../src/core/artifact';
import { CopyToDatabase } from '../../src/core/database';
import { appendArtifactOperation } from '../../src/core/vault';
import { quoteArtifact } from './fixtures';

describe('CopyTo database', () => {
  it('persists settings, queue leases, release, and completion', async () => {
    const store = new CopyToDatabase(new IDBFactory(), 'queue-test');
    const artifact = quoteArtifact();
    const capture = appendArtifactOperation(artifact, '2026-07-26.md');

    await store.setSetting('authorId', 'author');
    await store.enqueue(capture);
    expect(await store.getSetting('authorId')).toBe('author');
    expect(await store.countPending()).toBe(1);

    const claimed = await store.claimNext(1_000);
    expect(claimed).toMatchObject({ state: 'writing', attempts: 1, leaseUntil: 31_000 });
    expect(await store.claimNext(2_000)).toBeUndefined();
    expect((await store.claimNext(31_001))?.attempts).toBe(2);

    await store.release(artifact.id, 'permission lost');
    expect(await store.listPending()).toEqual([
      expect.objectContaining({ state: 'pending', leaseUntil: null, lastError: 'permission lost' }),
    ]);
    await store.complete(artifact.id);
    expect(await store.countPending()).toBe(0);
    await store.close();
  });

  it('replaces and sorts the rebuildable feed cache', async () => {
    const store = new CopyToDatabase(new IDBFactory(), 'feed-test');
    const older = projectionFromArtifact(quoteArtifact(), '2026-07-26.md');
    const newer = projectionFromArtifact(
      quoteArtifact({
        id: '123e4567-e89b-42d3-a456-426614174002',
        capturedAt: '2026-07-27T10:15:00.000Z',
      }),
      '2026-07-27.md',
    );

    await store.replaceFeed([older, newer]);
    expect((await store.listFeed()).map((item) => item.id)).toEqual([newer.id, older.id]);
    await store.replaceFeed([older]);
    expect(await store.listFeed()).toEqual([older]);
    await store.updateFeedCommentary(older.id, 'A thought');
    expect(await store.listFeed()).toEqual([{ ...older, commentary: 'A thought' }]);
    await store.close();
  });

  it('migrates v1 capture records and feed projections to the v2 database', async () => {
    const factory = new IDBFactory();
    const name = 'migration-test';
    const artifact = quoteArtifact();
    const current = appendArtifactOperation(artifact, '2026-07-26.md');
    const { version: _version, type: _type, ...legacyCapture } = current;
    const projection = projectionFromArtifact(artifact, '2026-07-26.md');
    const { commentary: _commentary, ...legacyProjection } = projection;

    const legacy = await openDatabase(factory, name, 1, (database) => {
      database.createObjectStore('settings', { keyPath: 'key' });
      database.createObjectStore('queue', { keyPath: 'id' });
      database.createObjectStore('feed', { keyPath: 'id' });
    });
    const transaction = legacy.transaction(['queue', 'feed'], 'readwrite');
    transaction.objectStore('queue').put(legacyCapture);
    transaction.objectStore('feed').put(legacyProjection);
    await transactionComplete(transaction);
    legacy.close();

    const store = new CopyToDatabase(factory, name);
    expect(await store.listPending()).toEqual([
      expect.objectContaining({ version: 1, type: 'append-artifact', artifact }),
    ]);
    expect(await store.listFeed()).toEqual([{ ...legacyProjection, commentary: null }]);

    expect(await store.claimNext(1_000)).toMatchObject({
      version: 1,
      type: 'append-artifact',
      state: 'writing',
    });
    await store.complete(artifact.id);
    expect(await store.countPending()).toBe(0);
    await store.close();
  });
});

function openDatabase(
  factory: IDBFactory,
  name: string,
  version: number,
  upgrade: (database: IDBDatabase) => void,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, version);
    request.onupgradeneeded = () => upgrade(request.result);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
