import { dirname, relative, sep } from 'node:path';
import { resolveMirrorRoot, loadIndex, listEntries } from '../lib/mirror.js';
import type { IndexEntry } from '../lib/mirror.js';
import { resolveTarget } from '../lib/resolve.js';

export function runTree(target: string | undefined, opts: { json?: boolean; depth?: number }): void {
  const root = resolveMirrorRoot();
  const idx = loadIndex(root);
  const all = listEntries(idx);

  let baseDir: string;
  let baseLabel: string;
  if (target && target.trim()) {
    const resolved = resolveTarget(target.trim(), idx);
    baseDir = dirname(resolved.filepath);
    baseLabel = resolved.title;
  } else {
    baseDir = root;
    baseLabel = root;
  }

  const maxDepth = opts.depth ?? Infinity;
  const descendants = all.filter((e) => {
    if (e.filepath === toFilepathOf(baseDir, all)) return false;
    const rel = relative(baseDir, e.filepath);
    if (rel.startsWith('..') || rel === '') return false;
    const depth = rel.split(sep).length - 1; // -1 because final segment is the .md
    return depth <= maxDepth;
  });

  if (opts.json) {
    console.log(
      JSON.stringify(
        { base: baseLabel, baseDir, descendants: descendants.map((d) => ({ title: d.title, filepath: d.filepath, kind: kindOf(d) })) },
        null,
        2
      )
    );
    return;
  }

  console.log(`${baseLabel}  (${baseDir})`);
  if (descendants.length === 0) {
    console.log('  (no descendants)');
    return;
  }
  // Sort by relative path so siblings group together.
  descendants.sort((a, b) => relative(baseDir, a.filepath).localeCompare(relative(baseDir, b.filepath)));
  for (const d of descendants) {
    const rel = relative(baseDir, d.filepath);
    const depth = rel.split(sep).length - 1;
    const indent = '  '.repeat(depth);
    const marker = d.isDocument ? '📄' : d.isConcept ? '◆' : '·';
    console.log(`${indent}${marker} ${d.title}`);
  }
}

function kindOf(e: IndexEntry): 'document' | 'concept' | 'bullet' {
  if (e.isDocument) return 'document';
  if (e.isConcept) return 'concept';
  return 'bullet';
}

/** The file at `<dir>/<basename(dir)>.md` is the canonical page-Rem file for this folder. */
function toFilepathOf(dir: string, all: IndexEntry[]): string | undefined {
  return all.find((e) => dirname(e.filepath) === dir)?.filepath;
}
