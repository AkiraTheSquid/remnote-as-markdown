import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname } from 'node:path';
import { readJsonBody, sendJson, sendError } from '../http_utils.js';
import { serializeRemToMarkdown } from '../serializer/markdown.js';
import { resolveHierarchicalPath } from '../serializer/paths.js';
import { atomicWriteIfChanged, deleteIfExists, hashContent } from '../mirror/writer.js';
import { loadIndex, persistIndex } from '../mirror/index.js';
import { listAllMarkdownFiles, pruneEmptyDirsUpTo } from '../mirror/scan.js';
import { resolveMirrorRoot } from '../mirror_root.js';
import type { UpsertRequest, UpsertResultEntry, IndexEntry } from '../types.js';

/**
 * Full-replacement sync: payload describes the COMPLETE current set of page-Rems.
 * Bridge writes them all, then deletes any .md file in the mirror that wasn't written this round.
 * Used by the plugin's "Sync entire KB" command — guarantees the mirror reflects the current KB.
 */
export async function handleReplace(req: IncomingMessage, res: ServerResponse): Promise<void> {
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
  const writtenPaths = new Set<string>();
  const freshIndex: Record<string, IndexEntry> = {};
  const now = new Date().toISOString();

  for (const rem of rems) {
    if (!rem.id || !rem.title) continue;
    const isPage = !!(rem.isConcept || rem.isDocument);
    if (!isPage) continue;
    const filepath = resolveHierarchicalPath(rem.id, rem.title, rem.pathTitles, mirrorRoot, dirCounts);
    const content = serializeRemToMarkdown(rem);
    const hash = hashContent(content);
    const wrote = atomicWriteIfChanged(filepath, content);
    writtenPaths.add(filepath);
    freshIndex[rem.id] = {
      filepath,
      title: rem.title,
      isConcept: !!rem.isConcept,
      isDocument: !!rem.isDocument,
      lastSyncedAt: now,
      contentHash: hash,
    };
    written.push({ remId: rem.id, filepath, contentHash: hash, skipped: !wrote });
  }

  // Reconcile: delete any .md file under mirrorRoot not written this round.
  let removed = 0;
  const orphans = listAllMarkdownFiles(mirrorRoot).filter((p) => !writtenPaths.has(p));
  for (const orphan of orphans) {
    if (deleteIfExists(orphan)) {
      pruneEmptyDirsUpTo(dirname(orphan), mirrorRoot);
      removed += 1;
    }
  }

  // Replace the in-memory index with the fresh map (drops entries for deleted Rems).
  const idx = loadIndex(mirrorRoot);
  idx.rems = freshIndex;
  persistIndex(mirrorRoot);

  console.log(
    `[replace] ${written.length} synced (${written.filter((w) => !w.skipped).length} written, ${
      written.filter((w) => w.skipped).length
    } unchanged); ${removed} orphan(s) removed`
  );

  sendJson(res, 200, { written, removed, syncedAt: now, mirrorRoot });
}
