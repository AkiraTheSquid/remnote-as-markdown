import { readFileSync } from 'node:fs';

export interface ParsedMarkdown {
  frontmatter: Record<string, string | string[] | boolean>;
  body: string;
  /** Outgoing wikilink targets — values inside `[[...]]` (alias `[[a|b]]` keeps `a`). */
  wikilinks: string[];
  /**
   * Frontmatter `references:` parsed back into plain titles (strips the `[[...]]` shell).
   * Empty array if none. Subset of `wikilinks` in most cases.
   */
  references: string[];
}

const WIKILINK_RE = /\[\[([^\[\]\n|]+?)(?:\|[^\]\n]+)?\]\]/g;

/**
 * Parse the bridge's frontmatter dialect. The bridge writes a fixed set of
 * keys with predictable shapes:
 *   key: value           — JSON-quoted scalar (for strings) or bare scalar (booleans, ids)
 *   tags: ["a", "b"]     — JSON array
 *   references:          — block list of `- "[[Title]]"` entries on following lines
 *   slot.<k>: value      — flat key
 *
 * We don't need a full YAML parser — a forgiving line walker is enough.
 */
export function parseMarkdown(filepath: string): ParsedMarkdown {
  const raw = readFileSync(filepath, 'utf8');
  const lines = raw.split('\n');
  const frontmatter: Record<string, string | string[] | boolean> = {};
  const references: string[] = [];
  let bodyStart = 0;

  if (lines[0]?.trim() === '---') {
    let i = 1;
    let inRefs = false;
    for (; i < lines.length; i++) {
      const line = lines[i] ?? '';
      if (line.trim() === '---') {
        bodyStart = i + 1;
        break;
      }
      if (inRefs) {
        const m = line.match(/^\s*-\s+(.*)$/);
        if (m) {
          const refValue = unquoteScalar(m[1]!.trim());
          const inner = stripWikilinkShell(refValue);
          if (inner) references.push(inner);
          continue;
        }
        inRefs = false;
      }
      if (line.trim() === 'references:') {
        inRefs = true;
        continue;
      }
      const kv = line.match(/^([a-zA-Z][\w.-]*)\s*:\s*(.*)$/);
      if (!kv) continue;
      const key = kv[1]!;
      const rawValue = kv[2]!;
      frontmatter[key] = parseScalar(rawValue);
    }
  }
  if (references.length > 0) frontmatter.references = references;

  const body = lines.slice(bodyStart).join('\n');
  const wikilinks = extractWikilinks(body);
  return { frontmatter, body, wikilinks, references };
}

export function extractWikilinks(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(WIKILINK_RE)) {
    const t = (match[1] ?? '').trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

function parseScalar(raw: string): string | string[] | boolean {
  const t = raw.trim();
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (t.startsWith('[') && t.endsWith(']')) {
    try {
      const parsed = JSON.parse(t);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      /* fall through */
    }
  }
  return unquoteScalar(t);
}

function unquoteScalar(t: string): string {
  if (t.startsWith('"') && t.endsWith('"')) {
    try {
      return JSON.parse(t) as string;
    } catch {
      return t.slice(1, -1);
    }
  }
  return t;
}

function stripWikilinkShell(s: string): string {
  const m = s.match(/^\[\[(.*?)\]\]$/);
  if (!m) return s.trim();
  const inner = m[1] ?? '';
  const aliasIdx = inner.indexOf('|');
  return (aliasIdx >= 0 ? inner.slice(0, aliasIdx) : inner).trim();
}
