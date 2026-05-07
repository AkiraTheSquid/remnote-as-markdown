import type { IncomingMessage, ServerResponse } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { readJsonBody, sendJson, sendError } from '../http_utils.js';
import { resolveMirrorRoot } from '../mirror_root.js';
import type { ExecRequest, ExecResponse } from '../types.js';

const CLAUDE_BIN = 'claude';
const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024; // 8MB cap on each stream

/**
 * Whitelisted exec endpoint: spawns the local `claude` CLI with caller-supplied args
 * inside the request's mirror root. Argument list is passed via `spawn` (no shell),
 * so there's no command injection — only `claude` ever runs, only with these args.
 */
export async function handleExec(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let body: ExecRequest;
  try {
    body = await readJsonBody<ExecRequest>(req);
  } catch (err) {
    sendError(res, 400, 'BAD_REQUEST', (err as Error).message);
    return;
  }

  const args = Array.isArray(body.args) ? body.args.filter((a) => typeof a === 'string') : [];
  const cwdOverride = typeof body.cwd === 'string' && isAbsolute(body.cwd) ? body.cwd : null;
  const cwd = cwdOverride ?? resolveMirrorRoot(req);
  const timeoutMs = typeof body.timeoutMs === 'number' && body.timeoutMs > 0
    ? Math.min(body.timeoutMs, 600_000)
    : DEFAULT_TIMEOUT_MS;

  if (!existsSync(cwd)) {
    try {
      mkdirSync(cwd, { recursive: true });
    } catch {
      sendError(res, 400, 'BAD_REQUEST', `cwd does not exist and could not be created: ${cwd}`);
      return;
    }
  }

  const startedAt = Date.now();
  let stdout = '';
  let stderr = '';
  let stdoutTruncated = false;
  let stderrTruncated = false;
  let timedOut = false;

  const child = spawn(CLAUDE_BIN, args, {
    cwd,
    env: { ...process.env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  child.on('error', (err) => {
    sendError(res, 502, 'AI_BACKEND_ERROR', `failed to spawn ${CLAUDE_BIN}: ${err.message}`, {
      hint: `Confirm the claude CLI is installed and on PATH for the bridge process. Bridge PATH: ${process.env.PATH}`,
    });
  });

  if (typeof body.stdin === 'string') {
    child.stdin.end(body.stdin);
  } else {
    child.stdin.end();
  }

  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    if (stdout.length + chunk.length > MAX_OUTPUT_BYTES) {
      stdout += chunk.slice(0, MAX_OUTPUT_BYTES - stdout.length);
      stdoutTruncated = true;
      child.kill('SIGTERM');
    } else stdout += chunk;
  });
  child.stderr.on('data', (chunk: string) => {
    if (stderr.length + chunk.length > MAX_OUTPUT_BYTES) {
      stderr += chunk.slice(0, MAX_OUTPUT_BYTES - stderr.length);
      stderrTruncated = true;
      child.kill('SIGTERM');
    } else stderr += chunk;
  });

  const timer = setTimeout(() => {
    timedOut = true;
    child.kill('SIGTERM');
    setTimeout(() => child.kill('SIGKILL'), 2000).unref();
  }, timeoutMs);

  child.on('close', (code) => {
    clearTimeout(timer);
    if (res.headersSent || res.writableEnded) return;
    const payload: ExecResponse & { stdoutTruncated?: boolean; stderrTruncated?: boolean } = {
      stdout,
      stderr,
      exitCode: code,
      durationMs: Date.now() - startedAt,
      cwd,
      args,
      timedOut,
      stdoutTruncated,
      stderrTruncated,
    };
    sendJson(res, 200, payload);
  });
}
