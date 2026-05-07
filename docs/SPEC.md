# Markdown Mirror — Serialization Spec

**Status:** draft v1 (2026-05-07). Replaces v0. Open to revision before any code is written.

This document defines how a RemNote knowledge base is serialized to a folder of markdown files. The mirror is **derived, read-only, and one-way** — RemNote → filesystem.

---

## Design principles

1. **Optimize for AI consumption, not human round-tripping.** The mirror is what an AI sees when given the KB. Readability for humans is a side benefit.
2. **Mirror RemNote's tree shape.** No flat-by-type top folders. The mirror's filesystem hierarchy matches RemNote's sidebar hierarchy. The user already organizes well in RemNote; the mirror respects that.
3. **References resolve by stable rem-id, not title.** Titles can collide and rename; rem-ids don't.
4. **Lossy is fine, by category.** Concepts inline expand for self-contained reading; documents stay linked because they're heavy. Sources don't get bodies — they're attachments.
5. **Idempotent.** Re-serializing an unchanged subtree produces byte-identical files.

---

## What becomes a folder + `.md`

A Rem becomes a **filesystem folder + same-name `.md` inside the folder** when **either** is true:

- `rem.isConcept` is `true` (the Ctrl+Alt+C "bolded concept" flag — DB field `ic: true`).
- `rem.isDocument` is `true` (sidebar-page status — DB field `crt` with content).

Both triggers produce the same filesystem treatment. The page-boundary set is `Concept ∪ Document`. Nothing else. (No Source / PermanentNote / Question categories — see "Powerup tags" below.)

### What is *never* serialized

- RemNote built-in powerup template Rems (owned by RemNote, not the user — e.g. the `Daily Document` powerup definition Rem itself, the `Status` slot Rem, etc.).
- Archived/trashed Rems.
- Queue/spaced-rep state Rems used internally by RemNote.
- Plugin-internal scratch Rems whose powerup code starts with `_`.
- **Daily Doc shells** (the date-stamped scaffold Rems). Notes the user wrote *under* a daily doc are still serialized at their natural location elsewhere in the tree, OR — if they live nowhere else — under a `daily/` mirror subfolder. **(Open Q below — pick one.)**

### Detection at the SDK level (not raw DB)

The plugin reads `rem.isConcept`, `rem.isDocument`, `rem.isPowerupTemplateOwnedByRemNote`, etc. from the SDK. The DB-level encodings (`ic`, `crt`, `type: 1` etc.) are noted in this spec for understanding, but the plugin never queries SQLite directly — the SDK hides those details.

---

## Folder structure

The mirror mirrors RemNote's tree, period.

```
~/Notes/mirror/
├── Mindsets/                                    ← Document (sidebar page)
│   ├── Mindsets.md
│   ├── Effectiveness Mindset/                   ← Document
│   │   ├── Effectiveness Mindset.md
│   │   ├── Scout Mindset Concept/               ← Concept (also Document)
│   │   │   └── Scout Mindset Concept.md
│   │   ├── Scope Sensitivity Concept/           ← Concept
│   │   │   └── Scope Sensitivity Concept.md
│   │   └── Tradeoffs/                           ← Concept
│   │       └── Tradeoffs.md
│   └── The Non Effective Mindset/               ← Document
│       └── The Non Effective Mindset.md
└── Some Other Document/
    └── Some Other Document.md

~/Notes/.mirror/                                  ← hidden control plane
├── index.json                                    ← authoritative remId ↔ filepath map
├── tombstones.json                               ← recently-deleted remIds
├── last-sync.json                                ← { iso, plugin version, schema version }
└── log/                                          ← rolling sync logs (debug only)

~/Notes/_attachments/                             ← media (PDFs, audio, images extracted from RemNote)
└── ...
```

Folders are not RemNote folders (which we explicitly ignore for now per user decision); they emerge from concept/document parent-child relationships.

---

## File naming

```
<sanitized-title>.md
```

