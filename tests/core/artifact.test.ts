import { describe, expect, it } from 'vitest';
import {
  createQuoteArtifact,
  localDateFileName,
  normalizeCommentary,
  normalizeQuote,
  validHttpUrl,
} from '../../src/core/artifact';

describe('quote artifacts', () => {
  it('normalizes a capture and creates stable local-first metadata', async () => {
    const artifact = await createQuoteArtifact(
      {
        text: '  First\r\nsecond  ',
        sourceUrl: 'https://example.com/read',
        sourceTitle: ' Example ',
        sourceCanonical: 'javascript:alert(1)',
      },
      'author-id',
      new Date('2026-07-26T10:15:00.000Z'),
      '123e4567-e89b-42d3-a456-426614174000',
    );

    expect(artifact).toMatchObject({
      id: '123e4567-e89b-42d3-a456-426614174000',
      text: 'First\nsecond',
      sourceTitle: 'Example',
      sourceCanonical: 'https://example.com/read',
      visibility: 'private',
      commentary: null,
      collectionId: 'inbox',
    });
    expect(artifact.contentHash).toMatch(/^[0-9a-f]{64}$/u);
  });

  it('uses local calendar boundaries for daily note names', () => {
    expect(localDateFileName(new Date(2026, 0, 2, 23, 59))).toBe('2026-01-02.md');
  });

  it('validates capture protocols and whitespace', () => {
    expect(validHttpUrl('https://example.com/a b')).toBe('https://example.com/a%20b');
    expect(validHttpUrl('chrome://extensions')).toBeNull();
    expect(normalizeQuote('\r\n hello \r\n')).toBe('hello');
    expect(normalizeCommentary('  First\r\nZażółć  ')).toBe('First\nZażółć');
    expect(normalizeCommentary(' \r\n ')).toBeNull();
  });
});
