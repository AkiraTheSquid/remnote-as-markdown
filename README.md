# remnote-as-markdown

A RemNote plugin + companion bridge daemon that maintains a near-realtime markdown mirror of a RemNote knowledge base on the local filesystem.

**Status (2026-05-07):** spec locked, scaffolding starting. v0.1 scope = single active KB, one-way RemNote → markdown sync. See `docs/SPEC.md` and `docs/BRIDGE_API.md` for the contracts.

## Why

RemNote is a great UI for hierarchical, reference-rich note-taking, but its data is locked behind a database. AI tools — Claude Code on the local machine, Claude.ai's drag-drop, ChatGPT, embeddings indexers, semantic search tools — overwhelmingly want plain markdown files with `[[wikilinks]]`. This plugin bridges the gap:

- **RemNote stays the primary UI.** Edit notes, outline, link, schedule reviews — all in RemNote, all unchanged.
- **A read-only markdown mirror appears under `~/Notes/mirror/`** seconds after each RemNote edit.
- **Drag the folder into Claude.ai** for ad-hoc analysis. Run `grep` over it. Point any AI tool at it. Index it for semantic search. The mirror is just files.
- **Companion bridge daemon** runs on `localhost`, hosts the HTTP contract that plugins talk to, writes the mirror, and (optionally) proxies AI calls to the local `claude` CLI.

## Non-goals

- **Two-way sync.** Mirror is one-way (RemNote → markdown). Edits to mirror files are overwritten on next sync. Mirror is derived state, not a source of truth.
- **Lossless RemNote export.** RemNote has features (queues, daily docs, certain media types) that don't have a clean markdown analog. The serializer is opinionated and lossy in those edges; see `docs/SPEC.md`.
- **Hosting / cloud sync.** All file writes are local. If you want the mirror in cloud storage, point `~/Notes/mirror/` at a Dropbox/iCloud folder.
- **An AI grader / scheduler / question generator.** Those concerns belong to consumers of the mirror (e.g. the `Incremental-Zettelkasten` plugin).

## Architecture

```
RemNote
  └── remnote-as-markdown plugin
         │  subscribes to GlobalRemChanged, debounces ~2s, posts subtree
         ▼
  localhost bridge daemon  (Node, ships in this repo)
         │  serializes Rem → markdown, writes atomically
         ▼
  ~/Notes/mirror/                          ← read-only, AI-consumable
  ~/Notes/.mirror/index.json               ← remId ↔ filepath map
```

The bridge daemon also exposes:
- `POST /ai/chat` — proxies to the local `claude` CLI for any plugin that wants a generic AI call surface.
- `GET /feedback/:questionId` — serves feedback files written by Claude Code (or other agents) back to consuming plugins.

This means a single daemon serves both the mirror and the AI bridge that the `Incremental-Zettelkasten` plugin needs. One process, two endpoints.

## `iz` — agent-facing CLI

A read-only CLI (`iz`) navigates the mirror without going through the bridge. It's the inverse path of `/v1/ai/exec`: where the exec endpoint lets the plugin drive `claude`, `iz` lets `claude` drive the mirror.

```
iz where                            # active mirror root + summary
iz find <query>                     # title search
iz read <title>                     # full note (--body, --frontmatter, --expanded, --json)
iz refs <title>                     # outgoing wikilinks
iz backlinks <title>                # incoming wikilinks
iz graph <title>                    # both directions
iz tree [title] [--depth N]         # folder hierarchy
```

Install with `cd cli && npm install && npm run build && npm link`. See `cli/README.md` and `.claude/skills/iz/SKILL.md` for full usage.

## Repo layout (planned)

```
remnote-as-markdown/
├── README.md                       (this file)
├── docs/
│   ├── SPEC.md                     markdown layout + serialization rules
│   ├── BRIDGE_API.md               HTTP contract for the bridge daemon
│   └── (later) DEPLOY.md           launching the daemon as a user service
├── src/                            (plugin TS)
│   ├── plugin.tsx
│   ├── subscribers/
│   ├── bridge_client/
│   └── ...
├── bridge/                         (Node daemon)
│   ├── server.ts
│   ├── serializer.ts               Rem → markdown
│   ├── identity.ts                 remId ↔ filepath index
│   ├── ai_proxy.ts                 wraps `claude` CLI
│   └── ...
├── cli/                            (iz — read-only CLI over the mirror)
│   ├── src/iz.ts                   dispatcher
│   ├── src/commands/               find / read / refs / backlinks / graph / tree / where
│   ├── src/lib/                    mirror root, index, resolve, markdown, links
│   └── README.md
├── scripts/
│   └── launch-bridge.sh
└── manifest.json                   (RemNote plugin manifest)
```

## Cross-links

- Consuming plugin: `/home/stellar-thread/Applications/Incremental-Zettelkasten`
- Pivot rationale: `/home/stellar-thread/Documents/coding-ideas/incrazettal-markdown-mvp-pivot.md`
- Driving spec for the consumer: `/home/stellar-thread/Documents/coding-ideas/incrazettal-merged-spec.md`
