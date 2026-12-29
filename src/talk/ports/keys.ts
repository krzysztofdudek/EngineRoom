import type { Name, WholePath } from '../../shared/domain/texts.ts';
import type { Key, Keys, NoKey } from '../domain/key.ts';

/** Keys as they lie on the disk, each in a file that only this account can open. */
export type KeyFiles = {
  one(path: WholePath): Promise<Key | NoKey>;
  /** The keys of all computers. A file has the name of its computer, and the folder is open to this account alone. */
  all(folder: WholePath): Promise<Keys | NoKey>;
  /** Has this computer no key any more, whatever its file held. */
  drop(folder: WholePath, name: Name): Promise<'gone' | 'could not ask'>;
};
