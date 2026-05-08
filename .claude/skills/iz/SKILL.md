---
name: iz
description: Read-only CLI for navigating the remnote-as-markdown mirror. Use this skill whenever you need to inspect, search, or reason about the structure of the user's RemNote knowledge base — outgoing wikilinks, backlinks, folder hierarchy, frontmatter, or note contents. Prefer iz over raw `find`/`grep`/`cat` because it understands the bridge's index, frontmatter dialect, and `[[wikilink]]` resolution.
---

# iz — RemNote-as-Markdown navigator

`iz` is a Node CLI installed globally on this machine. It reads the mirror that the bridge daemon writes from the user's RemNote KB. Use it instead of grepping the filesystem when you need structured information about the KB.

## Mirror root

`iz` auto-discovers the mirror root in this order:

1. `RNASMD_MIRROR_ROOT` env var
2. `~/Notes` (current bridge override on this machine)
3. `~/Notes/mirror` (bridge default)

`iz where` prints the active root and the number of tracked rems.

## Subcommands

```
iz where
iz find <query> [--json] [--limit N]
iz read <path|title> [--body|--frontmatter|--expanded|--json]
iz refs <path|title> [--json]
iz backlinks <path|title> [--json]
iz graph <path|title> [--json]
iz tree [path|title] [--depth N] [--json]
```

Targets resolve as: absolute path | relative path | rem id | exact title | substring title (case-insensitive). Ambiguous substring matches print candidates and exit non-zero — disambiguate by passing more of the title or the rem id.

## When to use which

- **`iz find <query>`** — quick lookup when you only know part of a title.
- **`iz read <title>`** — full contents of a note. Use `--body` to skip frontmatter, `--expanded` to read the document-inlined version (`<title>-expanded.md`).
- **`iz refs <title>`** — what does this note link out to? Combines frontmatter `references:` + inline body `[[wikilinks]]`.
- **`iz backlinks <title>`** — who links here? Walks every tracked file in the index.
- **`iz graph <title>`** — both directions in one call. Default for "give me the neighborhood of this note".
- **`iz tree <title>`** — folder hierarchy under a page-Rem; `iz tree` alone shows the whole mirror.

`--json` is available on every command that emits structured output. Pipe through `jq` when chaining.

## Patterns

- "Summarize what the user has written about X" → `iz find X` → pick best title → `iz read <title>`.
- "What concepts cluster around X?" → `iz graph X` → follow incoming/outgoing edges.
- "What's under the X subtree?" → `iz tree X --depth 2`.
- "Map all references between two notes" → `iz refs A --json` and `iz refs B --json`.

## What `iz` does NOT do

- It does not call into RemNote or the bridge HTTP API. The mirror on disk is the source.
- It does not write. There is no edit/delete subcommand.
- It does not run the `claude` binary itself — when you invoke `iz` you are already running. The bridge's `/v1/ai/exec` endpoint is the in-RemNote → claude path; `iz` is the claude → mirror path.

## Source

Source lives at `cli/` in the repo (`/home/stellar-thread/Applications/remnote-as-markdown/cli`). Built TypeScript → `cli/dist/iz.js`. Installed globally via `npm link` from `cli/`. To rebuild after editing: `cd cli && npm run build`.
