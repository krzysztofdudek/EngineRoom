import { dirname } from 'node:path';
import { folder, isNoRoom, remove, secretIn, writeFirm } from '../../../careful/files.ts';
import { isServiceKey, type WholePath } from '../../../shared/domain/texts.ts';
import type { ServiceKeyFile } from '../../ports/service-key.ts';

/** Twice what a key can have, so that there is room for white space. A longer file is no key. */
const MOST = 1_000;

/** The file at this path. The script `rented/picture` reads the same one. */
export const serviceKeyAt = (path: WholePath): ServiceKeyFile => ({
  async read() {
    const said = await secretIn(path, MOST + 1);
    if (typeof said === 'string') return said === 'absent' || said === 'could not ask' ? said : 'no-key';
    const key = new TextDecoder().decode(said).trim();
    return said.length <= MOST && isServiceKey(key) ? { key: () => key } : 'no-key';
  },
  async write(key) {
    const beside = `${path}.new`;
    try {
      await folder(dirname(path), 0o700);
      // What was left there could be open to others while the key is written into it.
      await remove(beside);
      try { await writeFirm(path, `${key}\n`, 0o600); } finally { await remove(beside); }
      return 'kept';
    } catch (error) {
      if (isNoRoom(error)) return 'no-room';
      return 'could not ask';
    }
  },
});
