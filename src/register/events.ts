import { ReactRNPlugin, AppEvents } from '@remnote/plugin-sdk';
import { findNearestPageAncestor, buildIncomingRem } from '../lib/serialize';
import { postUpsert, BridgeRequestError } from '../lib/bridge';
import { makeKeyedDebouncer } from '../lib/debounce';

const DEBOUNCE_MS = 2000;

export function registerEventListeners(plugin: ReactRNPlugin): void {
  const flushPageRem = async (pageRemId: string): Promise<void> => {
    const pageRem = await plugin.rem.findOne(pageRemId);
    if (!pageRem) return;
    const payload = await buildIncomingRem(plugin, pageRem);
    try {
      await postUpsert(plugin, [payload]);
      console.log(`[rnasmd] synced ${pageRemId} (${payload.title})`);
    } catch (err) {
      if (err instanceof BridgeRequestError) {
        console.warn(`[rnasmd] sync failed for ${pageRemId}: ${err.message}`);
      } else {
        console.warn('[rnasmd] sync threw', err);
      }
    }
  };

  const debouncedFlush = makeKeyedDebouncer(flushPageRem, DEBOUNCE_MS);

  plugin.event.addListener(AppEvents.GlobalRemChanged, undefined, async (data: { remId?: string }) => {
    const remId = data?.remId;
    if (!remId) return;
    const rem = await plugin.rem.findOne(remId);
    if (!rem) return;
    const pageAncestor = await findNearestPageAncestor(plugin, rem);
    if (!pageAncestor) return;
    debouncedFlush(pageAncestor._id, pageAncestor._id);
  });
}
