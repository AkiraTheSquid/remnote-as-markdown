import { ReactRNPlugin, RemType } from '@remnote/plugin-sdk';
import type { PluginRem as Rem } from '@remnote/plugin-sdk';
import { IncomingRem, RemKind } from './types';

const MAX_TREE_DEPTH = 32;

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

async function getTitle(plugin: ReactRNPlugin, rem: Rem): Promise<string> {
  try {
    const t = await plugin.richText.toString(rem.text ?? []);
    return t.trim() || '(untitled)';
  } catch {
    return '(untitled)';
  }
}

async function buildChildNode(
  plugin: ReactRNPlugin,
  rem: Rem,
  visited: Set<string>,
  depth: number
): Promise<IncomingRem | null> {
  if (depth > MAX_TREE_DEPTH) return null;
  if (visited.has(rem._id)) return null;
  visited.add(rem._id);

  const title = await getTitle(plugin, rem);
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
    const node = await buildChildNode(plugin, c, visited, depth + 1);
    if (node) children.push(node);
  }

  return {
    id: rem._id,
    title,
    kind,
    isConcept,
    isDocument: isDoc,
    parentId: rem.parent ?? null,
    children,
  };
}

export async function buildIncomingRem(plugin: ReactRNPlugin, rem: Rem): Promise<IncomingRem> {
  const title = await getTitle(plugin, rem);
  const isDoc = await rem.isDocument().catch(() => false);
  const isConcept = rem.type === RemType.CONCEPT;
  const kind: RemKind = isDoc ? 'document' : isConcept ? 'concept' : 'bullet';

  let referenceIds: string[] = [];
  try {
    const refs = (await rem.remsBeingReferenced()) ?? [];
    referenceIds = refs.map((r) => r._id);
  } catch {
    /* ignore */
  }

  const pathTitles = await getPageAncestorTitles(plugin, rem);

  // Walk the full subtree so the bridge can render either expansion mode.
  const visited = new Set<string>([rem._id]);
  const childRems: Rem[] = [];
  if (rem.children && rem.children.length > 0) {
    const fetched = (await plugin.rem.findMany(rem.children)) ?? [];
    for (const c of fetched) if (c) childRems.push(c);
  }
  const children: IncomingRem[] = [];
  for (const c of childRems) {
    const node = await buildChildNode(plugin, c, visited, 1);
    if (node) children.push(node);
  }

  return {
    id: rem._id,
    title,
    kind,
    isConcept,
    isDocument: isDoc,
    createdAt: isoFromMaybeMs(rem.createdAt),
    updatedAt: isoFromMaybeMs((rem as unknown as { u?: number }).u ?? rem.createdAt),
    parentId: rem.parent ?? null,
    pathTitles,
    references: referenceIds,
    children,
  };
}
