import { readdirSync, statSync, rmdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

const CONTROL_FOLDER = '.mirror';

/** Recursively list every .md file under root, skipping the .mirror control dir. */
export function listAllMarkdownFiles(root: string): string[] {
  const out: string[] = [];
  walk(resolve(root), out);
  return out;
}

function walk(dir: string, out: string[]): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (name === CONTROL_FOLDER) continue;
    const full = join(dir, name);
    let stat;
    try {
      stat = statSync(full);
    } catch {
      continue;
    }
    if (stat.isDirectory()) walk(full, out);
    else if (stat.isFile() && name.endsWith('.md')) out.push(full);
  }
}

/**
 * Best-effort: walk up from `path` to `root`, removing each directory if it's empty.
 * Stops at the first non-empty dir or when it reaches `root`.
 */
export function pruneEmptyDirsUpTo(path: string, root: string): void {
  const rootResolved = resolve(root);
  let current = resolve(path);
  while (current.startsWith(rootResolved + sep) && current !== rootResolved) {
    try {
      rmdirSync(current);
    } catch {
      return;
    }
    current = current.split(sep).slice(0, -1).join(sep);
  }
}
