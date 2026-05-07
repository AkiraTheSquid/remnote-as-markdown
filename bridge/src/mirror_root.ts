import type { IncomingMessage } from 'node:http';
import { isAbsolute } from 'node:path';
import { MIRROR_ROOT as DEFAULT_MIRROR_ROOT } from './config.js';

/**
 * Resolve which mirror root to use for this request.
 * Plugin sends `X-Mirror-Root: <abs-path>` if the user set the override in plugin settings.
 * Fallback is the daemon's compile-time default.
 */
export function resolveMirrorRoot(req: IncomingMessage): string {
  const raw = req.headers['x-mirror-root'];
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (typeof header === 'string' && header.trim() && isAbsolute(header.trim())) {
    return header.trim();
  }
  return DEFAULT_MIRROR_ROOT;
}
