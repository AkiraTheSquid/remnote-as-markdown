import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { HOST, PORT, SCHEMA_VERSION, MIRROR_ROOT, TOKEN_PATH } from './config.js';
import { ensureToken, checkAuth } from './auth.js';
import { sendError, sendJson } from './http_utils.js';
import { handleStatus } from './handlers/status.js';
import { handleUpsert } from './handlers/upsert.js';
import { handleReplace } from './handlers/replace.js';
import { handleExec } from './handlers/exec.js';

type Handler = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;

const ROUTES: Array<{ method: string; path: string; handler: Handler; auth: boolean }> = [
  { method: 'GET', path: '/v1/mirror/status', handler: handleStatus, auth: true },
  { method: 'POST', path: '/v1/mirror/upsert', handler: handleUpsert, auth: true },
  { method: 'POST', path: '/v1/mirror/replace', handler: handleReplace, auth: true },
  { method: 'POST', path: '/v1/ai/exec', handler: handleExec, auth: true },
];

function applyCors(req: IncomingMessage, res: ServerResponse): void {
  const origin = req.headers.origin ?? '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, X-Mirror-Schema-Version, X-Mirror-Root, X-Plugin-Id, X-Request-Id'
  );
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
}

async function dispatch(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applyCors(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  const url = new URL(req.url ?? '/', `http://${HOST}`);
  const route = ROUTES.find((r) => r.method === req.method && r.path === url.pathname);
  if (!route) {
    sendError(res, 404, 'NOT_FOUND', `${req.method} ${url.pathname} is not a route`);
    return;
  }
  if (route.auth && !checkAuth(req.headers['authorization'])) {
    sendError(res, 401, 'UNAUTHORIZED', 'Missing or invalid bearer token');
    return;
  }
  try {
    await route.handler(req, res);
  } catch (err) {
    console.error(`[handler] ${req.method} ${url.pathname} threw`, err);
    if (!res.headersSent) {
      sendError(res, 500, 'INTERNAL_ERROR', (err as Error).message);
    }
  }
}

function main(): void {
  if (HOST !== '127.0.0.1' && HOST !== '::1' && HOST !== 'localhost') {
    throw new Error(`refusing to bind non-loopback host: ${HOST}`);
  }
  const token = ensureToken();
  const server = createServer((req, res) => {
    void dispatch(req, res);
  });
  server.listen(PORT, HOST, () => {
    console.log(`[bridge] listening on http://${HOST}:${PORT}`);
    console.log(`[bridge] schema version: ${SCHEMA_VERSION}`);
    console.log(`[bridge] mirror root:    ${MIRROR_ROOT}`);
    console.log(`[bridge] token file:     ${TOKEN_PATH}`);
    console.log(`[bridge] token preview:  ${token.slice(0, 8)}… (full token in token file)`);
  });
  for (const sig of ['SIGINT', 'SIGTERM'] as const) {
    process.on(sig, () => {
      console.log(`[bridge] ${sig} received, shutting down`);
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(1), 10_000).unref();
    });
  }
}

main();
