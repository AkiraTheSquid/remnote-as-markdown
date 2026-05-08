import { resolveMirrorRoot, loadIndex } from '../lib/mirror.js';

export function runWhere(): void {
  const root = resolveMirrorRoot();
  console.log(root);
  try {
    const idx = loadIndex(root);
    const count = Object.keys(idx.rems).length;
    console.error(`(${count} tracked rem${count === 1 ? '' : 's'}, schema ${idx.schemaVersion})`);
  } catch (err) {
    console.error(`(no index loadable: ${(err as Error).message})`);
  }
}
