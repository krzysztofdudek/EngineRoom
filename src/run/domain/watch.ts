// When somebody stops waiting for a run, and how it ended. The worker shares an account with the job, so nothing here takes its
// word for a time. Moments are in milliseconds.
import { NEW, type By, type Ended, type NotReady, type Progress } from '../../passage/offers.ts';

const [SECOND, MINUTE] = [1_000, 60_000];
/** With no byte for so long from a worker whose turn it is, the run is ended. So long a worker may stay after its run is over, too. */
export const SILENT = 30 * SECOND;
/** So long after the limit of its job a worker may take to say how the command is over, and so long after a withdrawal it may go on at all. */
export const OBEYS = MINUTE;
/** So long a worker may tidy up and send files once its command is over. */
export const TIDIES = 10 * MINUTE;
/** So much longer when this disk refused something, because the result may only wait for room. */
export const NO_ROOM = 10 * MINUTE;
/** So long a run has that is ended as a last resort. Until then its worker may end its programs politely and bring its files. */
export const LAST = 10 * SECOND;
/** A worker that is there says something within so long. Whoever did not look for longer has stood still. */
export const SPEAKS = 5 * SECOND;

/** What somebody else wants of a run: a person or a newer run took the job back, the measuring says that it hangs, or a disk is too full for its output. `last-resort`: its computer has hardly any memory and disk left. */
const FULL = ['full-disk', 'full-queue'] as const;
export const WISHES = ['withdrawn', 'hung', ...FULL, 'last-resort'] as const;
export type Wish = (typeof WISHES)[number];
export const WHY = ['late', ...WISHES] as const;
export type Why = (typeof WHY)[number];
export const isForRoom = (ends: { readonly why: Why } | null | undefined): boolean => (FULL as readonly (Why | undefined)[]).includes(ends?.why);

/** What is kept of a run beside its output and its files. Whoever takes it up again needs all of it to judge its times. */
export type Watched = {
  readonly progress: Progress;
  /** When it got its place. */
  readonly since: number;
  /** It has asked whether it may begin, so from then on it waits for the computer and not for itself. */
  readonly inLine: boolean;
  readonly began: number | null;
  /** How the command is over, and when that was heard. */
  readonly over: { readonly by: By; readonly at: number } | null;
  /** Why the worker is told to end, and since when. */
  readonly ends: { readonly why: Why; readonly at: number } | null;
};
export const newRun = (now: number): Watched => ({ progress: NEW, since: now, inLine: false, began: null, over: null, ends: null });

/** What only the program that watches knows, and a new one begins anew. */
export type Watching = {
  /** When it came back, because it is a new one or because it had stood still. The worker may have said a lot meanwhile. */
  readonly back: number;
  /** The disk refused something. */
  readonly refused: boolean;
  /** Since when the run is over and only its programs are waited for. */
  readonly emptied: number | null;
  /** Since when the worker has its turn and says nothing. */
  readonly waits: number | null;
};

/** The time of the command begins with the command, and is over with it. What comes before the line may take as long once more, and the line has no limit. */
export const limitOf = ({ since, inLine, began, over }: Watched, seconds: number): number =>
  over ? Infinity : began !== null ? began + seconds * SECOND : inLine ? Infinity : since + seconds * SECOND;

/** Whether the worker has to end, and why. A withdrawal counts also when the limit came first: then nobody waits any more for what is tidied up. A last resort is quicker than that, so it stays. */
export function endsAt(run: Watched, wish: Wish | null, seconds: number, now: number): Watched['ends'] {
  if (wish === 'withdrawn' && run.ends?.why !== 'last-resort') return run.ends?.why === wish ? run.ends : { why: wish, at: now };
  return run.ends ?? (wish ? { why: wish, at: now } : now >= limitOf(run, seconds) ? { why: 'late', at: now } : null);
}

/**
 * From then on nobody waits for the worker any more, whatever it does. It may hold a whole result, so whoever was away gives it
 * its time once more. No worker can bring that about, and none can fill this disk past the limit. With a full disk nothing of
 * the result waits for room, so a worker has only the time to end its programs and containers.
 */
export function lastFor({ progress, over, ends }: Watched, { back, refused, emptied }: Watching): number {
  // Nobody gets more time while the computer stands still: not whoever was away, and not one whose words found no room.
  if (ends?.why === 'last-resort' && over?.by !== 'itself' && !progress.ended) return ends.at + LAST;
  if (isForRoom(ends) && over?.by !== 'itself' && (refused || !over)) return Math.max(ends?.at ?? 0, back) + SILENT;
  const last = over && ends?.why !== 'withdrawn' ? Math.max(over.at, back) + TIDIES : ends ? Math.max(ends.at, back) + OBEYS : Infinity;
  return Math.min(emptied === null ? Infinity : Math.max(emptied, back) + SILENT, last + (refused ? NO_ROOM : 0));
}

/** Told to end, a worker has half a minute in all, unless it has to say things again because this disk refused them. */
export const speaksBy = ({ over, ends }: Watched, { back, refused }: Watching, waits: number): number =>
  Math.max(ends && !over && !refused ? Math.min(waits, ends.at) : waits, back) + SILENT;

/** How a run ended. */
export type RunOver =
  /** The whole result is there. `cut` says why the command did not end by itself. */
  | ({ readonly how: 'whole'; readonly cut: Why | null } & Ended)
  /** It was ended without a whole result, and does not start again. */
  | { readonly how: 'ended'; readonly why: Why }
  | { readonly how: 'not-ready'; readonly notReady: NotReady }
  /** Its code did not come, or the job is too large to be said. */
  | { readonly how: 'no-code' }
  /** The worker said what it may not. Another computer would hear the same. */
  | { readonly how: 'wrong' }
  /** Its worker is gone, and nobody knows its end. */
  | { readonly how: 'lost'; readonly begun: boolean };

/** Nothing while the run is not over. A command that ended by itself is never late, however long the tidying took: its run is lost when the result is not whole. */
export function overOf({ progress, over, ends }: Watched): RunOver | undefined {
  const isCut = ends !== null && (ends.why === 'withdrawn' || over?.by !== 'itself');
  switch (progress.over) {
    case null: return undefined;
    case 'whole': return progress.ended ? { how: 'whole', cut: progress.by === 'cut' ? ends?.why ?? 'late' : null, ...progress.ended } : undefined;
    case 'not-ready': return progress.notReady ? { how: 'not-ready', notReady: progress.notReady } : undefined;
    case 'broken': return { how: 'wrong' };
    case 'left': return ends ? { how: 'ended', why: ends.why } : { how: 'no-code' };
    case 'worker-gone': return isCut ? { how: 'ended', why: ends.why } : { how: 'lost', begun: progress.begun !== null };
  }
}
