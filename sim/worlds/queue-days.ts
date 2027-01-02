// Days of a queue with five computers: people type, computers sleep, vanish and come back, the queue vanishes between two moves, and
// disks fill up. The computers here do what a receiver does, as simply as it can be done. What happened is judged by `sim/things/judge.ts`.
import { DEFAULTS, hold, meanwhileOf, newQueue, NOTHING_KNOWN, openOf, rememberedOf, type Facts, type Handed, type Happened, type Holding, type Line, type Moment, type NoResult, type Over, type Result, type Settings, type Tell, type There, type Used } from '../../src/line/offers.ts';
import type { Fresh, Mark, Name } from '../../src/shared/domain/texts.ts';
import { keysFrom } from '../ports/shared/chance.ts';
import { shelfForState } from '../ports/shared/keeper.ts';
import { chanceOf, type Chance } from '../things/chance.ts';
import { judge, type Judged, LOOK_MS } from '../things/judge.ts';
import { asked, called } from '../things/queued.ts';

export type Mishaps = {
  /** One in so many moves of the queue is its last one before it starts again. */
  readonly queueVanishes?: number;
  /** One in so many steps of a computer: it is gone with all its programs, asleep for an hour, or without a network. */
  readonly vanishes?: number; readonly sleeps?: number; readonly cuts?: number;
  /** One in so many steps the disk of the queue is full for some minutes, or an older copy of its state is put back. */
  readonly fills?: number; readonly turnsBack?: number;
  /** Exactly once: the queue after this move, or a computer after this one of its own. */
  readonly once?: { readonly of: string; readonly move: number };
};
/** What somebody does on a computer beside the queue, from one second of the day to another. */
export type Beside = { readonly on: string; readonly from: number; readonly to: number; readonly cores: number; readonly memory_mb: number };
/** What goes wrong at a time that the test names, so that two days that differ in something else have the same mishaps. In seconds of the day. */
export type Planned = { /** A computer without a network. */ readonly cuts?: readonly { readonly on: string; readonly from: number; readonly to: number }[]; /** The queue begins anew on what it has kept. */ readonly restarts?: readonly number[] };
/** Hears what each line says to a computer, and sees the queue each time it has looked at the time. */
export type Watch = {
  readonly hears?: (line: Line, now: Moment, settings: Settings, to: Name, tells: readonly Tell[]) => void;
  readonly looks?: (line: Line, now: Moment, settings: Settings) => void;
};
export type DayAsk = { readonly watch?: Watch; readonly planned?: Planned; /** What is done with each job before anybody types it. */ readonly hands?: (asks: Handed) => Handed; /** Hears the second of the day before anything happens in it. */ readonly begins?: (second: number) => void; readonly seed: number; readonly jobs: number; readonly hours: number; readonly mishaps: Mishaps; readonly settings?: Settings; /** One in so many jobs wants quiet. */ readonly quiet?: number; /** Each job takes so many times as long as on other days. */ readonly longer?: number; readonly computers?: readonly string[] | Readonly<Record<string, Its>>; readonly beside?: readonly Beside[]; /** The virtual machines on a computer, which sees what each of them uses. One that is not among the computers stands in no queue, and does only what `beside` says. */ readonly machines?: Readonly<Record<string, readonly string[]>>; /** What a computer says of itself from one second of the day to another, for a reason that keeps jobs away and passes by itself. */ readonly passing?: readonly { readonly on: string; readonly from: number; readonly to: number; readonly says: Partial<Facts> }[]; /** Jobs fill memory, from half a gigabyte to nine, and their computers say how much is free: in a group the one around the others for all of them, and each machine inside for itself alone. */ readonly memory?: boolean };
/** `own`: how many words each computer has said of its runs. */
export type Day = Judged & { readonly journal: readonly string[]; readonly moves: number; readonly own: Readonly<Record<string, number>>; /** Each run that began, in this order. */ readonly runs: readonly { readonly mark: Mark; readonly run: Mark; readonly on: string; readonly second: number }[]; /** The jobs that are set aside when the day is over, in any line. */ readonly aside: readonly Mark[] };

