import { join } from 'node:path';

const ILLEGAL_FS_CHARS = /[\/\\:*?"<>|]/g;

export function sanitizeTitle(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'Untitled';
  return trimmed.replace(ILLEGAL_FS_CHARS, '-').slice(0, 200);
}

/**
 * Hierarchical resolver: each page-Rem becomes `<mirrorRoot>/<ancestor1>/.../<title>/<title>.md`.
 * Folder structure mirrors RemNote's page-Rem ancestor chain (non-page-Rems are skipped because
 * they render inline in the parent's `.md`).
 *
 * Sibling-title collisions are handled by suffixing ` --<id6>` to BOTH the folder and filename,
 * keyed on `<parent-path>/<sanitized-title>` so collisions only happen between true siblings.
 */
export function resolveHierarchicalPath(
  remId: string,
  rawTitle: string,
  pathTitles: string[] | undefined,
  mirrorRoot: string,
  knownDirCounts: Map<string, number>
): string {
  const safeTitle = sanitizeTitle(rawTitle);
  const ancestorParts = (pathTitles ?? []).map(sanitizeTitle);
  const parentDir = join(mirrorRoot, ...ancestorParts);
  const collisionKey = join(parentDir, safeTitle);
  const count = knownDirCounts.get(collisionKey) ?? 0;
  knownDirCounts.set(collisionKey, count + 1);
  const suffix = count === 0 ? '' : ` --${remId.slice(-6)}`;
  const dir = join(parentDir, `${safeTitle}${suffix}`);
  return join(dir, `${safeTitle}${suffix}.md`);
}
