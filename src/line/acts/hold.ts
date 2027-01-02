// Holds one line: runs each move through `step`, keeps it, and only then says what follows from it.
import type { Name } from '../../shared/domain/texts.ts';
import type { Chance } from '../../shared/ports/chance.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { Keeper, Kept } from '../../shared/ports/keeper.ts';
import { besideOf, movedTo } from '../domain/follow.ts';
import type { Facts, There } from '../domain/computer.ts';
import type { Handed, Measured } from '../domain/job.ts';
import type { Happened, Line, Moment, Refusal, Tell } from '../domain/line.ts';
import { measuredAtHome, newLine, standing, step } from '../domain/step.ts';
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
};
/** What somebody else keeps beside the line: texts under names of their own, which the line never reads. */
export type Beside = { readonly puts?: ReadonlyMap<string, string>; readonly drops?: readonly string[] };
export type Moved = { readonly refused: Refusal | 'no-room' | 'another-holder' | null; readonly tells: readonly Tell[] };
export type Holding = {
  readonly state: Line;
  readonly beside: ReadonlyMap<string, string>;
  /** `damaged`: the state could not be read and lies aside. `wrong` is how many rows of it were left out. */
  readonly was: Kept['was']; readonly wrong: number;
  /**
   * One move, with what is kept beside it, all of it or nothing. `no-room`: it did not happen, and the same can be said again later.
   * After `another-holder` this program ends.
   */
  move(happened: Happened, beside?: Beside): Promise<Moved>;
  /** Keeps something without a move. */
  keep(beside: Beside): Promise<'kept' | 'no-room' | 'another-holder'>;
  /** Has nothing that is gone stay readable. `false`: it may still. */
  wipe(): Promise<boolean>;
  standing(computer: Name): readonly Tell[];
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
    const done = step(state, happened, now, settings());
    if (done.refused) return { refused: done.refused, tells: [] };
    const how = await write(done.state, more);
    if (how !== 'kept') return { refused: how, tells: [] };
    [state, last] = [done.state, awake];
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
    standing: (computer) => standing(state, computer, { now: clock.now(), awake: state.awake, key: '' }, settings()),
    neighbours: (computer) => besideOf(state, computer, { now: clock.now(), awake: state.awake, key: '' }, settings()),
    measured: (asks, facts, there) => measuredAtHome(state, asks, facts, there, { now: clock.now(), awake: state.awake, key: '' }, settings()),
    close: () => inTurn(async () => { isOver = true; await opened.close(); }),
  };
}
