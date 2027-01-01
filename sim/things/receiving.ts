// An invented computer with the receiver that ships: commands knock at its door, its workers are invented, and its receiver can
// vanish at any step. What lies on its disk, what its system keeps and what its workers do goes on without it.
import { receiver, receiverAt, type Own, type Stopped } from '../../src/apps/receiver.ts';
import type { Heavy } from '../../src/guard/offers.ts';
import type { Facts } from '../../src/line/offers.ts';
import type { From, Job } from '../../src/passage/offers.ts';
import type { Noted, Uses } from '../../src/run/offers.ts';
import { isWholePath, type Bytes, type ContainerNumber, type Mark, type Name } from '../../src/shared/domain/texts.ts';
import type { Kept } from '../../src/shared/ports/keeper.ts';
import type { Now } from '../../src/shared/ports/machine.ts';
import { toQueue, toReceiver, type FileDown, type FileUp, type HandIn, type Here, type Look, type Refusal, type ToQueue, type Wire } from '../../src/talk/offers.ts';
import { cardsIn } from '../ports/code/cards.ts';
import { folderOn } from '../ports/code/folder.ts';
import { inventedHeavy } from '../ports/guard/heavy.ts';
import { inventedDoors } from '../ports/passage/end.ts';
import { startsOf, type Behind, type Groups } from '../ports/run/starts.ts';
import { keysFrom } from '../ports/shared/chance.ts';
import { clockOf } from '../ports/shared/clock.ts';
import { inventedDisk } from '../ports/shared/disk.ts';
import { inventedCaretaker } from '../ports/shared/caretaker.ts';
import { inventedMachine } from '../ports/shared/machine.ts';
import { shelfForState } from '../ports/shared/keeper.ts';
import { inventedShelf } from '../ports/shared/shelf.ts';
import { inventedRecord } from '../ports/telling/record.ts';
import { inventedDoorway } from '../ports/talk/here.ts';
import { inventedSettings } from '../ports/talk/settings.ts';
import { given, type Script } from '../worlds/one-job.ts';
import { inventedBytes } from './bytes.ts';
import { chanceOf } from './chance.ts';
import { stoppedClock, type Clock } from './clock.ts';
import { heldBy, lifeOf, type Life } from './life.ts';
import { personOf } from './person.ts';
import type { Place } from './queue.ts';
import { hearing, oddIn, strayIn } from './talking.ts';
import type { Ways } from './way.ts';
import { waiting, worker, type Around } from './worker.ts';

