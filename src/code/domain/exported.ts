// Reads what `git fast-export` prints: every file and every message of some commits, each file once, and then where it lies.
import { isCommitNumber, type CommitNumber } from '../../shared/domain/texts.ts';

/**
 * A piece of a file that would leave, or where that file lies, which comes after its pieces. `file` is a number of this look, and a file
 * can lie in several places. The message of a commit lies nowhere, `''`.
 */
export type Leaving = { readonly file: number; readonly piece: Uint8Array } | { readonly file: number; readonly lies: string } | Through;
/** All that these commits and those before them hold has come by now. Only where Git was asked for the numbers of its commits, and never of the last one: what follows it says that it is whole. */
export type Through = { readonly through: readonly CommitNumber[] };
/** What Git prints, as it comes. */
export type Printed = AsyncIterable<Uint8Array | 'could not ask'>;

const LF = 10;
const textOf = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
export function joinedBytes(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

/** Git writes a name with odd signs between quotes, its bytes as three digits of eight. */
export function unquoted(name: string): string {
  if (!name.startsWith('"')) return name;
  const signs: Readonly<Record<string, number>> = { a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13, '"': 34, '\\': 92 };
  const bytes: Uint8Array[] = [];
  for (const [whole, digits, sign] of name.slice(1, -1).matchAll(/\\([0-7]{3})|\\([abtnvfr"\\])|[^\\]+/g)) {
    bytes.push(digits !== undefined ? Uint8Array.of(Number.parseInt(digits, 8)) : sign !== undefined ? Uint8Array.of(signs[sign] as number) : new TextEncoder().encode(whole));
  }
  return textOf(joinedBytes(bytes));
}

/** `cut` when it broke off in the middle of something, or says a line that nobody knows here. Whoever stops reading ends the source too. */
export async function* leavingIn(source: Printed): AsyncGenerator<Leaving | 'cut'> {
  const come = source[Symbol.asyncIterator]();
  try { yield* readIn(come); } finally { await come.return?.(); }
}
async function* readIn(come: AsyncIterator<Uint8Array | 'could not ask'>): AsyncGenerator<Leaving | 'cut'> {
  let held: Uint8Array = new Uint8Array(0);
  let broke = false;
  const more = async () => { const next = await come.next(); if (next.done) return false; if (next.value === 'could not ask') { broke = true; return false; } held = held.length ? joinedBytes([held, next.value]) : next.value; return true; };
  /** Nothing at the end. */
  async function line(): Promise<string | undefined> {
    let end = held.indexOf(LF);
    while (end < 0) { const from = held.length; if (!await more()) return undefined; end = held.indexOf(LF, from); }
    const text = textOf(held.subarray(0, end));
    held = held.subarray(end + 1);
    return text;
  }
  /** The messages have numbers below zero, so that they are never taken for a file. */
  let [file, message, isFile] = [0, 0, false];
  /** Its commits by the numbers of this look, and those that no other one stands on yet. */
  const [commits, last] = [new Map<string, CommitNumber>(), new Set<CommitNumber>()];
  let [mark, commit]: [string, CommitNumber | null] = ['', null];
  for (let said = await line(); said !== undefined; said = await line()) {
    const [word = ''] = said.split(' ', 1);
    if (commit && ['blob', 'commit', 'tag', 'reset'].includes(word)) { last.add(commit); commit = null; yield { through: [...last] }; }
    if (word === 'blob') isFile = true;
    else if (word === 'commit' || word === 'tag') isFile = false;
    else if (word === 'mark') { mark = said.slice(5); if (isFile) file = Number(mark.slice(1)); }
    else if (word === 'original-oid') { const number = said.slice(13); if (!isFile && isCommitNumber(number)) { commit = number; commits.set(mark, number); } }
    else if (word === 'from' || word === 'merge') { const before = commit && commits.get(said.slice(word.length + 1)); if (before) last.delete(before); }
    else if (word === 'data') {
      const number = isFile ? file : message -= 1;
      for (let left = Number(said.slice(5)); left > 0;) {
        if (!held.length && !await more()) { yield 'cut'; return; }
        const piece = held.subarray(0, left);
        held = held.subarray(piece.length);
        left -= piece.length;
        yield { file: number, piece };
      }
      if (!isFile) yield { file: number, lies: '' };
    } else if (word === 'M') {
      const [, number, name] = /^M \d+ :(\d+) (.*)$/s.exec(said) ?? [];
      if (number !== undefined && name !== undefined) yield { file: Number(number), lies: unquoted(name) };
      // Only the number of a commit in another repository stands there without a colon.
      else if (!said.startsWith('M 160000 ')) { yield 'cut'; return; }
    } else if (!['', 'author', 'committer', 'reset', 'D', 'deleteall', 'encoding', 'gpgsig', 'tagger', 'done', 'feature'].includes(word)) { yield 'cut'; return; }
  }
  if (held.length || broke) yield 'cut';
}
