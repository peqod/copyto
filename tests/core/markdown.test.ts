import { describe, expect, it } from 'vitest';
import {
  appendQuoteToDailyNote,
  endMarker,
  parseDailyNote,
  replaceCommentaryInDailyNote,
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

  it('round-trips added, edited, removed, multiline, and Unicode commentary', () => {
    const artifact = quoteArtifact({ commentary: 'Pierwsza myśl\n\n“Druga”' });
    const serialized = serializeQuote(artifact);

    expect(serialized).toContain('**Commentary**\n\nPierwsza myśl\n\n“Druga”');
    expect(metadataFrom(serialized).commentary).toBe('Pierwsza myśl\n\n“Druga”');
    expect(parseDailyNote(serialized).quotes[0]?.commentary).toBe('Pierwsza myśl\n\n“Druga”');

    const edited = replaceCommentaryInDailyNote(serialized, artifact.id, 'Edited 🚲\nsecond');
    expect(edited.status).toBe('updated');
    expect(parseDailyNote(edited.content).quotes[0]?.commentary).toBe('Edited 🚲\nsecond');
    expect(metadataFrom(edited.content).commentary).toBe('Edited 🚲\nsecond');

    const removed = replaceCommentaryInDailyNote(edited.content, artifact.id, null);
    expect(removed.status).toBe('updated');
    expect(removed.content).not.toContain('**Commentary**');
    expect(parseDailyNote(removed.content).quotes[0]?.commentary).toBeNull();
    expect(metadataFrom(removed.content).commentary).toBeNull();
  });

  it('keeps legacy commentary-null v1 blocks readable', () => {
    const artifact = quoteArtifact();
    expect(parseDailyNote(serializeQuote(artifact))).toEqual({
      quotes: [artifact],
      malformedBlocks: 0,
    });
  });

  it('updates only the matching block while preserving surrounding Markdown and CRLF', () => {
    const artifact = quoteArtifact();
    const other = quoteArtifact({ id: '123e4567-e89b-42d3-a456-426614174002' });
    const original = [
      '# Existing',
      '',
      'Before stays byte-for-byte.',
      '',
      serializeQuote(artifact, '\r\n'),
      '',
      'Between stays too.',
      '',
      serializeQuote(other, '\r\n'),
      '',
      'After.',
      '',
    ].join('\r\n');

    const replacement = replaceCommentaryInDailyNote(original, artifact.id, 'Line one\nŻółw');
    expect(replacement.status).toBe('updated');
    expect(replacement.content.replace(/\r\n/gu, '').includes('\n')).toBe(false);
    expect(replacement.content).toContain('Before stays byte-for-byte.');
    expect(replacement.content).toContain('Between stays too.');
    expect(replacement.content).toContain(serializeQuote(other, '\r\n'));
    expect(parseDailyNote(replacement.content).quotes[0]?.commentary).toBe('Line one\nŻółw');

    expect(
      replaceCommentaryInDailyNote(replacement.content, artifact.id, 'Line one\nŻółw'),
    ).toEqual({ status: 'unchanged', content: replacement.content });
  });

  it('does not alter missing or malformed commentary targets', () => {
    const artifact = quoteArtifact();
    const existing = serializeQuote(artifact);
    expect(
      replaceCommentaryInDailyNote(existing, '123e4567-e89b-42d3-a456-426614174099', 'No target'),
    ).toEqual({ status: 'missing', content: existing });

    const malformed = existing.replace('<!-- copyto:meta ', '<!-- broken:meta ');
    expect(replaceCommentaryInDailyNote(malformed, artifact.id, 'Do not write')).toEqual({
      status: 'malformed',
      content: malformed,
    });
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

function metadataFrom(content: string): Record<string, unknown> {
  const encoded = content.match(/^<!-- copyto:meta ([A-Za-z0-9+/=]+) -->$/mu)?.[1];
  if (!encoded) throw new Error('Missing metadata fixture');
  return JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as Record<string, unknown>;
}
