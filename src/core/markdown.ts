import { MARKER_PREFIX } from './format';
import { normalizeCommentary } from './artifact';
import type { QuoteArtifact } from './artifact';

export interface ParsedDailyNote {
  quotes: QuoteArtifact[];
  malformedBlocks: number;
}

export type CommentaryReplacement =
  | { status: 'updated'; content: string }
  | { status: 'unchanged'; content: string }
  | { status: 'missing'; content: string }
  | { status: 'malformed'; content: string };

export function startMarker(artifact: QuoteArtifact): string {
  return `<!-- ${MARKER_PREFIX}:start v=${artifact.formatVersion} id=${artifact.id} type=quote collection=${artifact.collectionId} -->`;
}

export function endMarker(id: string): string {
  return `<!-- ${MARKER_PREFIX}:end id=${id} -->`;
}

export function serializeQuote(artifact: QuoteArtifact, newline = '\n'): string {
  const metadata = { ...artifact };
  delete (metadata as Partial<QuoteArtifact>).text;
  const quote = artifact.text
    .split('\n')
    .map((line) => (line.length === 0 ? '>' : `> ${line}`))
    .join(newline);
  const sourceTitle = escapeLinkLabel(artifact.sourceTitle);
  const sourceUrl = escapeLinkDestination(artifact.sourceUrl);

  const lines = [
    startMarker(artifact),
    `<!-- ${MARKER_PREFIX}:meta ${encodeMetadata(metadata)} -->`,
    quote,
    '',
    `Source: [${sourceTitle}](<${sourceUrl}>)`,
    `Captured: ${artifact.capturedAt}`,
  ];
  if (artifact.commentary !== null) {
    lines.push(
      '',
      '**Commentary**',
      '',
      ...artifact.commentary.replace(/\r\n?/gu, '\n').split('\n'),
    );
  }
  lines.push(endMarker(artifact.id));
  return lines.join(newline);
}

export function appendQuoteToDailyNote(
  existing: string,
  artifact: QuoteArtifact,
  dateLabel: string,
): { content: string; appended: boolean } {
  if (existing.includes(startMarker(artifact))) return { content: existing, appended: false };

  const newline = existing.includes('\r\n') ? '\r\n' : '\n';
  const block = serializeQuote(artifact, newline);
  if (existing.length === 0) {
    return { content: `# ${dateLabel}${newline}${newline}${block}${newline}`, appended: true };
  }

  const trimmed = existing.replace(/[\r\n]+$/u, '');
  return { content: `${trimmed}${newline}${newline}${block}${newline}`, appended: true };
}

export function parseDailyNote(content: string): ParsedDailyNote {
  const lines = content.split(/\r?\n/u);
  const quotes: QuoteArtifact[] = [];
  let malformedBlocks = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const start = parseStartMarker(lines[index] ?? '');
    if (!start) continue;

    const endIndex = lines.findIndex(
      (line, candidate) => candidate > index && line === endMarker(start.id),
    );
    if (endIndex < 0) {
      malformedBlocks += 1;
      continue;
    }

    try {
      const metadataLine = lines[index + 1] ?? '';
      const metadataMatch = metadataLine.match(/^<!-- copyto:meta ([A-Za-z0-9+/=]+) -->$/u);
      if (!metadataMatch?.[1]) throw new Error('Missing metadata');
      const metadata = decodeMetadata(metadataMatch[1]);
      if (!isQuoteMetadata(metadata) || metadata.id !== start.id)
        throw new Error('Invalid metadata');

      const quoteLines: string[] = [];
      for (let bodyIndex = index + 2; bodyIndex < endIndex; bodyIndex += 1) {
        const line = lines[bodyIndex] ?? '';
        if (line === '>') quoteLines.push('');
        else if (line.startsWith('> ')) quoteLines.push(line.slice(2));
        else break;
      }
      if (quoteLines.length === 0) throw new Error('Missing quote');
      const commentaryHeading = lines.findIndex(
        (line, candidate) =>
          candidate >= index + 2 && candidate < endIndex && line === '**Commentary**',
      );
      let commentary: string | null = null;
      if (commentaryHeading >= 0) {
        const commentaryStart =
          lines[commentaryHeading + 1] === '' ? commentaryHeading + 2 : commentaryHeading + 1;
        commentary = normalizeCommentary(lines.slice(commentaryStart, endIndex).join('\n'));
      }
      quotes.push({ ...metadata, commentary, text: quoteLines.join('\n') });
    } catch {
      malformedBlocks += 1;
    }

    index = endIndex;
  }

  return { quotes, malformedBlocks };
}

