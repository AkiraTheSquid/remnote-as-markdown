import { mkdirSync, writeFileSync, readFileSync, renameSync, existsSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';

export function hashContent(content: string): string {
  return 'sha256-' + createHash('sha256').update(content, 'utf8').digest('hex').slice(0, 32);
}

/**
 * Atomic write: write to <path>.tmp, then rename. Readers never see a half-written file.
 * Returns true if the file was actually rewritten, false if it was already byte-identical.
 */
export function atomicWriteIfChanged(filepath: string, content: string): boolean {
  mkdirSync(dirname(filepath), { recursive: true });
  if (existsSync(filepath)) {
    try {
      const existing = readFileSync(filepath, 'utf8');
      if (existing === content) return false;
    } catch {
      /* fall through to write */
    }
  }
  const tmp = filepath + '.tmp';
  writeFileSync(tmp, content, 'utf8');
  renameSync(tmp, filepath);
  return true;
}

export function deleteIfExists(filepath: string): boolean {
  if (existsSync(filepath)) {
    unlinkSync(filepath);
    return true;
  }
  return false;
}
