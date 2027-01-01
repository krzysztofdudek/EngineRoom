// How far a run has come, as its receiver keeps it, and which call may come next. The worker shares its account with the job, so
// a call out of its turn is a lie or a defect, and both end the run.
import type { ContainerNumber, FileName, Mark } from '../../shared/domain/texts.ts';
import { isCount, isOneOf } from './fields.ts';
import type { Line } from './line.ts';

/** The highest exit that a shell says. */
const EXIT_MOST = 255;
/** Where a piece of output comes from. `programs` names those that still ran when the job was told to end, or else those that go on after it, and has what the worker notes of the job, and `files` those that were wanted and stay behind, a line for each. */
export const FROM = ['out', 'err', 'prepare', 'programs', 'files'] as const;
export type From = (typeof FROM)[number];
/** Why a copy cannot be made ready, beside a preparation that failed. */
export const NOT_READY = ['no-code', 'no-docker', 'no-room'] as const;
export type NotReady = { readonly why: 'did-not-prepare'; readonly exit: number } | { readonly why: (typeof NOT_READY)[number] }
  /** There is no room for a copy beside the one that another job has. Whoever does not know that word reads that the disk is full. */
  | { readonly why: 'no-room'; readonly taken: true };
export function readNotReady(said: { readonly why?: unknown; readonly exit?: unknown; readonly taken?: unknown }): NotReady | undefined {
  if (said.why === 'did-not-prepare') return isCount(said.exit, EXIT_MOST) ? { why: said.why, exit: said.exit } : undefined;
  if (said.why === 'no-room' && said.taken === true) return { why: said.why, taken: true };
  return isOneOf(said.why, NOT_READY) ? { why: said.why } : undefined;
}
/** How a command is over: it ended by itself, or the worker ended it. Only the worker can know. */
export const BY = ['itself', 'cut'] as const;
export type By = (typeof BY)[number];
/** Why a run that has ended brings no files. */
export const NO_FILES = ['too-large', 'no-room'] as const;
export type Ended = { readonly exit: number; readonly files: number | (typeof NO_FILES)[number] };
export const readEnded = (said: { readonly exit?: unknown; readonly files?: unknown }): Ended | undefined =>
  isCount(said.exit, EXIT_MOST) && (isCount(said.files) || isOneOf(said.files, NO_FILES)) ? { exit: said.exit, files: said.files } : undefined;

/**
 * How a run is over: with a whole result, without a copy, because it was told to leave, because its worker said something wrong,
 * or because its worker is gone and has not said an end.
 */
export const OVER = ['whole', 'not-ready', 'left', 'broken', 'worker-gone'] as const;
export type Over = (typeof OVER)[number];

/** All of it is kept before the worker hears the answer, so a call that is said again means the same as once. */
export type Progress = {
  /** The job has gone out, so somebody may be at work on it. */
  readonly given: boolean;
  /** The number of processes that went out with `begin`. */
  readonly begun: number | null;
  /** The worker has been told to end the job. */
  readonly ending: boolean;
  /** How many bytes of output are kept. */
  readonly at: number;
  /** How many containers it has named, and the last of them, which may be named again when its answer was lost. */
  readonly containers: { readonly came: number; readonly last: ContainerNumber | null };
  readonly notReady: NotReady | null;
  /** How its command is over. From then on it has no limit any more, only the time to tidy up and to send. */
  readonly by: By | null;
  readonly ended: Ended | null;
  /** The files that have come, those that nobody asked for too: how many, and how large as they came and unpacked. */
  readonly files: { readonly came: number; readonly packed: number; readonly unpacked: number };
  /** The last of them. Only its answer can have been lost, so only it may come again. */
  readonly last: { readonly name: FileName; readonly packed: number } | null;
  readonly over: Over | null;
};
export const NEW: Progress = { given: false, begun: null, ending: false, at: 0, containers: { came: 0, last: null }, notReady: null, by: null, ended: null, files: { came: 0, packed: 0, unpacked: 0 }, last: null, over: null };

/** What one connection has heard so far. */
export type Turn = {
  /** After `pass-on` the worker that is at work asks on the same connection. */
  readonly waits: 'ask' | 'ask-of-the-old' | 'calls';
  /** The worker came back, and has not shown yet that it heard the last answer. */
  readonly again: boolean;
  readonly placed: boolean;
  readonly fetched: readonly ('code' | 'packages')[];
};
export const OPENED: Turn = { waits: 'ask', again: false, placed: false, fetched: [] };

type Next = { readonly progress: Progress; readonly turn: Turn };
export type Greeting = 'run' | 'pass-on' | 'go-on' | 'leave';

/** The whole result is there: it has ended, and so many files have come. */
const isWhole = ({ ended, files }: Progress) => ended !== null && (typeof ended.files !== 'number' || files.came === ended.files);
const finished = (progress: Progress): Progress => isWhole(progress) ? { ...progress, over: 'whole' } : progress;
export const overAs = (progress: Progress, over: Over): Progress => ({ ...progress, over });
/**
 * The system shows no program of the run any more. Nobody else gets it, so what it has not said by now never comes. Before this is
 * kept the output is cut to `at` once more, because nobody comes back to do it.
 */
