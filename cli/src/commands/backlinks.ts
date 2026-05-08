import { resolveMirrorRoot, loadIndex } from '../lib/mirror.js';
import { resolveTarget } from '../lib/resolve.js';
import { backlinks } from '../lib/links.js';

export function runBacklinks(target: string, opts: { json?: boolean }): void {
  if (!target) {
    console.error('iz backlinks <path|title>');
    process.exit(2);
  }
  const root = resolveMirrorRoot();
  const idx = loadIndex(root);
  const resolved = resolveTarget(target, idx);
  const hits = backlinks(resolved.title, idx);

  if (opts.json) {
    console.log(JSON.stringify({ to: resolved.title, filepath: resolved.filepath, backlinks: hits }, null, 2));
    return;
  }
  if (hits.length === 0) {
    console.error(`(no backlinks to "${resolved.title}")`);
    return;
  }
  console.log(`backlinks → "${resolved.title}":`);
  for (const h of hits) console.log(`  ← [[${h.title}]]  (${h.filepath})`);
}
