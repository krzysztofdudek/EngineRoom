// Holds one line: runs each move through `step`, keeps it, and only then says what follows from it.
import type { Mark, Name } from '../../shared/domain/texts.ts';
import type { Chance } from '../../shared/ports/chance.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { Keeper, Kept } from '../../shared/ports/keeper.ts';
import { without } from '../domain/among.ts';
import { besideOf, movedTo } from '../domain/follow.ts';
import { asideOf, placeOf, reckoned, searched, spared, standingStill, standingWith, type Found } from '../domain/spare.ts';
import type { Facts, There } from '../domain/computer.ts';
import type { Handed, Measured } from '../domain/job.ts';
import type { Fault, Happened, Line, Moment, Refusal, Tell } from '../domain/line.ts';
import { measuredAtHome, newLine } from '../domain/step.ts';
import type { Settings } from '../domain/tuning.ts';
import { changed, read, type Row } from '../forms/state.ts';

export type Holds = {
  readonly keeper: Keeper; readonly clock: Clock; readonly chance: Chance;
  /** Asked at each move, so that a changed tuning counts from the next one. */
  settings(): Settings;
  /** The computer whose line it is, in a queue or not, and `null` for the queue. A line that lies there under another name goes on under this one. */
  readonly of: Name | null; readonly queue: Line['queue'];
  readonly expects: readonly Name[];
  /** Hears the tells of every move, after it is kept and in the order of the moves. */
  tells(tells: readonly Tell[]): void;
  /** The version of this program. With another one each job that was set aside is tried again. */
  readonly release?: Name;
  /** Hears of a fault once, for the log. */
  faults?(fault: Fault): void;
};
/** A fault that the line has met, and since when, on the clock on the wall. */
export type Met = Fault & { readonly since: number };
/** What somebody else keeps beside the line: texts under names of their own, which the line never reads. */
export type Beside = { readonly puts?: ReadonlyMap<string, string>; readonly drops?: readonly string[] };
export type Moved = { readonly refused: Refusal | 'no-room' | 'another-holder' | 'not-reckoned' | null; readonly tells: readonly Tell[] };
export type Holding = {
  readonly state: Line;
  readonly beside: ReadonlyMap<string, string>;
  /** `damaged`: the state could not be read and lies aside. `wrong` is how many rows of it were left out. */
  readonly was: Kept['was']; readonly wrong: number;
  /**
   * One move, with what is kept beside it, all of it or nothing. `no-room`: it did not happen, and the same can be said again later.
   * After `another-holder` this program ends. `not-reckoned`: a fault of this program, and it did not happen either.
   */
  move(happened: Happened, beside?: Beside): Promise<Moved>;
  /** Keeps something without a move. */
  keep(beside: Beside): Promise<'kept' | 'no-room' | 'another-holder'>;
  /** Has nothing that is gone stay readable. `false`: it may still. */
  wipe(): Promise<boolean>;
  standing(computer: Name): readonly Tell[];
  /** The same for whoever looks at all of them. */
  stands(line: Line, computer: Name): readonly Tell[];
  /**
   * Looks at the line for something that is told or decided elsewhere. A job with which that cannot be done is left out. `reckons`: it is set aside too, and
   * those that are set aside are left out from the beginning. `supposes`: the same, and nothing is set aside, because it is asked for something that does not
   * hold. `null`: it cannot be done, and no job is the cause.
   */
  looks<T>(at: (line: Line) => T, how: 'reckons' | 'supposes' | 'shows'): { readonly is: T } | null;
  /** Does something for one job that changes nothing. When it throws, `otherwise` is taken, and the fault is noted. */
  passes<T>(does: () => T, otherwise: T, number?: Name | null): T;
  /** The faults that it has met and that still hold, and those that it passed over since it began. */
  readonly faults: readonly Met[];
  /** What the others with its processor run. It goes with `standing` in the answer to a computer. */
  neighbours(computer: Name): ReturnType<typeof besideOf>;
  /** What a job that stays at home may tell the queue of its earlier runs. */
  measured(asks: Handed, facts: Facts, there: readonly There[]): Measured | null;
  /** Waits for the moves that are under way, and lets go of the line. */
  close(): Promise<void>;
};

/** Longer than that between two moves the holder itself was asleep or stood still, and nobody else was late. */
const MOST_STEP_MS = 15_000;
const [HEAD, BESIDE] = ['line', 'beside '];
/** So many faults that were passed over are remembered. */
const REMEMBERS = 20;
const SHOWS_AGAIN_MS = 60_000;

/** Rows that could not be read stay under this name, for whoever wants to know what was in them. */
const ASIDE = 'aside ';
const parsed = (text: string): unknown => { try { return JSON.parse(text); } catch (error) { if (error instanceof SyntaxError) return undefined; throw error; } };
const nameOf = ({ kind, key }: Row) => key === null ? kind : `${kind} ${typeof key === 'string' ? key : JSON.stringify(key)}`;