export function replaceCommentaryInDailyNote(
  content: string,
  artifactId: string,
  commentary: string | null,
): CommentaryReplacement {
  const lines = linesWithOffsets(content);
  const matchingStarts = lines.filter((line) => parseStartMarker(line.value)?.id === artifactId);
  if (matchingStarts.length === 0) return { status: 'missing', content };
  if (matchingStarts.length !== 1) return { status: 'malformed', content };

  const start = matchingStarts[0];
  if (!start) return { status: 'missing', content };
  const startIndex = lines.indexOf(start);
  const nextStartIndex = lines.findIndex(
    (line, index) => index > startIndex && parseStartMarker(line.value) !== null,
  );
  const endIndex = lines.findIndex(
    (line, index) =>
      index > startIndex &&
      (nextStartIndex < 0 || index < nextStartIndex) &&
      line.value === endMarker(artifactId),
  );
  if (endIndex < 0) return { status: 'malformed', content };

  const end = lines[endIndex];
  if (!end) return { status: 'malformed', content };
  const existingBlock = content.slice(start.start, end.contentEnd);
  const parsed = parseDailyNote(existingBlock);
  const artifact = parsed.quotes[0];
  if (parsed.malformedBlocks !== 0 || parsed.quotes.length !== 1 || artifact?.id !== artifactId) {
    return { status: 'malformed', content };
  }

  const normalized = commentary === null ? null : normalizeCommentary(commentary);
  if (artifact.commentary === normalized) return { status: 'unchanged', content };
  const newline = existingBlock.includes('\r\n') ? '\r\n' : '\n';
  const replacement = serializeQuote({ ...artifact, commentary: normalized }, newline);
  return {
    status: 'updated',
    content: content.slice(0, start.start) + replacement + content.slice(end.contentEnd),
  };
}

function parseStartMarker(line: string): { id: string } | null {
  const match = line.match(
    /^<!-- copyto:start v=1 id=([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}) type=quote collection=inbox -->$/iu,
  );
  return match?.[1] ? { id: match[1] } : null;
}

function encodeMetadata(value: object): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decodeMetadata(value: string): unknown {
  const binary = atob(value);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

function isQuoteMetadata(value: unknown): value is Omit<QuoteArtifact, 'text'> {
  if (typeof value !== 'object' || value === null) return false;
  const artifact = value as Partial<QuoteArtifact>;
  return (
    typeof artifact.id === 'string' &&
    artifact.formatVersion === 1 &&
    artifact.type === 'quote' &&
    artifact.collectionId === 'inbox' &&
    typeof artifact.authorId === 'string' &&
    typeof artifact.capturedAt === 'string' &&
    typeof artifact.sourceUrl === 'string' &&
    typeof artifact.sourceTitle === 'string' &&
    typeof artifact.sourceCanonical === 'string' &&
    artifact.visibility === 'private' &&
    typeof artifact.contentHash === 'string' &&
    artifact.license === null &&
    artifact.publish === null &&
    (artifact.commentary === null || typeof artifact.commentary === 'string') &&
    artifact.inReplyTo === null &&
    artifact.replyDepth === 0
  );
}

interface LineWithOffsets {
  value: string;
  start: number;
  contentEnd: number;
}

function linesWithOffsets(content: string): LineWithOffsets[] {
  const lines: LineWithOffsets[] = [];
  let start = 0;
  while (start < content.length) {
    const newline = content.indexOf('\n', start);
    const lineEnd = newline < 0 ? content.length : newline;
    const contentEnd = lineEnd > start && content[lineEnd - 1] === '\r' ? lineEnd - 1 : lineEnd;
    lines.push({ value: content.slice(start, contentEnd), start, contentEnd });
    if (newline < 0) return lines;
    start = newline + 1;
  }
  if (content.length === 0 || content.endsWith('\n')) {
    lines.push({ value: '', start: content.length, contentEnd: content.length });
  }
  return lines;
}

function escapeLinkLabel(value: string): string {
  return value.replace(/[\\\[\]]/gu, '\\$&').replace(/\r?\n/gu, ' ');
}

function escapeLinkDestination(value: string): string {
  return value.replace(/</gu, '%3C').replace(/>/gu, '%3E').replace(/ /gu, '%20');
}
