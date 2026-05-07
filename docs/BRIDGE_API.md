# Bridge HTTP Contract

**Status:** draft v0. The contract between the RemNote plugin (`src/`) and the bridge daemon (`bridge/`), and the public surface for any other consumer (e.g. the `Incremental-Zettelkasten` plugin).

The contract is intentionally tiny. Most complexity lives in the serializer, not the wire format.

---

## Transport

- **Protocol:** HTTP/1.1 over `localhost:<port>`. Default port `7821`. Configurable via daemon flag and plugin setting.
- **Bind address:** `127.0.0.1` only. Never `0.0.0.0`. The daemon refuses to start if asked to bind a non-loopback interface (defensive).
- **Body format:** `application/json` for everything except markdown payload responses, which use `text/markdown; charset=utf-8`.
- **Versioning:** all paths under `/v1/`. Breaking changes bump to `/v2/`.

## Auth

A shared session token, written by the daemon on first launch to `~/.config/remnote-as-markdown/token`, mode `0600`. The plugin reads the same file and includes it on every request:

```
Authorization: Bearer <token>
```

Requests without the header (or with a stale token) get `401`. The plugin re-reads the token file on `401` and retries once.

This is **defense against a malicious browser tab on the same machine**, not a security boundary against an attacker who already has shell access. Don't pretend it's more.

## Headers used on every request

| Header | Direction | Purpose |
|---|---|---|
| `Authorization: Bearer <token>` | client → daemon | auth |
| `X-Mirror-Schema-Version: <semver>` | client → daemon | the schema version the client speaks; daemon rejects mismatches it can't handle |
| `X-Plugin-Id: <id>` | client → daemon | distinguishes mirror plugin from consumer plugins in logs |
| `X-Request-Id: <uuid>` | client → daemon | optional; daemon echoes it back; helps trace a sync round-trip |

## Error shape

All non-2xx responses use:

```json
{
  "error": {
    "code": "INVALID_SCHEMA_VERSION",
    "message": "Plugin reports schema 0.2.0; daemon supports 0.1.x only.",
    "details": { "supported": "0.1.x", "received": "0.2.0" }
  }
}
```

Standard codes: `UNAUTHORIZED`, `INVALID_SCHEMA_VERSION`, `BAD_REQUEST`, `RATE_LIMITED`, `INTERNAL_ERROR`, `AI_BACKEND_ERROR`, `NOT_FOUND`.

---

## Endpoints

### Mirror

#### `POST /v1/mirror/upsert`

Plugin posts one or more page-Rem subtrees. Daemon serializes each to markdown, writes atomically, updates `index.json`, computes/updates backlinks for affected files.

**Request:**

```json
{
  "rems": [
    {
      "id": "rn-abc1234567def",
      "title": "Consciousness as Prediction",
      "powerups": ["concept"],
      "tags": ["neuroscience"],
      "createdAt": "2026-04-12T09:14:33Z",
      "updatedAt": "2026-05-07T12:02:11Z",
      "parentId": null,
      "children": [
        {
          "id": "rn-bullet-id-789",
          "text": "Active inference is the action-side counterpart...",
          "children": [],
          "references": []
        }
      ],
      "references": ["rn-aaa111", "rn-bbb222"],
      "slots": {
        "concept-evidence-state": "{\"reviewHits\":3,...}"
      }
    }
  ]
}
```

A subtree is rooted at a page-Rem. Inlined descendants come along inside `children`. References are rem-ids; resolution to titles happens daemon-side using `index.json` (the daemon may also receive titles for unknown ids in a `titlesById` map for the same request).

**Response 200:**

```json
{
  "written": [
    {
      "remId": "rn-abc1234567def",
      "filepath": "concepts/consciousness-as-prediction--7f3a2b.md",
      "contentHash": "sha256-...",
      "skipped": false
    }
  ],
  "syncedAt": "2026-05-07T12:02:13Z"
}
```

`skipped: true` when content hash matched the existing file (no-op, no rewrite).

**Errors:** `400` if a child references an unknown rem-id and no title is provided. `409` if another upsert is in flight for the same rem-id (daemon serializes per-rem).

#### `POST /v1/mirror/delete`

```json
{ "remIds": ["rn-abc1234567def", "rn-xyz999"] }
```

**Response 200:**

```json
{
  "deleted": [
    { "remId": "rn-abc1234567def", "filepath": "concepts/...md" }
  ],
  "tombstoneExpiresAt": "2026-05-08T12:02:13Z"
}
```

Idempotent. Deleting an unknown rem-id returns 200 with empty `deleted`.

#### `GET /v1/mirror/status`

```json
{
  "healthy": true,
  "schemaVersion": "0.1.0",
  "mirrorRoot": "/home/stellar-thread/Notes/mirror",
  "fileCount": 412,
  "indexedRems": 1837,
  "lastSyncAt": "2026-05-07T12:02:13Z",
  "uptimeSeconds": 14523,
  "pendingWrites": 0
}
```

Plugin can poll this every ~30s to surface a status badge in the RemNote UI ("synced 12s ago").

#### `POST /v1/mirror/reconcile`

Forces the daemon to walk the mirror folder and `index.json`, find drift (orphan files, missing files), and emit a list. Doesn't modify anything; planning step.

**Response:**

```json
{
  "orphanFiles": ["concepts/old-name--abc123.md"],
  "missingFiles": [{ "remId": "rn-xyz", "expectedPath": "..." }],
  "indexInconsistencies": []
}
```

The plugin then issues `upsert` for missing rem-ids and (optionally) `mirror/orphan-resolve` to dispose orphans.

#### `POST /v1/mirror/orphan-resolve`

