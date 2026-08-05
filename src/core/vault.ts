import {
  INBOX_COLLECTION,
  normalizeCommentary,
  projectionFromArtifact,
  type AppendArtifactOperation,
  type FeedProjection,
  type QuoteArtifact,
  type UpdateCommentaryOperation,
  type VaultOperation,
} from './artifact';
import { database, type CopyToStore } from './database';
import { appendQuoteToDailyNote, parseDailyNote, replaceCommentaryInDailyNote } from './markdown';

const VAULT_HANDLE_KEY = 'vaultHandle';
const AUTHOR_ID_KEY = 'authorId';
const COLLECTION_KEY = 'collection';
const CAPTURE_FAILURE_KEY = 'lastCaptureFailure';
const DAILY_NOTE_PATTERN = /^\d{4}-\d{2}-\d{2}\.md$/u;
const VAULT_LOCK_NAME = 'copyto-vault-writes';
let fallbackVaultLock: Promise<void> = Promise.resolve();
const authorIdPromises = new WeakMap<CopyToStore, Promise<string>>();

export interface DrainResult {
  saved: number;
  pending: number;
  needsVault: boolean;
  needsPermission: boolean;
  error: string | null;
}

export interface ReconcileResult {
  quotes: FeedProjection[];
  malformedBlocks: number;
}

/**
 * A capture that never reached the vault. The service worker has no user
 * interface, and its badge is invisible while the extension sits unpinned in
 * the overflow menu, so a failure is written down and shown by the dashboard
 * instead of announced once and lost.
 */
export interface CaptureFailure {
  stage: CaptureStage;
  message: string;
  at: string;
}

/**
 * Where in the capture chain the failure happened. The shortcut and the
 * context menu are separate code paths and fail independently, so they are
 * recorded separately.
 */
export type CaptureStage = 'shortcut' | 'context-menu' | 'save' | 'write' | 'resume';

export async function getOrCreateAuthorId(store: CopyToStore = database): Promise<string> {
  const existingPromise = authorIdPromises.get(store);
  if (existingPromise) return existingPromise;
  const authorIdPromise = createAuthorIdIfMissing(store).catch((error: unknown) => {
    authorIdPromises.delete(store);
    throw error;
  });
  authorIdPromises.set(store, authorIdPromise);
  return authorIdPromise;
}

export async function getVaultHandle(
  store: CopyToStore = database,
): Promise<FileSystemDirectoryHandle | undefined> {
  return store.getSetting<FileSystemDirectoryHandle>(VAULT_HANDLE_KEY);
}

export async function setVaultHandle(
  handle: FileSystemDirectoryHandle,
  store: CopyToStore = database,
): Promise<void> {
  await store.setSetting(VAULT_HANDLE_KEY, handle);
  await store.setSetting(COLLECTION_KEY, INBOX_COLLECTION);
  await store.replaceFeed([]);
}

export async function recordCaptureFailure(
  stage: CaptureStage,
  error: unknown,
  store: CopyToStore = database,
  now = new Date(),
): Promise<void> {
  await store.setSetting(CAPTURE_FAILURE_KEY, {
    stage,
    message: errorMessage(error),
    at: now.toISOString(),
  } satisfies CaptureFailure);
}

export async function readCaptureFailure(
  store: CopyToStore = database,
): Promise<CaptureFailure | undefined> {
  return store.getSetting<CaptureFailure>(CAPTURE_FAILURE_KEY);
}

export async function clearCaptureFailure(store: CopyToStore = database): Promise<void> {
  await store.setSetting(CAPTURE_FAILURE_KEY, undefined);
}

export async function vaultPermission(handle: FileSystemDirectoryHandle): Promise<PermissionState> {
  return handle.queryPermission({ mode: 'readwrite' });
}

export async function requestVaultPermission(
  handle: FileSystemDirectoryHandle,
): Promise<PermissionState> {
  return handle.requestPermission({ mode: 'readwrite' });
}

export function drainVaultOperations(store: CopyToStore = database): Promise<DrainResult> {
  return withVaultLock(() => drainVaultOperationsUnlocked(store));
}

/** @deprecated Use drainVaultOperations. */
export const drainPendingCaptures = drainVaultOperations;

async function drainVaultOperationsUnlocked(store: CopyToStore): Promise<DrainResult> {
  const handle = await getVaultHandle(store);
  const initialPending = await store.countPending();
  if (!handle) {
    return {
      saved: 0,
      pending: initialPending,
      needsVault: true,
      needsPermission: false,
      error: null,
    };
  }

  let permission: PermissionState;
  try {
    permission = await vaultPermission(handle);
  } catch (error) {
    return failure(initialPending, false, error);
  }
  if (permission !== 'granted') {
    return {
      saved: 0,
      pending: initialPending,
      needsVault: false,
      needsPermission: true,
      error: null,
    };
  }

  let saved = 0;
  while (true) {
    const operation = await store.claimNext();
    if (!operation) break;
    try {
      await applyVaultOperation(handle, operation, store);
      await store.complete(operation.id);
      saved += 1;
    } catch (error) {
      const message = errorMessage(error);
      await store.release(operation.id, message);
      return {
        saved,
        pending: await store.countPending(),
        needsVault: false,
        needsPermission: isPermissionError(error),
        error: message,
      };
    }
  }

  return {
    saved,
    pending: await store.countPending(),
    needsVault: false,
    needsPermission: false,
    error: null,
  };
}

