import type { Name } from '../../shared/domain/texts.ts';

/** What one computer and the queue both know, and nobody else. Its bytes stand behind a function, so that no output and no JSON of whatever holds it can show them. */
export type Key = { bytes(): Uint8Array };
const LENGTH = 32;
export const keyOf = (bytes: Uint8Array): Key | undefined => { const own = Uint8Array.from(bytes); return own.length === LENGTH ? { bytes: () => own } : undefined; };
export const isSame = (a: Key, b: Key): boolean => Buffer.compare(a.bytes(), b.bytes()) === 0;

/** `open-to-others`: another account may read it, or change what stands there. `no-key`: it does not hold 32 bytes, or is no ordinary file. `not-its-own`: another computer has the same one. */
export type NoKey = 'absent' | 'open-to-others' | 'no-key' | 'could not ask';
/**
 * Why the queue does not let this computer in or does not understand it, until a person mends that. `key-…`: the key here, and
 * `key-refused`: the queue has another one for this computer, or none. `other-name`: it knows the computer of that key under another name.
 */
export const TROUBLES = ['key-absent', 'key-open-to-others', 'key-wrong', 'key-unread', 'key-refused', 'other-name', 'too-far-apart'] as const;
export type Trouble = (typeof TROUBLES)[number];
export const troubleOf = (key: NoKey): Trouble => ({ absent: 'key-absent', 'open-to-others': 'key-open-to-others', 'no-key': 'key-wrong', 'could not ask': 'key-unread' } as const)[key];
export type Keys = { readonly keys: ReadonlyMap<string, Key>; readonly wrong: readonly { readonly name: Name; readonly why: Exclude<NoKey, 'absent'> | 'not-its-own' }[] };
/** Two computers with one key could each take the name of the other, so neither has any. */
export function keysOf(found: readonly { readonly name: Name; readonly key: Key | NoKey }[]): Keys {
  const [keys, wrong]: [Map<string, Key>, Keys['wrong'][number][]] = [new Map(), []];
  for (const { name, key } of found) {
    if (key === 'absent') continue;
    if (typeof key === 'string') wrong.push({ name, why: key });
    else if (found.some((one) => one.name !== name && typeof one.key === 'object' && isSame(one.key, key))) wrong.push({ name, why: 'not-its-own' });
    else keys.set(name, key);
  }
  return { keys, wrong };
}
