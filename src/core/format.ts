/**
 * Vault format version, written to every artifact's frontmatter.
 *
 * Bumped only when the on-disk shape changes in a way a reader must know about.
 * Vaults live on disks we do not control, so old versions must stay readable
 * forever — this number tells a parser what it is looking at, it does not
 * license a breaking change.
 */
export const FORMAT_VERSION = 1;

/** Marker prefix for the HTML comments that delimit artifacts in a daily note. */
export const MARKER_PREFIX = 'copyto';
