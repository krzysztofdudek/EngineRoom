import type { Name } from '../../../src/shared/domain/texts.ts';
import { keyOf, keysOf, type Key, type NoKey } from '../../../src/talk/domain/key.ts';
import type { KeyFiles } from '../../../src/talk/ports/keys.ts';

export type Lies = { readonly bytes: Uint8Array; /** Another account can open it. */ readonly open?: boolean };
/** A folder with keys. `files` has whole paths, a disk that is `isFixed` takes no change, and `open` says of the folder what it says of a file. */
export function inventedKeys(files: Map<string, Lies>, open: () => boolean = () => false, isFixed: () => boolean = () => false): KeyFiles {
  const read = (path: string): Key | NoKey => { const it = files.get(path); return !it ? 'absent' : it.open ? 'open-to-others' : keyOf(it.bytes) ?? 'no-key'; };
  return {
    one: async (path) => read(path),
    async all(folder) {
      const names = [...files.keys()].filter((path) => path.startsWith(`${folder}/`)).map((path) => path.slice(folder.length + 1));
      if (!names.length) return 'absent';
      return open() ? 'open-to-others' : keysOf(names.filter((name) => !name.startsWith('.')).map((name) => ({ name: name as Name, key: read(`${folder}/${name}`) })));
    },
    async drop(folder, name) {
      if (![...files.keys()].some((path) => path.startsWith(`${folder}/`))) return 'gone';
      if (open()) return 'could not ask';
      if (name.includes('/') || !files.has(`${folder}/${name}`)) return 'gone';
      if (isFixed()) return 'could not ask';
      files.delete(`${folder}/${name}`);
      return 'gone';
    },
  };
}
