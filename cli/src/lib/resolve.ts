import { existsSync, statSync } from 'node:fs';
import { isAbsolute, resolve as pathResolve } from 'node:path';
import type { IndexEntry, MirrorIndex } from './mirror.js';

export interface ResolvedTarget {
  filepath: string;
  /** Index entry if the file is tracked. Plain `.md` files outside the index resolve without one. */
  entry?: IndexEntry;
  /** Title used to look this up — what callers should display in `[[refs]]`. */
  title: string;
}

/**
 * Resolve a CLI argument into a file on disk. Acceptable inputs:
 *   - absolute path to an .md file
 *   - relative path (relative to cwd)
 *   - bare title — case-insensitive substring match against the index
 *   - rem id (also matches the index)
 *
 * Path inputs get a `.md` suffix appended if missing. Title lookups prefer
 * exact (case-insensitive) match, falling back to first substring hit.
 */
export function resolveTarget(arg: string, idx: MirrorIndex): ResolvedTarget {
  const trimmed = arg.trim();
  if (!trimmed) throw new Error('empty target');

  const looksLikePath = trimmed.includes('/') || trimmed.endsWith('.md');
  if (looksLikePath) {
    const abs = isAbsolute(trimmed) ? trimmed : pathResolve(process.cwd(), trimmed);
    const withMd = abs.endsWith('.md') ? abs : abs + '.md';
    if (!existsSync(withMd) || !statSync(withMd).isFile()) {
      throw new Error(`file not found: ${withMd}`);
    }
    const entry = Object.values(idx.rems).find((e) => e.filepath === withMd);
    return {
      filepath: withMd,
      entry,
      title: entry?.title ?? withMd.split('/').pop()!.replace(/\.md$/, ''),
    };
  }

  // Treat as title or rem id
  const direct = idx.rems[trimmed];
  if (direct) return { filepath: direct.filepath, entry: direct, title: direct.title };

  const lower = trimmed.toLowerCase();
  const entries = Object.values(idx.rems);
  const exact = entries.find((e) => e.title.toLowerCase() === lower);
  if (exact) return { filepath: exact.filepath, entry: exact, title: exact.title };
  const substr = entries.filter((e) => e.title.toLowerCase().includes(lower));
  if (substr.length === 0) throw new Error(`no mirror entry matches: ${trimmed}`);
  if (substr.length > 1) {
    const titles = substr.slice(0, 5).map((e) => `  - ${e.title}`).join('\n');
    const more = substr.length > 5 ? `\n  …and ${substr.length - 5} more` : '';
    throw new Error(`ambiguous title: ${trimmed}\nMatches:\n${titles}${more}`);
  }
  return { filepath: substr[0]!.filepath, entry: substr[0], title: substr[0]!.title };
}
