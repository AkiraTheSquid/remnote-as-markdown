import type { IncomingRem } from '../types.js';

function indentBullet(text: string, depth: number): string {
  const indent = '  '.repeat(depth);
  return `${indent}- ${text}`;
}

function renderInlineChildren(children: IncomingRem[] | undefined, depth: number): string[] {
  if (!children || children.length === 0) return [];
  const lines: string[] = [];
  for (const child of children) {
    const titleLine = (child.text ?? child.title ?? '').replace(/\n+/g, ' ').trim();
    lines.push(indentBullet(titleLine || '(empty)', depth));
    if (child.children && child.children.length > 0) {
      lines.push(...renderInlineChildren(child.children, depth + 1));
    }
  }
  return lines;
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
  if (rem.tags && rem.tags.length > 0) lines.push(`tags: [${rem.tags.map((s) => JSON.stringify(s)).join(', ')}]`);
  if (rem.powerups && rem.powerups.length > 0)
    lines.push(`powerups: [${rem.powerups.map((s) => JSON.stringify(s)).join(', ')}]`);
  if (rem.references && rem.references.length > 0) {
    lines.push('references:');
    for (const ref of rem.references) lines.push(`  - ${ref}`);
  }
  if (rem.slots) {
    for (const [k, v] of Object.entries(rem.slots)) {
      lines.push(`slot.${k}: ${JSON.stringify(v)}`);
    }
  }
  lines.push('---');
  return lines.join('\n');
}

/** v0.1 minimal serializer — frontmatter + H1 + Rem text + flat bullets for any descendants. */
export function serializeRemToMarkdown(rem: IncomingRem): string {
  const parts: string[] = [];
  parts.push(renderFrontmatter(rem));
  parts.push('');
  parts.push(`# ${rem.title ?? '(untitled)'}`);
  if (rem.text && rem.text.trim()) {
    parts.push('');
    parts.push(rem.text.trim());
  }
  const childLines = renderInlineChildren(rem.children, 0);
  if (childLines.length > 0) {
    parts.push('');
    parts.push(...childLines);
  }
  parts.push('');
  return parts.join('\n');
}
