import { ReactRNPlugin } from '@remnote/plugin-sdk';
import {
  SETTING_BRIDGE_URL,
  SETTING_BRIDGE_TOKEN,
  SETTING_KB_STORAGE_PATH,
  SETTING_MIRROR_ROOT,
  DEFAULT_BRIDGE_URL,
} from '../lib/consts';

export async function registerPluginSettings(plugin: ReactRNPlugin): Promise<void> {
  await plugin.settings.registerStringSetting({
    id: SETTING_BRIDGE_URL,
    title: 'Bridge URL',
    description:
      'URL of the local remnote-as-markdown bridge daemon. Default is fine unless you changed the port.',
    defaultValue: DEFAULT_BRIDGE_URL,
  });
  await plugin.settings.registerStringSetting({
    id: SETTING_BRIDGE_TOKEN,
    title: 'Bridge token',
    description:
      'Auth token from the bridge daemon. Get it via: cat ~/.config/remnote-as-markdown/token. Required.',
    defaultValue: '',
  });
  await plugin.settings.registerStringSetting({
    id: SETTING_KB_STORAGE_PATH,
    title: 'RemNote local storage path',
    description:
      'Absolute path to the RemNote knowledge base data folder for THIS KB (the one containing remnote.db). Example: /home/stellar-thread/remnote/remnote-69b31e25a7c99001d439e39c. Used by the bridge for fast bulk sync via direct SQLite read; leave blank to disable.',
    defaultValue: '',
  });
  await plugin.settings.registerStringSetting({
    id: SETTING_MIRROR_ROOT,
    title: 'Markdown mirror folder',
    description:
      'Absolute path where the markdown mirror should live. Files appear at <this>/<title>.md, control files at <this>/.mirror/. Leave blank to use the bridge default (~/Notes/mirror).',
    defaultValue: '',
  });
}
