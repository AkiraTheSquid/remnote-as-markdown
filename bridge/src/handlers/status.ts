import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson } from '../http_utils.js';
import { SCHEMA_VERSION, STARTED_AT } from '../config.js';
import { fileCount, loadIndex } from '../mirror/index.js';
import { resolveMirrorRoot } from '../mirror_root.js';

export function handleStatus(req: IncomingMessage, res: ServerResponse): void {
  const startedAtMs = Date.parse(STARTED_AT);
  const uptimeSeconds = Math.floor((Date.now() - startedAtMs) / 1000);
  const mirrorRoot = resolveMirrorRoot(req);
  const idx = loadIndex(mirrorRoot);
  const lastSyncAt =
    Object.values(idx.rems)
      .map((e) => e.lastSyncedAt)
      .sort()
      .at(-1) ?? null;
  sendJson(res, 200, {
    healthy: true,
    schemaVersion: SCHEMA_VERSION,
    mirrorRoot,
    fileCount: fileCount(mirrorRoot),
    indexedRems: fileCount(mirrorRoot),
    lastSyncAt,
    startedAt: STARTED_AT,
    uptimeSeconds,
    pendingWrites: 0,
  });
}
