import { resolveMirrorRoot, loadIndex } from '../lib/mirror.js';
import { resolveTarget } from '../lib/resolve.js';
import { outgoingLinks, resolveOutgoing } from '../lib/links.js';

export function runRefs(target: string, opts: { json?: boolean }): void {
  if (!target) {
    console.error('iz refs <path|title>');
    process.exit(2);
  }
  const root = resolveMirrorRoot();
  const idx = loadIndex(root);
  const resolved = resolveTarget(target, idx);
  const links = outgoingLinks(resolved.filepath);
  const enriched = resolveOutgoing(links, idx);

  if (opts.json) {
    console.log(JSON.stringify({ from: resolved.title, filepath: resolved.filepath, refs: enriched }, null, 2));
    return;
  }
  if (enriched.length === 0) {
    console.error(`(no outgoing wikilinks from ${resolved.title})`);
    return;
  }
  console.log(`outgoing from "${resolved.title}":`);
  for (const r of enriched) {
    if (r.entry) console.log(`  → [[${r.title}]]  (${r.entry.filepath})`);
    else console.log(`  → [[${r.title}]]  (unresolved — no file in mirror)`);
  }
}
