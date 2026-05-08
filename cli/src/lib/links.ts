import { existsSync } from 'node:fs';
import type { IndexEntry, MirrorIndex } from './mirror.js';
import { parseMarkdown } from './markdown.js';

export interface LinkResult {
  /** Display title resolved via the index, if any. */
  title: string;
  /** Path to the file that contains the link. */
  filepath: string;
}

/** Forward links from a file: union of frontmatter `references:` and inline body `[[...]]`. */
export function outgoingLinks(filepath: string): string[] {
  const parsed = parseMarkdown(filepath);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of [...parsed.references, ...parsed.wikilinks]) {
    if (!seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

/**
 * Files in the index that wikilink to the target title (case-sensitive — Obsidian
 * is case-insensitive in resolution but the bridge writes titles verbatim).
 *
 * Scans ONLY the canonical (non-expanded) `.md` files in the index, so each
 * page-Rem is counted once even though both `<title>.md` and `<title>-expanded.md`
 * may contain the link.
 */
export function backlinks(targetTitle: string, idx: MirrorIndex): LinkResult[] {
  const target = targetTitle.trim();
  if (!target) return [];
  const targetLc = target.toLowerCase();
  const hits: LinkResult[] = [];
  for (const entry of Object.values(idx.rems)) {
    if (!existsSync(entry.filepath)) continue;
    if (entry.title.toLowerCase() === targetLc) continue; // skip self-references
    const links = outgoingLinks(entry.filepath);
    if (links.some((l) => l.toLowerCase() === targetLc)) {
      hits.push({ title: entry.title, filepath: entry.filepath });
    }
  }
  hits.sort((a, b) => a.title.localeCompare(b.title));
  return hits;
}

/** Resolve outgoing wikilink targets to index entries when possible. */
export function resolveOutgoing(links: string[], idx: MirrorIndex): Array<{ title: string; entry?: IndexEntry }> {
  const byTitle = new Map<string, IndexEntry>();
  for (const e of Object.values(idx.rems)) byTitle.set(e.title.toLowerCase(), e);
  return links.map((t) => ({ title: t, entry: byTitle.get(t.toLowerCase()) }));
}
