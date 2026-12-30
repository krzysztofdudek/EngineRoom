import { isServiceKey } from '../../../src/shared/domain/texts.ts';
import type { ServiceKeyFile } from '../../../src/rent/ports/service-key.ts';

/** The file with the key of the renting service on an invented disk. */
export function inventedServiceKey() {
  let lies: { readonly text: string; readonly open: boolean } | null = null;
  let fault: 'no-room' | 'could not ask' | null = null;
  const file: ServiceKeyFile = {
    async read() {
      if (fault === 'could not ask') return fault;
      if (!lies) return 'absent';
      const key = lies.text.trim();
      return !lies.open && isServiceKey(key) ? { key: () => key } : 'no-key';
    },
    async write(key) {
      if (fault) return fault;
      lies = { text: `${key}\n`, open: false };
      return 'kept';
    },
  };
  return {
    file,
    /** A person writes it, or takes it away. */
    puts(text: string | null, open = false) { lies = text === null ? null : { text, open }; },
    /** The disk has no room, or gives nobody the file. */
    fails(how: typeof fault) { fault = how; },
    get text() { return lies?.text ?? null; },
  };
}
