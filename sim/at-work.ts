// The worker that ships, on an invented computer: its ports are simulated, its receiver and its job are those of the worlds.
import { waiting as waitingWorker, worker } from '../src/apps/worker.ts';
import type { End } from '../src/passage/offers.ts';
import type { Command, Programs, Variables } from '../src/run/offers.ts';
import { isContainerNumber, type CommitNumber, type Mark } from '../src/shared/domain/texts.ts';
import { invented } from './ports/passage/end.ts';
import { copyOf } from './ports/run/copy.ts';
import { dockerOf } from './ports/run/docker.ts';
import { programsOf } from './ports/run/programs.ts';
import { clockOf } from './ports/shared/clock.ts';
import { inventedBytes, lookedAt } from './things/bytes.ts';
import { heldBy, type Life } from './things/life.ts';
import { copyAt, emptyShelf, frees, isIn, lying, type Bundle, type Commit, type Folder, type Shelf } from './things/shelf.ts';
import { FORCED, inventedSystem, type Does, type System } from './things/system.ts';
import type { Around } from './things/worker.ts';
import { besidesOf } from '../src/run/domain/prepared.ts';
import { live, type Ask, type Told } from './world.ts';
import { given as text, PLAIN, type Script } from './worlds/one-job.ts';

/** What a program of the job was given. */
export type Given = { readonly what: Command; readonly folder: string; readonly variables: Variables; /** Whether it was started to measure time. */ readonly measures: boolean };
export type AtWork = Told & { readonly given: readonly Given[]; readonly shelf: Shelf; readonly system: System; /** How many of those who said nothing still stand at a door. */ readonly waiting: number };
export type AskAtWork = Omit<Ask, 'workers'> & {
  /** What lies there from earlier jobs. */
  readonly shelf?: Shelf;
  /** Somebody else stands in the group of the worker, such as the agent that has started it. */
  readonly shared?: boolean;
  /** Which writes of the worker find its disk full, counted from 1. */
  readonly noRoom?: (write: number) => boolean;
  /** How many bytes of output wait in its memory. */
  readonly holds?: number;
  /** One with `silentFrom` answers until this moment, and nobody after it, or nobody until `silentUntil`. With `shutUntil` it answers, and the door of a job carries nothing until then. */
  readonly docker?: 'yes' | 'no' | 'could not ask' | { readonly silentFrom: number; readonly silentUntil?: number } | { readonly shutUntil: number };
  /** Somebody who says nothing comes to the door of each run just before a receiver does. */
  readonly crowded?: boolean;
  /** Between these two moments the system does not say which programs run. */
  readonly silent?: readonly [from: number, until: number];
  /** The system shows no program of the job, as one that runs in another account. */
  readonly unseen?: boolean;
  /** So many times the system still holds something of the job when it is told to give it up. */
  readonly keeps?: number;
  /** What the command and the preparation do when they are asked to end. */
  readonly asked?: Pick<Does, 'politely' | 'tidies' | 'deaf'>;
  /** What the packages of the job hold, when they are others than usual. */
  readonly packed?: Folder;
  /** Every so many milliseconds another worker of this computer comes, tidies and goes. */
  readonly tidied?: number;
  /** Until this moment another worker has the copy of the job. */
  readonly taken?: number;
  /** And others have each one beside it. */
  readonly allTaken?: boolean;
  /** So many bytes are free on the disk. */
  readonly free?: number;
  /** So long it takes to unpack what has come for the store. It stops as soon as the worker is told to. */
  readonly unpacks?: number;
  /** Holds something of this worker for ever. */
  readonly hangs?: 'clear' | 'pack' | 'programs' | 'disk';
  /** Its command has started the worker, which waits at a door. Two come there before its receiver, and go before they have said a job. */
  readonly waits?: boolean;
  /** What stands between a worker and its connection. */
  readonly between?: ((end: End) => End) | undefined;
};

