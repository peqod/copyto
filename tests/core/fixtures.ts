import type { QuoteArtifact } from '../../src/core/artifact';

export function quoteArtifact(overrides: Partial<QuoteArtifact> = {}): QuoteArtifact {
  return {
    id: '123e4567-e89b-42d3-a456-426614174000',
    formatVersion: 1,
    type: 'quote',
    collectionId: 'inbox',
    authorId: '123e4567-e89b-42d3-a456-426614174001',
    capturedAt: '2026-07-26T10:15:00.000Z',
    sourceUrl: 'https://example.com/article?one=1&two=2',
    sourceTitle: 'An [interesting] article',
    sourceCanonical: 'https://example.com/article',
    visibility: 'private',
    contentHash: 'abc123',
    license: null,
    publish: null,
    commentary: null,
    inReplyTo: null,
    replyDepth: 0,
    text: 'First line\n\nSecond line',
    ...overrides,
  };
}
