import { remove, secretIn, secretsIn } from '../../../careful/files.ts';
import { isName, type WholePath } from '../../../shared/domain/texts.ts';
import { keyOf, keysOf, type Key, type NoKey } from '../../domain/key.ts';
import type { KeyFiles } from '../../ports/keys.ts';

/** One byte more than a key has, so that a longer file is seen to be none. */
const MOST = 33;
async function one(path: string): Promise<Key | NoKey> {
  const said = await secretIn(path, MOST);
  return typeof said === 'string' ? said === 'no file' ? 'no-key' : said : keyOf(said) ?? 'no-key';
}
export const keyFiles: KeyFiles = {
  one: (path: WholePath) => one(path),
  async all(folder) {
    const names = await secretsIn(folder);
    if (typeof names === 'string') return names === 'no file' ? 'no-key' : names;
    // An editor and a Mac leave files behind whose names begin with a point.
    return keysOf(await Promise.all(names.filter((name) => !name.startsWith('.')).filter(isName).map(async (name) => ({ name, key: await one(`${folder}/${name}`) }))));
  },
  async drop(folder, name) {
    const names = await secretsIn(folder);
    if (typeof names === 'string') return names === 'absent' ? 'gone' : 'could not ask';
    // A name comes from outside, and only what stands in this very folder may go.
    if (!names.includes(name)) return 'gone';
    try { await remove(`${folder}/${name}`); return 'gone'; } catch { /* The disk takes no change, so the key is still there, and whoever asked hears so. */ return 'could not ask'; }
  },
};
