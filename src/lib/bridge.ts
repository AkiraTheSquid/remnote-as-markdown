import { ReactRNPlugin } from '@remnote/plugin-sdk';
import {
  SETTING_BRIDGE_URL,
  SETTING_BRIDGE_TOKEN,
  SETTING_MIRROR_ROOT,
  DEFAULT_BRIDGE_URL,
  SCHEMA_VERSION,
  PLUGIN_ID,
} from './consts';

export interface BridgeStatus {
  healthy: boolean;
  schemaVersion: string;
  mirrorRoot: string;
  fileCount: number;
  indexedRems: number;
  lastSyncAt: string | null;
  startedAt: string;
  uptimeSeconds: number;
  pendingWrites: number;
}

export interface BridgeError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export class BridgeRequestError extends Error {
  constructor(
    public httpStatus: number,
    public bridgeError: BridgeError | null,
    message: string
  ) {
    super(message);
  }
}

async function getBridgeConfig(
  plugin: ReactRNPlugin
): Promise<{ url: string; token: string; mirrorRoot: string }> {
  const url = ((await plugin.settings.getSetting(SETTING_BRIDGE_URL)) as string) || DEFAULT_BRIDGE_URL;
  const token = ((await plugin.settings.getSetting(SETTING_BRIDGE_TOKEN)) as string) || '';
  const mirrorRoot = ((await plugin.settings.getSetting(SETTING_MIRROR_ROOT)) as string) || '';
  return { url: url.replace(/\/+$/, ''), token, mirrorRoot };
}

async function bridgeFetch(
  plugin: ReactRNPlugin,
  method: 'GET' | 'POST',
  path: string,
  body?: unknown
): Promise<Response> {
  const { url, token, mirrorRoot } = await getBridgeConfig(plugin);
  if (!token) {
    throw new BridgeRequestError(
      0,
      null,
      'No bridge token set. Open plugin settings and paste the token from ~/.config/remnote-as-markdown/token.'
    );
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'X-Mirror-Schema-Version': SCHEMA_VERSION,
    'X-Plugin-Id': PLUGIN_ID,
  };
  if (mirrorRoot) headers['X-Mirror-Root'] = mirrorRoot;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${url}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let parsed: BridgeError | null = null;
    try {
      const j = (await res.clone().json()) as { error?: BridgeError };
      parsed = j.error ?? null;
    } catch {
      /* not json */
    }
    throw new BridgeRequestError(
      res.status,
      parsed,
      parsed?.message ?? `Bridge request failed: HTTP ${res.status}`
    );
  }
  return res;
}

export async function getStatus(plugin: ReactRNPlugin): Promise<BridgeStatus> {
  const res = await bridgeFetch(plugin, 'GET', '/v1/mirror/status');
  return (await res.json()) as BridgeStatus;
}

export async function postUpsert(plugin: ReactRNPlugin, rems: unknown[]): Promise<unknown> {
  const res = await bridgeFetch(plugin, 'POST', '/v1/mirror/upsert', { rems });
  return await res.json();
}

export async function postReplace(plugin: ReactRNPlugin, rems: unknown[]): Promise<{
  written: Array<{ remId: string; filepath: string; skipped: boolean }>;
  removed: number;
  syncedAt: string;
  mirrorRoot: string;
}> {
  const res = await bridgeFetch(plugin, 'POST', '/v1/mirror/replace', { rems });
  return await res.json();
}

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  cwd: string;
  args: string[];
  timedOut?: boolean;
  stdoutTruncated?: boolean;
  stderrTruncated?: boolean;
}

export async function postExec(
  plugin: ReactRNPlugin,
  args: string[],
  options: { stdin?: string; timeoutMs?: number } = {}
): Promise<ExecResult> {
  const body: Record<string, unknown> = { args };
  if (options.stdin !== undefined) body.stdin = options.stdin;
  if (options.timeoutMs !== undefined) body.timeoutMs = options.timeoutMs;
  const res = await bridgeFetch(plugin, 'POST', '/v1/ai/exec', body);
  return await res.json();
}