export type Program = { readonly mark: Mark; readonly run: Mark; readonly cores: number; readonly alone: boolean; /** Cores that it uses, which is no more than it was told. */ readonly needs: number; readonly pace: number; left: number; readonly result: Result; readonly began: number; /** MB that it holds after a minute. */ readonly memory: number; isOver: boolean; ends: boolean };
type Its = Partial<Facts> & { readonly cores: number };
const DESK = { name: called('Desk'), cores: 9, alone: called('Heron') };
export const COMPUTERS: Readonly<Record<string, Its>> = {
  Anvil: { cores: 8 }, Heron: { cores: 6, system: 'macos', arm: true, group: DESK }, Skiff: { cores: 6, group: DESK, of_others: 2 }, Gable: { cores: 4 }, Kettle: { cores: 2, last: true },
};
const PROJECTS = ['brook/tidebook', 'brook/harbour', 'brook/letters', 'oduya/kiln-log'];

export async function days(ask: DayAsk): Promise<Day> {
  const { seed, jobs, hours, mishaps, settings = DEFAULTS } = ask;
  const dice: Chance = chanceOf(seed);
  const [keys, events] = [keysFrom(chanceOf(seed + 1)), chanceOf(seed + 2)];
  const happens = (one: number | undefined) => one !== undefined && calm > 0 && events(one) === 0;
  const journal: string[] = [];
  const runs: Day['runs'][number][] = [];
  let [now, moves, calm] = [0, 0, 1];
  const note = (what: string) => { journal.push(`${now / 1000} ${what}`); };
  const isOnce = (of: string, move: number) => mishaps.once?.of === of && mishaps.once.move === move;
  const count = (text: string) => { let sum = 7; for (const sign of text) sum = (sum * 31 + sign.charCodeAt(0)) % 1_000_003; return sum; };

  /** What a job really is. It does the same on each computer. */
  const nature = new Map<Mark, { readonly asks: Handed; readonly seconds: number; readonly cores: number; readonly memory: number; readonly exit: number }>();
  const besideOn = (name: string, what: 'cores' | 'memory_mb') => (ask.beside ?? []).reduce((sum, one) => sum + (one.on === name && one.from <= now / 1000 && now / 1000 < one.to ? one[what] : 0), 0);
  /** The machines on it that nobody but itself can tell of. */
  const strangersIn = (name: string) => (ask.machines?.[name] ?? []).filter((one) => !(one in computers));
  /** With what those do, because it happens on its processor and in its memory. */
  const passingOn = (name: string) => (ask.passing ?? []).filter((one) => one.on === name && one.from <= now / 1000 && now / 1000 < one.to);
  const reallyBeside = (name: string, what: 'cores' | 'memory_mb') => [name, ...strangersIn(name)].reduce((sum, one) => sum + besideOn(one, what), 0);
  const { computers: those } = ask;
  const isNames = (some: typeof those): some is readonly string[] => Array.isArray(some);
  const computers = those && !isNames(those) ? those : Object.fromEntries(Object.entries(COMPUTERS).filter(([name]) => !isNames(those) || those.includes(name)));
  const byUse = settings.everywhere.room === 'by-use';
  const judged = judge(computers, byUse);

  const momentOf = ({ state }: Holding): Moment => ({ now, awake: state.awake, key: '0'.repeat(40) as Fresh });
  const hears = (one: Holding, to: string, tells: readonly Tell[]) => { ask.watch?.hears?.(one.state, momentOf(one), settings, called(to), tells); return tells; };
  const opens = async (shelf: ReturnType<typeof shelfForState>, of: string | null, clock: () => number, expects: readonly string[]): Promise<Holding | null> => {
    const held = await hold({
      keeper: shelf.keeper, clock: { now: () => now, awake: clock, ring: () => () => {} }, chance: keys, settings: () => settings,
      of: of === null ? null : called(of), queue: of === null ? null : newQueue, expects: expects.map(called), tells: (tells) => { if (of === null) for (const tell of tells) if (tell.tell === 'ended') judged.recorded(tell.job, now); },
    });
    if (held === 'no-room') return null;
    if (typeof held === 'string') throw new Error(`the line of ${of ?? 'the queue'} says ${held}`);
    return held;
  };

  // The queue. Its program can be gone after any move, and nothing of what it was about to say is heard.
  const shelf = shelfForState();
  let queue: Holding | null = null;
  let [queueBack, fullUntil] = [0, 0];
  let older = shelf.rows;
  const ofQueue = async (happened: Happened): Promise<boolean> => {
    if (!queue) return false;
    moves += 1;
    const { refused } = await queue.move(happened);
    if (refused === 'no-room') return false;
    if (happens(mishaps.queueVanishes) || isOnce('queue', moves)) {
      note('the queue vanishes');
      shelf.vanishes(); queue = null; queueBack = now + events(20) * 10_000;
      if (happens(mishaps.turnsBack)) { note('with an older copy of its state'); shelf.puts(older); judged.forgets(); }
      return false;
    }
    return true;
  };

  function computer(name: string, its: Its) {
    const disk = shelfForState();
    const programs = new Map<Mark, Program>();
    const told = new Map<Mark, Over>();
    /** Each run that it ever took lies on its disk, with its end when there is one. */
    const took = new Map<Mark, { readonly mark: Mark; readonly end: Result | NoResult | null; readonly used: Used | null }>();
    /** What it has to say of its runs. It is kept until the queue has heard it. */
    let news: Happened[] = [];
    let line: Holding | null = null;
    let [awake, heard, awayUntil, cutUntil, own, isOff] = [0, 0, 0, 0, 0, false];
    const mine: Mark[] = [];
    const codes = new Map<Mark, number>();
    const says = async (happened: Happened) => { news.push(happened); moves += 1; await line?.move(happened); if (isOnce(name, own += 1)) vanishes(); };
    /** With all its programs, between any two words. */
    function vanishes() {
      note(`${name} vanishes`);
      for (const one of programs.values()) judged.lost(name, one.run);
      programs.clear(); news = []; disk.vanishes(); line = null; isOff = true; awayUntil = now + (1 + events(40)) * 60_000;
    }
    const holds = (one: Program) => Math.round(one.memory * Math.min(1, (awake - one.began) / 60_000));
    /** All that is used there now: by its jobs, by what somebody does beside them, and by the machines on it. */
    function uses(what: 'cores' | 'memory_mb'): { readonly jobs: number; readonly inside: number; readonly all: number } {
      const jobs = isOff || now < awayUntil ? 0 : [...programs.values()].reduce((sum, one) => sum + (one.isOver ? 0 : what === 'cores' ? one.needs : ask.memory ? holds(one) : 0), 0);
      const inside = (ask.machines?.[name] ?? []).reduce((sum, one) => sum + (all.find((other) => other.name === one)?.uses(what).all ?? besideOn(one, what)), 0);
      return { jobs, inside, all: jobs + inside + besideOn(name, what) };
    }
    /** As a receiver tells it. Only a computer with machines on it can tell of them. */
    function tells() {
      const [cores, memory] = [uses('cores'), uses('memory_mb')];
      const sees = ask.machines?.[name] !== undefined;
      return {
        outside_cores: cores.all - cores.jobs, outside_memory_mb: memory.all - memory.jobs, used_cores: cores.all, used_memory_mb: memory.all,
        inside_cores: sees ? cores.inside : null, inside_memory_mb: sees ? memory.inside : null,
      };
    }
    const factsNow = (): Facts => ({ ...NOTHING_KNOWN, processors: 12, areas: null, docker: true, memory_mb: 32_768, memory_free_mb: 20_000, disk_free_mb: 200_000, load_percent: 0, ...tells(), ...its, ...Object.assign({}, ...passingOn(name).map(({ says }) => says)), ...ask.memory ? { memory_free_mb: freeWith(name) } : {} });
    const there = (): readonly There[] => [...programs.values()].map((one) => ({
      run: one.run, mark: one.mark, begun: true, cores: one.cores, alone: one.alone, gpu: false, most_seconds: Math.max(0, 1800 - (awake - one.began) / 1000), core_seconds: byUse ? Math.round(one.needs * (awake - one.began) / 1000) : null, memory_mb: ask.memory ? holds(one) : null,
    }));

    /** All that had a result and that the queue has heard of. */
    const had = () => [...took].flatMap(([run, { mark, end }]) => end?.how === 'ran' && !news.some((one) => 'run' in one && one.run === run) ? [{ mark, run }] : []);

    async function obeys(tells: readonly Tell[]) {
      for (const tell of tells) {
        if (isOff) return;
        if (tell.tell === 'start' && !programs.has(tell.run) && !news.some((one) => 'run' in one && one.run === tell.run)) {
          const job = nature.get(tell.mark);
          if (!job) throw new Error(`${name} is to start a job that nobody has typed`);
          const old = took.get(tell.run);
          if (old) {
            // Asked for once more by a queue that has forgotten the answer.
            await says({ what: 'over', computer: called(name), run: tell.run, end: old.end ?? { how: 'lost' }, used: old.used });
            if (!isOff) await says({ what: 'gone', computer: called(name), run: tell.run });
            continue;
          }
          took.set(tell.run, { mark: tell.mark, end: null, used: null });
          // Linux holds a run to its cores. A Mac only tells it how many to use.
          const held = its.system === 'macos' ? tell.told : Math.min(tell.told, tell.cores);
          programs.set(tell.run, { mark: tell.mark, run: tell.run, cores: tell.cores, alone: tell.alone, needs: Math.min(job.cores, held), pace: Math.min(1, held / job.cores), left: job.seconds, result: { how: 'ran', exit: job.exit }, began: awake, memory: job.memory, isOver: false, ends: false });
          note(`${name} begins ${tell.mark} as ${tell.run} on ${tell.cores}`);
          judged.began(name, tell.mark, tell.run, now);
          runs.push({ mark: tell.mark, run: tell.run, on: name, second: now / 1000 });
          await says({ what: 'heard', computer: called(name), run: tell.run });
          if (!isOff) await says({ what: 'begun', computer: called(name), run: tell.run });
        } else if (tell.tell === 'end') { const one = programs.get(tell.run); if (one) one.ends = true; }
        else if (tell.tell === 'over') {
          const { over, mark } = tell;
          judged.over(mark, over, told.get(mark), now);
          if (!told.has(mark)) { told.set(mark, over); note(`${mark} is over: ${over.how}`); }
        }
      }
    }
    async function works(seconds: number) {
      for (const one of [...programs.values()]) {
        if (isOff) return;
        // Whatever is over needs a step until nothing of it is left.
        if (one.isOver) { programs.delete(one.run); await says({ what: 'gone', computer: called(name), run: one.run }); continue; }
        one.left -= seconds * one.pace;
        if (!one.ends && one.left > 0) continue;
        one.isOver = true;
        const [end, used] = [one.ends ? { how: 'withdrawn' as const } : one.result, { core_seconds: Math.round(one.needs * (awake - one.began) / 1000), memory_mb: ask.memory ? holds(one) : 100, still_seconds: null }];
        took.set(one.run, { mark: one.mark, end, used });
        await says({ what: 'over', computer: called(name), run: one.run, end, used });
      }
    }
    async function asksQueue() {
      if (now < cutUntil || !queue || !line) return false;
      const jobsMeanwhile = meanwhileOf(line.state);
      const open = openOf(line.state);
      if (jobsMeanwhile.length > 0 && !await ofQueue({ what: 'meanwhile', computer: called(name), jobs: jobsMeanwhile })) return false;
      while (news[0]) { if (!await ofQueue(news[0])) return false; news.shift(); }
      if (!await ofQueue({ what: 'said', computer: called(name), facts: factsNow(), there: there(), open, ...rememberedOf(line.state, had), knows: line.state.queue?.beside.map(({ run }) => run) ?? [] })) return false;
      for (const tell of line.standing(called(name))) {
        if (tell.tell === 'hand-in') { const job = nature.get(tell.mark); if (job) { if (!await ofQueue({ what: 'handed-in', asks: job.asks, code_here: false })) return false; codes.set(tell.mark, awake + events(4) * LOOK_MS); } }
        if (tell.tell === 'code' && awake >= (codes.get(tell.mark) ?? 0) && !await ofQueue({ what: 'code-here', mark: tell.mark })) return false;
      }
      const answer: Happened | null = queue ? { what: 'told', tells: hears(queue, name, queue.standing(called(name))), beside: queue.neighbours(called(name)), changes: queue.state.changes, highest: queue.state.count } : null;
      // The answer can be lost on its way, and the queue does not know it.
      if (!answer || happens(mishaps.cuts)) return false;
      await line.move(answer);
      return true;
    }
    return {
      name, programs, mine, told, holds, uses,
      get isOff() { return isOff; },
      get isAsleep() { return now < awayUntil; },
      get isCut() { return now < cutUntil; },
      get line() { return line; },
      get words() { return own; },
      async types(asks: Handed) {
        mine.push(asks.mark);
        if (!line) return false;
        const { refused } = await line.move({ what: 'handed-in', asks, code_here: true });
        return refused === null;
      },
      async withdraws(mark: Mark) { note(`${mark} is withdrawn`); await line?.move({ what: 'cancel', mark, by: null }); },
      async step() {
        if (now < awayUntil) return;
        if (isOff) { isOff = false; line = null; note(`${name} is back`); }
        awake += LOOK_MS;
        if (!line) { line = await opens(disk, name, () => awake, [name]); heard = awake; }
        if (happens(mishaps.vanishes)) { vanishes(); return; }
        if (happens(mishaps.sleeps)) { note(`${name} sleeps`); awayUntil = now + 3_600_000; return; }
        if (happens(mishaps.cuts)) { note(`${name} has no network`); cutUntil = now + events(30) * 60_000; }
        for (const one of ask.planned?.cuts ?? []) if (one.on === name && one.from * 1000 <= now && now < one.to * 1000) cutUntil = Math.max(cutUntil, one.to * 1000);
        await works(LOOK_MS / 1000);
        if (isOff) return;
        moves += 1;
        await line?.move({ what: 'said', computer: called(name), facts: factsNow(), there: there(), open: null, highest: 0, knows: [], changes: null, had: null });
        if (await asksQueue()) heard = awake;
        else if (awake - heard > 30_000 && !line?.state.queue?.silent) { note(`${name} goes on by itself`); await line?.move({ what: 'silent' }); }
        if (line) await obeys(hears(line, name, line.standing(called(name))));
      },
    };
  }
  const all = Object.entries(computers).map(([name, its]) => computer(name, its));
  /** What nothing holds there now, as it can be seen there. A machine sees its own memory and nothing around it. */
  function freeWith(name: string) {
    const its = computers[name];
    const isInside = its?.group && its.group.alone !== name;
    const here = all.filter((one) => one.name === name || (!isInside && its?.group && computers[one.name]?.group === its.group));
    return Math.max(0, (its?.memory_mb ?? 32_768)
      - here.reduce((sum, one) => sum + reallyBeside(one.name, 'memory_mb') + [...one.programs.values()].reduce((so, some) => so + one.holds(some), 0), 0));
  }

  // What is typed, and when.
  const typing = all.filter(({ name }) => !computers[name]?.last);
  const typed = Array.from({ length: jobs }, (_, nth) => {
    const [project, command] = [PROJECTS[dice(PROJECTS.length)] ?? '', `npm run ${['test', 'e2e', 'docs', 'waves', 'check'][dice(5)]}`];
    const mark = `j${nth.toString(36)}`;
    const kind = count(project + command);
    const system = (['any', 'any', 'linux', 'macos'] as const)[dice(4)] ?? 'any';
    const where = typing[dice(typing.length)]?.name ?? '';
    const same = dice(3) === 0 ? { exactly: `x${kind.toString(36)}${dice(4)}` as Mark } : {};
    const asks = asked(mark, {
      project, command, system, typed_on: where, may_go: dice(12) === 0 ? 'home' : Object.keys(computers), landing: dice(10) === 0, tree: `${dice(9)}`.repeat(40) as never,
      same: `f${where.toLowerCase()}${kind.toString(36)}` as Mark, alone: dice(ask.quiet ?? 40) === 0, runs: dice(25) === 0 ? 'asked' : 'copy', no_job: true, ...same,
    });
    return { at: dice(hours * 3600) * 1000, asks: ask.hands?.(asks) ?? asks, seconds: (5 + kind % 400 + dice(60)) * (ask.longer ?? 1), cores: 1 + kind % 5, memory: ask.memory ? [500, 1500, 3000, 6000, 9000][kind % 7 % 5] ?? 0 : 0, exit: dice(6) === 0 ? 1 : 0, cancel: dice(15) === 0 ? 20_000 + dice(600) * 1000 : null, was: false };
  }).sort((a, b) => a.at - b.at);
  const cancels: { readonly at: number; readonly mark: Mark; readonly on: string }[] = [];

  const end = hours * 3_600_000;
  // After the last mishap everything gets a chance to come to its end.
  const last = end + 6 * 3_600_000;
  for (now = 0; now < last; now += LOOK_MS) {
    ask.begins?.(now / 1000);
    if (now >= end) calm = 0;
    if (ask.planned?.restarts?.some((second) => second * 1000 <= now && now - LOOK_MS < second * 1000)) { note('the queue begins anew'); shelf.vanishes(); queue = null; }
    if (!queue && now >= queueBack) { queue = await opens(shelf, null, () => now, []); if (queue) note('the queue is there'); }
    if (happens(mishaps.fills)) { note('the disk of the queue is full'); fullUntil = now + events(20) * 60_000; }
    shelf.isFull(now < fullUntil);
    if (now % 1_800_000 === 0) older = shelf.rows;
    if (queue) await ofQueue({ what: 'time' });
    if (queue) ask.watch?.looks?.(queue.state, momentOf(queue), settings);
    for (const one of typed) {
      if (one.was || now < one.at) continue;
      const at = all.find(({ name }) => name === one.asks.typed_on);
      if (!at || at.isAsleep || !at.line) continue;
      one.was = true;
      nature.set(one.asks.mark, one);
      if (!await at.types(one.asks)) continue;
      judged.typed(one.asks, now, one.memory, one.cores);
      note(`${one.asks.mark} is typed on ${one.asks.typed_on}`);
      if (one.cancel !== null) cancels.push({ at: now + one.cancel, mark: one.asks.mark, on: one.asks.typed_on });
    }
    for (const one of cancels.filter(({ at }) => at === now || (at < now && at >= now - LOOK_MS))) await all.find(({ name }) => name === one.on)?.withdraws(one.mark);
    for (const one of all) await one.step();
    judged.looks(now, all.map(({ name, programs, isOff, isAsleep, isCut, line, holds }) => ({ name, programs: [...programs.values()].map((one) => ({ ...one, holds: ask.memory ? holds(one) : 0 })), beside: reallyBeside(name, 'cores'), memory: ask.memory ? reallyBeside(name, 'memory_mb') : 0, isThere: !isOff && !isAsleep && !isCut, isAlone: line?.state.queue?.silent ?? false, isOpen: passingOn(name).length === 0 })), queue !== null && now >= fullUntil);
    if (now > end && all.every(({ programs }) => programs.size === 0) && judged.open() === 0) break;
  }
  const aside = [queue, ...all.map(({ line }) => line)].flatMap((one) => one?.state.jobs.flatMap((job) => job.aside && !job.over ? [job.asks.mark] : []) ?? []);
  return { ...judged.says(), journal, moves, runs, aside, own: Object.fromEntries(all.map(({ name, words }) => [name, words])) };
}
