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
    const content = serializeRemToMarkdown(rem);
    const hash = hashContent(content);

    // Rename handling: if this rem's previous path differs, delete the old file + prune empty folders.
    const prev = getEntry(mirrorRoot, rem.id);
    if (prev && prev.filepath && prev.filepath !== filepath) {
      const prevDir = dirname(prev.filepath);
      const removed = deleteIfExists(prev.filepath);
      if (removed) {
        pruneEmptyDirsUpTo(prevDir, mirrorRoot);
        console.log(`[upsert] moved ${prev.filepath} -> ${filepath}`);
      }
    }

    const wrote = atomicWriteIfChanged(filepath, content);
    upsertEntry(mirrorRoot, rem.id, {
      filepath,
      title: rem.title,
      isConcept: !!rem.isConcept,
      isDocument: !!rem.isDocument,
      lastSyncedAt: now,
      contentHash: hash,
    });
    written.push({ remId: rem.id, filepath, contentHash: hash, skipped: !wrote });
    console.log(`[upsert] ${wrote ? 'WROTE' : 'skip(no-change)'} ${filepath}`);
  }

  persistIndex(mirrorRoot);

  sendJson(res, 200, { written, syncedAt: now, mirrorRoot });
}
