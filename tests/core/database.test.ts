import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { projectionFromArtifact } from '../../src/core/artifact';
import { CopyToDatabase } from '../../src/core/database';
import { pendingCapture } from '../../src/core/vault';
import { quoteArtifact } from './fixtures';

describe('CopyTo database', () => {
  it('persists settings, queue leases, release, and completion', async () => {
    const store = new CopyToDatabase(new IDBFactory(), 'queue-test');
    const artifact = quoteArtifact();
    const capture = pendingCapture(artifact, '2026-07-26.md');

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
    await store.close();
  });
});