export async function hold(holds: Holds): Promise<Holding | 'held' | 'no-room' | 'newer' | 'could not ask'> {
  const { keeper, clock, chance, settings } = holds;
  const opened = await keeper.open();
  if (typeof opened === 'string') return opened;
  const kept: Kept = opened;
  const lay = opened.rows;
  const rows = (kind: string) => [...lay].filter(([name]) => name.startsWith(`${kind} `)).map(([, text]) => parsed(text));
  const found = lay.has(HEAD) ? read(parsed(lay.get(HEAD) ?? ''), { jobs: rows('job'), computers: rows('computer'), known: [...rows('known'), ...rows('known-on')] }) : undefined;
  if (found === 'newer') { await opened.close(); return 'newer'; }

  const before = found?.line;
  let state = before ? movedTo(before, holds.of, holds.queue) : newLine(holds.queue && holds.of, holds.queue);
  let beside: ReadonlyMap<string, string> = new Map([...lay].filter(([name]) => name.startsWith(BESIDE)).map(([name, text]) => [name.slice(BESIDE.length), text]));
  /** The state as it lies there. Nothing before the first move, which writes all of it. */
  let lies: Line | null = null;
  let last = clock.awake();
  let turn: Promise<unknown> = Promise.resolve();
  let isOver = false;

  /** What somebody who only looked at the line has found, until the next move sets it aside. */
  let pending: Found = { blamed: [], freed: [] };
  /** Those with which the status cannot be made. Now and then it is tried with them again. */
  const unshown = new Map<Mark, Met>();
  let [unseen, shown]: [Met | null, number] = [null, -Infinity];
  /** What the log has heard. */
  const noted = new Map<string, Met>();
  let still: Met | null = null;
  let passed: readonly Met[] = [];
  const isSame = (a: Fault, b: Fault) => a.at === b.at && a.number === b.number && a.does === b.does;
  function notes(fault: Fault): Met {
    const key = JSON.stringify([fault.at, fault.number, fault.does]);
    const met = noted.get(key) ?? { ...fault, since: clock.now() };
    if (noted.has(key)) return met;
    if (noted.size >= REMEMBERS * REMEMBERS) noted.clear();
    noted.set(key, met);
    holds.faults?.(fault);
    return met;
  }
  function meets(faults: readonly Fault[]): void {
    const now = faults.find(({ does }) => does === 'nothing-begins');
    still = !now ? null : still && isSame(still, now) ? still : { ...notes(now), since: still?.since ?? clock.now() };
    for (const one of faults) {
      if (one.does === 'set-aside') notes(one);
      if (one.does === 'passed-over' && !passed.some((its) => isSame(its, one))) passed = [...passed, notes(one)].slice(-REMEMBERS);
    }
  }
  const moment = (): Moment => ({ now: clock.now(), awake: state.awake, key: '' });
  const aside = (): ReadonlySet<Mark> => pending.blamed.length || pending.freed.length ? new Set([...[...asideOf(state)].filter((mark) => !pending.freed.includes(mark)), ...pending.blamed.map(({ mark }) => mark)]) : asideOf(state);
  const sparedOf = (marks: ReadonlySet<Mark>) => marks.size ? spared(state, marks, moment(), settings()) : state;
  function blames<T>(does: (marks: ReadonlySet<Mark>) => T): ReturnType<typeof searched<T>> {
    const came = searched(state, aside(), does);
    if (came.blamed.length || came.freed.length) pending = { blamed: [...pending.blamed.filter(({ mark }) => !came.freed.includes(mark)), ...came.blamed], freed: [...new Set([...pending.freed, ...came.freed])].filter((mark) => !came.blamed.some((one) => one.mark === mark)) };
    return came;
  }
  const passesOver = (fault: unknown, number: Name | null = null) => meets([...still ? [still] : [], { at: placeOf(fault), number, does: 'passed-over' }]);
  function looks<T>(at: (line: Line) => T, how: 'reckons' | 'supposes' | 'shows'): { readonly is: T } | null {
    if (how === 'supposes') {
      const came = searched(state, aside(), (marks) => at(sparedOf(marks)));
      for (const { at: where, number } of came.blamed) meets([...still ? [still] : [], { at: where, number, does: 'passed-over' }]);
      if ('is' in came) return came;
      passesOver(came.fault);
      return null;
    }
    if (how === 'shows' && unshown.size && clock.awake() - shown >= SHOWS_AGAIN_MS) unshown.clear();
    if (how === 'shows' && !unshown.size) shown = clock.awake();
    const came = how === 'reckons' ? blames((marks) => at(sparedOf(marks))) : searched(state, new Set(unshown.keys()), (marks) => at(without(state, ({ asks, share }) => marks.has(asks.mark) || (share !== undefined && marks.has(share.of)))), false);
    if (how === 'shows') {
      for (const { mark, number, at: where } of came.blamed) unshown.set(mark, notes({ at: where, number, does: 'not-shown' }));
      // What is shown says too what is missing.
      if (came.blamed.length) return looks(at, how);
      const now: Fault | null = 'is' in came ? null : { at: placeOf(came.fault), number: null, does: 'not-shown' };
      unseen = now && (unseen && isSame(unseen, now) ? unseen : notes(now));
    } else if ('fault' in came) passesOver(came.fault);
    return 'is' in came ? came : null;
  }
  // Whoever asked hears what went wrong. The next one in the row only waits for the end.
  const inTurn = <T>(does: () => Promise<T>): Promise<T> => { const mine = turn.then(does); turn = mine.then(() => undefined, () => undefined); return mine; };
  async function write(next: Line, more: Beside): Promise<'kept' | 'no-room' | 'another-holder'> {
    if (isOver) return 'another-holder';
    const { puts, drops } = changed(lies, next);
    const all = new Map(puts.map((row) => [nameOf(row), JSON.stringify(row.holds)]));
    const goes = drops.map(nameOf);
    if (lies === null) {
      const known = new Set(before ? changed(null, before).puts.map(nameOf) : []);
      for (const [name, text] of lay) {
        if (name.startsWith(BESIDE) || name.startsWith(ASIDE)) continue;
        if (!known.has(name)) all.set(`${ASIDE}${name}`, text);
        if (!all.has(name)) goes.push(name);
      }
    }
    for (const [name, text] of more.puts ?? []) all.set(`${BESIDE}${name}`, text);
    for (const name of more.drops ?? []) goes.push(`${BESIDE}${name}`);
    const how = all.size === 0 && goes.length === 0 ? 'kept' : await kept.keep({ puts: all, drops: goes });
    if (how === 'another-holder') isOver = true;
    if (how !== 'kept') return how;
    lies = next;
    if (more.puts?.size || more.drops?.length) beside = new Map([...[...beside].filter(([name]) => !more.drops?.includes(name)), ...more.puts ?? []]);
    return 'kept';
  }
  const move = (happened: Happened, more: Beside = {}) => inTurn(async (): Promise<Moved> => {
    const awake = clock.awake();
    const now: Moment = { now: clock.now(), awake: state.awake + Math.min(Math.max(0, awake - last), MOST_STEP_MS), key: chance.key() };
    const found = pending;
    const done = reckoned(state, happened, now, settings(), holds.release ?? null, found);
    if (done.refused) { meets([...still ? [still] : [], ...done.faults]); return { refused: done.refused, tells: [] }; }
    const how = await write(done.state, more);
    if (how !== 'kept') return { refused: how, tells: [] };
    [state, last] = [done.state, awake];
    for (const { at, number } of found.blamed) notes({ at, number, does: 'set-aside' });
    pending = pending === found ? { blamed: [], freed: [] } : { blamed: pending.blamed.filter((one) => !found.blamed.includes(one)), freed: pending.freed.filter((one) => !found.freed.includes(one)) };
    meets(done.faults);
    holds.tells(done.tells);
    return { refused: null, tells: done.tells };
  });

  const { refused } = await move({ what: 'begins', expects: holds.expects });
  if (refused !== null) { await opened.close(); return refused === 'no-room' ? 'no-room' : 'held'; }
  return {
    get state() { return state; },
    get beside() { return beside; },
    was: opened.was === 'there' && !found && lay.size > 0 ? 'damaged' : opened.was, wrong: found?.wrong ?? 0,
    move,
    keep: (more) => inTurn(() => write(state, more)),
    wipe: () => inTurn(async () => !isOver && await kept.wipe()),
    standing(computer) {
      const came = blames((marks) => standingWith(state, marks, computer, moment(), settings()));
      if ('is' in came) return came.is;
      passesOver(came.fault);
      return standingStill(state, computer, moment(), settings());
    },
    stands: (line, computer) => standingWith(line, asideOf(line), computer, moment(), settings(), true),
    looks,
    passes(does, otherwise, number = null) {
      try { return does(); } catch (fault) { /* Nothing was changed by it, and the fault is noted for whoever mends it. */ passesOver(fault, number); return otherwise; }
    },
    get faults() {
      const sets = state.jobs.flatMap(({ aside: its, number, over }): readonly Met[] => its && !over ? [{ at: its.at, number, does: 'set-aside', since: its.since }] : []);
      return [...still ? [still] : [], ...unseen ? [unseen] : [], ...sets, ...[...unshown].flatMap(([mark, one]) => state.jobs.some(({ asks }) => asks.mark === mark) ? [one] : []), ...passed];
    },
    neighbours(computer) {
      const came = blames((marks) => besideOf(sparedOf(marks), computer, moment(), settings()));
      if ('is' in came) return came.is;
      passesOver(came.fault);
      return [];
    },
    measured(asks, facts, there) {
      const came = blames((marks) => measuredAtHome(sparedOf(marks), asks, facts, there, moment(), settings()));
      if ('is' in came) return came.is;
      passesOver(came.fault);
      return null;
    },
    close: () => inTurn(async () => { isOver = true; await opened.close(); }),
  };
}
