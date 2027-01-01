import type { SettingsFile } from '../../../src/talk/ports/settings.ts';

/** `lies()` is what lies there at the moment, and `puts` lays something else there. Without it the disk takes no change. */
export const inventedSettings = (lies: () => string | 'absent' | 'could not ask', puts?: (text: string) => void): SettingsFile => ({
  async read() { const now = lies(); return now === 'absent' || now === 'could not ask' ? now : { text: now }; },
  async write(text) { if (!puts || lies() === 'absent') return 'could not ask'; puts(text); return 'kept'; },
  async make(text) { if (!puts || lies() !== 'absent') return 'could not ask'; puts(text); return 'kept'; },
});
