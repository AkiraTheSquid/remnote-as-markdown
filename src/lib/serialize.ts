import { ReactRNPlugin, RemType } from '@remnote/plugin-sdk';
import type { PluginRem as Rem, RichTextInterface } from '@remnote/plugin-sdk';
import { IncomingRem, RemKind } from './types';

const MAX_TREE_DEPTH = 32;

type RefCache = Map<string, string>;
type RefSink = Map<string, string>;

/**
 * Walk a RemNote rich-text array and produce a markdown-ish string.
 * Reference nodes (`{i:'q', _id}`) become `[[Title]]` wikilinks; titles are
 * resolved via `plugin.rem.findOne` and cached for the duration of the sync.
 * Latex nodes become `$..$` / `$$..$$`. Image/audio/plugin/global nodes are
 * skipped — v0.3 covers the page-Rem text mirror, not embeds.
 *
 * If `refSink` is provided, every resolved reference id+title is recorded so
 * the caller can build a frontmatter `references:` list for the page-Rem.
 */
async function richTextToMarkdown(
  plugin: ReactRNPlugin,
  rt: RichTextInterface | undefined,
  refCache: RefCache,
  refSink?: RefSink
): Promise<string> {
  if (!rt || rt.length === 0) return '';
  const parts: string[] = [];
  for (const el of rt) {
    if (typeof el === 'string') {
      parts.push(el);
      continue;
    }
    if (!el || typeof el !== 'object') continue;
    const tag = (el as { i?: string }).i;
    if (tag === 'm') {
      parts.push(String((el as { text?: unknown }).text ?? ''));
    } else if (tag === 'q') {
      const refId = (el as { _id?: string })._id;
      if (!refId) continue;
      let title = refCache.get(refId);
      if (title === undefined) {
        title = await resolveRefTitle(plugin, refId, el);
        refCache.set(refId, title);
      }
      if (refSink) refSink.set(refId, title);
      parts.push(`[[${title}]]`);
    } else if (tag === 'x') {
      const tx = String((el as { text?: unknown }).text ?? '');
      const block = !!(el as { block?: boolean }).block;
      parts.push(block ? `$$${tx}$$` : `$${tx}$`);
    }
  }
  return parts.join('');
}

async function resolveRefTitle(
  plugin: ReactRNPlugin,
  refId: string,
  el: unknown
): Promise<string> {
  try {
    const r = await plugin.rem.findOne(refId);
    if (r) {
      const t = await plugin.richText.toString(r.text ?? []);
      const trimmed = (t || '').trim();
      if (trimmed) return trimmed;
    }
    const todr = (el as { textOfDeletedRem?: RichTextInterface }).textOfDeletedRem;
    if (todr) {
      const t = await plugin.richText.toString(todr);
      const trimmed = (t || '').trim();
      if (trimmed) return trimmed;
    }
    return '(deleted)';
  } catch {
    return '(unresolved)';
  }
}

export async function isPageRem(rem: Rem): Promise<boolean> {
  if (rem.type === RemType.CONCEPT) return true;
  try {
    if (await rem.isDocument()) return true;
  } catch {
    /* ignore */
  }
  return false;
}

async function classifyKind(rem: Rem): Promise<RemKind> {
  // Document wins over concept for rendering (SPEC default).
  let isDoc = false;
  try {
    isDoc = await rem.isDocument();
  } catch {
    /* ignore */
  }
  if (isDoc) return 'document';
  if (rem.type === RemType.CONCEPT) return 'concept';
  return 'bullet';
}

export async function findNearestPageAncestor(
  plugin: ReactRNPlugin,
  rem: Rem
): Promise<Rem | null> {
  let cursor: Rem | null = rem;
  let depth = 0;
  while (cursor && depth < 64) {
    if (await isPageRem(cursor)) return cursor;
    if (!cursor.parent) return null;
    cursor = (await plugin.rem.findOne(cursor.parent)) ?? null;
    depth += 1;
  }
  return null;
}

/**
 * Page-Rem ancestor titles from root → direct parent (self excluded).
 * Non-page-Rems in the chain are skipped (they render inline in their nearest page-Rem ancestor).
 */
export async function getPageAncestorTitles(plugin: ReactRNPlugin, rem: Rem): Promise<string[]> {
  const titles: string[] = [];
  let cursor: Rem | null = rem.parent ? (await plugin.rem.findOne(rem.parent)) ?? null : null;
  let depth = 0;
  while (cursor && depth < 64) {
    if (await isPageRem(cursor)) {
      let t = '';
      try {
        t = await plugin.richText.toString(cursor.text ?? []);
      } catch {
        t = '';
      }
      titles.unshift(t.trim() || '(untitled)');
    }
    cursor = cursor.parent ? (await plugin.rem.findOne(cursor.parent)) ?? null : null;
    depth += 1;
  }
  return titles;
}

function isoFromMaybeMs(v: number | undefined | null): string | undefined {
  if (typeof v !== 'number' || !isFinite(v) || v <= 0) return undefined;
  return new Date(v).toISOString();
}

