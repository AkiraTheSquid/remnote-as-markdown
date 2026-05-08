# iz — remnote-as-markdown navigator

Read-only CLI over the markdown mirror that the bridge daemon writes from RemNote. Built for AI agents (Claude Code) and humans to extract structure from a synced RemNote KB.

## Install

From the repo root:

```bash
cd cli
npm install
npm run build
npm link        # registers `iz` globally
```

## Usage

```
iz where                                         # active mirror root + index summary
iz find <query>     [--json] [--limit N]
iz read <target>    [--body|--frontmatter|--expanded|--json]
iz refs <target>    [--json]
iz backlinks <target> [--json]
iz graph <target>   [--json]
iz tree [target]    [--depth N] [--json]
```

`<target>` resolves as: absolute path | relative path | rem id | exact title | substring title (case-insensitive). Ambiguous substrings print candidates.

## Mirror root

Resolution order:

1. `RNASMD_MIRROR_ROOT` env var
2. `~/Notes` (current bridge override)
3. `~/Notes/mirror` (bridge default)

## Examples

```bash
iz find writing                        # titles containing "writing"
iz read "Working Memory" --body        # body without frontmatter
iz graph "Stoicism"                    # outgoing + incoming wikilinks
iz tree --depth 1                      # one level of mirror root
iz refs "Self-Talk" --json | jq        # machine-readable
```

## Read-only by design

The CLI never writes. Mutations belong in RemNote (and flow through the bridge to the mirror). If you need to drive `claude` from inside RemNote, use the bridge's `POST /v1/ai/exec` instead.
