import { readFile, realpath } from 'node:fs/promises';
import { changedAt, write } from '../../../careful/files.ts';
import type { SettingsFile } from '../../ports/settings.ts';

/** The file at this path. */
export const settingsAt = (path: string): SettingsFile => ({
  async read() {
    try { return { text: await readFile(path, 'utf8') }; } catch (error) { return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'absent' : 'could not ask'; }
  },
  async write(text) {
    try { await write(await realpath(path), text, 0o600); return 'kept'; } catch { /* What stands there stays as it is, and whoever asked hears so. */ return 'could not ask'; }
  },
  async make(text) {
    try { if (await changedAt(path) !== null) return 'could not ask'; await write(path, text, 0o600); return 'kept'; } catch { /* Nothing lies there then, as before. */ return 'could not ask'; }
  },
});
