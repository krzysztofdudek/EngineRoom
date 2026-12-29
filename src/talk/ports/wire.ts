import type { End } from '../../passage/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Key, Trouble } from '../domain/key.ts';

/** The key of a name, for whoever may come in under it. */
export type KeyOf = (name: string) => Key | undefined;
/** The way from a computer to the queue. The queue hangs the door and knocks nowhere. Both ends prove that they have the same key. */
export type Wire = {
  /** Hands over whoever proves the key of a name, with that name, until the function that comes back is called. Whoever else comes is closed without a word, and nobody hears why. */
  hang(keyOf: KeyOf, comes: (end: End, of: Name) => void): Promise<(() => void) | 'could not ask'>;
  /** With the name and the key of this computer. */
  knock(): Promise<End | Trouble | 'could not ask'>;
};
