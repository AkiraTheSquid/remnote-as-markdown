import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { SCHEMA_VERSION } from '../config.js';
import type { MirrorIndex, IndexEntry } from '../types.js';

function controlDir(mirrorRoot: string): string {
  return join(mirrorRoot, '.mirror');
}
function indexPath(mirrorRoot: string): string {
  return join(controlDir(mirrorRoot), 'index.json');
}

const cache = new Map<string, MirrorIndex>();

function emptyIndex(): MirrorIndex {
  return { version: 1, schemaVersion: SCHEMA_VERSION, rems: {} };
}

export function loadIndex(mirrorRoot: string): MirrorIndex {
  const cached = cache.get(mirrorRoot);
  if (cached) return cached;
  const path = indexPath(mirrorRoot);
  if (!existsSync(path)) {
    const fresh = emptyIndex();
    cache.set(mirrorRoot, fresh);
    return fresh;
  }
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as MirrorIndex;
    if (!parsed.rems) parsed.rems = {};
    cache.set(mirrorRoot, parsed);
    return parsed;
  } catch (err) {
    console.warn(`[index] failed to parse ${path}, starting fresh`, err);
    const fresh = emptyIndex();
    cache.set(mirrorRoot, fresh);
    return fresh;
  }
}

export function persistIndex(mirrorRoot: string): void {
  const idx = cache.get(mirrorRoot);
  if (!idx) return;
  mkdirSync(controlDir(mirrorRoot), { recursive: true });
  const path = indexPath(mirrorRoot);
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify(idx, null, 2), 'utf8');
  renameSync(tmp, path);
}

export function upsertEntry(mirrorRoot: string, remId: string, entry: IndexEntry): void {
  const idx = loadIndex(mirrorRoot);
  idx.rems[remId] = entry;
}

export function getEntry(mirrorRoot: string, remId: string): IndexEntry | undefined {
  return loadIndex(mirrorRoot).rems[remId];
}

export function fileCount(mirrorRoot: string): number {
  return Object.keys(loadIndex(mirrorRoot).rems).length;
}
