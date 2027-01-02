import { homesOf } from '../../passage/offers.ts';
import { fault } from '../../shared/domain/fault.ts';
import { newBell, type Bell } from '../../shared/domain/bell.ts';
import { rowOf, type Row } from '../../shared/domain/row.ts';
import { isName, isWholePath, type Bytes, type CommitNumber, type Mark, type Name, type WholePath } from '../../shared/domain/texts.ts';
import { KINDS, type Kind } from '../../shared/domain/ways.ts';
import type { Handed, Tell } from '../../line/offers.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { Disk } from '../../shared/ports/disk.ts';
import type { Shelf } from '../../shared/ports/shelf.ts';
import { noteOf, overOf, ownStateOf, ranHere, silentOf, stateOf, type Quiet, type Standing } from '../domain/becomes.ts';
import { asksOf, forQueue, knownHere, staysHome, type Found, type HandIn, type JobPart, type Picture, type Way } from '../domain/handed.ts';
import { redIn } from '../domain/red.ts';
import type { Order } from '../domain/asked.ts';
import type { ToComputer } from '../domain/said.ts';
import type { Files, From, Over, OwnJob, State, Which } from '../domain/told.ts';
import type { Left } from '../forms/left.ts';
import type { Brought } from '../forms/taken.ts';
import { newTyped, type Typed } from '../forms/typed.ts';
import type { AtReceiver } from './at-receiver.ts';
import { fileOn, LATE_AFTER, LATER, newBrings, type Pull } from './brings.ts';
import { lastOf, outputOf } from './last.ts';
import type { ToQueue } from './to-queue.ts';

/** Each file takes a dozen small steps on the disk, and on a busy computer every one of them waits. */
const LAID_AT_ONCE = 8;
/** It lies there once the folder with the number of a job was empty, and so belongs to the files of this one. */
const homeOf = (run: Mark, mark: Mark) => `runs/${run}/home/${mark}`;
const NOTHING: Bytes = { size: 0, async *pieces() {} };

