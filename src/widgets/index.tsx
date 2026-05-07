import { declareIndexPlugin, ReactRNPlugin } from '@remnote/plugin-sdk';
import '../style.css';
import { registerPluginSettings } from '../register/settings';
import { registerPluginCommands } from '../register/commands';
import { registerEventListeners } from '../register/events';

async function onActivate(plugin: ReactRNPlugin): Promise<void> {
  console.log('🪞 remnote-as-markdown onActivate');
  await registerPluginSettings(plugin);
  await registerPluginCommands(plugin);
  registerEventListeners(plugin);
}

async function onDeactivate(_plugin: ReactRNPlugin): Promise<void> {
  console.log('🪞 remnote-as-markdown onDeactivate');
}

declareIndexPlugin(onActivate, onDeactivate);
