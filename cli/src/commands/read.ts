import { readFileSync, existsSync } from 'node:fs';
import { resolveMirrorRoot, loadIndex } from '../lib/mirror.js';
import { resolveTarget } from '../lib/resolve.js';
import { parseMarkdown } from '../lib/markdown.js';

export interface ReadOpts {
  expanded?: boolean;
  body?: boolean;
  frontmatter?: boolean;
  json?: boolean;
}

export function runRead(target: string, opts: ReadOpts): void {
  if (!target) {
    console.error('iz read <path|title>');
    process.exit(2);
  }
  const root = resolveMirrorRoot();
  const idx = loadIndex(root);
  const resolved = resolveTarget(target, idx);
  let filepath = resolved.filepath;
  if (opts.expanded) {
    const candidate = filepath.replace(/\.md$/, '-expanded.md');
    if (existsSync(candidate)) filepath = candidate;
    else console.error(`(no expanded version at ${candidate}; falling back to ${filepath})`);
  }

  if (opts.json) {
    const parsed = parseMarkdown(filepath);
    console.log(JSON.stringify({ filepath, ...parsed }, null, 2));
    return;
  }
  if (opts.frontmatter) {
    const parsed = parseMarkdown(filepath);
    console.log(JSON.stringify(parsed.frontmatter, null, 2));
    return;
  }
  if (opts.body) {
    const parsed = parseMarkdown(filepath);
    process.stdout.write(parsed.body);
    return;
  }
  process.stdout.write(readFileSync(filepath, 'utf8'));
}
