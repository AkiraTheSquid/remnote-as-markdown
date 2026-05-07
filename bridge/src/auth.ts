import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { CONFIG_DIR, TOKEN_PATH } from './config.js';

let cachedToken: string | null = null;

export function ensureToken(): string {
  if (cachedToken) return cachedToken;

  if (existsSync(TOKEN_PATH)) {
    const t = readFileSync(TOKEN_PATH, 'utf8').trim();
    if (t) {
      cachedToken = t;
      return t;
    }
  }

  mkdirSync(dirname(TOKEN_PATH), { recursive: true, mode: 0o700 });
  const fresh = randomBytes(32).toString('base64url');
  writeFileSync(TOKEN_PATH, fresh + '\n', { mode: 0o600 });
  chmodSync(CONFIG_DIR, 0o700);
  cachedToken = fresh;
  return fresh;
}

export function checkAuth(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice('Bearer '.length).trim();
  return provided.length > 0 && provided === ensureToken();
}
