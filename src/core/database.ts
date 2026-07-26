import type { FeedProjection, PendingCapture } from './artifact';

const DATABASE_NAME = 'copyto';
const DATABASE_VERSION = 1;
const SETTINGS_STORE = 'settings';
const QUEUE_STORE = 'queue';
const FEED_STORE = 'feed';
const WRITE_LEASE_MS = 30_000;

interface SettingRecord {
  key: string;
  value: unknown;
}

export interface CopyToStore {
  getSetting<T>(key: string): Promise<T | undefined>;
  setSetting(key: string, value: unknown): Promise<void>;
  enqueue(capture: PendingCapture): Promise<void>;
  claimNext(ownerNow?: number): Promise<PendingCapture | undefined>;
  release(id: string, error: string): Promise<void>;
  complete(id: string): Promise<void>;
  countPending(): Promise<number>;
  listPending(): Promise<PendingCapture[]>;
  putFeed(item: FeedProjection): Promise<void>;
  replaceFeed(items: FeedProjection[]): Promise<void>;
  listFeed(): Promise<FeedProjection[]>;
}

export class CopyToDatabase implements CopyToStore {
  readonly #factory: IDBFactory;
  readonly #name: string;
  #databasePromise: Promise<IDBDatabase> | null = null;

  constructor(factory: IDBFactory = indexedDB, name = DATABASE_NAME) {
    this.#factory = factory;
    this.#name = name;
  }

  async getSetting<T>(key: string): Promise<T | undefined> {
    const database = await this.#open();
    const transaction = database.transaction(SETTINGS_STORE, 'readonly');
    const record = await request<SettingRecord | undefined>(
      transaction.objectStore(SETTINGS_STORE).get(key),
    );
    await completed(transaction);
    return record?.value as T | undefined;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    const database = await this.#open();
    const transaction = database.transaction(SETTINGS_STORE, 'readwrite');
    transaction.objectStore(SETTINGS_STORE).put({ key, value } satisfies SettingRecord);
    await completed(transaction);
  }

  async enqueue(capture: PendingCapture): Promise<void> {
    const database = await this.#open();
    const transaction = database.transaction(QUEUE_STORE, 'readwrite');
    transaction.objectStore(QUEUE_STORE).put(capture);
    await completed(transaction);
  }

  async claimNext(ownerNow = Date.now()): Promise<PendingCapture | undefined> {
    const database = await this.#open();
    const transaction = database.transaction(QUEUE_STORE, 'readwrite');
    const store = transaction.objectStore(QUEUE_STORE);
    const captures = await request<PendingCapture[]>(store.getAll());
    captures.sort((left, right) => left.enqueuedAt.localeCompare(right.enqueuedAt));
    const capture = captures.find(
      (candidate) => candidate.state === 'pending' || (candidate.leaseUntil ?? 0) <= ownerNow,
    );
    if (!capture) {
      await completed(transaction);
      return undefined;
    }

    const claimed: PendingCapture = {
      ...capture,
      state: 'writing',
      leaseUntil: ownerNow + WRITE_LEASE_MS,
      attempts: capture.attempts + 1,
    };
    store.put(claimed);
    await completed(transaction);
    return claimed;
  }

  async release(id: string, error: string): Promise<void> {
    const database = await this.#open();
    const transaction = database.transaction(QUEUE_STORE, 'readwrite');
    const store = transaction.objectStore(QUEUE_STORE);
    const capture = await request<PendingCapture | undefined>(store.get(id));
    if (capture) {
      store.put({
        ...capture,
        state: 'pending',
        leaseUntil: null,
        lastError: error,
      } satisfies PendingCapture);
    }
    await completed(transaction);
  }

  async complete(id: string): Promise<void> {
    const database = await this.#open();
    const transaction = database.transaction(QUEUE_STORE, 'readwrite');
    transaction.objectStore(QUEUE_STORE).delete(id);
    await completed(transaction);
  }

  async countPending(): Promise<number> {
    const database = await this.#open();
    const transaction = database.transaction(QUEUE_STORE, 'readonly');
    const count = await request<number>(transaction.objectStore(QUEUE_STORE).count());
    await completed(transaction);
    return count;
  }

  async listPending(): Promise<PendingCapture[]> {
    const database = await this.#open();
    const transaction = database.transaction(QUEUE_STORE, 'readonly');
    const captures = await request<PendingCapture[]>(transaction.objectStore(QUEUE_STORE).getAll());
    await completed(transaction);
    return captures.sort((left, right) => left.enqueuedAt.localeCompare(right.enqueuedAt));
  }

  async putFeed(item: FeedProjection): Promise<void> {
    const database = await this.#open();
    const transaction = database.transaction(FEED_STORE, 'readwrite');
    transaction.objectStore(FEED_STORE).put(item);
    await completed(transaction);
  }

  async replaceFeed(items: FeedProjection[]): Promise<void> {
    const database = await this.#open();
    const transaction = database.transaction(FEED_STORE, 'readwrite');
    const store = transaction.objectStore(FEED_STORE);
    store.clear();
    for (const item of items) store.put(item);
    await completed(transaction);
  }

  async listFeed(): Promise<FeedProjection[]> {
    const database = await this.#open();
    const transaction = database.transaction(FEED_STORE, 'readonly');
    const items = await request<FeedProjection[]>(transaction.objectStore(FEED_STORE).getAll());
    await completed(transaction);
    return items.sort((left, right) => right.capturedAt.localeCompare(left.capturedAt));
  }

  async close(): Promise<void> {
    if (!this.#databasePromise) return;
    const database = await this.#databasePromise;
    database.close();
    this.#databasePromise = null;
  }

  #open(): Promise<IDBDatabase> {
    this.#databasePromise ??= new Promise((resolve, reject) => {
      const opening = this.#factory.open(this.#name, DATABASE_VERSION);
      opening.onupgradeneeded = () => {
        const database = opening.result;
        if (!database.objectStoreNames.contains(SETTINGS_STORE)) {
          database.createObjectStore(SETTINGS_STORE, { keyPath: 'key' });
        }
        if (!database.objectStoreNames.contains(QUEUE_STORE)) {
          database.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains(FEED_STORE)) {
          database.createObjectStore(FEED_STORE, { keyPath: 'id' });
        }
      };
      opening.onsuccess = () => resolve(opening.result);
      opening.onerror = () => reject(opening.error ?? new Error('Could not open CopyTo database'));
      opening.onblocked = () => reject(new Error('CopyTo database upgrade is blocked'));
    });
    return this.#databasePromise;
  }
}

export const database = new CopyToDatabase();

function request<T>(operation: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error ?? new Error('IndexedDB request failed'));
  });
}

function completed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}
