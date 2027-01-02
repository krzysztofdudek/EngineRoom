// The receiver: runs on every computer. It keeps the jobs that are typed there, talks with the queue, starts the workers of the runs
// that this computer has taken, and brings home what became of them.
import { codeOf, isInContainer, type Around as OfCode, type Code } from '../code/offers.ts';
import { DEFAULTS, endOfOut, holdsFor, hold, isAlmostFull, meanwhileOf, newLine, newQueue, NOTHING_KNOWN, openOf, PERSON_MINUTES, readLastResort, rememberedOf, RESULTS, type Facts, type Fault, type Had, type Happened, type LastResort, type Line, type Moment, type Moved, type RunEnd, type Tell, type There, type Whom } from '../line/offers.ts';
import { guard, namableAs, ownPrograms, readKept, type Heavy, type OwnProgram, type Seen, type Takes } from '../guard/offers.ts';
import type { End, Fetch, Fetched, Job } from '../passage/offers.ts';
import { fitResults, handsOn, HELD_FOR, isForRoom, isHanging, isIdle, largestOf, lookedAt, missingIn, newRun, NOT_FOUND, readWatched, restAfter, ROOM_AGAIN, RESULT_STAYS, stirredBy, watch, writtenWatched, type Docker, type Holds, type Noted, type Opens, type RunOver, type Starts, type Stirred, type Watched, type Why } from '../run/offers.ts';
import { newBell } from '../shared/domain/bell.ts';
import { usedBetween, type Counted } from '../shared/domain/used.ts';
import { FILES_STAY, FILES_STAY_TIGHT, TIGHT_ROOM } from '../shared/domain/room.ts';
import { rowOf, type Row } from '../shared/domain/row.ts';
import { inOne, roomTogether } from '../shared/domain/together.ts';
import { isMark, type Bytes, type Mark, type Name, type WholePath } from '../shared/domain/texts.ts';
import { KNOWS_VOLUMES } from '../shared/domain/volumes.ts';
import { KNOWS_WAYS, WAYS_ARE_GONE } from '../shared/domain/ways.ts';
import type { Chance } from '../shared/ports/chance.ts';
import type { Clock } from '../shared/ports/clock.ts';
import type { Disk } from '../shared/ports/disk.ts';
import { careIn, type Care } from '../shared/domain/caretaker.ts';
import type { Caretaker } from '../shared/ports/caretaker.ts';
import type { Machine, Now, Room } from '../shared/ports/machine.ts';
import type { Keeper } from '../shared/ports/keeper.ts';
import type { Shelf } from '../shared/ports/shelf.ts';
import { askedOfQueue, foundOn, DAY, fileOf, fileOn, isUnnamed, named, namedForm, newUnnamed, readUnnamed, readHeard, staysHome, writtenHeard, writtenUnnamed, newTaken, lastOf, makesWay, openHere, SILENT_AFTER, outputOf, type Brought, isByHand, isDone, knownFrom, orderedAlso, readLeft, readOrdered, readRan, readTaken, readTyped, toQueue, typedHere, writtenLeft, writtenOrdered, writtenRan, writtenTaken, writtenTyped, type DoneHere, type Ended, type HandIn, type Here, type ComputerSettings, type Leave, type Left, type Ran, type No, type Order, type OutOrIn, type OwnRun, type Refusal, type Server, type SettingsFile, type Start, type TakenRun, type ToQueue, type Wire, type Work, type SettingAsked, type SettingOrder } from '../talk/offers.ts';
import { endedOf, expectedOf, latelyIn, readHere, report, standsOf, status, writeDown, type Record, type Sees } from '../telling/offers.ts';
import { say } from '../words/offers.ts';

export { clearing, tidying } from '../run/offers.ts';

export type Around = {
  readonly name: Name; readonly keeper: Keeper; readonly here: Here; readonly starts: Starts;
  /** `null`: this computer is in no queue, and its own line decides everything. */
  readonly queue: ToQueue | null;
  /** Where the jobs of a computer without a queue are written down. */
  readonly record: Record;
  readonly shelf: Shelf; readonly disk: Disk; readonly code: Pick<Code, 'bundle' | 'packages' | 'drop' | 'tidy'>; readonly clock: Clock; readonly chance: Chance;
  readonly results: WholePath;
  /** Deletes what workers have left that are gone, however they ended. */
  clears(): Promise<'cleared' | 'left' | 'could not ask'>;
  /** Deletes the copies that have had their time or take too much room, and what else nobody needs any more. */
  tidiesCopies(): Promise<void>;
  readonly machine: Machine;
  /** What watches this computer for its person. Nothing where nobody looks for it. */
  readonly caretaker?: Caretaker;
  /** The Docker of this account, as far as this program has to know it. */
  readonly docker: Pick<Docker, 'answers' | 'starts'>;
  /** The programs of this account, for the guard and for the memory that is kept. */
  readonly heavy: Heavy;
  /** The programs of the person for which memory is kept. */
  owns?(): ComputerSettings['own_programs'];
  /** Whether the settings of the project in this folder name a command. */
  isNamed(folder: WholePath, words: readonly string[]): Promise<boolean>;
  /** What a person or the system says of this computer now. */
  own(): Own;
  /** The areas whose jobs never leave this computer, by its cards. The queue gets a mark for each and no name. */
  only_here(): readonly Name[];
  /** Whether the words of a pause that is typed here may leave, by its cards at this moment. */
  mayTell(): Promise<boolean>;
  /** Whether other settings lie there now, with which only another receiver can begin. This one makes way once nothing waits or runs. */
  anew?(): boolean;
  /** Once the queue has let go of this computer: comes back when no queue is named here any more, or when whoever wanted that has not written it down in time. */
  forgets?(): Promise<void>;
  /** A command has started it for itself, so it goes when nothing waits or runs. In a queue it stays, until the one of the service asks for its place. */
  readonly leaves?: boolean;
  /** For the log of this program. */
  notes?(run: Mark, what: Noted): void;
  /** The same, for a fault of the guard. */
  faults?(error: unknown): void;
  /** For the log too: a fault that the line of this computer has met. */
  meets?(fault: Fault): void;
  /** The version of this program. */
  readonly release?: Name;
};
/** What the machine itself is asked for each time stands beside it. */
export type Own = Pick<Facts, 'system' | 'arm' | 'cores' | 'group' | 'last' | 'of_others' | 'areas'>;
/** Why it did not begin, or does not go on. */
export type Stopped = 'held' | 'another-holder' | 'new-settings' | 'idle' | 'folder gone' | 'could not ask';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
/** So much of an output is read for the name of a missing program. */
const READS = 16_384;
/** So long after a refusal that may pass the same is asked again. */
const LATER = 5 * SECOND;
/** They stand for what this version knows, and are no programs. */
const SIGNS: readonly Name[] = [KNOWS_VOLUMES, KNOWS_WAYS];
/** So long an order waits for the queue before it holds here alone. The command that brings it waits for five seconds. */
const ANSWERS_WITHIN = 3 * SECOND;
/** After so long a program is looked for again, because a person can install another one. */
const LOOKS_AGAIN = 10 * 60 * SECOND;
/** So often the line hears that time has passed. */
const TICK = 5 * SECOND;
/** So often it tries again to delete what a worker has left, when Docker or the system did not answer. */
const CLEARS_AGAIN = 60 * SECOND;
/** So long nothing waits or runs before it goes, because one command often follows another. */
const IDLE = 60 * SECOND;
/** The one before it closes its door first and then lets go of the line. That takes no longer. */
const [LOOKS, CLOSES_WITHIN] = [100, 5 * SECOND];
/** So long whoever has a computer leave its queue may take to write down that it asks none any more. */
const FORGETS_WITHIN = 10 * SECOND;
/** After the limit of a job its worker may tidy up and send, and so long nobody else gets its cores. */
const TIDIES = 1_200;
/** So often it asks Caretaker, which may be asked every ten seconds. */
const CARE_AGAIN = 10 * SECOND;
/** So often it asks whether Docker is there. */
const DOCKER_AGAIN = 60 * SECOND;
/** For so long after its beginning it looks at each tick, because Docker can come up after it. */
const DOCKER_COMES = 3 * 60 * SECOND;
/** So often it deletes what is too old. A receiver that a command has started lives for minutes, so the time of the last time is kept. */
const TIDY = 6 * 3_600 * SECOND;
const LEFT_STAYS = 90 * DAY;
/** So long nobody may be there for a job in the own folder: its command may only just be starting the worker. One that is there may take longer to hang its door. */
const COMES = 30 * SECOND;
/** So long at most a place is kept for a worker that is there and does not hang its door. The next run of the job waits for it once more. */
const OPENS_WITHIN = 5 * MINUTE;
/** How often it knocks, and how often once `COMES` is over, because then it also asks the system each time. */
const [KNOCKS_AGAIN, KNOCKS_LATER] = [200, 2 * SECOND];
/** So long somebody can mend the key of this computer before its jobs that only the queue knows of end without a result. */
const MENDS_WITHIN = 30 * MINUTE;
/** Over a shorter time the load says nothing. */
const SHORTEST = 5 * SECOND;
const mb = (bytes: number) => Math.floor(bytes / 1_048_576);
const NONE: Bytes = { size: 0, async *pieces() {} };

/** A run that this computer has taken. */
type Live = {
  readonly run: Mark; readonly row: Row<TakenRun>; watched: Watched | null;
  /** The processor time of each of its groups, also of those that have gone, and the memory that they held at the last look. */
  readonly worked: Map<string, number>; held: number;
  /** Since when that is known: the moment in which the last look with an answer began, awake. */
  heldAt: number;
  /** The most of any look of this receiver, for a run of which it does not know what was `used` since its command began. */
  most: number;
  /** The system did not say at the last look what it uses. */
  isBlind: boolean;
  /** The longest time for which one of its groups was held still. Nothing where nobody counts it. */
  still: number | null;
  /** Since its command began: the processor time and the standing still from before, and the most memory of any look. Not known of one that began under an earlier receiver. */
  used: { readonly before: number; readonly still: number; readonly most: number } | null;
  /** Why this program ended its command: it hung, that disk was too full for its output, or it held the most when hardly any memory and disk were left. */
  cut: 'hung' | 'full-disk' | 'full-queue' | 'last-resort' | null;
  /** Its worker in the person's folder did not hang its door in time, and the system did not say that it is gone. */
  isUnanswered: boolean;
  /** When its command last did something. */
  stirred: Stirred;
  readonly news: ReturnType<typeof newBell>;
  readonly over: PromiseWithResolvers<Awaited<OwnRun['over']>>;
};

/** What the system says of this computer. */
export type Place = {
  readonly name: Name; readonly system: 'linux' | 'macos'; readonly arm: boolean; readonly home: WholePath; readonly temporary: readonly WholePath[];
  /** All that this computer has, in bytes. */
  readonly memory: number;
};
export type Ports = Pick<Around, 'keeper' | 'here' | 'starts' | 'docker' | 'shelf' | 'disk' | 'clock' | 'machine' | 'caretaker' | 'results' | 'record' | 'notes' | 'leaves' | 'clears' | 'tidiesCopies' | 'heavy' | 'faults' | 'meets' | 'release'> & {
  readonly chance: Chance; readonly folder: OfCode['folder']; readonly settings: SettingsFile;
  /** The cards of this computer, for the files whose values are secret. */
  cards(secrets: readonly WholePath[]): OfCode['cards'];
  /** The way to the queue. */
  wire(server: Server, name: Name): Wire;
};

