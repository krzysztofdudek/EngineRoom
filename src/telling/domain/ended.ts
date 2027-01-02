// One job that has ended, for whoever measures the queue. It is written once, and cut for each reader when he asks.
import type { Kind } from '../../shared/domain/ways.ts';
import type { CommandWord, CommitNumber, Mark, Name, Sum } from '../../shared/domain/texts.ts';
import type { CeilingBy, LastResort } from '../../line/offers.ts';
import type { Because, CouldNot, Fault, How, HoldsBack, RunEndedBy, Stays, WaitedFor } from './codes.ts';
import { seen, type Sees } from './sees.ts';
import { inOrder, type JobNumber, type System, type Whose } from './stands.ts';

export type Nobody = { readonly on: Name; readonly why: CouldNot };
/** The parts make up the whole wait. `nobody` has the reason of each computer while no computer could take the job. */
export type Waited = { readonly why: WaitedFor; readonly seconds: number; readonly on: Name | null; readonly nobody?: readonly Nobody[] };
/** What held it for so long: the computer that would have taken it first, with its numbers when that began. What nobody knows is null. */
export type HeldFor = {
  readonly why: HoldsBack; readonly on: Name | null; readonly fromAt: number; readonly seconds: number; readonly freeCores: number | null; readonly needsCores: number | null;
  readonly ceiling: number | null; readonly ceilingBy: CeilingBy | null; readonly freeMemoryMb: number | null; readonly needsMemoryMb: number | null; /** So many rows were made into this one. */ readonly joined?: number;
};
/** `run` is what its programs had in `LEASE_RUN`: null when an older queue wrote it down. `begunAt` is null for a run whose command never began. */
/** A job was cut into so many shares, and ran these of them. `notRun`: these ended without a result. Its `runs` are those of all. */
export type RanInShares = { readonly of: number; readonly ran: readonly number[]; readonly red: readonly number[]; readonly notRun: readonly number[] };
/** `share`: which one of a job in shares it was. */
export type Try = { readonly share?: number; readonly run: Mark | null; readonly on: Name; /** That of `on`, for a job with a way for each system, while the queue knew that computer. */ readonly onSystem?: Kind; readonly givenAt: number; readonly begunAt: number | null; readonly endedAt: number; readonly cores: number; readonly endedBy: RunEndedBy };

/** All null: it began before the other rule would have let it. */
export type WouldBegin = { readonly at: number | null; readonly on: Name | null; readonly cores: number | null };
/** What is written down of every job, also of one that never left its computer. */
export type Counted = { readonly job: JobNumber; readonly coresSetAside: number | null; readonly typedAt: number; readonly startedAt: number | null; readonly endedAt: number };
export type Known = Whose & {
  readonly area: Name; readonly mark: Mark; readonly project: Name;
  /** The command as the settings of its project name it. One that they do not name has only its sum, because it may hold a path. */
  readonly command: CommandWord | null; readonly what: Name | null; readonly title: Name | null; readonly system: System; readonly landing: boolean;
  /** Sums, made with a random word that the computer keeps: the same folder gives the same one, and nobody guesses it. */
  readonly folder: Sum | null; readonly thread: Sum | null; readonly loose: boolean | null;
  readonly typedOn: Name; readonly limitMinutes: number | null; readonly needs: readonly Name[]; readonly expectedSeconds: number | null;
  readonly waited: readonly Waited[]; readonly runs: readonly Try[];
  readonly coresTold: number | null; readonly coresUsed: number | null; readonly cpuSeconds: number | null; readonly memoryMb: number | null;
  readonly how: How; readonly exit: number | null; readonly because: Because | null; readonly stays: Stays | null; readonly hereAfterFence: boolean | null;
  /** `fromMemory` names the job whose result was given again, and `runsWith` the one that ran for both. */
  readonly fromMemory: JobNumber | null; readonly runsWith: JobNumber | null;
  readonly tree: CommitNumber | null; readonly commandSum: Sum | null;
  /** Beside `short-disk`: its computer had hardly any memory left either. */
  readonly lastResort?: LastResort;
  readonly shares?: RanInShares;
  /** An older queue did not write it down. */
  readonly heldBy?: readonly HeldFor[];
  /** When it would have begun by what is really used, while the limits of the settings decided. */
  readonly byUse?: WouldBegin;
};
export type Ended = Counted & { readonly known: Known | null };

/** Whether the computer was at fault and not the code. Nothing for a job that a person withdrew, one that is green, and one nobody can tell of. */
export function faultOf({ how, exit, because, runs }: Pick<Known, 'how' | 'exit' | 'because' | 'runs'>): Fault | null {
  if (how === 'ran' && exit !== 0) return 'code';
  if (how === 'did-not-run' && because === 'not-prepared') return new Set(runs.map(({ on }) => on)).size > 1 ? 'code' : null;
  if (how === 'did-not-run' && because !== null && !['again-in-folder', 'not-believed', 'stays-home', 'looks-like-password'].includes(because)) return 'computer';
  return null;
}

/** What one reader may see of those that ended since a moment, the first one first. */
export const reportFor = (sees: Sees, record: readonly Ended[], since: number): readonly Ended[] => record
  .filter(({ endedAt }) => endedAt >= since)
  .flatMap((one) => {
    const how = seen(sees, one.known ?? { area: null, outside: 'counts' });
    return how === 'untold' ? [] : [how === 'whole' ? one : { ...one, known: null }];
  })
  .toSorted((a, b) => a.endedAt - b.endedAt || inOrder(a.job, b.job));