export const workerGone = (progress: Progress): Progress => progress.over ? progress : overAs(progress, 'worker-gone');
/** Output that was counted is not there any more, as after a disk that broke its promise. Nobody can bring it again, so no end counts, not even a whole one. */
export const outputGone = (progress: Progress): Progress => overAs(progress, 'worker-gone');

/** Judges a call by its line, before the rest of it is read. `most` is what all files of a job may have together. */
export function mayCome(progress: Progress, turn: Turn, { word, json, bytes }: Line, most: number): boolean {
  if (word === 'ask' || turn.waits !== 'calls') return word === 'ask' && turn.waits !== 'calls';
  if (word === 'fetch') return progress.begun === null && progress.by === null && !turn.placed;
  if (word === 'place') return progress.by === null && (progress.begun === null || turn.again);
  if (word === 'report') return true;
  const again = turn.again ? progress.last?.packed ?? 0 : 0;
  return typeof progress.ended?.files === 'number' && progress.files.packed - again + json + bytes <= most;
}

export function greet(progress: Progress, turn: Turn, said: Mark | undefined, run: Mark): Next & { readonly answer: Greeting } | 'wrong' {
  if (said === undefined) {
    if (turn.waits === 'ask-of-the-old') return 'wrong';
    if (progress.given) return { progress, turn: { ...turn, waits: 'ask-of-the-old' }, answer: 'pass-on' };
    return progress.over ? { progress, turn, answer: 'leave' } : { progress: { ...progress, given: true }, turn: { ...turn, waits: 'calls' }, answer: 'run' };
  }
  if (said !== run || !progress.given) return 'wrong';
  return progress.over ? { progress, turn, answer: 'leave' } : { progress, turn: { ...turn, waits: 'calls', again: true }, answer: 'go-on' };
}

/** Each of the two once on a connection, and only what the job has. */
export const fetching = (progress: Progress, turn: Turn, what: 'code' | 'packages', has: boolean): Next | 'wrong' =>
  has && !turn.fetched.includes(what) ? { progress, turn: { ...turn, fetched: [...turn.fetched, what] } } : 'wrong';

/** The copy is ready. With `begun` kept already, the answer that was lost is said again. */
export const placing = (turn: Turn): Turn => ({ ...turn, placed: true });
export const begins = ({ progress, turn }: Next, processes: number): Next => ({ progress: { ...progress, begun: processes }, turn: { ...turn, again: false } });
export const cannot = (progress: Progress, notReady: NotReady): Progress | 'wrong' => progress.begun === null ? { ...progress, notReady, over: 'not-ready' } : 'wrong';

/** The next piece begins where the last one ended, so none is lost and none counts twice. */
export function printing(progress: Progress, turn: Turn, { from, at, size }: { from: From; at: number; size: number }): Next | 'wrong' {
  const runs = from === 'out' || from === 'err';
  if (progress.ended || at !== progress.at || (runs && progress.begun === null) || (from === 'prepare' && progress.begun !== null)) return 'wrong';
  return { progress: { ...progress, at: at + size }, turn: runs ? { ...turn, again: false } : turn };
}

/** The most containers of one run. */
export const CONTAINERS_MOST = 10_000;
/** `again` is one that is kept already. */
export function naming(progress: Progress, turn: Turn, number: ContainerNumber): Next & { readonly again: boolean } | 'wrong' {
  const { came, last } = progress.containers;
  if (progress.ended) return 'wrong';
  if (turn.again && last === number) return { progress, turn, again: true };
  return came < CONTAINERS_MOST ? { progress: { ...progress, containers: { came: came + 1, last: number } }, turn, again: false } : 'wrong';
}

/** A command ends by itself after `begin`. The worker ends one only when it was told to, also before it has begun. */
export function stopping(progress: Progress, turn: Turn, by: By): Next | 'wrong' {
  const after = { ...turn, again: false };
  if (progress.by) return turn.again && progress.by === by && !progress.ended ? { progress, turn: after } : 'wrong';
  return (by === 'itself' ? progress.begun !== null : progress.ending) ? { progress: { ...progress, by }, turn: after } : 'wrong';
}

/** The end of a job, with all that it brings. */
export function ending(progress: Progress, turn: Turn, { exit, files }: Ended): Next | 'wrong' {
  const after = { ...turn, again: false };
  if (progress.ended) return turn.again && progress.ended.exit === exit && progress.ended.files === files && progress.files.came === 0 ? { progress, turn: after } : 'wrong';
  return progress.by === null ? 'wrong' : { progress: finished({ ...progress, ended: { exit, files } }), turn: after };
}

/** `again` is a file that is kept already: it is read, and counts no second time. */
export function filing(progress: Progress, turn: Turn, { name, count, length, packed }: { /** Of the first one. */ name: FileName; count: number; length: number; packed: number }, most: { packed: number; unpacked: number }): Next & { readonly again: boolean } | 'wrong' {
  const after = { ...turn, again: false };
  const { files, last, ended } = progress;
  if (turn.again && last?.name === name) return last.packed === packed ? { progress, turn: after, again: true } : 'wrong';
  const sum = { came: files.came + count, packed: files.packed + packed, unpacked: files.unpacked + length };
  if (!ended || typeof ended.files !== 'number' || sum.came > ended.files || sum.packed > most.packed || sum.unpacked > most.unpacked) return 'wrong';
  return { progress: finished({ ...progress, files: sum, last: { name, packed } }), turn: after, again: false };
}
