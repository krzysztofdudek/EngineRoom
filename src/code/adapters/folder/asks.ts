import { fileURLToPath } from 'node:url';
import { tells, type Together } from '../../../careful/programs.ts';
import { isCommitNumber, type CommitNumber, type FileName, type Mark, type WholePath } from '../../../shared/domain/texts.ts';
import type { Printed } from '../../domain/exported.ts';
import type { Forbidden, Seen } from '../../domain/looked.ts';
import type { Folder } from '../../ports/folder.ts';

export type ToPack = { readonly at: string; readonly top: WholePath; readonly folders: readonly FileName[]; readonly rules: Mark; readonly values: readonly string[]; readonly now: number };
type Packed = Awaited<ReturnType<Folder['pack']>>;
/** What the program `apart.ts` is asked, and what it says. Both are of this version, because it is started anew each time. */
export type Asks = { readonly do: 'look'; readonly forbidden: Forbidden } | { readonly do: 'pack' } & ToPack;
export type Told = { readonly through: readonly CommitNumber[] } | { readonly seen: Seen | null } | { readonly packed: Packed };

/** The first look at a large history on a small computer with much else to do. */
export const LOOK_MOST = 60 * 60_000;
const APART = fileURLToPath(new URL('apart.ts', import.meta.url));
async function* asked(asks: Asks, printed: AsyncIterable<Uint8Array>, those: Together): AsyncGenerator<Told | { readonly whole: boolean }> {
  // What is secret goes to its input, because everybody can read the words with which a program was started.
  async function* input() { yield new TextEncoder().encode(`${JSON.stringify(asks)}\n`); yield* printed; }
  // With what this program was started with, so that Node finds there too what it has made of these files before.
  for await (const line of tells(process.execPath, [...process.execArgv, APART], LOOK_MOST, input(), those)) yield typeof line === 'string' ? JSON.parse(line) as Told : line;
}

export async function looksApart(printed: Printed, forbidden: Forbidden, passed: (through: readonly CommitNumber[]) => Promise<void>, those: Together): Promise<Seen | null> {
  let [isCut, isWhole] = [false, false];
  async function* pieces() { for await (const one of printed) { if (one === 'could not ask') { isCut = true; return; } yield one; } }
  let seen: Seen | null = { what: 'could-not-look' };
  for await (const told of asked({ do: 'look', forbidden }, pieces(), those)) {
    if ('through' in told) await passed(told.through.filter(isCommitNumber));
    else if ('seen' in told) seen = told.seen;
    else if ('whole' in told) isWhole = told.whole;
  }
  // What was found is found. That nothing is there can say only who has read all.
  return isCut || (seen === null && !isWhole) ? { what: 'could-not-look' } : seen;
}
export async function packsApart(what: ToPack, those: Together): Promise<Packed> {
  let packed: Packed = 'could not ask';
  for await (const told of asked({ do: 'pack', ...what }, async function* () {}(), those)) if ('packed' in told) ({ packed } = told);
  return packed;
}