const OWN: Variables = { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', SECRET_OF_THE_PERSON: 'never seen', LEASE_CORES: '96' };
const never = () => new Promise<never>(() => {});

/** The commits of the job, with the files that its command needs. */
function commitsOf({ job, notReady }: Script): Bundle {
  const { code } = job;
  if (!code) return new Map();
  const files = new Map([['package-lock.json', lying('locked')], ['src/taken-along.ts', lying('old')]]);
  const one = (more: ReadonlyMap<string, ReturnType<typeof lying>>): Commit => ({ files: more, needs: [] });
  return new Map<CommitNumber, Commit>([
    ...code.branches.map(({ commit }) => [commit, one(files)] as const), [code.head, one(files)],
    ...notReady === 'no-code' ? [] : [[code.work, one(files)] as const],
    ...code.brought ? [[code.brought, one(new Map([['0/probe.sh', lying('echo probe', { runs: true })]]))] as const] : [],
  ]);
}

/** Every call of a port is a step before which the worker can vanish. What is only named or stopped is none. */
function steps<T extends object>(life: Life, port: T, plain: readonly (keyof T)[] = []): T {
  return Object.fromEntries(Object.entries(port).map(([name, does]) => [name, plain.includes(name as keyof T) ? does : (...all: unknown[]) => life.step(() => (does as (...all: unknown[]) => unknown)(...all))])) as T;
}

/** The development container in which the other worker works that has the copy. */
export const OF_THE_OTHER = text(isContainerNumber, 'e'.repeat(64));
/** The one that waits in a copy whose jobs have had Docker, when the world begins. */
export const OF_AN_OLD_COPY = text(isContainerNumber, 'f'.repeat(64));

export async function liveAtWork(ask: AskAtWork): Promise<AtWork> {
  const { script = PLAIN, shelf = emptyShelf(), shared = false, noRoom = () => false, hangs, between = (end) => end } = ask;
  const starts = typeof ask.docker === 'object' ? 'yes' : ask.docker ?? (script.notReady === 'no-docker' ? 'no' : 'yes');
  const given: Given[] = [];
  let system: System | undefined;
  const old = [...shelf.copies].find(([, { containers }]) => containers)?.[0];
  let [writes, waiting, isOpen] = [0, 0, false];
  if (script.code === 0 && script.job.code) shelf.stores.set(script.job.code.store, { commits: new Map(commitsOf(script)), used: 0, damaged: false });

  async function start(life: Life, end: End, around: Around): Promise<void> {
    const isFirst = !system;
    const mine = system ??= inventedSystem(around.clock);
    if (isFirst && old) mine.dock.adds(OF_AN_OLD_COPY, { job: '', develops: true, project: `/srv/jobs/copies/${old}`, runs: false });
    const { silentFrom = Infinity, silentUntil = undefined, shutUntil = 0 }: { readonly silentFrom?: number; readonly silentUntil?: number; readonly shutUntil?: number } = typeof ask.docker === 'object' ? ask.docker : {};
    if (silentFrom <= around.clock.now()) mine.dock.silent = true; else if (silentFrom < Infinity) around.clock.ring(silentFrom, () => { mine.dock.silent = true; });
    if (silentUntil !== undefined) around.clock.ring(silentUntil, () => { mine.dock.silent = false; });
    let run: Mark | undefined;
    life.atEnd(() => {
      // The system ends a group of its own with its first program. Whoever shares one is left alone.
      if (!shared) for (const one of mine.programs.values()) if (one.job === run) one.end(FORCED);
    });
    const room = () => { writes += 1; return !noRoom(writes); };
    /** Another worker of this computer does what each does at its end. */
    function visits(every: number) {
      around.clock.ring(around.clock.now() + every, () => {
        if (!life.alive()) return;
        const other = copyOf({ shelf, program: {}, now: around.clock.now, room: () => true, step: async () => {}, opens: async () => 'gone' });
        const name = 'other' as Mark;
        void other.begin(name).then(() => other.tidy(around.clock.now(), async (folder, mayHaveContainers) => mayHaveContainers ? dockerOf({ system: mine, shelf, starts }).forget(folder) : 'done', programsOf({ system: mine, alone: true, room: () => true, does: () => ({}) }).shows)).then(() => other.drop(name)).then(() => visits(every));
      });
    }
    const stopped = Promise.withResolvers<void>();
    let wantsPackages = false;
    const program = {};
    const wanted = script.job.copy;
    if (ask.taken && wanted && !shelf.held.has(wanted) && around.clock.now() < ask.taken) {
      const other = {};
      for (const one of ask.allTaken ? besidesOf(wanted) : [wanted]) { shelf.held.set(one, { by: other, free: Promise.withResolvers() }); shelf.locks.add(one); }
      mine.dock.opens('other', { copy: `/srv/jobs/copies/${wanted}`, folder: null, tmp: '/tmp/j-other' }, { volumes: [], stay: true }, () => {}, () => false, false);
      mine.dock.adds(OF_THE_OTHER, { job: 'other', develops: true, runs: true });
      around.clock.ring(ask.taken, () => frees(shelf, other));
    }
    life.atEnd(() => frees(shelf, program));
    const copy = copyOf({
      shelf, program, room, now: around.clock.now, step: () => life.step(() => {}), ...ask.free !== undefined && { free: () => ask.free as number },
      async opens(bytes) {
        const how = await lookedAt(wantsPackages ? 2 : 1, bytes);
        if (how === 'gone') return 'gone';
        if (how !== 'right') throw new Error(`the ${wantsPackages ? 'packages' : 'code'} came with other bytes`);
        return wantsPackages ? { files: ask.packed ?? new Map([['node_modules/fetched.js', lying('fetched')]]) } : { bundle: commitsOf(script) };
      },
    });
    /** The copy of this job. One that leaves nothing has it under the name of its run. */
    const liesIn = () => { const { copy, leaves_nothing } = script.job; return copy === null ? undefined : copyAt(shelf, leaves_nothing ? run as Mark : besidesOf(copy).find((one) => shelf.held.get(one)?.by === program) ?? copy); };
    function makes() {
      const tmp = shelf.tmps.get(shelf.runs.get(run as Mark)?.tmp ?? '');
      const files: Folder | undefined = liesIn()?.files;
      for (const [at, { name, packed, length, runs, shut }] of script.made.entries()) {
        const file = lying('', { length, runs, packed: () => inventedBytes(10 + at, packed), ...shut && { kind: 'shut' as const } });
        if (name.startsWith('$TMPDIR/')) tmp?.set(name.slice('$TMPDIR/'.length), file); else files?.set(name, file);
      }
      // What many a job does to its copy, and the next one has to know nothing of.
      const mine = liesIn();
      if (!mine) return;
      mine.git.add('refs/tags/v1').add('config');
      mine.closed = true;
      mine.files.set('src/.git/HEAD', lying('ref: refs/heads/main')).set('src/taken-along.ts', lying('changed by a job'));
    }
    /** The copy holds what this job was sent, what its project keeps, and nothing else. A command that begins in another one is a fault. */
    function isRight() {
      const { job } = script;
      const mine = liesIn();
      if (!job.code || !mine) return;
      const wanted = new Map([...job.packages ? (shelf.runs.get(run as Mark)?.own ?? shelf).packages.get(job.packages)?.files ?? [] : [], ...commitsOf(script).get(job.code.work)?.files ?? []]);
      const left = [...mine.files].filter(([name, { text }]) => wanted.get(name)?.text !== text && !isIn(job.keep, name)).map(([name]) => name);
      const lacks = [...wanted.keys()].filter((name) => !mine.files.has(name));
      if (!mine.open || mine.git.size || mine.closed || left.length || lacks.length) throw new Error(`the command begins in a copy that is not right: ${JSON.stringify({ laid: mine.open, git: [...mine.git], closed: mine.closed, left, lacks })}`);
    }
    const does = (what: Command, folder: string, variables: Variables): Does => {
      if (isOpen) throw new Error('its door still hangs, so its receiver would think that it waits');
      given.push({ what, folder, variables, measures: isMeasured });
      if ('text' in what) return { steps: [...script.prepares.leaves ? [{ starts: { stays: true }, called: script.prepares.leaves, letsGo: true }] : [], { prints: 'out', text: script.prepares.prints }, { rests: script.prepares.rest }, { calls: () => { const { empties } = script.prepares, files = liesIn()?.files; if (empties && files) for (const name of [...files.keys()]) if (isIn([empties], name)) files.delete(name); } }], exit: script.prepares.exit, ...ask.asked };
      isRight();
      around.really('began');
      return {
        steps: [
          ...script.leaves?.map(({ called, does: starts, letsGo = false }) => ({ starts, called, letsGo })) ?? [],
          ...script.steps.map((step) => 'print' in step ? { prints: step.print, text: step.text } : 'rest' in step ? { rests: step.rest } : { makes: step.container }),
          { calls: makes },
        ],
        exit: script.exit, ...ask.asked,
      };
    };
    let keeps = ask.keeps ?? 0;
    const programs = programsOf({ system: mine, alone: !shared, room, does, holds: () => (keeps -= 1) >= 0, answers: () => { const now = around.clock.now(); return !ask.silent || now < ask.silent[0] || now >= ask.silent[1]; } });
    let isMeasured = false;
    const heard: Programs = {
      ...programs,
      begin(name, folders) { run = name; if (ask.tidied) visits(ask.tidied); return programs.begin(name, folders); },
      write: (bytes) => hangs === 'disk' ? never() : programs.write(bytes),
      running: () => hangs === 'programs' && given.length > 0 ? never() : ask.unseen ? Promise.resolve([]) : programs.running(),
      async start(what, folder, variables, prints, measures = false) {
        isMeasured = measures;
        const { exit, silent, reads } = await programs.start(what, folder, variables, (from, bytes) => {
          if (!life.alive() || !bytes.length) return;
          around.really({ from: 'text' in what ? 'prepare' : from, bytes });
          prints(from, bytes);
        });
        return { exit: life.step(() => exit), silent: life.step(() => silent), reads };
      },
    };
    const clock = clockOf(around.clock);
    const docker = dockerOf({ system: mine, shelf, starts });
    const its: Parameters<typeof waitingWorker>[1] = {
      clock: { ...clock, ring: (after, what) => clock.ring(after, () => { if (life.alive()) what(); }) },
      doors: {
        async hang(name, comes) {
          // It hangs in the folder of its run, as on a real computer.
          if (!shelf.runs.has(name)) return 'could not ask';
          around.hang(name, life, (one) => {
            if (ask.crowded) { waiting += 1; comes({ line: () => never(), some: () => never(), write: () => never(), close() { waiting -= 1; } }); }
            comes(heldBy(life, one));
          });
          return () => {};
        },
        async knock(name) { const one = await life.step(() => around.knock(name)); return one ? heldBy(life, one) : 'could not ask'; },
      },
      copy: steps(life, {
        ...copy,
        async back(one) {
          if ([...mine.containers.values()].some(({ job, runs, folders }) => runs && (job === run || folders?.includes(copy.where(one))))) throw new Error('the copy is given back while a container of the job runs');
          return copy.back(one);
        },
        stop() { stopped.resolve(); copy.stop(); },
        async take(...all) {
          if (ask.unpacks === undefined) return copy.take(...all);
          let done = false;
          await Promise.race([stopped.promise, around.clock.until(around.clock.now() + ask.unpacks).then(() => { done = true; })]);
          return done ? copy.take(...all) : 'no-code';
        },
        hasPackages(sum) { wantsPackages = true; return copy.hasPackages(sum); }, pack: (...all) => hangs === 'pack' ? never() : script.noRoom ? Promise.resolve('no-room') : copy.pack(...all), 
        lay: async (name, what) => script.notReady === 'no-room' ? 'no-room' : copy.lay(name, what),
      }, ['where', 'stop']),
      programs: steps(life, heard),
      docker: steps(life, {
        ...docker, carries: async () => around.clock.now() >= shutUntil && docker.carries(), clear: async () => hangs === 'clear' ? never() : docker.clear(),
        async door(...all) {
          const hung = await docker.door(...all);
          if (hung === 'no door' && all[1].copy === null) around.really({ from: 'prepare', bytes: new TextEncoder().encode('no-door\n') });
          return hung;
        },
      }),
      ...ask.holds !== undefined && { holds: ask.holds },
      own: OWN, home: '/srv/jobs', node: 'v24.0.0',
    };
    if (!ask.waits) await worker(between(end), its);
    else await waitingWorker(async (comes) => {
      isOpen = true;
      const looks = () => { const [near, far] = invented(); comes(near); return far; };
      looks().close();
      const vanishes = looks();
      void vanishes.line(64).then(() => vanishes.close());
      comes(between(end));
      return () => { isOpen = false; };
    }, its);
    life.end();
  }
  const told = await live({
    ...ask,
    workers: {
      start,
      runs: () => [...system?.programs.values() ?? []].some(({ job }) => job !== null),
      endAll() { for (const one of system?.programs.values() ?? []) if (one.job !== null) one.emptied(); system?.containers.clear(); },
    },
  });
  return { ...told, given, shelf, system: system as System, waiting };
}
