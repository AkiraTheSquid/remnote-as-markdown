import { resolveMirrorRoot, loadIndex, listEntries } from '../lib/mirror.js';

export function runFind(query: string, opts: { json?: boolean; limit?: number }): void {
  if (!query) {
    console.error('iz find <query>');
    process.exit(2);
  }
  const root = resolveMirrorRoot();
  const idx = loadIndex(root);
  const lower = query.toLowerCase();
  const matches = listEntries(idx)
    .filter((e) => e.title.toLowerCase().includes(lower))
    .sort((a, b) => {
      const ax = a.title.toLowerCase().indexOf(lower);
      const bx = b.title.toLowerCase().indexOf(lower);
      if (ax !== bx) return ax - bx;
      return a.title.length - b.title.length;
    })
    .slice(0, opts.limit ?? 50);

  if (opts.json) {
    console.log(JSON.stringify(matches, null, 2));
    return;
  }
  if (matches.length === 0) {
    console.error(`no titles match "${query}"`);
    process.exit(1);
  }
  for (const m of matches) {
    const tag = m.isDocument ? 'doc ' : m.isConcept ? 'con ' : '    ';
    console.log(`${tag}  ${m.title}\n      ${m.filepath}`);
  }
}
