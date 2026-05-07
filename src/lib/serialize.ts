import { ReactRNPlugin, RemType } from '@remnote/plugin-sdk';
import type { PluginRem as Rem } from '@remnote/plugin-sdk';
import { IncomingRem } from './types';

export async function isPageRem(rem: Rem): Promise<boolean> {
  if (rem.type === RemType.CONCEPT) return true;
  try {
    if (await rem.isDocument()) return true;
  } catch {
    /* ignore */
  }
  return false;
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

export async function buildIncomingRem(plugin: ReactRNPlugin, rem: Rem): Promise<IncomingRem> {
  const titleRichText = rem.text ?? [];
  let title = '';
  try {
    title = await plugin.richText.toString(titleRichText);
  } catch {
    title = String(titleRichText);
  }
  const isDoc = await rem.isDocument().catch(() => false);
  const isConcept = rem.type === RemType.CONCEPT;
  let referenceIds: string[] = [];
  try {
    const refs = (await rem.remsBeingReferenced()) ?? [];
    referenceIds = refs.map((r) => r._id);
  } catch {
    /* ignore */
  }
  const pathTitles = await getPageAncestorTitles(plugin, rem);
  return {
    id: rem._id,
    title: title.trim() || '(untitled)',
    isConcept,
    isDocument: isDoc,
    createdAt: isoFromMaybeMs(rem.createdAt),
    updatedAt: isoFromMaybeMs((rem as unknown as { u?: number }).u ?? rem.createdAt),
    parentId: rem.parent ?? null,
    pathTitles,
    references: referenceIds,
  };
}