/** A run of this very computer: its output grows on the shelf by itself, and `over` comes when nothing of it is left. */
export type OwnRun = {
  readonly over: Promise<{ readonly files: Files | null; readonly brought: readonly Brought[] }>;
  /** It is for the person's own folder, and the worker that its command has started never took it: that one was gone, or was there and did not answer. */
  readonly noWorker: Over['no_worker'] | null;
};
export type Around = {
  readonly name: Name; readonly system: Kind; readonly queue: ToQueue; readonly shelf: Shelf; readonly disk: Disk; readonly clock: Clock;
  /** What came back lies in a folder below this one, named by the number of its job. */
  readonly results: WholePath;
  /** The files of one more job lie there now. */
  came(): void;
  keep(mark: Mark, typed: Typed): Promise<boolean>;
  /** Puts a job into the line of this computer, and keeps it with that. */
  begins(asks: Handed, typed: Typed): Promise<'kept' | 'not-kept' | 'no-room'>;
  isInLine(mark: Mark): boolean;
  /** What earlier runs of a job used that the queue cannot know again. */
  measured(asks: Handed): Handed['measured'];
  /** Says once more all that the line here says now. */
  again(): void;
  /** Ends it there, and keeps that with it. */
  cancels(typed: Typed): Promise<boolean>;
  /** Whether the queue decides, and not the line of this computer. */
  isLed(): boolean;
  /** Whether there is hardly any room left for output here. */
  isFull(): Promise<boolean>;
  /** Nothing while the queue answers. */
  silent(): Quiet | null;
  /** Does it in the line that decides. */
  order(order: Order): ReturnType<AtReceiver['order']>;
  /** What the queue lacks of the code, or `stays` when nothing can be sent. */
  bundle(picture: Picture, has: readonly CommitNumber[]): Promise<Bytes | 'stays'>;
  /** Its packages, or `stays`. */
  packages(picture: Picture): Promise<Bytes | 'stays'>;
  drops(picture: Picture): Promise<void>;
  /** A job in the own folder is over, and its worker may still wait. */
  frees(): void;
  own(run: Mark): OwnRun | undefined;
  /** The jobs of which only this is known any more. */
  readonly left: ReadonlyMap<Mark, Left>;
  /** What this computer says of itself is not what it said last. */
  stir(): void;
};
/** The jobs that were typed on this computer. */
export type TypedHere = {
  readonly answers: Pick<AtReceiver, 'handIn' | 'follow' | 'order' | 'red'>;
  /** What the line of this computer says. The same may come twice. */
  hears(tells: readonly Tell[]): void;
  /** The queue has not let this computer in for long. Ends those that only it could tell of: `isElsewhere`, and those that cannot run here. */
  givesUp(isElsewhere: (mark: Mark) => boolean): void;
  /** A run of this computer has printed. */
  prints(run: Mark): void;
  /** Those that have no end yet. */
  open(): readonly Mark[];
  /** What the person at this computer may see of them. */
  own(): readonly OwnJob[];
  jobOf(mark: Mark): HandIn | undefined;
  isWithdrawn(mark: Mark): boolean;
  /** Those that ended more than a day ago, and what is left of each. Nothing of one that never got its place. */
  past(): ReadonlyMap<Mark, Left | null>;
  forgets(mark: Mark): void;
  /** Whether somebody can still ask for the output of this run. */
  needs(run: Mark): boolean;
  /** Lets go of what lies here of a run that the queue has, but for output that somebody can still ask for. `false`: a job that was typed here has not all of it yet. */
  lets(run: Mark): Promise<boolean>;
  /**
   * Since when all files of a run of this computer lie where the person finds them, so that nobody reads the packed ones any more.
   * Nothing when some do not, or when the same command may still be given this result.
   */
  homeAt(run: Mark): number | null;
  /** Whether a job that has no end yet gets the result of this run. */
  awaits(run: Mark): boolean;
  /** The pictures of those that have no end yet. */
  pictures(): readonly Picture[];
};

const SECOND = 1_000;
const PLAIN = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
/** So long the output of a job can be read after its end. */
export const DAY = 24 * 3_600_000;
/** Ends after which the output tells what is red. */
const RAN: readonly Over['how'][] = ['ran', 'too-long', 'hung'];
/** What is red stands near the end of an output. */
const READS = 4_194_304;
/** Comes after every note of the line. */
const FROM_MEMORY = Number.MAX_SAFE_INTEGER;

type Live = {
  readonly mark: Mark; readonly row: Row<Typed>; readonly news: Bell;
  state: State | null; run: Mark | null;
  /** The computer that got the run. */
  on: Name | null;
  /** What there is to say of the queue itself. */
  queue: Extract<State, { what: 'queue' }> | null;
  /** Its output cannot come from the other computer. */
  late: boolean;
  readonly notes: Map<number, State>;
  /** Why a run of it does not count any more. */
  readonly backs: Map<Mark, State>;
  pull: Pull | null; carries: boolean; ends: boolean;
  /** It was taken back because its output would fill the disk here. */
  full: boolean;
};

const leftFrom = ({ over, over_at }: Typed): Left | null => over && { at: over_at ?? 0, over: { number: over.number, how: over.how, exit: over.exit, on: over.on } };

