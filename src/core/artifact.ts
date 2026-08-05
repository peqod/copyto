export type ArtifactVisibility = 'private' | 'stub' | 'public';

export interface Collection {
  id: string;
  name: string;
  relativePath: string;
  slug: string;
  visibility: ArtifactVisibility;
  access: null;
}

export const INBOX_COLLECTION: Collection = {
  id: 'inbox',
  name: 'Inbox',
  relativePath: '',
  slug: 'inbox',
  visibility: 'private',
  access: null,
};

export interface QuoteArtifact {
  id: string;
  formatVersion: 1;
  type: 'quote';
  collectionId: 'inbox';
  authorId: string;
  capturedAt: string;
  sourceUrl: string;
  sourceTitle: string;
  sourceCanonical: string;
  visibility: 'private';
  contentHash: string;
  license: null;
  publish: null;
  commentary: string | null;
  inReplyTo: null;
  replyDepth: 0;
  text: string;
}

export interface SelectionCapture {
  text: string;
  sourceUrl: string;
  sourceTitle: string;
  sourceCanonical: string;
}

export type VaultOperationState = 'pending' | 'writing';

export interface AppendArtifactOperation {
  version: 1;
  type: 'append-artifact';
  id: string;
  artifact: QuoteArtifact;
  targetFileName: string;
  enqueuedAt: string;
  state: VaultOperationState;
  leaseUntil: number | null;
  attempts: number;
  lastError: string | null;
}

export interface UpdateCommentaryOperation {
  version: 1;
  type: 'update-commentary';
  id: string;
  artifactId: string;
  commentary: string | null;
  targetFileName: string;
  enqueuedAt: string;
  state: VaultOperationState;
  leaseUntil: number | null;
  attempts: number;
  lastError: string | null;
}

export type VaultOperation = AppendArtifactOperation | UpdateCommentaryOperation;

/** @deprecated Use AppendArtifactOperation. Retained for v1 API compatibility. */
export type PendingCapture = AppendArtifactOperation;

export interface FeedProjection {
  id: string;
  type: 'quote';
  collectionId: 'inbox';
  capturedAt: string;
  sourceUrl: string;
  sourceTitle: string;
  text: string;
  commentary: string | null;
  fileName: string;
}

export type RuntimeMessage =
  { type: 'capture:selection'; capture: SelectionCapture } | { type: 'vault:changed' };

export function isSelectionCaptureMessage(
  value: unknown,
): value is RuntimeMessage & { type: 'capture:selection' } {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { type?: unknown; capture?: Record<string, unknown> };
  const capture = candidate.capture;
  return (
    candidate.type === 'capture:selection' &&
    capture !== undefined &&
    typeof capture.text === 'string' &&
    typeof capture.sourceUrl === 'string' &&
    typeof capture.sourceTitle === 'string' &&
    typeof capture.sourceCanonical === 'string'
  );
}

export function localDateFileName(date: Date): string {
  const year = date.getFullYear().toString().padStart(4, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}.md`;
}

export function projectionFromArtifact(artifact: QuoteArtifact, fileName: string): FeedProjection {
  return {
    id: artifact.id,
    type: artifact.type,
    collectionId: artifact.collectionId,
    capturedAt: artifact.capturedAt,
    sourceUrl: artifact.sourceUrl,
    sourceTitle: artifact.sourceTitle,
    text: artifact.text,
    commentary: artifact.commentary,
    fileName,
  };
}

export async function createQuoteArtifact(
  capture: SelectionCapture,
  authorId: string,
  now = new Date(),
  id = crypto.randomUUID(),
): Promise<QuoteArtifact> {
  const text = normalizeQuote(capture.text);
  const capturedAt = now.toISOString();
  const sourceTitle = capture.sourceTitle.trim() || new URL(capture.sourceUrl).hostname;
  const sourceCanonical = validHttpUrl(capture.sourceCanonical) ?? capture.sourceUrl;
  const body = `${text}\n${sourceTitle}\n${capture.sourceUrl}`;

  return {
    id,
    formatVersion: 1,
    type: 'quote',
    collectionId: 'inbox',
    authorId,
    capturedAt,
    sourceUrl: capture.sourceUrl,
    sourceTitle,
    sourceCanonical,
    visibility: 'private',
    contentHash: await sha256(body),
    license: null,
    publish: null,
    commentary: null,
    inReplyTo: null,
    replyDepth: 0,
    text,
  };
}

export function normalizeQuote(value: string): string {
  return value.replace(/\r\n?/g, '\n').trim();
}

export function normalizeCommentary(value: string): string | null {
  return value.replace(/\r\n?/g, '\n').trim() || null;
}

export function validHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
