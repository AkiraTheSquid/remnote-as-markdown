import type { IncomingRem, RemKind } from '../types.js';

export type RenderMode = 'concept-only' | 'full';

const INDENT = '  ';

function deriveKind(rem: IncomingRem): RemKind {
  if (rem.kind) return rem.kind;
  if (rem.isDocument) return 'document';
  if (rem.isConcept) return 'concept';
  return 'bullet';
}

function singleLineText(s: string | undefined): string {
  return (s ?? '').replace(/\n+/g, ' ').trim();
}

function indentBlock(text: string, depth: number): string {
  const pad = INDENT.repeat(depth);
  return text
    .split('\n')
    .map((line) => (line ? pad + line : line))
    .join('\n');
}

function renderFrontmatter(rem: IncomingRem): string {
  const lines: string[] = ['---'];
  lines.push(`rem-id: ${rem.id}`);
  lines.push(`title: ${JSON.stringify(rem.title ?? '')}`);
  lines.push(`is-concept: ${rem.isConcept ? 'true' : 'false'}`);
  lines.push(`is-document: ${rem.isDocument ? 'true' : 'false'}`);
  if (rem.createdAt) lines.push(`created-at: ${rem.createdAt}`);
  if (rem.updatedAt) lines.push(`updated-at: ${rem.updatedAt}`);
  if (rem.parentId) lines.push(`parent-id: ${rem.parentId}`);
  if (rem.tags && rem.tags.length > 0)
    lines.push(`tags: [${rem.tags.map((s) => JSON.stringify(s)).join(', ')}]`);
  if (rem.powerups && rem.powerups.length > 0)
    lines.push(`powerups: [${rem.powerups.map((s) => JSON.stringify(s)).join(', ')}]`);
  if (rem.references && rem.references.length > 0) {
    lines.push('references:');
    for (const ref of rem.references) {
      // Quoted scalar so YAML doesn't choke on `[[`. Each entry is an Obsidian-resolvable wikilink.
      lines.push(`  - ${JSON.stringify(`[[${ref.title}]]`)}`);
    }
  }
  if (rem.slots) {
    for (const [k, v] of Object.entries(rem.slots))
      lines.push(`slot.${k}: ${JSON.stringify(v)}`);
  }
  lines.push('---');
  return lines.join('\n');
}

/**
 * Render a child Rem at a given indent depth.
 *
 * Rules:
 * - bullet  → inline as `- text`, recurse into its children at depth+1.
 * - source  → render as `- [📄 title](path)` (path resolution deferred to v0.2 source impl).
 * - concept → ALWAYS inline-expand: `- [[Title]] *(concept)*` followed by indented body + recursion.
 * - document → if mode='full' inline-expand same as concept; if mode='concept-only' render as link only.
 */
function renderChild(rem: IncomingRem, depth: number, mode: RenderMode): string {
  const kind = deriveKind(rem);
  const plainTitle = singleLineText(rem.title) || '(untitled)';
  // Bullet body keeps inline `[[refs]]` from the plugin walker. Wikilink targets use plainTitle.
  const bulletBody = singleLineText(rem.richTitle ?? rem.title) || '(untitled)';
  const pad = INDENT.repeat(depth);

  if (kind === 'bullet') {
    const lines: string[] = [`${pad}- ${bulletBody}`];
    for (const c of rem.children ?? []) lines.push(renderChild(c, depth + 1, mode));
    return lines.join('\n');
  }

  if (kind === 'source') {
    return `${pad}- [📄 ${plainTitle}](#source-attachment-pending)`;
  }

  // page-Rem: concept or document
  const shouldExpand = kind === 'concept' || (kind === 'document' && mode === 'full');
  const tag = kind === 'concept' ? '*(concept)*' : '*(document)*';
  if (!shouldExpand) {
    return [`${pad}- [[${plainTitle}]] ${tag}`, `${pad}${INDENT}↳ See linked file.`].join('\n');
  }

  const lines: string[] = [`${pad}- [[${plainTitle}]] ${tag}`];
  for (const c of rem.children ?? []) lines.push(renderChild(c, depth + 1, mode));
  return lines.join('\n');
}

export function serializeRemToMarkdown(rem: IncomingRem, mode: RenderMode): string {
  const parts: string[] = [];
  parts.push(renderFrontmatter(rem));
  parts.push('');
  parts.push(`# ${rem.title ?? '(untitled)'}`);
  if (rem.text && rem.text.trim()) {
    parts.push('');
    parts.push(rem.text.trim());
  }
  if (rem.children && rem.children.length > 0) {
    parts.push('');
    for (const c of rem.children) parts.push(renderChild(c, 0, mode));
  }
  parts.push('');
  return parts.join('\n');
}
