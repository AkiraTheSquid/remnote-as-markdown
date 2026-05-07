import { ReactRNPlugin } from '@remnote/plugin-sdk';
import { getStatus, postUpsert, postReplace, postExec, BridgeRequestError } from '../lib/bridge';
import { findNearestPageAncestor, buildIncomingRem, isPageRem } from '../lib/serialize';

export async function registerPluginCommands(plugin: ReactRNPlugin): Promise<void> {
  await plugin.app.registerCommand({
    id: 'rnasmd-bridge-status',
    name: 'RemNote-as-Markdown: Check bridge status',
    description: 'Pings the local bridge daemon and shows its health.',
    action: async () => {
      try {
        const s = await getStatus(plugin);
        const last = s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString() : 'never';
        await plugin.app.toast(
          `Bridge OK · schema ${s.schemaVersion} · root ${s.mirrorRoot} · ${s.fileCount} file(s) · last sync ${last}`
        );
      } catch (err) {
        if (err instanceof BridgeRequestError) {
          await plugin.app.toast(`Bridge error (${err.httpStatus || 'no-conn'}): ${err.message}`);
        } else {
          await plugin.app.toast(`Bridge error: ${(err as Error).message}`);
        }
      }
    },
  });

  await plugin.app.registerCommand({
    id: 'rnasmd-sync-focused',
    name: 'RemNote-as-Markdown: Sync focused Rem',
    description: 'Walks to the nearest page-Rem ancestor of the focused Rem and syncs it.',
    action: async () => {
      const focused = await plugin.focus.getFocusedRem();
      if (!focused) {
        await plugin.app.toast('No focused Rem.');
        return;
      }
      const pageRem = await findNearestPageAncestor(plugin, focused);
      if (!pageRem) {
        await plugin.app.toast('No page-Rem ancestor (concept or document) found.');
        return;
      }
      const payload = await buildIncomingRem(plugin, pageRem);
      try {
        await postUpsert(plugin, [payload]);
        await plugin.app.toast(`Synced "${payload.title}".`);
      } catch (err) {
        await plugin.app.toast(`Sync failed: ${(err as Error).message}`);
      }
    },
  });

  await plugin.app.registerCommand({
    id: 'rnasmd-sync-all',
    name: 'RemNote-as-Markdown: Sync entire KB',
    description:
      'Full-replacement sync. Writes every page-Rem (concept or document) and deletes any mirror file no longer in the KB.',
    action: async () => {
      console.log('[rnasmd] sync-all: starting');
      await plugin.app.toast('Sync starting — fetching all Rems…');
      const all = await plugin.rem.getAll();
      console.log(`[rnasmd] sync-all: getAll returned ${all.length} Rems`);
      const pageRems: typeof all = [];
      for (let i = 0; i < all.length; i++) {
        const r = all[i];
        if (!r) continue;
        try {
          if (await isPageRem(r)) pageRems.push(r);
        } catch (err) {
          console.warn(`[rnasmd] isPageRem threw for rem ${r._id}`, err);
        }
        if (i % 50 === 0)
          console.log(`[rnasmd] filtering ${i}/${all.length} (page-rems so far: ${pageRems.length})`);
      }
      await plugin.app.toast(`Found ${pageRems.length} page-Rem(s) in KB. Building payload…`);
      const payloads = await Promise.all(pageRems.map((r) => buildIncomingRem(plugin, r)));
      console.log(`[rnasmd] sync-all: posting ${payloads.length} rems to /v1/mirror/replace`);
      try {
        const resp = await postReplace(plugin, payloads);
        const wrote = resp.written.filter((w) => !w.skipped).length;
        const same = resp.written.filter((w) => w.skipped).length;
        console.log(`[rnasmd] sync-all: done w=${wrote} s=${same} removed=${resp.removed}`);
        await plugin.app.toast(
          `Sync done · ${wrote} written · ${same} unchanged · ${resp.removed} orphan(s) removed`
        );
      } catch (err) {
        console.warn('[rnasmd] sync-all failed', err);
        await plugin.app.toast(`Sync failed: ${(err as Error).message}`);
      }
    },
  });

  await plugin.app.registerCommand({
    id: 'rnasmd-claude-version',
    name: 'RemNote-as-Markdown: Check Claude CLI',
    description: 'Runs `claude --version` in the mirror folder via the bridge. Health check for the Claude CLI plumbing.',
    action: async () => {
      try {
        const result = await postExec(plugin, ['--version'], { timeoutMs: 10_000 });
        const v = result.stdout.trim() || result.stderr.trim() || '(no output)';
        if (result.exitCode === 0) {
          await plugin.app.toast(`Claude CLI: ${v} · cwd ${result.cwd}`);
        } else {
          await plugin.app.toast(`Claude CLI exited ${result.exitCode}: ${v}`);
        }
      } catch (err) {
        await plugin.app.toast(`Claude check failed: ${(err as Error).message}`);
      }
    },
  });

  await plugin.app.registerCommand({
    id: 'rnasmd-claude-pwd',
    name: 'RemNote-as-Markdown: Claude — print working directory',
    description: 'Asks Claude (via `claude --print`) what its current working directory is. Confirms the bridge spawned it inside the mirror folder.',
    action: async () => {
      try {
        const result = await postExec(
          plugin,
          ['--print', 'What is your current working directory? Answer in one line.'],
          { timeoutMs: 60_000 }
        );
        const out = result.stdout.trim() || result.stderr.trim() || '(no output)';
        console.log('[rnasmd] claude pwd result', result);
        await plugin.app.toast(
          result.exitCode === 0
            ? `Claude says: ${out.slice(0, 200)}`
            : `Claude exited ${result.exitCode}: ${out.slice(0, 200)}`
        );
      } catch (err) {
        await plugin.app.toast(`Claude exec failed: ${(err as Error).message}`);
      }
    },
  });
}
