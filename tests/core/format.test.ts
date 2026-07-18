import { describe, expect, it } from 'vitest';
import { FORMAT_VERSION, MARKER_PREFIX } from '../../src/core/format';

describe('vault format', () => {
  it('pins the format version', () => {
    // Guards against an accidental bump. Changing this number is a deliberate
    // act with on-disk consequences for vaults we cannot migrate.
    expect(FORMAT_VERSION).toBe(1);
  });

  it('uses a marker prefix safe inside an HTML comment', () => {
    expect(MARKER_PREFIX).not.toMatch(/[<>&-]/);
  });
});
