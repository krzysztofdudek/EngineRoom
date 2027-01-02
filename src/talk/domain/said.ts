// What a receiver and the queue say in a `look`. The computer says all that it is and has, whole, and hears all that it has to know.
import { isMark, isName, type Mark } from '../../shared/domain/texts.ts';
import {
  REFUSED, RESULTS, readFacts as readAllFacts, readInVain, readLastResort, readMeanwhile, readNoResult, readNote, readRanShares, readResult, readThere, readUsed, readWhy,
  type Facts, type Group, type Had, type Happened, type Meanwhile, type Over, type OwnPrograms, type Reason, type RunEnd, type Tell, type There, type Used,
} from '../../line/offers.ts';
import { amount, count, either, fieldsOf, later, listOf, oneOf, orNull, orUnsaid, record, text, whole, withLater, yesOrNo, type Read, type With } from './fields.ts';
import { readFewer, readFiles, readNever, readReason, readRenting, readSmaller, readFirst, readOther, readPaused, readStarts, readYes, type Files } from './told.ts';

/** A run that is over, with how much of it the queue has to have before the result is whole. It goes up in each look until one was answered. */
export type Ended = {
  readonly run: Mark; readonly end: RunEnd; readonly used: Used | null;
  /** All bytes that it printed, and its files, which went up before this. */
  readonly printed: number; readonly files: Files | null;
};
/** Everything a computer says of itself, as `line` hears it, and the runs that ended. An answer means that the queue has kept all of it. `ended` counts before `there`. */
export type Look = {
  readonly facts: Facts; readonly there: readonly There[]; readonly open: readonly Mark[] | null; readonly highest: number; readonly knows: readonly Mark[];
  readonly changes: number | null; readonly had: readonly Had[] | null;
  /** What it has begun by itself while the queue was silent. */
  readonly meanwhile: readonly Meanwhile[];
  readonly ended: readonly Ended[];
};

const name = text(isName), mark = text(isMark);
/** Whoever is understood here understands. One that is too far apart is refused before anything of it is read. */
const readFacts: Read<Facts> = (some) => readAllFacts({ ...fieldsOf(some), understands: true });
export const readRunEnd: Read<RunEnd> = either(readResult, readNoResult);
export const readLook = record<Look>({
  facts: readFacts,
  there: listOf(readThere),
  open: orNull(listOf(mark)), highest: count, knows: listOf(mark), changes: orUnsaid(count), had: orUnsaid(listOf(record<Had>({ mark, run: mark }))), meanwhile: listOf(readMeanwhile),
  ended: listOf(record<Ended>({ run: mark, end: readRunEnd, used: orNull(readUsed), printed: count, files: orNull(readFiles) })),
});

