// What a worker notes of its job, and the queue of each share of one, among the names of the programs that still ran. It goes the way of the output, so every version passes it
// on, and one that does not know a note holds it back with those names.
import { KINDS, type Kind } from './ways.ts';
import { isFileName, isName, type FileName, type Name } from './texts.ts';

/** Folders of an earlier job that the copy still had when this one began. `of`: that job, when its number is known. */
export type KeptFrom = { readonly of: number | null; readonly folders: readonly FileName[] };
export type Noted =
  | { readonly note: 'kept' } & KeptFrom
  /** Nothing of an earlier job was left in the copy, as it was asked. */
  | { readonly note: 'clean' }
  /** The files that it was to bring back are too large to come. */
  | { readonly note: 'too-large' }
  /** What follows was printed by this share, so many of them there are, and it ran there for so long. */
  | { readonly note: 'share' } & OfShare;
export type OfShare = { readonly k: number; readonly n: number; readonly on: Name; /** For a job with a way for each system. */ readonly system?: Kind; readonly seconds: number; readonly red: boolean };

const SIGN = 'lease-notes ';
const NOTE = new RegExp(`^${SIGN}(\\{.*\\})\\n`, 'gm');

export const written = (noted: Noted): Uint8Array => new TextEncoder().encode(`${SIGN}${JSON.stringify(noted)}\n`);

const isKind = (some: unknown): some is Kind => KINDS.some((kind) => kind === some);
const isCount = (some: unknown): some is number => Number.isSafeInteger(some) && (some as number) >= 0;
function read(text: string): Noted | undefined {
  let said: unknown;
  try { said = JSON.parse(text); } catch { /* A program may have any name, and then it is no note. */ return undefined; }
  const { note, of, folders, k, n, on, system, seconds, red } = said as Record<string, unknown>;
  if (note === 'clean' || note === 'too-large') return { note };
  if (note === 'share') return isCount(k) && isCount(n) && isCount(seconds) && typeof on === 'string' && isName(on) && typeof red === 'boolean' ? { note, k, n, on, ...isKind(system) && { system }, seconds, red } : undefined;
  const isKept = note === 'kept' && Array.isArray(folders) && folders.every((one): one is FileName => typeof one === 'string' && isFileName(one));
  return isKept ? { note, of: Number.isSafeInteger(of) ? of as number : null, folders } : undefined;
}

/** Takes the notes out of what came. `rest` is a line that is not whole yet, and belongs before the next piece. */
export function notesIn(rest: string, piece: Uint8Array): { readonly noted: readonly Noted[]; readonly bytes: Uint8Array; readonly rest: string } {
  const noted: Noted[] = [];
  const text = (rest + Buffer.from(piece).toString('latin1')).replaceAll(NOTE, (whole, json: string) => {
    const one = read(Buffer.from(json, 'latin1').toString());
    if (one) noted.push(one);
    return one ? '' : whole;
  });
  const from = text.lastIndexOf('\n') + 1;
  return { noted, bytes: new Uint8Array(Buffer.from(text.slice(0, from), 'latin1')), rest: text.slice(from) };
}
