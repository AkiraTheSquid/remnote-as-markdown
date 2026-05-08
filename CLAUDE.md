# Claude Code instructions for remnote-as-markdown

## Repository layout

- `src/` — RemNote plugin (TypeScript + webpack). Walks Rem subtrees, posts to bridge.
- `bridge/` — Local HTTP daemon. Receives subtrees, writes markdown mirror, exposes `/v1/ai/exec` to spawn the local `claude` CLI.
- `cli/` — `iz` CLI for read-only navigation of the markdown mirror. **Use this whenever you need to inspect the user's RemNote KB.**
- `docs/` — `SPEC.md`, `BRIDGE_API.md`.

## When to use `iz`

If a question requires you to know something about the user's RemNote KB — what concepts exist, how they reference each other, what a particular note contains, what links to what — use the `iz` CLI. It is installed globally (`which iz` to verify). It reads the mirror that the bridge writes; nothing about it is async or network-bound, so prefer it over the `/v1/ai/exec` round-trip.

A more detailed agent-facing reference lives at `.claude/skills/iz/SKILL.md`. Quick form:

```
iz where                            # mirror root + entry count
iz find <query>                     # title substring search
iz read <title>                     # full note (use --body, --frontmatter, --expanded, --json)
iz refs <title>                     # outgoing wikilinks
iz backlinks <title>                # incoming wikilinks
iz graph <title>                    # both directions
iz tree [title] [--depth N]         # folder hierarchy
```

Targets accept: absolute path, relative path, rem id, exact title, substring title.

## Mirror root

`RNASMD_MIRROR_ROOT` env var wins. Otherwise `iz` falls back to `~/Notes` then `~/Notes/mirror`. The bridge's compile-time default is `~/Notes/mirror`, but the plugin can override per-request via the `X-Mirror-Root` header. Use `iz where` if unsure.

## Editing rules

- The plugin and bridge are kept in sync on the `IncomingRem` shape — when you change one, change the other (`src/lib/types.ts` ↔ `bridge/src/types.ts`).
- The CLI is intentionally read-only. Never add a write/edit subcommand to `iz` — round-trip mutations belong in the bridge or RemNote, not on disk.
- After editing CLI source, rebuild: `cd cli && npm run build`. The global `iz` binary is a `npm link` symlink, so the rebuild is picked up automatically.
- After editing bridge source, the `tsx watch` dev server picks it up. After editing plugin source, `webpack-dev-server` HMR picks it up.

## Local environment

- Bridge runs on `127.0.0.1:7821` with bearer token at `~/.config/remnote-as-markdown/token`.
- Plugin dev server runs on `8090` (8080 is taken by Incremental-Zettelkasten).
- The `claude` binary on PATH is the AI brain for both `/v1/ai/exec` (in-RemNote calls) and the user invoking Claude Code from a terminal.