/**
 * Plain-text title — strips reference nodes to their text only. Used for
 * folder/file paths where wikilink syntax would corrupt the filesystem name.
 */
async function getPlainTitle(plugin: ReactRNPlugin, rem: Rem): Promise<string> {
  try {
    const t = await plugin.richText.toString(rem.text ?? []);
    return t.trim() || '(untitled)';
  } catch {
    return '(untitled)';
  }
}

/**
 * Wikilink-aware title — `[[Title]]` substitutions for reference nodes.
 * Used for body rendering (titles displayed inside other Rems' .md files).
 */
async function getWikilinkTitle(
  plugin: ReactRNPlugin,
  rem: Rem,
  refCache: RefCache,
  refSink?: RefSink
): Promise<string> {
  const out = await richTextToMarkdown(plugin, rem.text, refCache, refSink);
  return out.trim() || '(untitled)';
}

async function buildChildNode(
  plugin: ReactRNPlugin,
  rem: Rem,
  visited: Set<string>,
  depth: number,
  refCache: RefCache,
  refSink: RefSink
): Promise<IncomingRem | null> {
  if (depth > MAX_TREE_DEPTH) return null;
  if (visited.has(rem._id)) return null;
  visited.add(rem._id);

  const plainTitle = await getPlainTitle(plugin, rem);
  const richTitle = await getWikilinkTitle(plugin, rem, refCache, refSink);
  const kind = await classifyKind(rem);
  const isDoc = kind === 'document';
  const isConcept = rem.type === RemType.CONCEPT;

  const childRems: Rem[] = [];
  if (rem.children && rem.children.length > 0) {
    const fetched = (await plugin.rem.findMany(rem.children)) ?? [];
    for (const c of fetched) if (c) childRems.push(c);
  }
  const children: IncomingRem[] = [];
  for (const c of childRems) {
    // Page-Rem children: their wikilinks belong to *their own* file, not the parent's
    // frontmatter, so swap in a fresh sink for the subtree they own.
    const childIsPage = await isPageRem(c);
    const childSink = childIsPage ? new Map<string, string>() : refSink;
    const node = await buildChildNode(plugin, c, visited, depth + 1, refCache, childSink);
    if (node) children.push(node);
  }

  return {
    id: rem._id,
    title: plainTitle,
    richTitle: richTitle !== plainTitle ? richTitle : undefined,
    kind,
    isConcept,
    isDocument: isDoc,
    parentId: rem.parent ?? null,
    children,
  };
}

export async function buildIncomingRem(plugin: ReactRNPlugin, rem: Rem): Promise<IncomingRem> {
  const refCache: RefCache = new Map();
  const refSink: RefSink = new Map();

  const plainTitle = await getPlainTitle(plugin, rem);
  const richTitle = await getWikilinkTitle(plugin, rem, refCache, refSink);
  const isDoc = await rem.isDocument().catch(() => false);
  const isConcept = rem.type === RemType.CONCEPT;
  const kind: RemKind = isDoc ? 'document' : isConcept ? 'concept' : 'bullet';

  const pathTitles = await getPageAncestorTitles(plugin, rem);

  // Walk the full subtree, harvesting wikilinks as we go.
  const visited = new Set<string>([rem._id]);
  const childRems: Rem[] = [];
  if (rem.children && rem.children.length > 0) {
    const fetched = (await plugin.rem.findMany(rem.children)) ?? [];
    for (const c of fetched) if (c) childRems.push(c);
  }
  const children: IncomingRem[] = [];
  for (const c of childRems) {
    const childIsPage = await isPageRem(c);
    // Each nested page-Rem owns its own .md and frontmatter, so it gets its own sink.
    const sink = childIsPage ? new Map<string, string>() : refSink;
    const node = await buildChildNode(plugin, c, visited, 1, refCache, sink);
    if (node) children.push(node);
  }

  // Belt-and-suspenders: union with `remsBeingReferenced()` (denormalized rem-level refs)
  // so we don't drop references that live in attributes/slots not walked above.
  try {
    const apiRefs = (await rem.remsBeingReferenced()) ?? [];
    for (const r of apiRefs) {
      if (!r || refSink.has(r._id)) continue;
      let t = refCache.get(r._id);
      if (t === undefined) {
        try {
          t = ((await plugin.richText.toString(r.text ?? [])) || '').trim() || '(untitled)';
        } catch {
          t = '(untitled)';
        }
        refCache.set(r._id, t);
      }
      refSink.set(r._id, t);
    }
  } catch {
    /* ignore */
  }

  const references = Array.from(refSink.entries()).map(([id, t]) => ({ id, title: t }));

  return {
    id: rem._id,
    title: plainTitle,
    richTitle: richTitle !== plainTitle ? richTitle : undefined,
    kind,
    isConcept,
    isDocument: isDoc,
    createdAt: isoFromMaybeMs(rem.createdAt),
    updatedAt: isoFromMaybeMs((rem as unknown as { u?: number }).u ?? rem.createdAt),
    parentId: rem.parent ?? null,
    pathTitles,
    references,
    children,
  };
}
