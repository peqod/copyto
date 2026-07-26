import { describe, expect, it } from 'vitest';
import {
  appendQuoteToDailyNote,
  endMarker,
  parseDailyNote,
  serializeQuote,
  startMarker,
} from '../../src/core/markdown';
import { quoteArtifact } from './fixtures';

describe('daily note Markdown', () => {
  it('round-trips multiline Unicode quotes and hidden v1 metadata', () => {
    const artifact = quoteArtifact({ text: '“One”\n\nZażółć gęślą' });
    const block = serializeQuote(artifact);
    const parsed = parseDailyNote(block);

    expect(block).toContain(startMarker(artifact));
    expect(block).toContain('> “One”\n>\n> Zażółć gęślą');
    expect(block).toContain('[An \\[interesting\\] article]');
    expect(parsed).toEqual({ quotes: [artifact], malformedBlocks: 0 });
  });

  it('treats visible Markdown as the quote source of truth', () => {
    const artifact = quoteArtifact();
    const edited = serializeQuote(artifact).replace('> First line', '> Edited line');

    expect(parseDailyNote(edited).quotes[0]?.text).toBe('Edited line\n\nSecond line');
  });

  it('creates a headed daily note, preserves CRLF, and retries idempotently', () => {
    const artifact = quoteArtifact();
    const created = appendQuoteToDailyNote('', artifact, '2026-07-26');
    expect(created.content.startsWith('# 2026-07-26\n\n')).toBe(true);

    const existing = '# Existing\r\n\r\nA note.\r\n';
    const appended = appendQuoteToDailyNote(existing, artifact, '2026-07-26');
    expect(appended.content).toContain('\r\n\r\n' + startMarker(artifact) + '\r\n');
    expect(appended.content.replace(/\r\n/gu, '').includes('\n')).toBe(false);

    const retried = appendQuoteToDailyNote(appended.content, artifact, '2026-07-26');
    expect(retried).toEqual({ content: appended.content, appended: false });
  });

  it('skips malformed and mismatched blocks without consuming surrounding text', () => {
    const artifact = quoteArtifact();
    const malformed = [
      startMarker(artifact),
      '<!-- copyto:meta not-base64! -->',
      '> text',
      endMarker(artifact.id),
      '',
      serializeQuote(quoteArtifact({ id: '123e4567-e89b-42d3-a456-426614174002' })),
    ].join('\n');

    const parsed = parseDailyNote(malformed);
    expect(parsed.malformedBlocks).toBe(1);
    expect(parsed.quotes).toHaveLength(1);
  });
});
