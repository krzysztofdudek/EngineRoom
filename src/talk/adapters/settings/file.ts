import { readFile, realpath } from 'node:fs/promises';
import { write } from '../../../careful/files.ts';
import type { SettingsFile } from '../../ports/settings.ts';

/** The file at this path. */
export const settingsAt = (path: string): SettingsFile => ({
  async read() {
    try { return { text: await readFile(path, 'utf8') }; } catch (error) { return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'absent' : 'could not ask'; }
  },
  async write(text) {
    try { await write(await realpath(path), text, 0o600); return 'kept'; } catch { /* What stands there stays as it is, and whoever asked hears so. */ return 'could not ask'; }
  },
});
