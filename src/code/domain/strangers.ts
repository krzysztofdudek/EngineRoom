// What is about to leave and may be of somebody else: it says a word of theirs, nobody can look into it, or they have the same files.
import type { Held } from '../../shared/domain/held.ts';
import { joinedBytes } from './exported.ts';

/** Letters of any size, and an accent as one sign or as two. */
const plain = (text: string) => text.normalize('NFC').toLowerCase();
export const says = (text: string, words: readonly string[]): boolean => { const small = words.length ? plain(text) : ''; return words.some((word) => small.includes(plain(word))); };

/** Twice as much as the longest word has, in two bytes for a sign. */
const AGAIN = 1_024;
/** Looks through one file, piece by piece. A text with two bytes for a sign can begin at an odd place of a file. */
export function lookForWords(words: readonly string[]): (piece: Uint8Array) => boolean {
  const [one, two] = [new TextDecoder(), new TextDecoder('utf-16le')];
  let before: Uint8Array = new Uint8Array(0);
  return (piece) => {
    const bytes = joinedBytes([before, piece]);
    before = bytes.slice(-AGAIN);
    return says(one.decode(bytes), words) || (bytes.includes(0) && [0, 1].some((from) => says(two.decode(bytes.subarray(from)), words)));
  };
}

const PACKED = /\.(docx?|docm|dotx?|xlsx?|xlsm|xlsb|pptx?|pptm|ppsx?|od[tsp]|pdf|msg|pages|numbers|key|zip|gz|tgz|bz2|xz|zst|7z|rar)$/i;
/** `PK`, gzip, `%PDF`, the old documents of an office, xz, bzip2, zstd, 7z and `Rar!`. */
const BEGINS = [[0x50, 0x4b, 3, 4], [0x1f, 0x8b], [0x25, 0x50, 0x44, 0x46], [0xd0, 0xcf, 0x11, 0xe0], [0xfd, 0x37, 0x7a, 0x58], [0x42, 0x5a, 0x68], [0x28, 0xb5, 0x2f, 0xfd], [0x37, 0x7a, 0xbc, 0xaf], [0x52, 0x61, 0x72, 0x21]];
/** A document or an archive says nothing to somebody who reads its bytes. `begins` are the first four. */
export const isPacked = (name: string, begins: Uint8Array): boolean => PACKED.test(name) || BEGINS.some((signs) => signs.every((sign, at) => begins[at] === sign));

/** Fonts and licences lie in many projects, and say nothing about where the rest comes from. */
export const isEverywhere = (name: string): boolean => /\.(woff2?|ttf|otf)$|(^|\/)(OFL|LICEN[CS]E)[^/]*$/.test(name);
/** A smaller file has the same few words in many projects. */
export const ALIKE_FROM = 200;

/** Git's numbers of the files that somebody ever held, and of their commits. */
export type Numbers = { readonly files: ReadonlySet<string>; readonly commits: ReadonlySet<string> };
/** The files that both have, out of how many that can be compared. */
export type Shared = { readonly files: readonly string[]; readonly of: number; readonly hasCommit: boolean };
/** Nothing when the two cannot be compared: Git has two ways to count, and a file has another number in each. */
export function sharedWith({ files, commits }: Numbers, held: Held): Shared | null {
  const lengths = new Set([...files, ...commits].map(({ length }) => length));
  const mine = held.files[0]?.number ?? held.commits[0];
  if (mine !== undefined && lengths.size && !(lengths.size === 1 && lengths.has(mine.length))) return null;
  const all = held.files.filter(({ name, bytes }) => bytes > ALIKE_FROM && !isEverywhere(name));
  return { files: all.filter(({ number }) => files.has(number)).map(({ name }) => name), of: all.length, hasCommit: commits.size > 0 && held.commits.some((one) => commits.has(one)) };
}
/** A repository under another name shares most of its files with the first one, or its history. A page or two that were written elsewhere are no copy. */
export const isCopy = ({ files, of, hasCommit }: Shared): boolean => hasCommit || (files.length > 0 && files.length * COPIES_FROM >= of);
const COPIES_FROM = 4;