/** Keeps the jobs that are typed here, hands them to the queue with their code, and brings home what became of them. */
export function typedHere(known: ReadonlyMap<Mark, Typed>, around: Around): TypedHere {
  const { name, queue, shelf, disk, clock } = around;
  const all = new Map<Mark, Live>();
  const rest = (ms: number) => new Promise<void>((resolve) => { clock.ring(ms, resolve); });
  const isOver = ({ row: { now } }: Live) => now.over !== null || now.refused !== null;

  function live(typed: Typed): Live {
    const { mark } = typed.job;
    return { mark, row: rowOf(typed, (next) => around.keep(mark, next)), news: newBell(), state: null, run: typed.result, on: null, queue: null, late: false, notes: new Map(), backs: new Map(), pull: null, carries: false, ends: false, full: false };
  }
  /** A job without a number is called by its mark. */
  const given = (mark: Mark): Name => { if (!isName(mark)) throw fault('a mark is no name'); return mark; };
  const find = (which: Which): Live | undefined => 'mark' in which ? all.get(which.mark) : [...all.values()].findLast(({ row }) => row.now.number === which.number);

  const leftOf = (which: Which): Left | undefined => 'mark' in which ? around.left.get(which.mark) : [...around.left.values()].findLast(({ over }) => over.number === which.number);
  const isPast = ({ row: { now: { over_at } } }: Live) => over_at !== null && clock.now() - over_at > DAY;

  const asks = ({ job, typed_at }: Typed) => asksOf(job, name, typed_at, null);
  /** Until the queue has the job and its code. While it is silent nobody asks it to give the job to another computer. */
  async function carry(one: Live): Promise<void> {
    if (one.carries) return;
    one.carries = true;
    while (!isOver(one) && around.isLed()) {
      const { job } = one.row.now;
      const its = asks(one.row.now);
      const said = await queue.handIn(forQueue(job, staysHome(job) ? { ...its, measured: around.measured(its) } : its));
      if (typeof said === 'string' || 'refused' in said) { await rest(typeof said === 'string' ? SECOND : LATER); continue; }
      const { picture } = job;
      if (!picture || !said.wants.length) break;
      const ups = [];
      for (const what of said.wants) {
        const bytes = what === 'code' ? await around.bundle(picture, said.has) : await around.packages(picture);
        ups.push(bytes === 'stays' ? bytes : await queue.codeUp({ mark: one.mark, what }, bytes));
      }
      if (ups.every((how) => how === 'kept' || how === 'stays')) break;
      await rest(SECOND);
    }
    one.carries = false;
  }

  /** The queue would find out by itself, because the job is not among the open ones any more. This is faster. */
  async function withdraws({ mark }: Live): Promise<void> {
    while (around.isLed() && await queue.order({ do: 'cancel', which: { mark } }) === 'no answer') await rest(SECOND);
  }

  /** For the queue somebody has taken the job back. Another one that waits for the same run still gets it. */
  async function fills(one: Live): Promise<void> {
    if (one.full) return;
    one.full = true;
    while (!isOver(one) && !one.ends && !await one.row.change({ withdrawn: true }, around.cancels)) await rest(LATER);
    around.stir();
    void withdraws(one);
  }

  const brings = newBrings({ queue, shelf, clock, isFull: around.isFull, fills({ mark }) { const one = all.get(mark); if (one) void fills(one); } });
  function pulls(one: Live, run: Mark): Pull {
    if (one.pull?.run === run && !one.pull.broke) return one.pull;
    one.pull?.stops();
    const own = around.own(run);
    if (own) one.late = false;
    one.pull = own ? { run, files: own.over.then(({ files }) => files), broke: false, isShort: false, ends() {}, stops() {} } : brings.output(one, run);
    return one.pull;
  }

  /** Numbers begin again when the line of a computer is lost. What lies under this one from then is of another job, so this one gets a folder of its own. */
  async function folderFor(one: Live, run: Mark, number: Name): Promise<string | 'no room'> {
    const folder = `${around.results}/${PLAIN.test(number) ? number : one.mark}`;
    if (await shelf.get(homeOf(run, one.mark)) !== 'nothing') return folder;
    if (isWholePath(folder) && !await disk.isEmpty(folder)) return `${folder}-${one.mark}`;
    return await shelf.put(homeOf(run, one.mark), NOTHING) === 'no room' ? 'no room' : folder;
  }
  /** Lays the files of a run where the person finds them. */
  async function home(one: Live, run: Mark, number: Name, files: Files | null): Promise<Over['files']> {
    if (!files || 'left' in files) return files;
    const own = around.own(run);
    const came = own ? (await own.over).brought.map((file, nth) => ({ ...file, nth })) : await brings.files(one, run, files.count);
    if (came === 'no room') return { left: 'no-room' };
    // Below a name of its own until all are there: no name of a file can be in the way, and what a crash has left is laid anew.
    const coming = `${around.results}/.${one.mark}`;
    if (!came.length || !isWholePath(coming)) return null;
    await disk.drop(coming);
    const laid = await lays(run, came, coming);
    const folder = laid === 'no room' ? laid : laid > 0 ? await folderFor(one, run, number) : '';
    // When something lies there already, it is of this job, and came before this program began.
    const isThere = isWholePath(folder) && await disk.move(coming, folder) !== 'could not ask';
    await disk.drop(coming);
    if (isThere) around.came();
    if (laid === 'no room' || folder === 'no room') return { left: 'no-room' };
    return isThere && isWholePath(folder) ? { count: laid, folder, ...files.behind && { behind: files.behind } } : null;
  }
  /** Says how many of them lie there now. Where two names are the same for the disk, only one does. */
  async function lays(run: Mark, came: readonly (Brought & { readonly nth: number })[], below: WholePath): Promise<number | 'no room'> {
    const homes = homesOf(came.map((file) => file.name));
    async function lay(file: (typeof came)[number]): Promise<Awaited<ReturnType<Disk['unpack']>>> {
      const at = `${below}/${homes.get(file.name)}`;
      if (!homes.has(file.name) || !isWholePath(at)) return 'other';
      try {
        const bytes = await fileOn(shelf, run, file.nth, file.lies);
        return bytes === 'nothing' ? 'other' : await disk.unpack(at, { ...file, bytes });
      } catch {
        // Whatever kept this one away, the result says that a file is missing, and all others are laid.
        return 'could not ask';
      }
    }
    let count = 0;
    for (let from = 0; from < came.length; from += LAID_AT_ONCE) {
      const laid = await Promise.all(came.slice(from, from + LAID_AT_ONCE).map(lay));
      if (laid.includes('no room')) return 'no room';
      count += laid.filter((how) => how === 'there').length;
    }
    return count;
  }

  async function over(one: Live, its: Over | 'not-for-here', result: Mark | null): Promise<void> {
    while (!isOver(one) && !await one.row.change({ ...its === 'not-for-here' ? { refused: its } : { over: its }, over_at: clock.now(), result })) await rest(LATER);
    one.news.ring();
    const { run } = one;
    if (run && ![...all.values()].some((other) => other.run === run && !isOver(other))) brings.lets(run);
    around.stir();
    const { picture } = one.row.now.job;
    if (picture) await around.drops(picture); else around.frees();
  }
  /** Nobody hears of an end before all that belongs to it is here. */
  async function ends(one: Live, tell: Extract<ToComputer, { tell: 'over' }>): Promise<void> {
    if (one.ends || isOver(one)) return;
    one.ends = true;
    const its = tell.over;
    const hasRun = 'run' in its;
    if (hasRun && its.from_memory) one.notes.set(FROM_MEMORY, { what: 'same', number: tell.number, how: 'from-memory', of: its.of ?? tell.number, title: null, on: its.on, ...its.system && { system: its.system }, at: null, exit: its.exit });
    // Of a job in shares those that did run have brought what they have.
    const gathered = 'gathered' in its ? its.gathered : undefined;
    const isHere = hasRun || gathered !== undefined;
    const run = hasRun ? its.run : gathered ?? one.run;
    let [files, lacks]: [Over['files'], Over['lacks']] = [null, null];
    // What was to run here and never began has printed nothing.
    if (run && (isHere || one.on !== name || around.own(run))) {
      if (one.run !== run) { one.run = run; one.news.ring(); }
      const pull = pulls(one, run);
      pull.ends(isHere && !(one.full && its.how !== 'ran') ? 'whole' : 'as it is');
      const own = around.own(run);
      // Without a result nothing but the last words are missing, and nobody waits for them longer than for a queue that begins again.
      const all = isHere ? await pull.files : own ? null : await Promise.race([pull.files, rest(one.late || around.silent() ? 0 : LATE_AFTER).then(() => null)]);
      if (!isHere) pull.stops();
      if (isHere) files = await home(one, run, tell.number, all);
      // Whatever ran to its end has a word of its files, also when it brought none.
      if (pull.isShort || (its.how === 'ran' && !all)) lacks = 'output';
      else if (all && 'count' in all && !(files && 'left' in files) && (files?.count ?? 0) < all.count) lacks = 'files';
    }
    const came = overOf(tell, name, files, lacks);
    const no_worker = typeof came === 'object' && came.why === 'lost-twice' && run ? around.own(run)?.noWorker : null;
    const how = typeof came === 'object' && no_worker ? { ...came, no_worker } : came;
    await over(one, one.full && its.how === 'withdrawn' && typeof how === 'object' ? { ...how, how: 'full-disk' } : how, run);
  }

  const needs = (run: Mark) => [...all.values()].some((one) => one.run === run || one.row.now.result === run);
  const awaits = (run: Mark) => [...all.values()].some((one) => one.run === run && !isOver(one));

  function begin(one: Live): Live {
    all.set(one.mark, one);
    return one;
  }
  for (const typed of known.values()) {
    const one = begin(live(typed));
    // The line was damaged, and this lay beside it.
    if (!isOver(one) && !around.isInLine(one.mark)) void around.begins(asks(typed), typed);
  }

  /** With what was red when the same was typed last in this folder. Whoever asks for a new run, or measures, wants all of it at once. */
  async function withRed(job: HandIn): Promise<HandIn> {
    const { typed: { again, alone }, found } = job;
    if (again || alone) return job;
    const { on } = found;
    if (!on) return { ...job, found: { ...found, job: await redBefore(found, found.job) } };
    const ways: readonly (readonly [Kind, Way])[] = await Promise.all(KINDS.flatMap((kind) => { const way = on[kind]; return way ? [redBefore(found, way.job, kind).then((its) => [kind, { ...way, job: its }] as const)] : []; }));
    return { ...job, found: { ...found, on: Object.fromEntries(ways) } };
  }
  /** `kind`: only what ran on that system counts, because on another one something else is red. */
  async function redBefore(found: Found, its: JobPart, kind?: Kind): Promise<JobPart> {
    const isThere = ({ system, shares }: Over) => kind === undefined || system === kind || shares?.on?.[kind] !== undefined;
    const ran = [...all.values()].filter((one) => !isPast(one)).map(({ row }) => row.now).filter(({ job: { found: { same } }, over }) => same === found.same && over !== null && RAN.includes(over.how) && isThere(over));
    const last = ran.toSorted((one, other) => (one.over_at ?? 0) - (other.over_at ?? 0)).at(-1);
    const { how, exit } = last?.over ?? {};
    if (!last?.result || (how === 'ran' && (exit === 0 || exit === found.gap))) return its;
    const red = redIn(await lastOf(shelf, last.result, READS * (last.over?.shares?.ks.length ?? 1), last.over?.shares && kind));
    return red ? { ...its, variables: [...its.variables, red] } : its;
  }

  const answers: TypedHere['answers'] = {
    async handIn(job) {
      const old = all.get(job.mark);
      if (old) return { number: old.row.now.number };
      const left = around.left.get(job.mark);
      if (left) return { number: left.over.number };
      const one = live(newTyped(await withRed(job), clock.now()));
      const how = await around.begins(asks(one.row.now), one.row.now);
      if (how !== 'kept') return { refused: how };
      // Two commands can hand in the same job at once.
      const other = all.get(job.mark);
      if (!other) { begin(one); around.stir(); around.again(); }
      return { number: (other ?? one).row.now.number };
    },
    async follow(which, from, says) {
      const one = find(which);
      const left = one ? isPast(one) && leftFrom(one.row.now) : leftOf(which);
      if (left) return { refused: 'output-gone', at: left.at, ...left.over };
      if (!one) return { refused: 'unknown-job' };
      const { over: ended, result, refused } = one.row.now;
      if (refused) return { refused };
      if (!one.state && !ended && await says({ what: 'kept', number: one.row.now.number }) === 'gone') return;
      const noted = new Set<number>(from ? one.notes.keys() : []);
      const back = from && (one.backs.get(from.run) ?? (one.run && one.run !== from.run && result !== from.run ? { what: 'back', number: one.row.now.number ?? given(one.mark), on: null, why: 'other' } as const : null));
      if (back && await says(back) === 'gone') return;
      let place: From | null = from;
      let [last, lastQueue, late] = ['', '', false];
      for (;;) {
        const { rung } = one.news;
        const isDone = isOver(one);
        const { state, run } = one;
        for (const [nth, note] of [...one.notes].sort(([a], [b]) => a - b)) {
          if (noted.has(nth)) continue;
          noted.add(nth);
          if (await says(note) === 'gone') return;
        }
        if (run && place?.run !== run) place = { run, at: 0 };
        const ofQueue = JSON.stringify(one.queue);
        if (one.queue && ofQueue !== lastQueue && !ended && (lastQueue || !one.queue.answers)) { lastQueue = ofQueue; if (await says(one.queue) === 'gone') return; }
        if (one.late !== late && !ended) { late = one.late; if (await says({ what: 'output', number: one.row.now.number ?? given(one.mark), comes: !late }) === 'gone') return; }
        const now = JSON.stringify(state);
        if (state && now !== last && !ended) { last = now; if (await says(state) === 'gone') return; }
        for (let piece; place && (piece = await shelf.piece(outputOf(place.run), place.at)) !== 'nothing';) {
          if (await says({ what: 'printed', run: place.run, ...piece }) === 'gone') return;
          place = { run: place.run, at: piece.at + piece.bytes.length };
        }
        const its = one.row.now.over;
        if (isDone && its) { await says(its); return; }
        if (isDone && one.row.now.refused) return { refused: one.row.now.refused };
        await one.news.after(rung);
      }
    },
    async red(which) {
      const one = find(which);
      if (!one) return leftOf(which) ? { refused: 'words-not-kept' } : { refused: 'unknown-job' };
      const { over: its, refused, job: { typed: { words, folder }, found: { gap } } } = one.row.now;
      if (!its && !refused) return { refused: 'not-over' };
      const ks = its?.shares ? [...its.shares.red, ...its.shares.not_run].sort((a, b) => a - b) : [];
      if (its?.how === 'ran' && (its.exit === 0 || its.exit === gap)) return { refused: 'nothing-red' };
      if (!its || (!RAN.includes(its.how) && !ks.length)) return { refused: 'no-result' };
      const on = its.shares?.on;
      const there = on && { on: Object.fromEntries(KINDS.flatMap((kind) => { const red = on[kind]?.filter((k) => ks.includes(k)) ?? []; return red.length ? [[kind, red]] : []; })) };
      return words ? { words, folder, only: its.shares && ks.length ? { n: its.shares.n, ks, ...there && Object.keys(there.on).length && there } : null, ...its.system && { system: its.system } } : { refused: 'words-not-kept' };
    },
    async order(order) {
      const one = 'which' in order ? find(order.which) : undefined;
      if (!one && 'which' in order && leftOf(order.which)) return { refused: 'too-late' };
      if (!one || !('which' in order)) { return around.order(order); }
      if (isOver(one) || one.ends) return { refused: 'too-late' };
      if (order.do !== 'cancel') return around.order({ ...order, which: { mark: one.mark } });
      if (!await one.row.change({ withdrawn: true }, around.cancels)) return { refused: 'not-kept' };
      around.stir();
      void withdraws(one);
      return 'done';
    },
  };

  return {
    answers,
    past: () => new Map([...all.values()].filter((one) => isOver(one) && isPast(one)).map(({ mark, row }) => [mark, leftFrom(row.now)])),
    forgets(mark) { all.delete(mark); },
    needs, awaits,
    homeAt(run) {
      const those = [...all.values()].filter((one) => one.run === run || one.row.now.result === run).map(({ row }) => row.now);
      const isHome = ({ over, job: { found } }: Typed) => over?.lacks === null && over.files !== null && 'count' in over.files && !(found.remember && over.how === 'ran' && over.exit === 0);
      return those.length && those.every(isHome) ? Math.max(...those.map(({ over_at }) => over_at ?? Infinity)) : null;
    },
    lets: async (run) => !awaits(run) && await brings.drops(run, !needs(run)),
    pictures: () => [...all.values()].flatMap((one) => { const { picture } = one.row.now.job; return isOver(one) || !picture ? [] : [picture]; }),
    hears(tells) {
      for (const tell of tells) {
        const one = 'mark' in tell ? all.get(tell.mark) : undefined;
        if (!one || isOver(one)) continue;
        const withWay = <T extends ToComputer>(its: T): T => one.row.now.job.found.on?.[around.system] ? ranHere(its, name, around.system) : its;
        if ('number' in tell && tell.number !== one.row.now.number) void one.row.change({ number: tell.number });
        switch (tell.tell) {
          case 'waits': case 'given': case 'begun': stands(one, withWay(tell)); break;
          case 'note': {
            const note = noteOf(tell);
            if (!note || one.notes.has(tell.nth)) break;
            one.notes.set(tell.nth, note);
            if (tell.note.note === 'back') one.backs.set(tell.note.run, note);
            one.news.ring();
            break;
          }
          case 'hand-in': case 'code': void carry(one); break;
          case 'over': void ends(one, withWay(tell)); break;
          case 'start': case 'end': case 'look-for': break;
        }
      }
    },
    givesUp(isElsewhere) {
      for (const one of all.values()) {
        if (one.ends || isOver(one) || !(isElsewhere(one.mark) || one.queue?.why === 'cannot-here')) continue;
        one.ends = true;
        one.pull?.stops();
        const { number, job: { found: { limits: { quiet_minutes } } } } = one.row.now;
        void over(one, {
          what: 'over', number: number ?? given(one.mark), how: 'did-not-run', why: 'let-go', on: null, exit: null, elsewhere: false, minutes: null, quiet_minutes,
          by: null, result_of: null, files: null, stays: null, reasons: [], missing: null, had_company: null, still_seconds: null, lacks: null,
        }, null);
      }
    },
    prints(run) { for (const one of all.values()) if (one.run === run) one.news.ring(); },
    open: () => [...all.values()].filter((one) => !isOver(one)).map(({ mark }) => mark),
    own: () => [...all.values()].flatMap((one) => { const { number, job: { typed: { whole, folder, session, title } } } = one.row.now; const state = one.state && ownStateOf(one.state); return isOver(one) ? [] : [{ number, state, whole, folder, run: state === 'waits' ? null : one.run, session, title }]; }),
    jobOf: (mark) => all.get(mark)?.row.now.job,
    isWithdrawn: (mark) => all.get(mark)?.row.now.withdrawn ?? false,
  };

  function stands(one: Live, tell: Standing): void {
    if (one.ends) return;
    const silent = around.silent();
    if (silent) one.queue = silentOf(tell, name, silent);
    else if (one.queue) one.queue = { ...one.queue, number: tell.number, answers: true, why: null, system: null, runs_on: null, trouble: null };
    one.state = stateOf(tell, one.row.now.job.picture, knownHere(one.row.now.job));
    if (tell.tell !== 'waits') {
      // What shares print stands together at the queue, whichever of them runs here.
      [one.run, one.on] = [tell.run, tell.shares === undefined ? tell.on : null];
      // The place of a run is known before its computer has taken it, and of a run of this very computer nothing ever lies at the queue.
      if (one.on !== name) pulls(one, tell.run);
    }
    one.news.ring();
  }
}