/** The receiver of a computer that says itself, in its files, what it is. */
export async function receiverAt({ name: called, system, arm, home, temporary, memory }: Place, { chance, folder, settings, cards, wire, ...ports }: Ports): Promise<Stopped> {
  const { clock, here, keeper } = ports;
  const rest = (ms: number) => new Promise<void>((resolve) => { clock.ring(ms, resolve); });
  const looks = async (before?: ComputerSettings) => knownFrom(await settings.read(), home, memory, before);
  let now = await looks();
  if (now.unsure) {
    // Whoever has the line goes on with what the file said before, and keeps its door.
    const kept = await onceLeft(here, clock, ports.leaves, () => keeper.open());
    if (kept === 'held') return kept;
    const shuts = await refuses(here, clock, () => ({ refused: 'cannot-begin', field: null, why: 'unread-file', ...now.unsure }));
    while (now.unsure && typeof shuts === 'function') { await rest(SECOND); now = await looks(); }
    if (typeof shuts === 'function') shuts();
    if (typeof kept === 'object') await kept.close();
    if (typeof shuts !== 'function') return shuts;
  }
  const { settings: { server, secret_files } } = now;
  const name = now.settings.name ?? called;
  const code = codeOf({ folder, cards: cards(secret_files), clock, chance, here: { name, system, several: server !== null, gives_cores: now.settings.cores !== 0, home, temporary } });
  let areas = server && await code.areas();
  let isAnew = false;
  /** What makes it another computer needs another receiver. Everything else counts from the next look. */
  const identity = ({ settings: { name: its, server: asks, secret_files: secret } }: typeof now) => JSON.stringify([its, asks, secret]);
  async function watches(): Promise<void> {
    for (let [first, before] = [identity(now), identity(now)]; ;) {
      await rest(LATER);
      areas &&= await code.areas();
      const next = await looks(now.settings);
      if (next.unsure) continue;
      const is = identity(next);
      // An editor can take the file away for a moment.
      if (is !== first && is === before) { isAnew = true; return; }
      before = is;
      if (is === first) now = next;
    }
  }
  async function forgets(): Promise<void> {
    for (const until = clock.awake() + FORGETS_WITHIN; clock.awake() < until; await rest(LOOKS)) {
      const next = await looks(now.settings);
      if (!next.unsure && !next.settings.server) return;
    }
  }
  void watches();
  return receiver({
    ...ports, chance, name, code, queue: server && toQueue(wire(server, name), name, clock, chance), anew: () => isAnew, forgets,
    async isNamed(at, words) {
      // A command that the settings name with its script alone runs behind the program that reads the script.
      for (const one of namableAs(words)) {
        const found = one.length ? await code.find(at, one, { needs: [], here: true }) : null;
        if (found && !('refused' in found) && found.kind.command !== null && found.kind.command.trim() !== '*') return true;
      }
      return false;
    },
    own() { const { cores, group, last, of_others } = now.settings; return { system, arm, cores, group, last, of_others, areas: areas && areas.all }; },
    owns: () => now.settings.own_programs,
    only_here: () => areas?.only_here ?? [], mayTell: async () => (await code.areas()).tells,
  });
}
/** Whoever cannot begin opens its door all the same, and says there why. Otherwise every command would wait for it. */
function refuses(here: Here, clock: Clock, why: () => Refusal): ReturnType<typeof openHere> {
  const no = async () => why();
  return openHere(here, clock, { handIn: no, follow: no, order: no, red: no, rent: no, settings: no, guard: no, guardEnded: no, status: no, report: no, makeWay: no });
}
/** Waits for a receiver that is just going, and has one that a command started make way for the one of the service. Any other that opens its door stays. */
async function onceLeft<T>(here: Here, clock: Clock, leaves: boolean | undefined, open: () => Promise<T | 'held'>): Promise<T | 'held'> {
  for (let until = clock.awake() + CLOSES_WITHIN; ;) {
    const held = await open();
    if (held !== 'held' || clock.awake() >= until) return held;
    const end = await here.knock();
    if (typeof end === 'object') {
      const how = leaves ? 'stays' : await makesWay(end, clock);
      end.close();
      if (how === 'stays') return held;
      if (how === 'went') until = clock.awake() + CLOSES_WITHIN;
    }
    await new Promise<void>((resolve) => { clock.ring(LOOKS, resolve); });
  }
}
/** Comes back once this receiver is no more the one whose door stands in the folder: somebody has deleted that, or it cannot be read. One look alone can fail. */
async function untilGone(here: Here, clock: Clock): Promise<void> {
  const mine = JSON.stringify(await here.holder());
  for (let misses = 0; misses < 2;) {
    await new Promise<void>((resolve) => { clock.ring(LATER, resolve); });
    misses = JSON.stringify(await here.holder()) === mine ? 0 : misses + 1;
  }
}
const BARS = {
  'no-room': { refused: 'no-room' }, newer: { refused: 'cannot-begin', why: 'newer-state', field: null }, 'could not ask': { refused: 'cannot-begin', why: 'unread-state', field: null },
} as const satisfies { readonly [bar: string]: Refusal };

/** What the line hears of a run that is over. A shell says 124 of a command that was ended for its time. `last`: what was left when this one was ended as a last resort. */
export function endOf(over: RunOver, last: LastResort | null = null): RunEnd {
  const cut = (why: Exclude<Why, 'withdrawn'>, exit: number): RunEnd => why === 'last-resort' ? { how: 'full-disk', exit, ...last && { last_resort: last } } : { how: why === 'late' ? 'too-long' : why, exit };
  switch (over.how) {
    case 'whole': return over.cut === null ? { how: 'ran', exit: over.exit } : over.cut === 'withdrawn' ? { how: 'withdrawn' } : cut(over.cut, over.exit);
    case 'ended': return over.why === 'withdrawn' ? { how: 'withdrawn' } : cut(over.why, 124);
    case 'not-ready': return over.notReady.why === 'did-not-prepare' ? { how: 'not-prepared', exit: over.notReady.exit } : 'taken' in over.notReady ? { how: 'no-room', behind: [] } : { how: over.notReady.why };
    case 'no-code': return { how: 'no-code' };
    case 'wrong': return { how: 'not-believed' };
    case 'lost': return { how: 'lost' };
  }
}

/** Which run was ended as a last resort, when that was decided, and what was left then. */
type Resort = { readonly run: Mark; readonly at: number; readonly its: LastResort };
function resortIn(text: string | undefined): Resort | null {
  const { run, at, its } = JSON.parse(text ?? '{}') as { readonly [field: string]: unknown };
  const last = readLastResort(its);
  return typeof run === 'string' && isMark(run) && typeof at === 'number' && last ? { run, at, its: last } : null;
}

const isOfFull = ({ how }: RunEnd) => how === 'full-disk' || how === 'full-queue';

type Rows = { readonly [row: string]: object };
const NOWHERE: Wire = { hang: async () => 'could not ask', knock: async () => 'could not ask' };

