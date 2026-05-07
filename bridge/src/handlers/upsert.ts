import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname } from 'node:path';
import { readJsonBody, sendJson, sendError } from '../http_utils.js';
import { serializeRemToMarkdown } from '../serializer/markdown.js';
import { resolveHierarchicalPath } from '../serializer/paths.js';
import { atomicWriteIfChanged, deleteIfExists, hashContent } from '../mirror/writer.js';
import { upsertEntry, persistIndex, getEntry } from '../mirror/index.js';
import { pruneEmptyDirsUpTo } from '../mirror/scan.js';
import { resolveMirrorRoot } from '../mirror_root.js';
import type { UpsertRequest, UpsertResultEntry } from '../types.js';

function expandedPathFor(filepath: string): string {
  return filepath.replace(/\.md$/, '-expanded.md');
}

export async function handleUpsert(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let body: UpsertRequest;
  try {
    body = await readJsonBody<UpsertRequest>(req);
  } catch (err) {
    sendError(res, 400, 'BAD_REQUEST', (err as Error).message);
    return;
  }
  const mirrorRoot = resolveMirrorRoot(req);
  const rems = body.rems ?? [];
  const written: UpsertResultEntry[] = [];
  const dirCounts = new Map<string, number>();
  const now = new Date().toISOString();

  for (const rem of rems) {
    if (!rem.id || !rem.title) {
      console.warn('[upsert] skipping rem with missing id/title', rem);
      continue;
    }
    const isPage = !!(rem.isConcept || rem.isDocument);
    if (!isPage) {
      console.log(`[upsert] skip non-page rem ${rem.id} (${rem.title})`);
      continue;
    }
    const filepath = resolveHierarchicalPath(rem.id, rem.title, rem.pathTitles, mirrorRoot, dirCounts);
    const expandedPath = expandedPathFor(filepath);

    // Rename handling: if previous path differs, delete BOTH old files + prune empty folders.
    const prev = getEntry(mirrorRoot, rem.id);
    if (prev && prev.filepath && prev.filepath !== filepath) {
      const prevDir = dirname(prev.filepath);
      let removed = deleteIfExists(prev.filepath);
      removed = deleteIfExists(expandedPathFor(prev.filepath)) || removed;
      if (removed) {
        pruneEmptyDirsUpTo(prevDir, mirrorRoot);
        console.log(`[upsert] moved ${prev.filepath} -> ${filepath}`);
      }
    }

    const conceptOnlyContent = serializeRemToMarkdown(rem, 'concept-only');
    const fullContent = serializeRemToMarkdown(rem, 'full');
    const conceptOnlyHash = hashContent(conceptOnlyContent);
    const fullHash = hashContent(fullContent);
    const wroteCo = atomicWriteIfChanged(filepath, conceptOnlyContent);
    const wroteFull = atomicWriteIfChanged(expandedPath, fullContent);

    upsertEntry(mirrorRoot, rem.id, {
      filepath,
      title: rem.title,
      isConcept: !!rem.isConcept,
      isDocument: !!rem.isDocument,
      lastSyncedAt: now,
      contentHash: conceptOnlyHash,
    });
    written.push({ remId: rem.id, filepath, contentHash: conceptOnlyHash, skipped: !(wroteCo || wroteFull) });
    console.log(
      `[upsert] ${wroteCo ? 'WROTE' : 'skip'} ${filepath} | ${wroteFull ? 'WROTE' : 'skip'} ${expandedPath} | concept-hash=${conceptOnlyHash.slice(0, 16)} full-hash=${fullHash.slice(0, 16)}`
    );
  }

  persistIndex(mirrorRoot);

  sendJson(res, 200, { written, syncedAt: now, mirrorRoot });
}