type TellOf<W extends Tell['tell']> = With<Tell, 'tell', W>;
/** A code that only a newer queue knows must not make its whole answer wrong, so these are not read as `line` reads them. */
const reasons = listOf(readReason) as Read<readonly Reason[]>;
const readStays = later(orNull(oneOf(...REFUSED)), null);
type OverOf<H extends Over['how']> = With<Over, 'how', H>;
const over: Read<Over> = either(
  withLater(record<Omit<OverOf<'ran'>, 'last_resort' | 'in_order' | 'shares' | 'system'>>({ how: oneOf(...RESULTS), exit: whole, on: name, run: mark, of: orNull(name), from_memory: yesOrNo, missing: orUnsaid(name), had_company: orUnsaid(yesOrNo), still_seconds: orUnsaid(amount) }), { last_resort: readLastResort, in_order: yesOrNo, shares: readRanShares, system: oneOf('linux', 'macos') }),
  record<OverOf<'withdrawn'>>({ how: oneOf('withdrawn', 'not-for-here') }),
  withLater(record<Omit<OverOf<'not-now'>, 'reasons'>>({ how: oneOf('not-now') }), { reasons }),
  record<OverOf<'replaced'>>({ how: oneOf('replaced'), by: name }),
  withLater(record<Omit<OverOf<'did-not-run'>, 'in_vain' | 'shares' | 'gathered'>>({ how: oneOf('did-not-run'), because: oneOf('nobody-can', 'lost-twice', 'not-prepared', 'in-own-folder', 'not-believed', 'stays-home', 'looks-like-password'), reasons, stays: readStays }), { in_vain: readInVain, shares: readRanShares, gathered: mark }),
);
/** What the others with the processor of a computer run, and for how long at the most. */
export type Beside = Extract<Happened, { what: 'told' }>['beside'];
export const readBeside: Read<Beside> = listOf(record<Beside[number]>({ run: mark, cores: amount, gpu: orUnsaid(yesOrNo), alone: orUnsaid(yesOrNo), seconds: amount }));
/** How often the jobs of the queue have changed, the highest number that it has given, and after how many minutes nobody is at this computer. `null`: an earlier version does not say it. */
export type HowFar = Pick<Extract<Happened, { what: 'told' }>, 'changes' | 'highest'> & { readonly nobody_after: number | null } & Partial<SaidThere>;
/** What `computers.json` says of this computer: its group, which it needs while the queue is silent, and the programs of the person for which it keeps memory. */
export type SaidThere = { readonly group: Omit<Group, 'placed'>; readonly own_programs: OwnPrograms };
export const readSaidThere = { group: record<SaidThere['group']>({ name, cores: count, alone: name }), own_programs: listOf(withLater(record<Pick<OwnPrograms[number], 'program' | 'memory_gb'>>({ program: name, memory_gb: count }), { with: listOf(name) })) };
/** What goes to a computer. That a job ended, what the brake would do, or what a person said by hand is for the keeper of the record alone. */
export type ToComputer = Exclude<Tell, { tell: 'ended' | 'brake' | 'memory' | 'last-resort' | 'said' }>;
export type Start = Extract<Tell, { tell: 'start' }>;
export const readStart: Read<Start> = withLater(record<Omit<Start, 'last_memory_gb' | 'last_disk_gb'>>({ tell: oneOf('start'), to: name, mark, run: mark, number: name, cores: amount, told: count, alone: yesOrNo, gpu: yesOrNo, minutes: amount, quiet_minutes: amount, given_at: amount }), { last_memory_gb: amount, last_disk_gb: amount });
const readKnownTell: Read<ToComputer> = either(
  record<TellOf<'what-ended'>>({ tell: oneOf('what-ended'), to: name }),
  record<TellOf<'look-for'>>({ tell: oneOf('look-for'), to: name, programs: listOf(name) }),
  record<TellOf<'code'>>({ tell: oneOf('code'), to: name, mark }),
  readStart,
  record<TellOf<'end'>>({ tell: oneOf('end'), to: name, run: mark, why: oneOf('withdrawn', 'not-counting') }),
  withLater(record<Omit<TellOf<'waits'>, 'starts' | 'alone' | 'paused' | 'comes_first' | 'left_out' | 'other_system' | 'aside'>>({
    tell: oneOf('waits'), to: name, mark, number: name, place: count, after: orNull(name), lone: yesOrNo, system: oneOf('any', 'linux', 'macos'), usual_seconds: orNull(amount), minutes: amount,
    why: readWhy, reasons, with: orNull(name), renting: readRenting, never_rented: readNever, stays: readStays,
  }), { starts: readStarts, alone: readYes, comes_first: readFirst, left_out: readYes, paused: readPaused, other_system: readOther, aside: readYes }),
  withLater(record<Omit<TellOf<'given'>, 'shares'>>({ tell: oneOf('given'), to: name, mark, number: name, on: name, run: mark }), { shares: count }),
  withLater(record<Omit<TellOf<'begun'>, 'shares' | 'system'>>({ tell: oneOf('begun'), to: name, mark, number: name, on: name, run: mark, again: yesOrNo, own_folder: yesOrNo, fewer: readFewer, smaller: readSmaller }), { shares: count, system: oneOf('linux', 'macos') }),
  record<TellOf<'note'>>({ tell: oneOf('note'), to: name, mark, number: name, nth: count, note: readNote }),
  record<TellOf<'over'>>({ tell: oneOf('over'), to: name, mark, number: name, over, minutes: amount, quiet_minutes: amount }),
);
const TELLS: readonly unknown[] = ['what-ended', 'look-for', 'code', 'start', 'end', 'waits', 'given', 'begun', 'note', 'over'];
/** One of a kind that this version does not know is passed over. A known one with a wrong field makes the whole wrong. */
export const readTells: Read<readonly ToComputer[]> = (some) =>
  Array.isArray(some) ? listOf(readKnownTell)(some.filter((one) => TELLS.includes(fieldsOf(one)?.tell))) : undefined;