/** Comes back only when it cannot begin or go on. Its workers live on, and the next receiver takes them up. */
export async function receiver(around: Around): Promise<Stopped> {
  const { name, queue, starts, shelf, disk, code, clock } = around;
  const rest = (ms: number) => new Promise<void>((resolve) => { clock.ring(ms, resolve); });
  const isFull = async () => isAlmostFull(DEFAULTS, name, await shelf.free());
  const stopped = Promise.withResolvers<Stopped>();
  /** What the line said last, one after the other. Nobody listens before what lies on the disk was read. */
  let said_: Promise<unknown> | undefined;
  const mine_ = (tells: readonly Tell[]) => tells.filter(({ to }) => to === name);
  const opens = () => onceLeft(around.here, clock, around.leaves, () => hold({
    keeper: around.keeper, clock, chance: around.chance, settings: () => DEFAULTS, of: name, queue: queue && newQueue, expects: [name], ...around.release && { release: around.release }, faults: (fault) => around.meets?.(fault),
    tells(tells) {
      for (const tell of tells) {
        if (tell.tell === 'brake') void around.record.brake(tell.change).catch(around.faults);
        if (tell.tell === 'memory') void around.record.memory(tell.change).catch(around.faults);
        if (tell.tell === 'last-resort') void around.record.lastResort(tell.change).catch(around.faults);
        // In a queue it is the queue that writes it down.
        if (tell.tell === 'said' && !queue) void around.record.said(tell.change).catch(around.faults);
      }
      said_ = said_?.then(() => hears(tells));
    },
  }));
  let held = await opens();
  if (typeof held === 'string' && held !== 'held') {
    let bar: keyof typeof BARS = held;
    const shuts = await refuses(around.here, clock, () => BARS[bar]);
    if (shuts === 'could not ask') return shuts;
    let isGone = false;
    if (around.leaves) void untilGone(around.here, clock).then(() => { isGone = true; });
    for (const since = clock.awake(); typeof held === 'string' && held !== 'held'; held = await opens()) {
      bar = held;
      await rest(LATER);
      if (isGone) return 'folder gone';
      if (around.leaves && !queue && clock.awake() - since >= IDLE) { shuts(); return 'idle'; }
    }
    shuts();
  }
  if (held === 'held') return held;
  const line = held;
  /** Never beside what is heard already, or two of them would take the same run. */
  function again(): void { said_ = said_?.then(() => hears(line.standing(name))); }
  const lies = (puts: Rows) => ({ puts: new Map(Object.entries(puts).map(([row, some]) => [row, JSON.stringify(some)])) });
  async function keeps(puts: Rows, drops: readonly string[] = []): Promise<boolean> {
    const how = await line.keep({ ...lies(puts), drops });
    if (how === 'another-holder') stopped.resolve(how);
    return how === 'kept';
  }
  async function moves(happened: Happened, puts: Rows = {}): Promise<Moved['refused']> {
    const { refused } = await line.move(happened, lies(puts));
    if (refused === 'another-holder') stopped.resolve(refused);
    return refused;
  }
  /** Until there is room for it. */
  async function surely(happened: Happened): Promise<void> { while (await moves(happened) === 'no-room') await rest(LATER); }
  /** Whether the queue decides. Without one, and while it is silent, the line here does. */
  const isLed = () => line.state.queue !== null && !line.state.queue.silent;
  const row = (kind: string, of: Mark) => `${kind}/${of}`;
  /** One that cannot be read is passed over, and stays. */
  function rows<T>(kind: string, read: (some: unknown) => T | undefined): Map<Mark, T> {
    return new Map([...line.beside].flatMap(([called, text]) => {
      const [its, of = ''] = called.split('/');
      const some = its === kind && isMark(of) ? read(JSON.parse(text)) : undefined;
      return some && isMark(of) ? [[of, some] as const] : [];
    }));
  }

  /** Without a queue nobody asks it anything. */
  const far = queue ?? toQueue(NOWHERE, name, clock, around.chance);
  /** Something that the queue should hear at once is new. */
  const news = newBell();
  const taken = new Map<Mark, Live>();
  /** Runs of which this computer is just letting go. What lies here of them is not to be counted on. */
  const going = new Set<Mark>();
  /** Runs whose files, and output when nobody can ask for it, still have to go from the shelf, and those that were typed here of which that was seen to. */
  const [owed, laid] = [new Set<Mark>(), new Set<Mark>()];
  const live = (its: TakenRun, watched: Watched | null): Live => {
    const { run } = its.start;
    const one = { run, watched, worked: new Map(), held: 0, heldAt: -Infinity, most: 0, isBlind: false, still: null, used: null, cut: null, isUnanswered: false, stirred: { at: clock.awake(), worked: 0 }, row: rowOf(its, (next) => keeps({ [row('taken', run)]: writtenTaken(next) })), news: newBell(), over: Promise.withResolvers<Awaited<OwnRun['over']>>() };
    if (its.over) one.over.resolve({ files: its.over.files, brought: its.files });
    return one;
  };

  /** What is left of jobs that were typed here, and of runs that were here. */
  const left: Map<Mark, Left> = rows('left', readLeft);
  const ran: Map<Mark, Ran> = rows('ran', readRan);
  /** What was ordered here about this computer or its group and the queue has not heard. */
  let ordered: readonly OutOrIn[] = readOrdered(JSON.parse(line.beside.get('ordered') ?? 'null'))?.orders ?? [];
  /** What the queue has said last of this computer. It goes before what stands in the settings here, which the queue hears as they are. */
  let heard_ = queue && readHeard(JSON.parse(line.beside.get('heard') ?? 'null')) || { group: null, own_programs: null };
  const groupHere = () => heard_.group ?? around.own().group;
  /** The name behind each mark that the queue has in place of one. */
  const unnamed = new Map((readUnnamed(JSON.parse(line.beside.get('unnamed') ?? 'null'))?.names ?? []).map(({ mark, name: its }) => [mark, its] as const));
  function markOf(its: Name): Name {
    const known = [...unnamed].find(([mark, one]) => one === its && mark !== its)?.[0];
    const mark = known ?? newUnnamed(around.chance.key());
    // The oldest go first, so what is still asked for has to be new.
    unnamed.delete(mark);
    unnamed.set(mark, its);
    return mark;
  }
  /** Without room for it a mark holds as long as this program. Those of a pause that goes on are always among the newest. */
  function keepsUnnamed(): Promise<boolean> {
    const ours = new Set(line.state.computers.flatMap(({ outs }) => outs.map(({ as }) => as)));
    for (const [mark, its] of [...unnamed]) if (ours.has(its)) { unnamed.delete(mark); unnamed.set(mark, its); }
    return keeps({ unnamed: writtenUnnamed(unnamed) });
  }
  /**
   * The names under which the queue knows the pauses of this program: marks, and its own name once the cards let that go, which then stands
   * beside the marks as one of itself. An earlier version has not written that down, but this line has heard of the pause.
   */
  function namesOfPause(as: Name, tells: boolean): readonly Name[] {
    const known = [...unnamed].flatMap(([mark, its]) => its === as ? [mark] : []);
    if (known.length) return known;
    return [tells || line.state.computers.some(({ outs }) => outs.some((out) => out.as === as)) ? as : markOf(as)];
  }
  /** Of a pause the queue hears neither the words nor who began it, unless the cards of this computer let them go. */
  async function asksQueue(asked: Order): ReturnType<ToQueue['order']> {
    if (!('as' in asked)) return far.order(asked);
    const { as } = asked;
    const [tells, known] = [await around.mayTell(), unnamed.size];
    if (asked.do === 'out') {
      const told = tells ? asked : { ...asked, as: as && markOf(as), because: asked.because && markOf(asked.because) };
      if (tells && as) unnamed.set(as, as);
      // A program ends its pause by the same name, also when another receiver hears of it and the cards say something else by then.
      if (unnamed.size > known) await keepsUnnamed();
      return far.order(told);
    }
    if (as === null) return far.order(asked);
    let refused: Refusal | undefined;
    let done: Awaited<ReturnType<ToQueue['order']>> = 'done';
    for (const its of namesOfPause(as, tells)) {
      const how = await far.order({ ...asked, as: its });
      if (how === 'no answer') return how;
      if (isDone(how)) done = how; else refused ??= how;
    }
    if (!refused) unnamed.delete(as);
    if (unnamed.size !== known) await keepsUnnamed();
    return refused ?? done;
  }
  /** The queue knows an area that stays here only by its mark, so an order about it has to name that one. */
  async function settingsHere(order: SettingAsked | null): Promise<{ readonly form: Uint8Array } | Refusal> {
    const known = unnamed.size;
    const marked = <T extends Pick<SettingOrder, 'id' | 'of'>>(one: T): T => one.id === 'rented' && one.of !== null && around.only_here().includes(one.of) ? { ...one, of: markOf(one.of) } : one;
    const asked = order && ('together' in order ? { ...order, together: order.together.map(marked) } : marked(order));
    if (unnamed.size > known) await keepsUnnamed();
    const said = namedForm(orEnded(await far.settings(asked)), unnamed);
    return 'form' in said ? formOf(readHere(JSON.parse(new TextDecoder().decode(said.form)))) : said;
  }
  /** Of a job that stays here the queue hears that a program was missing, and not which. */
  const endFor = (end: RunEnd, isHome: boolean): RunEnd => isHome && end.how === 'lacks' ? { ...end, program: markOf(end.program) } : end;
  const typed = typedHere(rows('typed', readTyped), {
    left, name, system: around.own().system, queue: far, shelf, disk, clock, results: around.results, came: () => { void fitsNow(); }, isLed, isFull, order,
    silent: () => line.state.queue?.silent ? { runs_on: groupHere()?.alone ?? null, trouble: far.trouble() } : null,
    again,
    measured: (asks) => line.measured(asks, facts, [...taken.values()].filter((one) => !one.row.now.over).map(thereOf)),
    isInLine: (mark) => line.state.jobs.some(({ asks }) => asks.mark === mark),
    keep: (mark, next) => keeps({ [row('typed', mark)]: writtenTyped(next) }),
    async begins(asks, next) {
      const refused = await moves({ what: 'handed-in', asks, code_here: true }, { [row('typed', asks.mark)]: writtenTyped(next) });
      return refused === null ? 'kept' : refused === 'no-room' ? refused : 'not-kept';
    },
    async cancels(next) {
      const { mark } = next.job;
      const puts = { [row('typed', mark)]: writtenTyped(next) };
      const refused = await moves({ what: 'cancel', mark, by: null }, puts);
      // Its end is on its way already.
      return refused === null || (refused === 'has-ended' && await keeps(puts));
    },
    bundle: async (picture, has) => bytesOf(await code.bundle(picture, has, 'away')),
    packages: async ({ packages, ...picture }) => packages === null ? NONE : bytesOf(await code.packages({ ...picture, packages }, 'away')),
    drops: (picture) => code.drop(picture),
    frees() { void sweeps(); },
    own: (run) => { const one = taken.get(run); return one && !going.has(run) && !isEmptied(one) ? { over: one.over.promise, noWorker: !isInFolder(one) || one.watched?.progress.given ? null : one.isUnanswered ? 'silent' : 'gone' } : undefined; },
    stir: () => news.ring(),
  });

  async function bytesOf(made: Awaited<ReturnType<Code['bundle']>>): Promise<Bytes | 'stays'> {
    if ('refused' in made) return 'stays';
    const { file, bytes } = made;
    if (bytes === 0) return NONE;
    const there = await disk.read(file);
    return there === 'nothing' ? 'stays' : there;
  }

  /** All processor time that runs have used here, as far as anybody has looked. */
  let ours = 0;
  /** Says whether the system knew it all. */
  async function measures(one: Live): Promise<boolean> {
    const from = clock.awake();
    const names = await namesOf(one);
    const all = await Promise.all(names.map((name, nth) => starts.uses(name, nth ? [] : one.row.now.containers)));
    one.isBlind = all.includes('could not ask');
    if (one.isBlind) return false;
    const uses = all.flatMap((some) => some === 'could not ask' ? [] : some);
    for (const { of, processor } of uses) {
      const before = one.worked.get(of) ?? 0;
      if (processor > before) { ours += processor - before; one.worked.set(of, processor); }
    }
    for (const { still } of uses) if (still !== null) one.still = Math.max(one.still ?? 0, still);
    one.held = uses.reduce((sum, { memory }) => sum + memory, 0);
    one.heldAt = from;
    one.most = Math.max(one.most, one.held);
    if (one.used) one.used = { ...one.used, most: Math.max(one.used.most, one.held) };
    // A container that the system never showed may work, and nobody would see it.
    return one.row.now.containers.every((number) => one.worked.has(number));
  }
  const workedBy = ({ worked }: Live) => [...worked.values()].reduce((sum, processor) => sum + processor, 0);
  async function measuresFromHere(one: Live): Promise<void> { await measures(one); one.used = { before: workedBy(one), still: one.still ?? 0, most: one.held }; }
  const usedBy = (one: Live) => one.used && { core_seconds: (workedBy(one) - one.used.before) / SECOND, memory_mb: mb(one.used.most), still_seconds: one.still === null ? null : (one.still - one.used.still) / SECOND };
  /** A run goes on while its receiver is changed for a new one. What it holds is there all the same, and only its processor time is not known any more. */
  const heldBy = (one: Live) => usedBy(one)?.memory_mb ?? (one.watched?.began != null && one.most > 0 ? mb(one.most) : null);
  const stirs = (one: Live) => { one.stirred = { at: clock.awake(), worked: workedBy(one) }; };
  /**
   * Whether it may work in a container that somebody else has started. Nobody names that one here, so its work is seen by nobody.
   * Only a job in the person's own folder can, and a project that names its own time for the command has thought of it.
   */
  async function mayWorkElsewhere(one: Live): Promise<boolean> {
    const its = typed.jobOf(one.row.now.start.mark);
    if (!its || its.picture || its.found.limits.quiet_minutes !== null) return false;
    if (isInContainer(foundOn(its.found, around.own().system).job.command.map(String))) return true;
    const all = await Promise.all((await namesOf(one)).map((name) => starts.words(name)));
    return all.some((some) => some === 'could not ask' || some.some(handsOn));
  }
  /** Until its command is over. Memory that was held between two looks is not seen. */
  async function weighs(one: Live): Promise<void> {
    const quiet = one.row.now.start.quiet_minutes * MINUTE;
    stirs(one);
    for (let looked = one.stirred; one.watched?.over === null && !one.row.now.over;) {
      await rest(SECOND);
      const isKnown = await measures(one);
      const now = { at: clock.awake(), worked: workedBy(one) };
      // Whoever has stood still here cannot say what a job did meanwhile.
      if (!isKnown || now.at - looked.at > MINUTE || (isIdle(looked, now) && await mayWorkElsewhere(one))) stirs(one);
      looked = now;
      one.stirred = stirredBy(one.stirred, now, quiet);
      if (isHanging(one.stirred, now, quiet)) cuts(one, 'hung');
    }
  }

  /** The run that was ended here last as a last resort. A new receiver needs it to say why, and so that it ends no second one. */
  let resort = resortIn(line.beside.get('last-resort'));
  let [short, isWatching, unkept] = [null as number | null, false, null as Resort | null];
  /** Until then none is ended, by the clock that nobody sets. */
  let calmUntil = clock.awake() + (resort ? restAfter(resort.at, clock.now()) : 0);
  const running = () => [...taken.values()].filter(({ row }) => !row.now.over);
  /** While a run is there. It asks nothing beside what is left: what each run holds is measured all the time. A disk that is almost full may refuse to keep what was done, so that is tried until it stands. */
  async function watchesRoom(): Promise<void> {
    if (isWatching) return;
    isWatching = true;
    for (let those = running(); those.length || unkept; those = running()) {
      if (unkept && await keeps({ 'last-resort': unkept })) unkept = null;
      if (!those.length) { await rest(ROOM_AGAIN); continue; }
      const { last_memory_gb: memory = DEFAULTS.everywhere.lastMemoryGb, last_disk_gb: disk = DEFAULTS.everywhere.lastDiskGb } = those.reduce((so, one) => one.row.now.start.given_at > so.row.now.start.given_at ? one : so).row.now.start;
      const room = await around.machine.room();
      const next = lookedAt(short, room, { memory, disk }, clock.now());
      short = next.short;
      if (next.isTime && clock.awake() >= calmUntil && room !== 'could not ask') await endsLargest(room);
      await rest(ROOM_AGAIN);
    }
    isWatching = false;
  }
  async function endsLargest(room: Room): Promise<void> {
    // Whoever is over by itself holds nothing any more but what it tidies up.
    const all = running().filter(({ watched }) => watched?.over?.by !== 'itself').map((one) => ({ one, held: one.held, goes: isWithdrawn(one) || one.cut !== null || !!one.watched?.ends }))
      .filter(({ one, goes }) => goes || clock.awake() - one.heldAt <= HELD_FOR);
    const most = largestOf(all, room);
    if (!most) return;
    // First the end: a disk without room can keep the row waiting.
    cuts(most.one, 'last-resort');
    resort = { run: most.one.run, at: clock.now(), its: { memory_free_mb: mb(room.memory_free), disk_free_mb: mb(room.disk_free ?? 0), held_mb: mb(most.held) } };
    calmUntil = clock.awake() + restAfter(resort.at, resort.at);
    if (!await keeps({ 'last-resort': resort })) unkept = resort;
  }

  const secondsOf = ({ minutes }: Start) => Math.max(1, Math.round(minutes * 60));
  /** A command that is over already has its result, and that waits for room. */
  const cuts = (one: Live, why: NonNullable<Live['cut']>) => { if (!one.watched?.over) one.cut ??= why; };
  const isWithdrawn = ({ row: { now } }: Live) => now.ends || typed.isWithdrawn(now.start.mark);

  function ownJob(run: Mark, seconds: number, { found, picture }: HandIn): Job {
    const { job, copy } = foundOn(found, around.own().system);
    if (!picture) return { ...job, run, copy: null, code: null, packages: null, seconds, leaves_nothing: false };
    const { store, work, head, brought, branches, packages } = picture;
    return { ...job, run, copy: copy ?? run, code: { store, work, head, brought, branches }, packages, seconds, leaves_nothing: false };
  }
  const theirJob = (run: Mark, seconds: number, { job, copy, code: its, packages, leaves_nothing }: Work): Job => ({ ...job, run, copy: copy ?? run, code: its, packages, seconds, leaves_nothing });

  const copyHere = (own: HandIn | undefined) => own && foundOn(own.found, around.own().system).copy;
  const copyOf = ({ run, row: { now: { start, work } } }: Live): Mark => (copyHere(typed.jobOf(start.mark)) ?? work?.copy) ?? run;
  /** The runs that are not over and work on copies of the same folder. */
  const sharing = (one: Live): readonly Mark[] => [...taken.values()].filter((other) => other !== one && !other.row.now.over && copyOf(other) === copyOf(one)).map(({ run }) => run);
  /** Before a run ends for what the queue has refused. Its job may get the next one at once. */
  async function letsPass(one: Live): Promise<void> { for (const until = clock.awake() + LATER; clock.awake() < until && !isWithdrawn(one);) await rest(SECOND); }
  /** What to run. Nothing when nobody waits for it any more, or nobody knows it. */
  async function jobFor(one: Live): Promise<Job | null> {
    const job = await foundFor(one);
    const { number, alone } = one.row.now.start;
    return job && { ...job, number: /^\d+$/.test(number) ? Number(number) : null, ...alone && { measures: true } };
  }
  async function foundFor(one: Live): Promise<Job | null> {
    const { start } = one.row.now;
    const seconds = secondsOf(start);
    const own = typed.jobOf(start.mark);
    if (own) return ownJob(one.run, seconds, own);
    while (!isWithdrawn(one)) {
      const work = one.row.now.work ?? await far.work(start.mark);
      if (work === 'no answer') { await rest(SECOND); continue; }
      // From a queue that went back to a version without ways comes what was typed, and that is not what runs.
      if ('refused' in work || work.on || work.job.variables.includes(WAYS_ARE_GONE)) { await letsPass(one); return null; }
      if (one.row.now.work || await one.row.change({ work })) return theirJob(one.run, seconds, work);
      await rest(LATER);
    }
    return null;
  }

  async function fetched(one: Live, said: Fetch): Promise<Fetched> {
    const { mark } = one.row.now.start;
    const own = typed.jobOf(mark);
    if (own) {
      const { picture } = own;
      const bytes = !picture ? 'stays' : said.what === 'code' ? await bytesOf(await code.bundle(picture, said.has, 'here'))
        : picture.packages === null ? NONE : await bytesOf(await code.packages({ ...picture, packages: picture.packages }, 'here'));
      return bytes === 'stays' ? { do: 'leave' } : { do: 'go-on', bytes };
    }
    while (!isWithdrawn(one)) {
      const came = await far.codeDown({ mark, what: said.what, has: said.what === 'code' ? said.has : [] });
      if (came === 'no answer') { await rest(SECOND); continue; }
      if (!('refused' in came)) return { do: 'go-on', bytes: came.bytes };
      await letsPass(one);
      break;
    }
    return { do: 'leave' };
  }

  /** A job in the person's own folder needs what only its own command has, so that one starts its worker. */
  const isInFolder = ({ row: { now: { start: { mark } } } }: Live) => typed.jobOf(mark)?.picture === null;
  /**
   * The names under which the system has the programs of a run. The worker of such a job bears the mark of the job, and belongs to a run once it has taken it.
   * While it still waits it is there for the next one.
   */
  async function namesOf(one: Live): Promise<readonly Mark[]> {
    const { run, watched, row: { now: { start: { mark } } } } = one;
    const isTaken = isInFolder(one) && watched?.progress.given && (watched.began !== null || !await starts.waits(mark));
    return isTaken ? [run, mark] : [run];
  }
  async function stillRuns(one: Live): ReturnType<Opens['runs']> {
    const all = await Promise.all((await namesOf(one)).map((name) => starts.runs(name)));
    return (['could not ask', 'frozen', 'yes'] as const).find((how) => all.includes(how)) ?? 'no';
  }
  async function endsAll(one: Live): Promise<void> { for (const name of await namesOf(one)) await starts.end(name); }
  /** The worker that waits in the person's folder. Its command may have started it only just now. */
  async function waiting(one: Live, cores: number | null): Promise<End | 'nobody' | 'could not ask'> {
    const { run, row: { now: { start: { mark, minutes } } } } = one;
    // Two runs of one job never stand in one folder, and the end of the first would end the worker of the next.
    await Promise.all([...taken.values()].filter((other) => other.run !== run && other.row.now.start.mark === mark).map(({ over }) => over.promise));
    // Before the time of the job is over, or the job would seem to have run too long.
    const [until, last] = [clock.awake() + COMES, clock.awake() + Math.max(COMES, Math.min(OPENS_WITHIN, minutes * MINUTE / 2))];
    for (;;) {
      const end = await starts.knock(mark, cores);
      if (end !== 'nobody' || isWithdrawn(one)) return end;
      const isLate = clock.awake() >= until;
      // On a slow computer a program is there long before it opens its door.
      if (isLate) {
        if (await starts.runs(mark) === 'no') return end;
        if (clock.awake() >= last) { one.isUnanswered = true; return end; }
      }
      await rest(isLate ? KNOCKS_LATER : KNOCKS_AGAIN);
    }
  }
  /** Ends what runs here for nobody: runs that this receiver does not know, and workers whose job is over. */
  async function sweeps(): Promise<'done' | 'could not ask'> {
    const all = await starts.all();
    if (all === 'could not ask') return all;
    const known = new Set([...taken.keys(), ...typed.open(), ...[...taken.values()].filter(({ row: { now } }) => !now.over).map(({ row: { now } }) => now.start.mark)]);
    for (const name of all) if (!known.has(name)) await starts.end(name);
    return 'done';
  }

  /** A shell has only the number for a program that is not there, so its name comes from what was printed. */
  async function orLacks(run: Mark, end: RunEnd): Promise<RunEnd> {
    if (end.how !== 'ran' || end.exit !== NOT_FOUND) return end;
    const program = (await lastOf(shelf, run, READS)).map(missingIn).find((one) => one !== null);
    return program ? { how: 'lacks', program, exit: end.exit } : end;
  }

  /** From the place that is kept until the queue has all of the result. */
  async function runs(one: Live, before: Watched): Promise<void> {
    const { run, row: { now: { start } } } = one;
    const prints = () => { stirs(one); one.news.ring(); typed.prints(run); };
    const holds: Holds = {
      // A worker can still hold a lot when it is told to end. It has to get rid of that before it says how its command ended, and nobody keeps it.
      async output({ from, bytes }) {
        if (isForRoom(one.watched?.ends)) return 'kept';
        const isShort = await isFull();
        if (isShort && one.cut === 'last-resort') return 'kept';
        const how = await shelf.add(outputOf(run), from, bytes);
        if (isShort || how === 'no room') cuts(one, 'full-disk');
        if (how === 'no room') return 'not kept';
        prints();
        return 'kept';
      },
      async cut(at) {
        const how = await shelf.cut(outputOf(run), at);
        return how === 'no room' ? 'not kept' : how === 'lacks' && (isForRoom(one.watched?.ends) || one.watched?.ends?.why === 'last-resort') ? 'kept' : how;
      },
      async keep(watched) {
        const puts = { [row('watched', run)]: writtenWatched(watched) };
        // Its worker still tidies up and sends, so this is the last moment that shows what the command alone has used.
        if (watched.over && !one.watched?.over) await measures(one);
        const begins = one.watched?.began == null && watched.began !== null;
        if (!(begins ? await moves({ what: 'begun', computer: name, run }, puts) === null : await keeps(puts))) return 'not kept';
        one.watched = watched;
        if (begins) { news.ring(); await measuresFromHere(one); void weighs(one); }
        return 'kept';
      },
      async container(number) { const { containers } = one.row.now; return containers.includes(number) || await one.row.change({ containers: [...containers, number] }) ? 'kept' : 'not kept'; },
      async file({ bytes, also = [] }, parts) {
        const files = [...one.row.now.files];
        const known = new Map(files.map(({ name: its }, nth) => [its, nth]));
        const nthOf = (its: Brought['name']) => known.get(its) ?? files.length;
        const [first, all] = [nthOf(parts[0]?.name as Brought['name']), 1 + also.length];
        if (await shelf.put(fileOf(run, first, all), bytes) !== 'kept') return 'not kept';
        for (const { name: its, length, runs: canRun, at, size } of parts) {
          const nth = nthOf(its);
          known.set(its, nth);
          files[nth] = { name: its, length, runs: canRun, ...all > 1 && { lies: { first, all, at, size } } };
        }
        return await one.row.change({ files }) ? 'kept' : 'not kept';
      },
      fetched: (said) => fetched(one, said),
      place: async () => ({ do: 'begin', processes: Math.max(1, one.row.now.start.told) }),
      wish: () => isWithdrawn(one) && one.cut !== 'last-resort' ? 'withdrawn' : one.cut,
      thawed() { stirs(one); },
      notes: (what) => around.notes?.(run, what),
    };
    const cores = around.own().cores === null || start.cores === 0 ? null : start.cores;
    // Once a worker has the job, any other one can pass on to it.
    const opens: Opens = { open: () => isInFolder(one) && !one.watched?.progress.given ? waiting(one, cores) : starts.open(run, cores), runs: () => stillRuns(one), end: () => endsAll(one) };
    void watchesRoom();
    const job = await jobFor(one);
    if (before.began !== null && !before.over) void weighs(one);
    const its = await orLacks(run, endOf(job ? await watch(job, before, holds, opens, clock) : isWithdrawn(one) ? { how: 'ended', why: 'withdrawn' } : { how: 'no-code' }, resort?.run === run ? resort.its : null));
    const end = 'behind' in its ? { ...its, behind: sharing(one) } : its;
    const files = one.watched?.progress.ended?.files ?? null;
    const over = { end, used: usedBy(one), printed: await shelf.length(outputOf(run)), files: files === null ? null : typeof files === 'number' ? { count: one.row.now.files.length } : { left: files } };
    if (end.how === 'no-docker') breaksDocker();
    // No program shows its containers. A worker that was ended has left them, and they would go on beside the next job.
    // Any command may have made some, and the settings need not say so. In the folder of the person a worker may not have told of them.
    if (job?.docker || (end.how !== 'ran' && (job?.copy === null || one.row.now.containers.length > 0))) await clearsOnce();
    untold.add(run);
    const [own, { began = null, over: ended = null }] = [typed.jobOf(start.mark), one.watched ?? {}];
    const last_resort = 'last_resort' in end ? end.last_resort : undefined;
    const learns: Happened | null = own && staysHome(own) && 'exit' in end && (end.how === 'ran' || last_resort) && (began !== null || last_resort)
      ? { what: 'measured', mark: start.mark, run, exit: end.exit, held_mb: heldBy(one), cores: start.cores, told: start.told, seconds: Math.max(0, (ended?.at ?? clock.now()) - (began ?? clock.now())) / SECOND, used: over.used, ...last_resort && { last_resort } } : null;
    // Together with the end, so that a receiver that begins again learns from each run once.
    while (!await (learns ? one.row.change({ over }, async (next) => await moves(learns, { [row('taken', run)]: writtenTaken(next) }) === null) : one.row.change({ over }))) await rest(LATER);
    prints();
    one.over.resolve({ files: over.files, brought: one.row.now.files });
    void clears();
    if (!isLed()) await tellsLine(one);
    untold.delete(run);
  }
  /** One after the other. Two at once would each take what the other is at for the work of somebody alive. */
  let clearing: ReturnType<Around['clears']> = Promise.resolve('cleared');
  const clearsOnce = () => clearing = clearing.then(() => around.clears());
  let [isClearing, isDue] = [false, false];
  /** A worker deletes the folder of its run. When it was gone before that, nobody else would before the next job. */
  async function clears(): Promise<void> {
    isDue = true;
    if (isClearing) return;
    isClearing = true;
    while (isDue) {
      isDue = false;
      while (await clearsOnce() !== 'cleared') await rest(CLEARS_AGAIN);
    }
    isClearing = false;
  }
  const isEmptied = ({ row: { now: { work, over, told_at } } }: Live) => work?.leaves_nothing === true && told_at !== null && over !== null && over.printed === 0 && over.files === null;
  /** Of a client's code nothing stays here once the queue has the result, and neither does what it printed. A job that was typed here and gets the same result fetches it from the queue like any other. */
  async function letsGo(one: Live): Promise<void> {
    const { run, row } = one;
    const { over, up, told_at, work } = row.now;
    if (!work?.leaves_nothing || !over || !up || told_at === null) return;
    const isNoted = isEmptied(one);
    going.add(run);
    if (isNoted || await row.change({ over: { ...over, printed: 0, files: null }, files: [] })) { if (!await typed.lets(run)) owed.add(run); }
    going.delete(run);
  }
  /** Of a run that was typed elsewhere only its end stays, as after its day, so that an earlier version reads it too. */
  async function forgetsEarly(one: Live): Promise<void> {
    const { run, row: { now: { over, told_at } } } = one;
    if (taken.get(run) !== one || !over || told_at === null || typed.awaits(run) || line.standing(name).some((tell) => tell.tell === 'start' && tell.run === run)) return;
    const its: Ran = { at: told_at, end: over.end, let_go: true };
    going.add(run);
    if (await keeps({ [row('ran', run)]: writtenRan(its) }, [row('taken', run), row('watched', run)])) { taken.delete(run); ran.set(run, its); owed.add(run); }
    going.delete(run);
  }
  let emptied = -Infinity;
  /** Lets go of what runs brought up to the queue, and of files that lie where the person finds them. With little room on the disk nothing that nobody needs waits for its time. */
  async function letsAllGo(): Promise<void> {
    const isTight = ((await shelf.free()) ?? Infinity) < TIGHT_ROOM;
    const until = clock.now() - (isTight ? FILES_STAY_TIGHT : FILES_STAY);
    for (const one of [...taken.values()]) {
      const { work, over, up, told_at, files, start: { mark } } = one.row.now;
      if (!over || work?.leaves_nothing) continue;
      if (typed.jobOf(mark)) { const home = files.length && !laid.has(one.run) ? typed.homeAt(one.run) : null; if (home !== null && home <= until) { laid.add(one.run); owed.add(one.run); } }
      // Output alone is small, and with it a queue that has lost its state need not have the job run again.
      else if (queue && work && up && told_at !== null && told_at <= until && files.length) await (said_ = said_?.then(() => forgetsEarly(one)));
    }
    for (const run of [...owed]) if (await typed.lets(run)) owed.delete(run);
    if (!isTight || clock.awake() - emptied < MINUTE) return;
    emptied = clock.awake();
    await empties(HOUR);
  }
  /** Not even for a queue that has been silent for a day. A result without its output is none, and so the run counts as lost. */
  async function letsOldGo(): Promise<void> {
    const waits = [...taken.values()].filter(({ row: { now: { work, over, told_at } } }) => work?.leaves_nothing && over && told_at === null);
    if (!waits.length) return;
    const old = new Set((await shelf.list('runs')).filter(({ changed }) => clock.now() - changed >= DAY - TICK).map(({ name: run }) => run));
    for (const { run, row } of waits) {
      const { over } = row.now;
      if (old.has(run) && over && await row.change({ over: { ...over, end: { how: 'lost' }, printed: 0, files: null }, files: [] })) await shelf.drop(`runs/${run}`);
    }
  }
  /** Runs that are over, and the line here has not heard it yet. */
  const untold = new Set<Mark>();
  /** The line here hears how a run ended, and that nothing of it is left. It passes over what it has never given a place. */
  async function tellsLine({ run, row: { now: { over } } }: Live): Promise<void> {
    if (!over) return;
    untold.add(run);
    await surely({ what: 'over', computer: name, run, end: over.end, used: over.used });
    untold.delete(run);
    await surely({ what: 'gone', computer: name, run });
  }

  /** Brings output and files of a run to the queue. A job that was typed here has them here already. */
  async function goesUp(one: Live): Promise<void> {
    const { run } = one;
    const { mark } = one.row.now.start;
    /** Whether the queue wants more of it. */
    async function asked<T extends object | string>(ask: () => Promise<T | No>): Promise<Exclude<T, No> | null> {
      for (;;) {
        const said = await ask();
        if (said === 'no answer') { await rest(SECOND); continue; }
        if (typeof said !== 'object' || !('refused' in said)) return said as Exclude<T, No>;
        if (said.refused !== 'not-kept' && said.refused !== 'no-room') return null;
        if (said.refused === 'no-room') {
          cuts(one, 'full-queue');
          const { over } = one.row.now;
          if (over && isOfFull(over.end)) return null;
        }
        await rest(LATER);
      }
    }
    /** What the queue has of a run that was ended for a full disk is all that it gets, when it takes no more. */
    async function all(): Promise<Partial<NonNullable<TakenRun['over']>>> {
      if (!queue || typed.jobOf(mark)) { await one.over.promise; return {}; }
      let at = 0;
      for (;;) {
        const { rung } = one.news;
        const isOver = one.row.now.over !== null;
        const piece = await shelf.piece(outputOf(run), at);
        if (piece === 'nothing') { if (isOver) break; await one.news.after(rung); continue; }
        const said = await asked(() => far.outputUp({ mark, run, from: piece.from, at: piece.at }, piece.bytes));
        if (!said) break;
        at = Math.min(said.at, await shelf.length(outputOf(run)));
      }
      await one.over.promise;
      const { over, files } = one.row.now;
      const isCut = over !== null && isOfFull(over.end);
      const printed = isCut ? { printed: at } : {};
      let takesSeveral = false;
      for (let nth = 0; nth < files.length;) {
        const some: { readonly file: Brought; readonly bytes: Bytes }[] = [];
        const fits = roomTogether();
        for (const file of files.slice(nth)) {
          const bytes = await fileOn(shelf, run, nth + some.length, file.lies);
          if (bytes === 'nothing' || !fits({ name: file.name, size: bytes.size })) break;
          some.push({ file, bytes });
          if (!takesSeveral) break;
        }
        const [first] = some;
        if (!first) { nth += 1; continue; }
        let count = 0;
        const sends = async () => {
          // A queue that gave no answer may be another one now, which takes one at a time.
          const [, ...more] = takesSeveral ? some : [first];
          const also = more.map(({ file: { name: its, length, runs: canRun }, bytes: { size } }) => ({ name: its, length, runs: canRun, size }));
          const { name: its, length, runs: canRun } = first.file;
          const said = await far.fileUp({ mark, run, nth, name: its, length, runs: canRun, several: true, ...also.length && { also } }, inOne([first, ...more].map(({ bytes }) => bytes)));
          [takesSeveral, count] = [said === 'takes several', 1 + more.length];
          return said;
        };
        if (!await asked(sends) && isCut) return { ...printed, files: { left: 'no-room' } };
        nth += count;
      }
      return printed;
    }
    const less = await all();
    const { over } = one.row.now;
    while (!await one.row.change({ up: true, over: over && { ...over, ...less }, ...!queue && { told_at: clock.now() } })) await rest(LATER);
    news.ring();
  }

  /** Runs that are being kept. */
  const arrives = new Set<Promise<void>>();
  /** Kept before anything of it starts. A run that was here once never starts again: whoever asks for it hears again how it ended. */
  async function takes(start: Start): Promise<void> {
    const old = taken.get(start.run);
    if (old) { if (old.row.now.told_at !== null) await old.row.change({ told_at: null }); return; }
    const before = ran.get(start.run);
    if (before) {
      const its: TakenRun = { ...newTaken(start), over: { end: before.let_go && clock.now() - before.at < DAY ? { how: 'lost' } : before.end, used: null, printed: 0, files: null }, up: true };
      if (!await keeps({ [row('taken', start.run)]: writtenTaken(its) }, [row('ran', start.run)])) return;
      ran.delete(start.run);
      taken.set(start.run, live(its, null));
      news.ring();
      return;
    }
    const [its, watched] = [newTaken(start), newRun(clock.now())];
    if (await moves({ what: 'heard', computer: name, run: start.run }, { [row('taken', start.run)]: writtenTaken(its), [row('watched', start.run)]: writtenWatched(watched) }) !== null) return;
    const one = live(its, watched);
    taken.set(start.run, one);
    void runs(one, watched);
    void goesUp(one);
    news.ring();
  }
  async function ends(run: Mark): Promise<void> {
    const one = taken.get(run);
    if (one && !one.row.now.over && !one.row.now.ends) await one.row.change({ ends: true });
  }

  /** The system does not say how this computer is, so nobody measures the runs either. */
  let isBlind = false;
  const thereOf = (one: Live): There => {
    const [{ start }, used] = [one.row.now, usedBy(one)];
    return { run: one.run, mark: start.mark, begun: one.watched?.began != null, cores: start.cores, alone: start.alone, gpu: start.gpu, most_seconds: secondsOf(start) + TIDIES, core_seconds: used?.core_seconds ?? null, memory_mb: heldBy(one), ...(isBlind || one.isBlind) && { blind: true } };
  };
  /** A run is there until all of its result has gone up, so it cannot be taken for lost before that. */
  function said(): { readonly there: readonly There[]; readonly ended: readonly Ended[] } {
    const all = [...taken.values()];
    return {
      there: all.filter((one) => !one.row.now.up).map(thereOf),
      ended: all.flatMap(({ run, row: { now: { up, told_at, over, start, work } } }) => {
        if (!up || told_at !== null || !over) return [];
        const own = typed.jobOf(start.mark);
        const isOwn = own !== undefined;
        // What came from elsewhere came with its work.
        return [{ run, end: endFor(over.end, own ? staysHome(own) : work === null), used: over.used, printed: isOwn ? 0 : over.printed, files: isOwn ? null : over.files }];
      }),
    };
  }
  /** Results that the queue has had, for one that has forgotten them. Where nothing is left to give, the job has to run again. */
  const had = (): readonly Had[] => [...taken.values()].flatMap(({ run, row: { now: { start: { mark }, work, over, told_at } } }) =>
    over && told_at !== null && !work?.leaves_nothing && RESULTS.some((how) => how === over.end.how) ? [{ mark, run }] : []);
  type Beside = Pick<Facts, 'load_percent' | 'outside_cores' | 'outside_memory_mb' | 'inside_cores' | 'inside_memory_mb' | 'used_cores' | 'used_memory_mb'>;
  let load: { readonly counted: Counted; readonly beside: Beside } | undefined;
  const tenths = (cores: number | null) => cores === null ? null : Math.round(cores * 10) / 10;
  /**
   * What everything here uses that is no job. The first look has nothing to compare with, so it knows no cores. Two that ask at once get one
   * answer: the second would measure from the first, and between them lies hardly any time.
   */
  let besides: Promise<Beside> | null = null;
  const besideJobs = (now: Now) => besides ??= measuresBeside(now).finally(() => { besides = null; });
  async function measuresBeside({ processors, busy, memory_held, inside }: Now): Promise<Beside> {
    const at = clock.awake();
    if (load && at - load.counted.at < SHORTEST) return load.beside;
    let held = 0;
    for (const one of taken.values()) if (!one.row.now.over) { await measures(one); held += one.held; }
    const counted = { at, busy, ours, inside: inside && inside.busy };
    const cores = usedBetween(load?.counted, counted, processors);
    const outside_memory = Math.max(0, memory_held - held);
    // For people: each computer of a group shows its own.
    const shown = (cores.outside ?? 0) - (groupHere() ? cores.inside ?? 0 : 0);
    const beside = {
      load_percent: Math.round(shown / processors * 100), outside_cores: tenths(cores.outside), outside_memory_mb: mb(outside_memory),
      inside_cores: tenths(cores.inside), inside_memory_mb: inside && mb(Math.min(outside_memory, inside.memory_held)),
      used_cores: tenths(cores.used), used_memory_mb: mb(memory_held),
    };
    load = { counted, beside };
    return beside;
  }
  /** Whoever decides hears at once what is new of this computer. */
  async function tellsFacts(): Promise<void> { news.ring(); if (!isLed()) await saysHere(); }
  const programs = new Map<Name, { readonly version: Name | null; readonly at: number }>();
  const wanted = new Set<Name>();
  const looked = new Set<Name>();
  /** Whoever decides asks for a program once a job needs it, and hears of it with the facts. */
  async function looksFor(names: readonly Name[]): Promise<void> {
    for (const one of names) {
      wanted.add(one);
      if (looked.has(one)) continue;
      looked.add(one);
      const [old, found] = [programs.get(one), SIGNS.includes(one) ? { version: '0' as Name } : await around.machine.program(one)];
      looked.delete(one);
      if (found === 'could not ask') continue;
      const { version } = found;
      programs.set(one, { version, at: clock.now() });
      if (old && old.version === version) continue;
      await tellsFacts();
    }
  }
  /** Those for which the queue has asked, under the names that it knows. */
  const askedFor = new Set<Name>();
  const programsNow = (): Facts['programs'] => [...programs].map(([called, { version }]) => ({ name: called, version }));
  const began = clock.awake();
  /** `isBroken`: a job could start no container, and from then on only one that starts counts. */
  let docker = { works: false, isBroken: [...rows('taken', readTaken).values()].some(({ over }) => over?.end.how === 'no-docker'), at: -Infinity };
  async function looksForDocker(): Promise<void> {
    const mayCome = !docker.works && !docker.isBroken && clock.awake() - began < DOCKER_COMES;
    if (clock.awake() - docker.at < (mayCome ? TICK : DOCKER_AGAIN)) return;
    docker = { ...docker, at: clock.awake() };
    const { isBroken } = docker;
    const trial = around.chance.key().slice(0, 20);
    const works = isBroken ? isMark(trial) && await around.docker.starts(trial) === 'yes' : await around.docker.answers();
    // Meanwhile a job may have found that it is broken.
    if (docker.isBroken !== isBroken || works === docker.works) return;
    docker = { ...docker, works, isBroken: isBroken && !works };
    await tellsFacts();
  }
  const breaksDocker = () => { docker = { works: false, isBroken: true, at: clock.awake() }; };
  let facts: Facts = { ...NOTHING_KNOWN, gpu_unsure: true, ...around.own() };
  /** Whether it can take a job at all. As long as it cannot, it asks each time, because a person may have brought what was missing. */
  let ready = { is: true, at: -Infinity };
  async function toolsNow(): Promise<boolean> {
    const at = clock.awake();
    if (!ready.is || at - ready.at >= LOOKS_AGAIN) { const how = await starts.ready(); if (how !== 'could not ask') ready = { is: how === 'yes', at }; }
    return ready.is;
  }
  let listed: { readonly at: number; readonly seen: readonly Seen[] } | null = null;
  /** The guard always looks anew, because it ends what it sees. */
  const heavy: Heavy = { ...around.heavy, async look() { const [at, seen] = [clock.awake(), await around.heavy.look()]; if (seen !== 'could not ask') listed = { at, seen }; return seen; } };
  const takenBy = ownPrograms(heavy);
  let kept: readonly Takes[] = [];
  /** Without a program that is named nobody asks for the list. When the system does not answer, what it said last still holds. */
  async function keptNow(): Promise<Facts['kept_memory']> {
    const owns = (heard_.own_programs ?? around.owns?.() ?? []).map(({ program, with: words = [], memory_gb }): OwnProgram => ({ program, with: words, memory: memory_gb * 1_073_741_824 }));
    const seen = !owns.length ? [] : listed && clock.awake() - listed.at < SECOND ? listed.seen : await heavy.look();
    const now = seen === 'could not ask' ? seen : await takenBy(seen, owns);
    if (now !== 'could not ask') kept = now;
    return kept.length ? { will_mb: mb(kept.reduce((sum, { will }) => sum + will, 0)), held_mb: mb(kept.reduce((sum, { held }) => sum + held, 0)) } : null;
  }
  let care: { readonly at: number; readonly says: Care | null } | null = null;
  async function careNow(): Promise<Care | null> {
    if (care && clock.awake() - care.at < CARE_AGAIN) return care.says;
    const how = await around.caretaker?.state() ?? 'could not ask';
    care = { at: clock.awake(), says: how === 'could not ask' ? null : careIn(how.said, care?.says ?? null, clock.now()) };
    return care.says;
  }
  /** The queue says what it needs to know, and hears only whether so many minutes have passed. */
  let nobodyAfter: number = PERSON_MINUTES;
  const isLong = (ms: number | null) => ms === null ? null : ms >= nobodyAfter * MINUTE ? nobodyAfter : 0;
  /** Caretaker looks at the person itself, so its word goes before that of the system. On a Linux it never says any, and then the system does. */
  function untouched(says: Care | null, bySystem: number | null): number | null {
    if (!says || (says.untouched_ms === 'unasked' && around.own().system !== 'macos')) return isLong(bySystem);
    return says.untouched_ms === 'unasked' ? null : isLong(says.untouched_ms);
  }
  /** When the system does not answer, what it said last still holds, but not that nobody is there. */
  async function factsNow(): Promise<Facts> {
    // Asked first: what a program takes between the two looks then counts twice, and not never.
    const kept_memory = await keptNow();
    const [now, tools, says] = [await around.machine.now(), await toolsNow(), await careNow()];
    const own = { ...around.own(), tools, kept_memory, t3: says && says.t3.map(({ on, ms, late }) => ({ on, ms, late })), untouched_minutes: untouched(says, now === 'could not ask' ? null : now.untouched), ...!tools && { cores: 0 } };
    isBlind = now === 'could not ask';
    // An earlier queue would take a computer without numbers for an idle one.
    if (now === 'could not ask') return { ...facts, ...own, programs: programsNow(), docker: docker.works, blind: true };
    const { processors, memory_short, memory_spent, battery, hot, gpu } = now;
    facts = {
      ...facts, ...own, programs: programsNow(), docker: docker.works, processors, memory_short, memory_spent, battery, hot, ...gpu === 'could not ask' ? { gpu_unsure: true } : { gpu, gpu_unsure: false }, memory_mb: mb(now.memory), memory_free_mb: mb(now.memory_free),
      load: now.load, disk_free_mb: now.disk_free === null ? null : mb(now.disk_free), ...await besideJobs(now),
    };
    return facts;
  }
  /** The queue hears only of programs that it has named itself. It asks for others when a job from here needs them that never leaves. */
  const factsFor = (its: Facts): Facts => ({
    ...its, areas: its.areas && its.areas.map((one) => around.only_here().includes(one) ? markOf(one) : one),
    programs: [...askedFor].flatMap((one) => { const has = programs.get(unnamed.get(one) ?? one); return has ? [{ name: one, version: has.version !== null && isUnnamed(one) ? 'some' as Name : has.version }] : []; }),
  });
  /** The line here hears how this computer is. `unheard` too: also of runs whose end the queue has not heard. */
  async function saysHere(unheard = false): Promise<void> {
    const facts = await factsNow();
    // Whatever the line knows already and is not in this list is lost for it, so nothing may come between the list and the line.
    while (arrives.size) await Promise.all(arrives);
    const there = [...taken.values()].filter(({ run, row: { now: { over, told_at } } }) => !over || untold.has(run) || (unheard && told_at === null)).map(thereOf);
    await moves({ what: 'said', computer: name, facts: { ...facts, group: groupHere() }, there, open: typed.open(), highest: 0, knows: [], changes: null, had: null });
  }
  /** The queue says nothing any more. What it has given to this computer goes on, and nothing of it is given out again. */
  async function goesAlone(): Promise<void> {
    await saysHere(true);
    if (await moves({ what: 'silent' }) !== null) return;
    again();
    for (const one of taken.values()) if (one.row.now.told_at === null) await tellsLine(one);
  }
  /** Lets go of runs and jobs that are over for a day, but for a line about each. */
  async function forgets(): Promise<void> {
    const at = clock.now();
    // The queue that would have confirmed it may be left by now.
    const heardAt = ({ watched, row: { now: { told_at } } }: Live) => told_at ?? (queue ? null : watched?.over?.at ?? null);
    const runs = [...taken.values()].filter((one) => one.row.now.over && one.row.now.up && at - (heardAt(one) ?? at) > DAY);
    const stays = new Set([...taken.values()].filter((one) => !runs.includes(one)).map((one) => one.row.now.start.mark));
    const jobs = [...typed.past()].filter(([mark]) => !stays.has(mark));
    const old = ([['left', left], ['ran', ran]] as const).flatMap(([kind, all]) => [...all].filter(([, one]) => at - one.at > LEFT_STAYS).map(([of]) => [kind, all, of] as const));
    const ends = queue ? runs.flatMap(({ run, row: { now: { over } } }) => over ? [[run, { at, end: over.end }] as const] : []) : [];
    const lines = jobs.flatMap(([mark, its]) => its ? [[mark, its] as const] : []);
    const puts = Object.fromEntries([...lines.map(([mark, its]) => [row('left', mark), writtenLeft(its)] as const), ...ends.map(([run, its]) => [row('ran', run), writtenRan(its)] as const)]);
    const drops = [...jobs.map(([mark]) => row('typed', mark)), ...runs.flatMap(({ run }) => [row('taken', run), row('watched', run)]), ...old.map(([kind, , of]) => row(kind, of))];
    if (drops.length && !await keeps(puts, drops)) return;
    for (const [, all, of] of old) all.delete(of);
    for (const [mark] of jobs) typed.forgets(mark);
    for (const { run } of runs) taken.delete(run);
    for (const [mark, its] of lines) left.set(mark, its);
    for (const [run, its] of ends) ran.set(run, its);
  }
  /** Lets go of all output that nobody can ask for any more. */
  async function empties(most = DAY - TIDY): Promise<void> {
    const at = clock.now();
    const isNeeded = (run: string) => isMark(run) && (taken.has(run) || typed.needs(run) || line.state.jobs.some(({ run: now, before, over }) => now?.run === run || before.some((one) => one.run === run) || (over !== null && 'run' in over && over.run === run)));
    for (const { name: run, changed } of await shelf.list('runs')) if (!isNeeded(run) && at - changed > most) await shelf.drop(`runs/${run}`);
  }
  /** What each result takes, and when it had come as it was measured. A result does not change, so it is measured once. */
  let weighed = new Map(Object.entries(JSON.parse(line.beside.get('weighed') ?? '{}') as { readonly [name: string]: readonly [number, number] }));
  async function measuresResults(): Promise<void> {
    const found = await disk.folders(around.results);
    if (found === 'could not ask') return;
    const all = [];
    const next: typeof weighed = new Map();
    for (const { name: its, changed } of found) {
      // A name with a dot holds files that are still on their way.
      if (its.startsWith('.')) continue;
      const known = weighed.get(its);
      const bytes = known?.[0] === changed ? known[1] : await disk.takes(`${around.results}/${its}` as WholePath);
      if (bytes !== 'could not ask') next.set(its, [changed, bytes]);
      all.push({ name: its, came: changed, bytes: bytes === 'could not ask' ? null : bytes });
    }
    await fitResults(all, clock.now(), async ({ name: its }) => await disk.drop(`${around.results}/${its}` as WholePath) === 'done' && next.delete(its));
    const isNew = JSON.stringify([...next]) !== JSON.stringify([...weighed]);
    weighed = next;
    if (isNew) await keeps({ weighed: Object.fromEntries(next) });
  }
  /** One at a time: two at once would each take for what the other has taken already. */
  let fitting: Promise<void> = Promise.resolve();
  const fits = () => fitting = fitting.then(measuresResults).catch(around.faults);
  let tidied = Number(line.beside.get('tidied') ?? NaN);
  async function tidies(): Promise<void> {
    const at = tidied = clock.now();
    await disk.tidy(around.results, at - RESULT_STAYS);
    await fits();
    // Never beside a start that is just heard, or a run could be forgotten and taken at once.
    await (said_ = said_?.then(forgets));
    await empties();
    await code.tidy(typed.pictures());
    await line.keep({ puts: new Map([['tidied', `${at}`]]) });
    await around.tidiesCopies().catch(around.faults);
  }
  let [inside, isEnding, busy, asked] = [0, false, clock.awake(), 0];
  /** Jobs that somebody hands in at this moment, and what they wait for while it is asked whether this computer may leave its queue. */
  let [handing, leaving]: [number, Promise<unknown> | null] = [0, null];
  /** Whoever comes while it goes hears nothing, and asks the next one. */
  const answers = <Given extends unknown[], T>(does: (...given: Given) => Promise<T>) => async (...given: Given): Promise<T> => {
    if (isEnding) return new Promise<never>(() => {});
    inside += 1;
    try { return await does(...given); } finally { inside -= 1; }
  };
  const tidiesNow = answers(tidies);
  const fitsNow = answers(fits);
  const isTidy = () => clock.now() >= tidied && clock.now() - tidied < TIDY;
  /** The jobs that were typed here or run here and are not over. `untold`: also those of which the queue has not heard all, if this receiver asks one. */
  const jobsHere = (untold = false) => new Set([...typed.open(), ...[...taken.values()].flatMap(({ row: { now: { start: { mark }, over, up, told_at } } }) => !over || (untold && (!up || (queue && told_at === null))) ? [mark] : [])]).size;
  // What a silent queue has not heard is kept, and the next receiver tells it, if it still asks one.
  const isBusy = () => inside > 0 || jobsHere(!queue || isLed() || !around.anew?.()) > 0
    || (!queue && line.state.jobs.some(({ over, asks }) => !over || !written.has(asks.mark)));
  function goes(): void {
    if (isBusy()) { busy = clock.awake(); return; }
    const why = around.anew?.() ? 'new-settings' : around.leaves && (asked > 0 || (!queue && guarding.now().how === null && clock.awake() - busy >= IDLE)) ? 'idle' : null;
    if (why) { isEnding = true; stopped.resolve(why); }
  }
  async function handsIn(job: HandIn): ReturnType<typeof typed.answers.handIn> {
    await leaving;
    if (isEnding) return new Promise<never>(() => {});
    handing += 1;
    try { return await typed.answers.handIn(job); } finally { handing -= 1; }
  }
  let refused_since: number | null = null;
  /** The queue has let go of this computer, or has another key for it. What it gave to others comes home no more, and whoever waits for that would wait for ever. */
  function givesUp(): void {
    if (isLed()) refused_since = null;
    if (far.trouble() !== 'key-refused') return;
    refused_since ??= clock.awake();
    if (clock.awake() - refused_since < MENDS_WITHIN) return;
    const { jobs, queue: its } = line.state;
    typed.givesUp((mark) => jobs.some(({ asks, run }) => asks.mark === mark && !run) && !!its?.jobs.some((one) => one.mark === mark && one.on !== null));
  }
  async function ticks(): Promise<never> {
    for (;;) {
      if (!isLed()) await saysHere();
      else if (far.silentFor() >= SILENT_AFTER) await goesAlone();
      // One that could not be kept is told once more.
      const stands = line.standing(name);
      if (stands.some((tell) => tell.tell === 'start' && !taken.has(tell.run))) again();
      // An hour passes without any news, and so does the place before a job. A queue says it with each look.
      if (!isLed()) said_ = said_?.then(() => { if (!isLed()) typed.hears(line.standing(name).filter(({ tell }) => tell === 'waits')); });
      void looksFor([...wanted].filter((one) => clock.now() - (programs.get(one)?.at ?? -Infinity) >= LOOKS_AGAIN));
      if (!queue) await writes();
      if (!isTidy()) void tidiesNow();
      void looksForDocker();
      givesUp();
      await letsOldGo();
      await letsAllGo();
      // A command may have started a worker for a job that was over by then.
      void sweeps();
      goes();
      await rest(TICK);
    }
  }
  /** Before the queue hears of this computer again, or it could give out what a person has just forbidden. Whether it can be asked for more. */
  async function tellsOrdered(): Promise<boolean> {
    for (let [first] = ordered; first; [first] = ordered) {
      const how = await asksQueue(first);
      if (how === 'no answer') return false;
      // A queue that has lost its state knows this computer again once it has looked.
      if (!isDone(how) && (how.refused === 'not-kept' || (how.refused === 'unknown-computer' && !isLed()))) return true;
      const told = first;
      ordered = ordered.filter((one) => one !== told);
      if (!await (ordered.length ? keeps({ ordered: writtenOrdered(ordered) }) : keeps({}, ['ordered']))) return true;
    }
    return true;
  }
  /** Always asks the queue what holds now, and begins again as soon as it has something new to say itself. */
  async function looks(): Promise<never> {
    // An answer can come at the same moment as the news, and is passed over then.
    let isTaken = true;
    for (;;) {
      const { rung } = news;
      if (!await tellsOrdered()) { await Promise.race([rest(SECOND), news.after(rung)]); continue; }
      const known = unnamed.size;
      const facts = factsFor(await factsNow());
      const mine = said();
      const { state } = line;
      if (unnamed.size > known) { await keepsUnnamed(); continue; }
      const answer = far.look({ facts, ...mine, open: openOf(state), ...rememberedOf(state, had), knows: state.queue?.beside.map(({ run }) => run) ?? [], meanwhile: meanwhileOf(state).map((one) => ({ ...one, asks: askedOfQueue(one.asks) })) }, isTaken);
      const heard = await Promise.race([answer, news.after(rung).then(() => 'news' as const)]);
      if (heard === 'news') { isTaken = false; continue; }
      if (heard !== 'no answer' && 'refused' in heard && heard.refused === 'not-there') {
        // The queue has lost some of a result that was up already.
        for (const { run } of mine.ended) { const one = taken.get(run); if (one && await one.row.change({ up: false })) void rest(LATER).then(() => goesUp(one)); }
      }
      if (heard === 'no answer' || 'refused' in heard) { await Promise.race([rest(SECOND), news.after(rung)]); continue; }
      for (const { run } of mine.ended) { const one = taken.get(run); if (one && await one.row.change({ told_at: clock.now() })) void letsGo(one); }
      nobodyAfter = heard.nobody_after ?? PERSON_MINUTES;
      const now = writtenHeard({ group: heard.group ?? null, own_programs: heard.own_programs ?? null });
      if (JSON.stringify(now) !== JSON.stringify(writtenHeard(heard_)) && await keeps({ heard: now })) heard_ = now;
      const wasLed = isLed();
      for (const tell of heard.tells) if (tell.tell === 'look-for') for (const one of tell.programs) askedFor.add(one);
      const { tells } = named(heard, unnamed);
      await moves({ what: 'told', ...heard, tells });
      isTaken = true;
      // Nothing says whether the queue asks a second time or still, so each time counts.
      typed.hears(tells.filter(({ tell }) => tell === 'code'));
      if (!wasLed) again();
    }
  }
  async function hears(tells: readonly Tell[]): Promise<void> {
    const mine = mine_(tells);
    for (const tell of mine) {
      if (tell.tell === 'start') { const comes = takes(tell); arrives.add(comes); await comes.finally(() => arrives.delete(comes)); }
      if (tell.tell === 'end') await ends(tell.run);
      if (tell.tell === 'look-for') void looksFor(tell.programs);
    }
    typed.hears(mine);
  }

  const moment = (): Moment => ({ now: clock.now(), awake: line.state.awake, key: '' });
  /** Whoever sits here sees and steers all that this line knows. */
  const SEES: Sees = { self: name, areas: 'all', steers: true };
  const withOwn = (said: { readonly form: Uint8Array } | Refusal) => 'refused' in said ? said : { ...said, own: typed.own(), trouble: queue && far.trouble(), waits_to_change: around.anew?.() ?? false, kept_for: kept.map(({ program, with: words, will, held }) => ({ program: program.slice(program.lastIndexOf('/') + 1) as Name, with: words, memory_mb: mb(will + held) })) };
  const formOf = (some: object) => ({ form: new TextEncoder().encode(JSON.stringify(some)) });
  const lately = latelyIn(around.record);
  /** Without a queue the record is kept here. */
  const written = new Set<Mark>();
  async function writes(): Promise<void> {
    for (const job of line.state.jobs) {
      const { asks: { mark }, over, run } = job;
      if (!over || written.has(mark) || (run && !run.gone && !run.end)) continue;
      if (await writeDown(around.record, endedOf(job, moment(), expectedOf(line.state, job), [], line.state), clock.now()) === 'not kept') return;
      written.add(mark);
    }
  }
  /** Whether it is about this computer, or about the group for which it stands. A name that both have means the group. */
  function isOurs(asked: Exclude<Order, Leave>): asked is OutOrIn {
    const group = groupHere();
    return (asked.do === 'out' || asked.do === 'in') && (asked.of === null || (asked.of === group?.name ? group.alone === name : asked.of === name));
  }
  let turn: Promise<unknown> = Promise.resolve();
  /**
   * What this computer may order for itself holds here at once, and the queue hears it as soon as it can. One after the other, so that the
   * queue hears them as they were typed.
   */
  async function orderHere(asked: OutOrIn): Promise<DoneHere | Refusal> {
    const how = queue && !ordered.length && isLed() ? await Promise.race([asksQueue(asked), rest(ANSWERS_WITHIN).then(() => 'no answer' as const)]) : 'no answer';
    const here = () => line.state.computers.find((one) => one.name === name);
    if (how !== 'no answer' && !isDone(how)) {
      // This line has heard the same end, and it counts here only once too.
      if (how.refused === 'is-back' && here()?.ended.some(({ as }) => as === asked.as)) await moves(outOrIn(asked, { itself: name }, null));
      return how;
    }
    // While the queue decides, this line may never have heard of its own computer.
    if (!here()) await saysHere();
    const its = asked.do === 'out' ? { ...asked, until: endOfOut(asked, clock.now()) } : asked;
    const isOwed = queue !== null && how === 'no answer';
    if (isOwed) ordered = orderedAlso(ordered, its);
    const refused = await moves(outOrIn(its, { itself: name }, null), isOwed ? { ordered: writtenOrdered(ordered) } : {});
    if (how !== 'no answer') return how;
    if (refused !== null) { ordered = ordered.filter((one) => one !== its); return { refused: 'not-kept' }; }
    news.ring();
    if (asked.do === 'out' && !holdsFor(line.state, { itself: name }, asked.as)) return { refused: 'is-back' };
    return isOwed ? 'later' : 'done';
  }
  /** What a person orders. The queue decides about it, and while it is silent, or when there is none, the line here. */
  async function order(asked: Order): Promise<DoneHere | Refusal> {
    const here = asked.do !== 'leave' ? isOurs(asked) && (() => orderHere(asked)) : (asked.of === null || asked.of === name) && leavesQueue;
    if (here) { const mine = turn.then(here); turn = mine; return mine; }
    if (isLed()) { const how = await asksQueue(asked); return how === 'no answer' ? { refused: 'connection-ended' } : how; }
    // They are the queue's to decide, and nobody keeps such a word for it.
    if (queue && isByHand(asked)) return { refused: 'connection-ended' };
    const happened = asked.do === 'leave' ? null : happens(asked, line.state);
    const had = line.state.first;
    const refused = happened ? await moves(happened) : 'unknown-job';
    if (refused === null) return asked.do === 'project-first' && !asked.ends && had && had.project !== asked.project ? { whom: [], instead: had.project } : 'done';
    if (queue && (refused === 'unknown-job' || refused === 'unknown-computer')) return { refused: 'connection-ended' };
    return { refused: refused === 'has-ended' || refused === 'does-not-wait' ? 'too-late' : refused === 'unknown-job' || refused === 'unknown-computer' || refused === 'may-not-steer' || refused === 'gives-no-cores' || refused === 'no-other-computer' ? refused : 'not-kept' };
  }
  /** A queue that is silent, or that does not let this computer in, holds nobody. `later`: nobody has told it. */
  async function leavesQueue(): Promise<DoneHere | Refusal> {
    const jobs = jobsHere() + handing;
    if (jobs) return { refused: 'has-jobs', jobs };
    const asks = asksToLeave();
    leaving = asks;
    const how = await asks;
    // From here on nothing that is typed here may wait for that queue, so only the next receiver answers.
    if (isDone(how)) { isEnding = true; void around.forgets?.().then(() => stopped.resolve('new-settings')); }
    leaving = null;
    return how;
  }
  async function asksToLeave(): Promise<DoneHere | Refusal> {
    const how = isLed() ? await Promise.race([far.order({ do: 'leave', of: null }), rest(ANSWERS_WITHIN).then(() => 'no answer' as const)]) : 'no answer';
    if (typeof how === 'object' && 'refused' in how && !['other-name', 'too-far-apart'].includes(how.refused)) return how;
    // A pause was one of the queue, and nobody there could end it any more.
    const wasOut = line.state.computers.some((one) => one.name === name && one.outs.length > 0);
    await moves({ what: 'in', of: { itself: name }, as: null, by: null });
    return how !== 'no answer' && isDone(how) ? how : wasOut ? { whom: [name], later: true } : 'later';
  }
  const outOrIn = (asked: OutOrIn, of: Whom, by: Name | null): Happened => asked.do === 'in' ? { what: 'in', of, as: asked.as, by } : { what: 'out', of, by, out: { until: asked.until, because: asked.because, as: asked.as } };
  function happens(asked: Exclude<Order, Leave>, { jobs }: Line): Happened | null {
    if (asked.do === 'pause') return { what: 'pause', until: asked.until, because: asked.because, by: null };
    if (asked.do === 'go-on') return { what: 'go-on', by: null };
    if (asked.do === 'mode') return { what: 'mode', of: asked.of, is: asked.is, until: asked.until, by: null };
    if (asked.do === 'project-first') return { what: 'project-first', project: asked.project, until: asked.until, ends: asked.ends, by: null, typed_on: name, lies_here: asked.lies_here };
    if (asked.do === 'avoid') { const { do: what, ...its } = asked; return { what, ...its, by: null, typed_on: name }; }
    if (asked.do === 'avoid-ends') { const { do: what, ...its } = asked; return { what, ...its, by: null }; }
    if ('which' in asked) {
      const { which } = asked;
      const mark = 'mark' in which ? which.mark : jobs.find(({ number }) => number === which.number)?.asks.mark;
      return mark ? { what: asked.do, mark, by: null } : null;
    }
    // Of others this line knows nothing, and for its group another one stands.
    return outOrIn(asked, asked.of ?? name, queue && name);
  }

  // What still runs is asked first, so that no run is given out twice.
  const known = rows('watched', readWatched);
  for (const [run, its] of rows('taken', readTaken)) taken.set(run, live(its, known.get(run) ?? null));
  // Its receiver had decided it, and may have been gone before the worker heard.
  const cut = resort && taken.get(resort.run);
  if (cut && !cut.row.now.over) cuts(cut, 'last-resort');
  while (await sweeps() === 'could not ask') await rest(SECOND);
  for (const one of taken.values()) {
    if (!one.row.now.over) void runs(one, one.watched ?? newRun(clock.now()));
    if (!one.row.now.up) void goesUp(one);
    void letsGo(one);
    // It ended, and this program was gone before the line heard of it.
    if (one.row.now.over && line.state.jobs.some((job) => job.run?.run === one.run && !job.run.gone)) void tellsLine(one);
  }
  // It let go of them, and was gone before they had gone.
  for (const { name: run } of await shelf.list('runs')) if (isMark(run) && ran.get(run)?.let_go) owed.add(run);
  void clears();
  // Another queue than the one that was silent hears nothing of it.
  if (!queue && ordered.length) { ordered = []; await keeps({}, ['ordered']); }
  said_ = hears(line.standing(name));
  // Whoever comes in first is told already whether it is there, and a Docker that hangs keeps nobody waiting.
  await Promise.race([looksForDocker(), rest(SECOND)]);
  const guarding = guard({
    heavy, clock, kept: readKept(JSON.parse(line.beside.get('guard') ?? 'null')), keeps: (its) => keeps({ guard: its }), isNamed: around.isNamed,
    system: queue && around.own().system, says: (noted) => say({ say: 'guard-ended', noted }), fault: (error) => around.faults?.(error),
  });
  const door = await openHere(around.here, clock, {
    handIn: answers(handsIn), follow: answers(typed.answers.follow), order: answers(typed.answers.order), red: answers(typed.answers.red),
    // Money is the queue's alone, so without one nobody here can do anything about it.
    settings: answers(async (order) => isLed() ? settingsHere(order) : { refused: queue ? 'connection-ended' : 'may-not-steer' }),
    rent: answers(async (order) => isLed() ? orEnded(await far.rent(order)) : { refused: queue ? 'connection-ended' : 'may-not-steer' }),
    status: answers(async () => {
      if (isLed()) return withOwn(namedForm(orEnded(await far.status()), unnamed));
      const was = await lately(clock.now());
      const shown = line.looks((its) => formOf(status(standsOf(its, line.stands(its, name), moment(), DEFAULTS, [], null, was, line.faults), SEES)), 'shows')?.is
        ?? line.passes(() => formOf(status(standsOf(newLine(null), [], moment(), DEFAULTS, [], null, null, line.faults), SEES)), null);
      return withOwn(shown ?? { refused: 'connection-ended' });
    }),
    guard: answers(async (how) => how && await guarding.turn(how === 'off' ? null : how) !== 'done' ? { refused: 'not-kept' } : { form: new TextEncoder().encode(JSON.stringify(guarding.now())) }),
    guardEnded: answers(async (session) => ({ form: new TextEncoder().encode(JSON.stringify({ ...guarding.now(), noted: guarding.unsaid(session) })) })),
    async makeWay(left) {
      if (!around.leaves) return { refused: 'other' };
      asked += 1;
      void left.then(() => { asked -= 1; });
      return 'done';
    },
    report: answers(async (since) => queue ? namedForm(orEnded(await far.report(since)), unnamed) : { form: new TextEncoder().encode((await report(around.record, SEES, since)).map((one) => `${JSON.stringify(one)}\n`).join('')) }),
  });
  if (door === 'could not ask') { await line.close(); return door; }
  void ticks();
  if (queue) void looks();
  // Without its folder nobody finds it, and no job that is open there ever ends.
  if (around.leaves) void untilGone(around.here, clock).then(() => stopped.resolve('folder gone'));
  const why = await stopped.promise;
  // Another receiver may have hung its door at that place since.
  if (why !== 'folder gone') door();
  await line.close();
  return why;
}
const orEnded = <T extends object>(said: T | 'no answer'): T | { readonly refused: 'connection-ended' } => said === 'no answer' ? { refused: 'connection-ended' } : said;