- Default: `Title Case With Spaces.md` exactly as the Rem's title appears (preserving spaces and case).
- Rationale: AI tools handle spaces fine; preserving the user's wording is more legible than aggressive slugging.
- Sanitization only strips characters illegal in file paths (`/`, `\`, `:`, etc.) — replacing with `-`.
- **Title collision** (two sibling Rems with identical title): suffix the second with ` --<rem-id-suffix>`. E.g. `Tradeoffs.md` and `Tradeoffs --7f3a2b.md`. This is rare; collisions across the whole KB are not relevant because they live in different folders.
- **Rename in RemNote** → mirror does an atomic file move and updates `index.json`. Wikilinks in other files re-render with the new title on next sync.

---

## File anatomy

```markdown
---
rem-id: rn-abc1234567def
title: Effectiveness Mindset
is-concept: false
is-document: true
created-at: 2026-04-12T09:14:33Z
updated-at: 2026-05-07T12:02:11Z
tags: [reasoning, decision-making]
references:
  - rn-aaa111
  - rn-bbb222
referenced-by:
  - rn-ccc333
sources:
  - rn-ddd444
powerups: []
slot.<code>: <json-value>
---

# Effectiveness Mindset

Brief opening paragraph or content the user wrote on this Rem.

- A non-page bullet under this Rem (regular outline content)
- Another bullet
  - Nested non-page bullet
- [[Scout Mindset Concept]] *(concept)*
  > Concepts inline-expand here. The full text of Scout Mindset Concept's
  > own `.md` is reproduced underneath, indented appropriately, so the
  > reader sees this Rem's contents in full self-contained context.
  - Inlined sub-bullets from Scout Mindset Concept
  - More inlined content
    - And so on, recursively, with concept-children continuing to expand inline
- [[The Non Effective Mindset]] *(document)*
  ↳ See linked file. Not inlined.
- [📄 Ethics 101 (Smith 2024)](../../_attachments/ethics-101-smith-2024.pdf) *(source)*
```

### Frontmatter contract

| Field | Type | Required | Meaning |
|---|---|---|---|
| `rem-id` | string | yes | Canonical Rem identity. Never edited by humans. |
| `title` | string | yes | Plain-text Rem title. |
| `is-concept` | bool | yes | True if Ctrl+Alt+C-flagged. |
| `is-document` | bool | yes | True if sidebar-document. |
| `created-at` / `updated-at` | ISO 8601 | yes | RemNote's timestamps. |
| `tags` | string[] | no | RemNote tags (the user-visible kind). |
| `references` | rem-id[] | no | Rems this one explicitly references. |
| `referenced-by` | rem-id[] | no | Backlinks. Computed by serializer. |
| `sources` | rem-id[] | no | Linked Source Rems (see "Sources" below). |
| `powerups` | code[] | no | All non-trivial powerups applied to this Rem (e.g. `research-question`). |
| `slot.<code>` | string | no | Powerup slot values, JSON-stringified. |

### Body rendering rules (key insight — concept vs document)

The body is the Rem's title as `# H1`, then the Rem's own content, then its children rendered per-type:

| Child Rem type | Rendering in parent's `.md` |
|---|---|
| **Plain bullet** (not concept, not document) | Inlined as a nested bullet at the right depth. No folder, no separate file. Recurse for its own children. |
| **Concept** (`isConcept && !isDocument`) | `- [[Title]] *(concept)*` followed by **fully-expanded inline content** — the child's own body content + its own children rendered the same way (concepts continue inlining, documents stay linked). The child *also* gets its own folder + `.md` for direct access. |
| **Document** (`isDocument`, regardless of also-being-concept) | `- [[Title]] *(document)*` plus a `↳ See linked file.` indicator. **No inline expansion.** Reader follows the wikilink. |
| **Source-tagged Rem** | `- [📄 <title>](path/to/attachment)` — link to the file in `_attachments/`. No folder, no `.md`, no inline body. |
| **Powerup-tagged Rem (Question, etc.) without concept/document flag** | Inlined as bullet with the powerup tag as a suffix: `- Question text *(research-question)*`. No folder/md. |
| **Portal / mirror Rems** | Inlined as `[[Title]] *(portal)*` with no expansion (their content lives in the original Rem). |

**Both concept-and-document edge case:** if a Rem is both `isConcept` and `isDocument`, **document rendering wins** — it's linked, not inlined. Reasoning: documents are usually heavier "container" units; inlining them everywhere they're referenced bloats parents.  *(Open Q below — flip if user disagrees.)*

### Why concepts inline-expand but documents don't

- **Concepts** are aspect-of-parent ideas: small, self-contained, meant to be read together with their parent. Inlining preserves the reader's flow.
- **Documents** are standalone container units, often heavy: a book, a paper, a long article. Inlining them everywhere they're referenced would bloat every ancestor's `.md`. Documents have their own file already; reference-and-link is enough.

This means a concept appears N+1 times in the mirror where N is its depth (in its own `.md` + each ancestor's `.md`). A document appears once (in its own `.md`); ancestors only link to it. Storage cost is bounded.

---

## Powerup tags (PermanentNote, QuestionItem, GapQuestion, etc.)

**Decision (2026-05-07):** these are not separate page-boundary categories. They are **tags/powerups** on whatever Rem the user is working with — and the Rem still lives wherever it lives in the tree, getting folder+md only if `isConcept || isDocument`.

- **PermanentNote** — not used. Notes vary in fan-in, and AI feedback derives encoding-quality. No special bucket.
- **QuestionItem / GapQuestion** — collapsed to a single tag, e.g. `research-question`, applied to the question Rem. The question Rem renders inline in its parent unless it is also flagged Concept/Document.
- **Source** — see below.
- **ConversationTranscript** — not addressed yet. Treat as ordinary Rem; if so flagged Concept/Document, follow that rule.

The tag itself surfaces as `powerups: [...]` in frontmatter, and as a `*(tag-name)*` suffix on the bullet that renders the Rem.

---

## Sources & attachments

- A Source Rem (PDF, book, etc.) is a Rem tagged with the Source powerup that points at an external file.
- **No folder, no `.md` for the Source Rem itself.** Its file lives at `~/Notes/_attachments/<filename>`.
- When referenced from a concept/document, it renders as `- [📄 Title](../../_attachments/<filename>)`.
- The parent Rem's frontmatter records `sources: [<rem-id>]` for AI consumers that want to find all sources by lookup.
- If a Source Rem has concept/document children (notes about the book), those children get their normal folder+md, placed directly under the Source's nearest concept/document ancestor's folder. The Source itself is "passed through" in the filesystem hierarchy.

---

## Reference resolution

`[[Some Title]]` in the body is **display-only**. The truth of which Rem it points to lives in the frontmatter `references:` array (rem-id list). The serializer resolves a rem-id → `[[Title]]` for human readability; consumers that need to follow links should use `references:`, not parse the body.

This means renaming a Rem in RemNote → all referring files re-serialize with the new title in their bodies, but their `references:` arrays stay valid throughout. No broken links.

If a reference points to a Rem that does not have its own `.md` file (a plain bullet inside another concept), the wikilink resolves to that bullet's nearest page-Rem ancestor's file, anchored to the bullet:

```
[[Effectiveness Mindset#a-non-page-bullet]]
```

The anchor is a slugified version of the bullet's text (lowercased, spaces → `-`, max 60 chars).

---

## Identity & the `index.json`

```json
{
  "version": 1,
  "schemaVersion": "1.0.0",
  "rems": {
    "rn-abc1234567def": {
      "filepath": "Mindsets/Effectiveness Mindset/Effectiveness Mindset.md",
      "anchorPath": null,
      "title": "Effectiveness Mindset",
      "isConcept": false,
      "isDocument": true,
      "lastSyncedAt": "2026-05-07T12:02:11Z",
      "contentHash": "sha256-..."
    },
    "rn-bullet-id-789": {
      "filepath": "Mindsets/Effectiveness Mindset/Effectiveness Mindset.md",
      "anchorPath": "a-non-page-bullet",
      "title": null,
      "lastSyncedAt": "2026-05-07T12:02:11Z",
      "contentHash": null
    }
  }
}
```

- Every Rem the plugin sees gets an entry — page-Rems get a `filepath`, inlined Rems get `filepath + anchorPath`.
- `contentHash` is over the serialized markdown; lets the daemon skip writes for unchanged content.
- Title rename → `filepath` updates → old file deleted, new file written (atomic move).

### Tombstones

When a Rem is deleted in RemNote, the file is unlinked and the rem-id is added to `tombstones.json` for ~24h to absorb out-of-order events. After expiry, tombstones drop.

---

## Sync semantics

- **Trigger:** plugin subscribes to `AppEvents.GlobalRemChanged` (and creation/deletion events). Per-Rem debounce of 2s — rapid keystrokes coalesce into one POST.
- **Granularity:** plugin posts the *page-Rem subtree* affected, not just the changed Rem. A change to an inlined bullet causes its nearest page-Rem ancestor to re-serialize. A change to a concept causes that concept's `.md` AND every ancestor concept's `.md` to re-serialize (because they all inline its expansion). A change to a document causes only that document's `.md` to re-serialize (ancestors only link to it).
- **Atomicity:** daemon writes to `<filepath>.tmp`, then `rename`. Readers (other AI tools) never see a half-written file.
- **Conflict policy:** latest write wins. Mirror is derived. If a human edits a mirror file directly, the next sync overwrites their edit. Documented loudly in `~/Notes/mirror/README.md` (auto-written by daemon on first run).
- **Crash recovery:** on daemon startup, scan `~/Notes/mirror/` for orphan files (no entry in `index.json`) and unknown rem-ids in `index.json` (no file present). Reconcile by either re-requesting from plugin or moving orphans to `~/Notes/.mirror/orphans/`.

---

## Versioning

- The mirror layout is versioned via `schemaVersion` in `index.json` and `last-sync.json`. Breaking layout changes bump the major version and are accompanied by a migration script in `bridge/migrations/`.
- The plugin tells the daemon which schema version it speaks via the `X-Mirror-Schema-Version` header on every request. Mismatch → daemon refuses the request and logs a clear error.

---

## Locked defaults (2026-05-07)

These were open in v0/v1 drafts and were locked to scaffold the bridge daemon.

1. **Title sanitization.** Preserve spaces and case. `Effectiveness Mindset.md`, not `effectiveness-mindset.md`. Only characters illegal in file paths get replaced with `-`. *(Reason: more faithful to user's wording; AI tools handle spaces fine.)*
2. **Mirror root location.** Default `~/Notes/mirror/`. Configurable via a plugin setting later — but v0.1 hardcodes the default.
3. **Multi-KB scope.** v0.1 assumes a single active KB. The bridge serves one mirror root; the plugin syncs the KB it is loaded into. Multi-KB (multiple RemNote KBs on disk → multiple mirror roots) is deferred until v0.2.
4. **Title collisions across siblings.** Disambiguator suffix ` --<rem-id-suffix>`. E.g. `Tradeoffs.md` and `Tradeoffs --7f3a2b.md`. *(Lesson learned from this user's actual KB: title-based identity is unreliable due to duplicates created during note-taking. rem-id is the only ground truth.)*

## Open questions (non-blocking, to revisit before serialization stabilizes)

1. **Concept-AND-Document Rems.** Default: render as link (document wins). Flip to "render as inline expansion (concept wins)" if user prefers. *(Affects: how `Scout Mindset Concept` — which is both flags — renders in its parent's `.md`.)*
2. **Daily Docs.** Skip the date shells but mirror notes-under-them at their natural location, OR mirror daily docs as `daily/2026-05-07.md`? Pick one before daily-doc traffic actually hits the serializer.
3. **Source attachment copying.** Copy PDFs into `_attachments/`, or symlink from RemNote's local data dir? Copy is robust; symlink saves disk.
4. **`referenced-by` (backlinks) in frontmatter.** Always-current at write time vs. compute on-demand via grep. Frontmatter is simpler for AI consumers; grep is simpler for the serializer.
5. **Powerup-tag set.** `research-question` covers QuestionItem and GapQuestion — what other tags should the plugin auto-recognize and surface in frontmatter? Defer to a plugin setting.