export type Computer = {
  readonly facts: Own;
  /** `computer.json` as it lies there at the moment. The receiver reads there what it is, and not from `facts` and `alone`. */
  readonly lies?: () => string | 'absent' | 'could not ask';
  /** The cards that lie there beside it. A test may change them while it runs. */
  readonly cards?: readonly string[];
  /** Only a command starts it, and it goes when nothing waits or runs. */
  readonly leaves?: boolean;
  /** It is in no queue. */
  readonly alone?: boolean;
  readonly machine?: () => Partial<Now> | 'could not ask';
  /** What Caretaker answers there. Nothing: it is not there. */
  readonly care?: () => unknown;
  /** So long it takes there to measure what the computer has free. */
  readonly measures?: number;
  /** So long it takes there to keep anything of its state. */
  readonly keepsIn?: number;
  /** Hears what it tells the queue of itself, as often as it does. */
  readonly tells?: (facts: Facts, there: Look['there']) => void;
  /** The programs that a person has there, each with its version. */
  readonly programs?: ReadonlyMap<string, string>;
  /** Whether Docker answers there at the moment, and whether a container starts in it. Without this there is none. */
  readonly docker?: () => { readonly answers: boolean; readonly starts: boolean; /** So long it takes to answer. */ readonly after?: number };
  /** What every run there has used, as its system says it at that moment. */
  readonly uses?: (containers: readonly ContainerNumber[], run: Mark) => readonly Uses[] | 'could not ask';
  /** The words of the programs that every job in the own folder has there at that moment. */
  readonly words?: () => readonly (readonly string[])[] | 'could not ask';
  /** Whether it lacks something that it needs to start a worker. */
  readonly lacks?: () => boolean;
  /** What the test itself brings about for a job that is typed there. `disturbed`: it is held up or begins again. `loss`: less than all of it comes home, or it stands still. Without this both are a fault, whatever its exit. */
  readonly suffers?: 'disturbed' | 'loss';
  /** So much later than anything else that the queue says comes what it says about output. */
  readonly outputAfter?: number;
  /** What the queue says no to, asked each time that it is asked something. A question can be held here. */
  readonly refuses?: (word: keyof ToQueue) => Refusal['refused'] | null | Promise<null>;
  /** It or the queue is of a version that knows only one file at a time. */
  readonly oneByOne?: boolean;
  /** For so long somebody has the system hold every worker there still. */
  readonly frozen?: { readonly from: number; readonly until: number };
  /** Those of its areas whose jobs never leave it. */
  readonly only_here?: readonly Name[];
  /** The programs of the account beside the jobs, for the guard. */
  readonly heavy?: Heavy;
  /** What a job does there. */
  /** What its disk says that a folder takes, for files that are larger than any that a test lays. */
  folderTakes?(at: string): Promise<number | 'could not ask'>;
  readonly script: Script;
  /** Its way to the queue, and that of a command to its receiver. */
  readonly ways?: Ways; readonly commands?: Ways;
  /** Whether systemd or launchd says that it keeps the receiver. Without it: when no command has started that one. It can say so of a service that never comes. */
  readonly keeps?: () => boolean;
  /** The step at which each of its receivers vanishes, the first one first. A new one starts two seconds later. */
  readonly vanishes?: readonly number[];
  /** The system does not answer when it is asked for the so-manieth time to delete what a worker has left. */
  readonly stuck?: number;
  /** What clearing what dead workers have left waits for. */
  readonly clearing?: () => Promise<void>;
  /** The step at which every worker vanishes that a command has started. */
  readonly worksFor?: number;
  /** So long after the command has started it each of those takes until its door hangs. */
  readonly hangsAfter?: number;
  /** So long it takes until the system shows such a worker. Without it that is at once. */
  readonly seenAfter?: number;
};
/** What the programs of a run have really done. */
export type Really = { readonly printed: { readonly from: From; readonly bytes: Uint8Array }[]; began: number; /** What its worker heard of it. */ job?: Job };

const RESTART = 2_000;
/** What the runs of all computers of one queue have done, because a command hears of a run that may be on another one. */
const ofAll = new WeakMap<Place['net'], Map<Mark, Really>>();
/** What only looks at something, in whichever port it stands. */
const LOOKS = new Set(['all', 'answers', 'files', 'folders', 'free', 'get', 'holds', 'isEmpty', 'length', 'list', 'now', 'piece', 'state', 'takes', 'uses']);
/** A program does each of these as one step of its life, and hears nothing of it when it is gone. */
function livedBy<T extends object>(life: Life, port: T): T {
  return Object.fromEntries(Object.entries(port).map(([name, does]) => [name, typeof does === 'function' ? (...given: unknown[]) => life.step(() => does(...given), LOOKS.has(name)) : does])) as T;
}
const wireOf = (life: Life, wire: Wire): Wire => ({ ...wire, async knock() { const end = await life.step(() => wire.knock(), true); return typeof end === 'string' ? end : heldBy(life, end); } });