export async function writeQuote(
  directory: FileSystemDirectoryHandle,
  artifact: QuoteArtifact,
  fileName: string,
): Promise<boolean> {
  const fileHandle = await directory.getFileHandle(fileName, { create: true });
  const file = await fileHandle.getFile();
  const existing = await file.text();
  const dateLabel = fileName.replace(/\.md$/u, '');
  const update = appendQuoteToDailyNote(existing, artifact, dateLabel);
  if (!update.appended) return false;

  const writable = await fileHandle.createWritable();
  try {
    await writable.write(update.content);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => undefined);
    throw error;
  }
  return true;
}

export async function updateCommentary(
  directory: FileSystemDirectoryHandle,
  artifactId: string,
  fileName: string,
  commentary: string | null,
): Promise<boolean> {
  const fileHandle = await directory.getFileHandle(fileName);
  const file = await fileHandle.getFile();
  const existing = await file.text();
  const update = replaceCommentaryInDailyNote(existing, artifactId, commentary);
  if (update.status === 'missing') {
    throw new Error(`Quote ${artifactId} was not found in ${fileName}`);
  }
  if (update.status === 'malformed') {
    throw new Error(`Quote ${artifactId} is malformed in ${fileName}`);
  }
  if (update.status === 'unchanged') return false;

  const writable = await fileHandle.createWritable();
  try {
    await writable.write(update.content);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => undefined);
    throw error;
  }
  return true;
}

export function reconcileFeed(
  directory: FileSystemDirectoryHandle,
  store: CopyToStore = database,
): Promise<ReconcileResult> {
  return withVaultLock(() => reconcileFeedUnlocked(directory, store));
}

async function reconcileFeedUnlocked(
  directory: FileSystemDirectoryHandle,
  store: CopyToStore,
): Promise<ReconcileResult> {
  const quotes: FeedProjection[] = [];
  let malformedBlocks = 0;

  for await (const entry of directory.values()) {
    if (entry.kind !== 'file' || !DAILY_NOTE_PATTERN.test(entry.name)) continue;
    const fileHandle = entry as FileSystemFileHandle;
    const parsed = parseDailyNote(await (await fileHandle.getFile()).text());
    malformedBlocks += parsed.malformedBlocks;
    for (const artifact of parsed.quotes) {
      quotes.push(projectionFromArtifact(artifact, entry.name));
    }
  }

  quotes.sort((left, right) => right.capturedAt.localeCompare(left.capturedAt));
  await store.replaceFeed(quotes);
  return { quotes, malformedBlocks };
}

export function appendArtifactOperation(
  artifact: QuoteArtifact,
  targetFileName: string,
): AppendArtifactOperation {
  return {
    version: 1,
    type: 'append-artifact',
    id: artifact.id,
    artifact,
    targetFileName,
    enqueuedAt: artifact.capturedAt,
    state: 'pending',
    leaseUntil: null,
    attempts: 0,
    lastError: null,
  };
}

/** @deprecated Use appendArtifactOperation. */
export const pendingCapture = appendArtifactOperation;

export function commentaryUpdateOperation(
  artifactId: string,
  targetFileName: string,
  commentary: string | null,
  now = new Date(),
  id = crypto.randomUUID(),
): UpdateCommentaryOperation {
  return {
    version: 1,
    type: 'update-commentary',
    id,
    artifactId,
    targetFileName,
    commentary: commentary === null ? null : normalizeCommentary(commentary),
    enqueuedAt: now.toISOString(),
    state: 'pending',
    leaseUntil: null,
    attempts: 0,
    lastError: null,
  };
}

function failure(pending: number, needsVault: boolean, error: unknown): DrainResult {
  return {
    saved: 0,
    pending,
    needsVault,
    needsPermission: isPermissionError(error),
    error: errorMessage(error),
  };
}

function isPermissionError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'NotAllowedError' || error.name === 'SecurityError')
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown vault error';
}

async function createAuthorIdIfMissing(store: CopyToStore): Promise<string> {
  const existing = await store.getSetting<string>(AUTHOR_ID_KEY);
  if (existing) return existing;
  const authorId = crypto.randomUUID();
  await store.setSetting(AUTHOR_ID_KEY, authorId);
  await store.setSetting(COLLECTION_KEY, INBOX_COLLECTION);
  return authorId;
}

async function applyVaultOperation(
  handle: FileSystemDirectoryHandle,
  operation: VaultOperation,
  store: CopyToStore,
): Promise<void> {
  switch (operation.type) {
    case 'append-artifact':
      await writeQuote(handle, operation.artifact, operation.targetFileName);
      await store.putFeed(projectionFromArtifact(operation.artifact, operation.targetFileName));
      return;
    case 'update-commentary':
      await updateCommentary(
        handle,
        operation.artifactId,
        operation.targetFileName,
        operation.commentary,
      );
      await store.updateFeedCommentary(operation.artifactId, operation.commentary);
      return;
  }
}

async function withVaultLock<T>(operation: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    let value!: T;
    await navigator.locks.request(VAULT_LOCK_NAME, async () => {
      value = await operation();
    });
    return value;
  }

  const result = fallbackVaultLock.then(operation, operation);
  fallbackVaultLock = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
