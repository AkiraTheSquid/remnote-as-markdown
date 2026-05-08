import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

/**
 * The CLI mirrors the bridge's mirror-root concept: every read happens against
 * `<mirrorRoot>/.mirror/index.json` and the filepaths it lists.
 *
 * Resolution order:
 *   1. RNASMD_MIRROR_ROOT env var (absolute path)
 *   2. ~/Notes              (current bridge override on this machine)
 *   3. ~/Notes/mirror       (bridge compile-time default)
 *
 * First candidate that has a `.mirror/index.json` wins. If none do, fall back
 * to the env or the first default so error messages are coherent.
 */
const DEFAULT_CANDIDATES = [
  join(homedir(), 'Notes'),
  join(homedir(), 'Notes', 'mirror'),
];

export interface IndexEntry {
  filepath: string;
  title: string;
  isConcept: boolean;
  isDocument: boolean;
  lastSyncedAt: string;
  contentHash: string;
}

export interface MirrorIndex {
  version: number;
  schemaVersion: string;
  rems: Record<string, IndexEntry>;
}

export function resolveMirrorRoot(): string {
  const env = process.env.RNASMD_MIRROR_ROOT;
  const candidates: string[] = [];
  if (env && isAbsolute(env)) candidates.push(env);
  candidates.push(...DEFAULT_CANDIDATES);
  for (const c of candidates) {
    if (existsSync(join(c, '.mirror', 'index.json'))) return c;
  }
  return candidates[0] ?? DEFAULT_CANDIDATES[0];
}

export function loadIndex(mirrorRoot: string): MirrorIndex {
  const path = join(mirrorRoot, '.mirror', 'index.json');
  if (!existsSync(path)) {
    throw new Error(
      `No mirror index at ${path}. Set RNASMD_MIRROR_ROOT to the bridge's mirror root, or run a sync from the RemNote plugin first.`
    );
  }
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as MirrorIndex;
  if (!parsed.rems) parsed.rems = {};
  return parsed;
}

export function listEntries(idx: MirrorIndex): IndexEntry[] {
  return Object.values(idx.rems);
}