export function computerIn({ net }: Pick<Place, 'net'>, clock: Clock, name: Name, { care, facts, lies, leaves: first = false, keeps = () => !first, alone = false, machine, measures = 0, keepsIn = 0, tells, programs, docker = () => ({ answers: false, starts: false }), uses, words, lacks, frozen, suffers, outputAfter = 0, oneByOne = false, refuses, only_here = [], heavy = inventedHeavy([]).heavy, cards = [], script, folderTakes, ways, commands, vanishes = [], worksFor, hangsAfter = 0, seenAfter = 0, stuck, clearing = async () => {} }: Computer) {
  const [state, shelf, groups, doors] = [shelfForState(), inventedShelf(clock.now), new Map() as Groups, inventedDoors()];
  const disk = inventedDisk((bytes) => bytes.join(' '), clock.now);
  const record = inventedRecord();
  const journal: string[] = [];
  const note = (what: string) => { journal.push(`${clock.now()} ${name} ${what}`); };
  const really = new Map<Mark, Really>();
  const everywhere = ofAll.get(net) ?? new Map<Mark, Really>();
  ofAll.set(net, everywhere);
  const [receivers, stopped]: [Life[], Stopped[]] = [[], []];
  /** The jobs whose command has started a worker, and the runs that such a worker has taken. */
  const [byCommand, taken]: [Mark[], Mark[]] = [[], []];
  /** To how many cores the system was told to hold the worker of a run, each time that one was started, and that of a job, each time that it was knocked at. */
  const [holds, knocked]: [(readonly [run: Mark, cores: number | null])[], (readonly [job: Mark, cores: number | null])[]] = [[], []];
  /** When a receiver had the folders of dead runs deleted. */
  const clears: number[] = [];
  const tidiedCopies: number[] = [];
  /** The pictures that had to stay each time when the code was tidied. */
  const tidied: (readonly Mark[])[] = [];
  /** When a receiver tried whether a container starts. */
  const trials: number[] = [];
  let workers = 0;
  const refusing = (queue: ToQueue): ToQueue => refuses ? new Proxy(queue, { get: (of, word: keyof ToQueue) => word === 'silentFor' || word === 'trouble' ? of[word] : async (...given: never[]) => {
    const refused = await refuses(word);
    return refused ? { refused } : (of[word] as (...given: never[]) => unknown)(...given);
  } }) : queue;
  const asks = (queue: ToQueue) => ({ ...queue, look(look: Look, isTaken?: boolean) { tells?.(look.facts, look.there); return queue.look(look, isTaken); }, ...oneByOne && { fileUp({ several: _, ...file }: FileUp, bytes: Bytes) { return queue.fileUp(file, bytes); }, fileDown({ several: _, ...file }: FileDown) { return queue.fileDown(file); } }, ...outputAfter && { async outputDown(asks: Parameters<typeof queue.outputDown>[0]) { const said = await queue.outputDown(asks); await clock.until(clock.now() + outputAfter); return said; } } });
  const port = clockOf(clock);
  const slow = (its: ReturnType<typeof inventedMachine>) => ({ ...its, ...measures && { async now() { await clock.until(clock.now() + measures); return its.now(); } } });
  const way = net.from(name, ways);
  let isDisturbed = ways !== undefined || vanishes.length > 0 || suffers !== undefined;
  const wire: Wire = { ...way, async knock() { const end = await way.knock(); if (typeof end === 'string') isDisturbed = true; return end; } };
  const doorway = inventedDoorway({ clock, ...commands && { ways: commands }, keeps, starts: () => { if (!receivers.at(-1)?.alive()) begins(true); }, ends: () => receivers.at(-1)?.end(), works: startsWorker });

  const did = (run: Mark) => { const one = really.get(run) ?? { printed: [], began: 0 }; really.set(run, one); everywhere.set(run, one); return (what: Parameters<Around['really']>[0]) => { if (what === 'began') one.began += 1; else one.printed.push(what); }; };
  const lives = (group: Parameters<Behind>[2], vanishesAt?: number) => {
    const life = lifeOf(`worker ${workers += 1}`, vanishesAt);
    life.atEnd(group.gone);
    group.atEnd(() => life.end());
    return life;
  };
  const around: Omit<Around, 'really'> = {
    script, copies: new Set(), clock: frozen ? stoppedClock(clock, frozen) : clock,
    hang: (of, its, comes) => { its.atEnd(doors.open(of, comes)); }, knock: (of) => doors.knocked(of),
  };
  const starts = startsOf(groups, (run, end, group) => { const life = lives(group); void worker(life, heldBy(life, end), { ...around, hears: (job) => { (really.get(run) as Really).job = job; }, really: did(run) }); }, {
    ...uses && { uses }, ...words && { words }, ...lacks && { lacks }, frozen: () => frozen !== undefined && clock.now() >= frozen.from && clock.now() < frozen.until,
    waiting: async (_, hang, group) => { const life = lives(group, worksFor); if (hangsAfter > seenAfter) await clock.until(clock.now() + hangsAfter - seenAfter); void waiting(life, hang, { ...around, hears: (job) => { did(job.run); (really.get(job.run) as Really).job = job; }, really: (run) => { taken.push(run); return did(run); } }); },
  });

  /** What a command does once the receiver has its job. */
  function startsWorker(job: Mark): void { byCommand.push(job); if (seenAfter) clock.ring(clock.now() + seenAfter, () => starts.starts(job)); else starts.starts(job); }
  /** With a program its alarms are gone. */
  const clockIn = (life: Life) => ({ ...port, ring(after: number, what: () => void) { const calm = port.ring(after, () => { if (life.alive()) what(); }); life.atEnd(calm); return calm; } });
  /** The door as a program finds it that can vanish. */
  const doorIn = (life: Life): Here => ({ ...livedBy(life, doorway.command), async knock() { const end = await life.step(() => doorway.command.knock()); return typeof end === 'string' ? end : heldBy(life, end); } });
  function begins(leaves: boolean, again = !leaves): void {
    const nth = receivers.length;
    const life = lifeOf(`receiver ${nth + 1}`, vanishes[nth], undefined, clock.now);
    receivers.push(life);
    note(`${life.name} begins`);
    life.atEnd(() => { note(`${life.name} is gone`); if (again) clock.ring(clock.now() + RESTART, () => { if (receivers.at(-1) === life) begins(false); }); });
    const mine = clockIn(life);
    const here = doorway.receiver(doorway.next());
    const door: Here = { ...here, async hang(comes) { const shuts = await life.step(() => here.hang((end) => { if (life.alive()) comes(heldBy(life, end)); })); if (typeof shuts === 'function') life.atEnd(shuts); return shuts; }, async knock() { const end = await life.step(() => here.knock()); return typeof end === 'string' ? end : heldBy(life, end); } };
    const chance = keysFrom(chanceOf(200 + 10 * name.length + nth));
    const code = given(isWholePath, '/home/alice/.oma/engine-room/cache/code');
    const parts = {
      heavy: livedBy(life, heavy), isNamed: async () => false,
      clock: mine, here: door, machine: livedBy(life, slow(inventedMachine(machine, programs))), caretaker: livedBy(life, inventedCaretaker(care)), results: given(isWholePath, '/home/alice/.oma/engine-room/cache/results'),
      keeper: { async open() { const kept = await life.step(() => state.keeper.open()); if (typeof kept === 'string') return kept; life.atEnd(() => void kept.close()); return livedBy<Kept>(life, { ...kept, async keep(...given) { if (keepsIn) await clock.until(clock.now() + keepsIn); return kept.keep(...given); } }); } },
      tidiesCopies: () => life.step(async () => { tidiedCopies.push(clock.now()); }),
      clears: () => life.step(async () => { clears.push(clock.now()); await clearing(); return clears.length === stuck ? 'could not ask' as const : 'cleared' as const; }),
      chance, leaves, record: livedBy(life, record),
      docker: livedBy(life, { answers: async () => { const { answers, after } = docker(); if (after) await new Promise<void>((done) => { port.ring(after, done); }); return answers; }, starts: async () => { trials.push(clock.now()); return docker().starts ? 'yes' as const : 'no' as const; } }),
      starts: { ...livedBy(life, starts), async knock(job: Mark, cores: number | null) { const end = await life.step(() => starts.knock(job, cores)); if (typeof end === 'string') return end; knocked.push([job, cores]); return heldBy(life, end); }, async open(run: Mark, cores: number | null) { holds.push([run, cores]); const end = await life.step(() => starts.open(run, cores)); return typeof end === 'string' ? end : heldBy(life, end); } },
      shelf: livedBy(life, shelf), disk: livedBy(life, { ...disk.disk, ...folderTakes && { takes: folderTakes }, read: async () => inventedBytes(1, script.code) }),
      notes: (run: Mark, what: Noted) => note(`${run} ${what}`),
    };
    const runs = lies ? receiverAt({ name, system: 'linux', arm: false, home: given(isWholePath, '/home/alice'), temporary: [], memory: 32 * 2 ** 30 }, {
      ...parts, settings: livedBy(life, inventedSettings(lies)), wire: () => wireOf(life, wire),
      folder: livedBy(life, { ...folderOn(personOf()), bundle: async () => ({ file: code, bytes: script.code }), drop: async () => {} }), cards: (secrets) => cardsIn({ ...personOf(), get files() { return new Map(cards.map((text, nth) => [`/areas/${nth}.json`, { text }])); } }, { areas: ['/areas'], projects: '/projects', secrets }),
    }) : receiver({
      ...parts, name, only_here: () => only_here, mayTell: async () => !!facts.areas?.length && !only_here.length, own: () => facts, queue: alone ? null : asks(refusing(toQueue(wireOf(life, wire), name, mine, keysFrom(chanceOf(100 + nth))))),
      code: livedBy(life, { async bundle(picture: { readonly may_go: unknown }, _: unknown, goes: 'here' | 'away') { return goes === 'away' && picture.may_go === 'home' ? { refused: 'stays' as const } : { file: code, bytes: script.code }; }, async packages() { return { refused: 'stays' as const }; }, async drop() {}, async tidy(open: readonly { readonly mark: Mark }[]) { tidied.push(open.map(({ mark }) => mark)); } }),
    });
    void runs.then((why) => { stopped.push(why); note(`${life.name} ends: ${why}`); life.end(); });
  }
  begins(first);

  return {
    state, shelf, record, groups, disk: disk.files, journal, really, receivers, stopped, holds, knocked, byCommand, taken, startsWorker, tidied, clears, tidiedCopies, trials,
    /** Types a job, and hears all that a command does, until somebody ends that command. */
    types(job: HandIn, command?: Life) {
      const heard = hearing();
      const over = (command ? toReceiver(doorIn(command), clockIn(command)) : toReceiver(doorway.command, port)).handIn(job, heard.hears);
      return { ...heard, over: over.then((its) => { const [ran, loses] = [typeof its === 'object' && 'how' in its && its.how === 'ran', suffers === 'loss']; // What shares have printed stands together as no run has printed it, so whoever cuts a job in a test looks at that.
      const inShares = typeof its === 'object' && 'shares' in its && its.shares !== undefined;
      const odd = [...loses ? [] : oddIn(its, isDisturbed ? [] : heard.said), ...inShares ? [] : strayIn(heard.said, (run) => everywhere.get(run)?.printed, ran && !loses)]; if (odd.length) throw new Error(`a job of ${name} that ran says what no good one does: ${odd.join(', ')}`); return its; }) };
    },
    /** The same door for whoever only looks. */
    door: doorway.command,
    command: toReceiver(doorway.command, port),
    folderGoes: doorway.folderGoes,
    /** Somebody lays the service, or starts it again. `again`: the system does that too whenever its receiver ends. */
    serves: (again = true) => begins(false, again),
    /** Whether somebody opens, without starting anybody. */
    async knocks() { const end = await doorway.command.knock(); if (typeof end === 'string') return end; end.close(); return 'somebody'; },
  };
}
