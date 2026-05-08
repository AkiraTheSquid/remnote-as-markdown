import { resolveMirrorRoot, loadIndex } from '../lib/mirror.js';
import { resolveTarget } from '../lib/resolve.js';
import { outgoingLinks, resolveOutgoing, backlinks } from '../lib/links.js';

export function runGraph(target: string, opts: { json?: boolean }): void {
  if (!target) {
    console.error('iz graph <path|title>');
    process.exit(2);
  }
  const root = resolveMirrorRoot();
  const idx = loadIndex(root);
  const resolved = resolveTarget(target, idx);
  const out = resolveOutgoing(outgoingLinks(resolved.filepath), idx);
  const incoming = backlinks(resolved.title, idx);

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          node: resolved.title,
          filepath: resolved.filepath,
          outgoing: out,
          incoming,
        },
        null,
        2
      )
    );
    return;
  }

  console.log(`# ${resolved.title}`);
  console.log(`  ${resolved.filepath}`);
  console.log('');
  console.log(`outgoing (${out.length}):`);
  if (out.length === 0) console.log('  (none)');
  for (const r of out) {
    const tag = r.entry ? '' : '  [unresolved]';
    console.log(`  → [[${r.title}]]${tag}`);
  }
  console.log('');
  console.log(`incoming (${incoming.length}):`);
  if (incoming.length === 0) console.log('  (none)');
  for (const h of incoming) console.log(`  ← [[${h.title}]]`);
}
