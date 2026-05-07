import { ReactRNPlugin } from '@remnote/plugin-sdk';
import { getStatus, postUpsert, postReplace, BridgeRequestError } from '../lib/bridge';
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
}