```json
{ "action": "archive" | "delete", "files": ["concepts/old-name--abc123.md"] }
```

`archive` moves to `~/Notes/.mirror/orphans/`. `delete` is permanent. Plugin's choice; default `archive`.

---

### AI proxy

#### `POST /v1/ai/chat`

Generic chat-completion surface. The daemon implements one provider at a time; current default is the local `claude` CLI subprocess. Other providers can plug in behind the same endpoint.

**Request:**

```json
{
  "messages": [
    { "role": "system", "content": "You are a learning coach..." },
    { "role": "user", "content": "Grade this answer about [[Free energy]]:\n\n..." }
  ],
  "options": {
    "model": "claude-opus-4-7",
    "maxTokens": 2000,
    "temperature": 0.4,
    "stream": false,
    "metadata": { "purpose": "answer-grading", "questionId": "rn-q-123" }
  }
}
```

**Response 200 (non-streaming):**

```json
{
  "content": "Your answer captures the predictive aspect well...",
  "model": "claude-opus-4-7",
  "stopReason": "end_turn",
  "usage": { "inputTokens": 1832, "outputTokens": 412 }
}
```

**Streaming (`stream: true`)** uses Server-Sent Events:

```
event: content_delta
data: {"delta": "Your answer "}

event: content_delta
data: {"delta": "captures..."}

event: done
data: {"stopReason": "end_turn", "usage": {...}}
```

**Errors:** `502 AI_BACKEND_ERROR` with `details.providerError` if the underlying CLI fails. `429 RATE_LIMITED` if the daemon is enforcing local concurrency caps.

#### `GET /v1/ai/providers`

```json
{
  "active": "claude-cli",
  "available": ["claude-cli", "openai-via-chatgpt-py"],
  "defaults": { "model": "claude-opus-4-7", "maxTokens": 2000 }
}
```

Lets the plugin show what's configured without parsing daemon flags.

---

### Feedback artifact channel

A consumer plugin (e.g. `Incremental-Zettelkasten`) wants to ask Claude Code to write feedback on an answer, then read that feedback back. Two paths:

**Synchronous:** call `POST /v1/ai/chat` with the answer + context, get the response inline, persist as the plugin sees fit. Simple; works for short feedback.

**Asynchronous (long-running, agentic):** Claude Code is invoked as a *separate session* (out-of-band — by the user's hook, by a watch, or by a one-shot `claude` command), and writes its result to `~/Notes/.incrazet/feedback/<questionId>.md`. The plugin polls this endpoint:

#### `GET /v1/feedback/:questionId`

**Response 200 (ready):** `Content-Type: text/markdown`

```
# Feedback for question rn-q-123

## Strengths
- ...

## Missed connections
- ...
```

**Response 404 (not yet ready):**

```json
{ "error": { "code": "NOT_FOUND", "message": "no feedback artifact for rn-q-123 yet" } }
```

**Response 200 (ready) with metadata, when `?meta=1`:**

```json
{
  "questionId": "rn-q-123",
  "filepath": "/home/stellar-thread/Notes/.incrazet/feedback/rn-q-123.md",
  "writtenAt": "2026-05-07T12:14:52Z",
  "writtenBy": "claude-code-session-abcd",
  "content": "# Feedback for question rn-q-123\n\n..."
}
```

#### `POST /v1/feedback/:questionId/ack`

The consumer tells the daemon the feedback was rendered to the user; daemon may move the file to `~/Notes/.incrazet/feedback/.acked/` to keep the active set small. Optional, idempotent.

---

## Concurrency rules

- **Per-rem-id serialization:** the daemon processes upserts for a given rem-id in arrival order. Concurrent upserts for *different* rem-ids run in parallel (bounded by a worker pool, default 4).
- **Rate cap on `/ai/chat`:** default 4 concurrent requests across the whole daemon. Excess returns `429 RATE_LIMITED` with `Retry-After`.
- **Mirror writes are atomic:** `<file>.tmp` → `rename`. AI consumers never see a half-written file.

## Lifecycle

The daemon supports SIGINT/SIGTERM clean shutdown:
1. Stop accepting new requests (returns `503` on new connections).
2. Wait for in-flight writes and AI calls to complete (max 10s).
3. Persist `index.json`, flush logs, exit.

Auto-restart is the user's responsibility (systemd user service, launch agent, or the `scripts/launch-bridge.sh` script).

---

## Locked defaults (2026-05-07)

1. **Multi-KB support.** v0.1 = single active KB only. The daemon serves one mirror root. Multi-KB is v0.2+. *(If/when added: namespace under `/v1/kb/:kbId/...`, one mirror root per KB.)*

## Open questions (non-blocking)

1. **Token rotation.** First-launch token works forever. Add a `POST /v1/auth/rotate` endpoint, or cycle on daemon restart? Restart-cycling is simpler but breaks long-running plugin sessions.
2. **Streaming deltas for upserts.** A subtree write that touches 200 backlinks could take seconds. Stream progress, or just return when fully done? "Just return" until measurements show it's a problem.
3. **Provider auth.** If/when a non-local provider is added (e.g. an OpenAI HTTP shim), how does its API key reach the daemon? Env var loaded at startup, plugin-supplied, or dropped in `~/.config/remnote-as-markdown/providers/`?
4. **Logs as an endpoint.** `GET /v1/logs?since=...` for plugin-side debug surfacing, or keep logs file-only? File-only until a real need shows up.
5. **Webhooks for feedback ready.** Currently the plugin polls `/v1/feedback/:id`. A `POST <pluginCallbackUrl>` push from daemon → plugin would be lower-latency, but plugins-in-iframes can't host endpoints. Polling is the realistic answer.
