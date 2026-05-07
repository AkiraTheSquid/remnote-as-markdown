import { homedir } from 'node:os';
import { join } from 'node:path';

export const PORT = 7821;
export const HOST = '127.0.0.1';
export const SCHEMA_VERSION = '1.0.0';

export const MIRROR_ROOT = join(homedir(), 'Notes', 'mirror');
export const MIRROR_CONTROL_DIR = join(homedir(), 'Notes', '.mirror');
export const ATTACHMENTS_DIR = join(homedir(), 'Notes', '_attachments');

export const CONFIG_DIR = join(homedir(), '.config', 'remnote-as-markdown');
export const TOKEN_PATH = join(CONFIG_DIR, 'token');

export const STARTED_AT = new Date().toISOString();
