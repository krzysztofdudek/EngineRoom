// Days of a queue that rents computers: one computer of its own, a Mac that works last, three projects, and a renting service that is
// slow, refuses, loses its answers, forgets a computer and tells an old sum. The computers here do what a receiver does, as simply as
// it can be done. What everything really costs is counted by the invented service.
import { DEFAULTS, hold, isRentedName, NOTHING_KNOWN, type Facts, type Handed, type Holding, type Moment, type There } from '../../src/line/offers.ts';
import { holdRent, TUNING, type HoldingRent, type Limits, type Order, type Tuning } from '../../src/rent/offers.ts';
import type { Fresh, Mark } from '../../src/shared/domain/texts.ts';
import type { Rows } from '../../src/shared/ports/keeper.ts';
import { invented, OFFER, type Fate } from '../ports/rent/renting.ts';
import { keysFrom } from '../ports/shared/chance.ts';
import { shelfForState } from '../ports/shared/keeper.ts';
import { chanceOf } from '../things/chance.ts';
import { inventedClock } from '../things/clock.ts';
import { asked, called } from '../things/queued.ts';
import type { Watch } from './queue-days.ts';

export type RentMishaps = {
  /** One in so many words is refused, or lost with its answer. */
  readonly refuses?: number; readonly loses?: number;
  /** The account may rent the usual size alone. */
  readonly noLarge?: boolean;
  /** Up to so many seconds each way. */
  readonly slow?: number;
  /** One in so many steps the service forgets a computer, a rented one falls silent for good, or one never comes up. */
  readonly forgets?: number; readonly dies?: number; readonly neverUp?: number;
  /** One in so many answers tells what was true ten minutes ago. */
  readonly old?: number;
  /** One in so many moves the queue is gone for a while, or its state is lost with it. */
  readonly queueVanishes?: number; readonly losesState?: number;
  /** One in so many times that the queue is back it finds an older copy of its state, of this day and some minutes old. */
  readonly olderCopy?: number;
};
export type RentDay = {
  readonly seed: number; readonly jobs: number; readonly hours: number; readonly mishaps?: RentMishaps; readonly limits?: Limits | null; readonly tuning?: Partial<Tuning>;
  /** What a person types, at an hour of the day. */
  readonly orders?: readonly { readonly at: number; readonly order: Order }[];
  /** Jobs beside those that chance makes, with the minute in which they are typed. */
  readonly typed?: readonly { readonly at: number; readonly asks: Handed; readonly seconds: number }[];
  /** One in so many jobs needs a program that no rented computer has, one Docker that works on none, and one more memory than a usual one leaves to jobs. */
  readonly needy?: number;
  /** Computers of its own. */
  readonly own?: Readonly<Record<string, Partial<Facts> & { readonly cores: number }>>;
  readonly watch?: Watch;
  /** What is done with each job before anybody types it. */
  readonly hands?: (asks: Handed) => Handed;
  /** Hears the second of the day before anything happens in it. */
  readonly begins?: (second: number) => void;
};
export type RentJudged = {
  readonly wrong: readonly string[]; readonly journal: readonly string[];
  readonly starts: number; readonly spent: number; readonly onRented: number; readonly most: number;
  /** Rented computers on which nothing ever ran, though they came up. */
  readonly idle: number;
  /** Those that a project gave up for another one. */
  readonly givenUp: number;
  /** The end of each job, and where it ran. */
  readonly ends: Readonly<Record<string, string>>; readonly waits: Readonly<Record<string, number>>;
};

const [STEP_MS, MINUTE_MS, HOUR_MS] = [10_000, 60_000, 3_600_000];
/** Midnight somewhere, so that a day of the world is a day of the limit. */
const MIDNIGHT = new Date(2027, 3, 14).getTime();
type Run = { readonly run: Mark; readonly mark: Mark; readonly cores: number; left: number; readonly began: number; isOver: boolean };
type Machine = { readonly name: string; readonly facts: Facts; readonly runs: Map<Mark, Run>; readonly isThere: () => boolean; readonly up_at: number; isDead: boolean };

export async function rentDay({ seed, jobs, hours, mishaps = {}, limits = { day: 6_000_000, month: 40_000_000 }, tuning = {}, orders = [], typed: more = [], needy, own = { Anvil: { cores: 8 }, Heron: { cores: 6, system: 'macos', last: true } }, watch, hands, begins: hearsSecond }: RentDay): Promise<RentJudged> {
  const [dice, events, keys] = [chanceOf(seed), chanceOf(seed + 2), keysFrom(chanceOf(seed + 1))];
  const clock = inventedClock();
  const now = () => MIDNIGHT + clock.now();
  let calm = false;
  const happens = (one: number | undefined) => one !== undefined && !calm && events(one) === 0;
  const [wrong, journal]: [string[], string[]] = [[], []];
  const note = (what: string) => { journal.push(`${Math.floor(clock.now() / 1000)} ${what}`); };
  const say = (what: string) => { if (wrong.length < 20) wrong.push(`${what} at ${Math.floor(clock.now() / 1000)}`); };

  const service = invented({
    now, bills_at: MIDNIGHT + 13 * 24 * HOUR_MS,
    fate: (word): Fate => happens(mishaps.loses) ? (['lost', 'unheard'] as const)[events(2)] ?? 'lost' : happens(mishaps.refuses) ? word === 'rent' && events(2) === 0 ? 'no-starts' : 'no-room' : 'done',
    waits: async () => { if (mishaps.slow && !calm) await clock.until(clock.now() + events(mishaps.slow) * 1000); },
    old: () => happens(mishaps.old) ? 10 * MINUTE_MS : 0,
  });
  service.plan.large = !mishaps.noLarge;
  /** What the queue had set aside for each at the most. */
  const aside = new Map<Mark, number>();

  const machines = new Map<string, Machine>();
  for (const [name, its] of Object.entries(own)) machines.set(name, { name, facts: factsOf({ programs: [{ name: called('pandoc'), version: called('3.6') }], ...its }), runs: new Map(), isThere: () => true, up_at: 0, isDead: false });
  function factsOf(its: Partial<Facts>): Facts { return { ...NOTHING_KNOWN, processors: its.cores ?? 4, docker: true, memory_mb: 32_768, memory_free_mb: 28_000, disk_free_mb: 200_000, load_percent: 0, outside_cores: 0, outside_memory_mb: 0, ...its }; }

  let shelf = shelfForState();
  let holding: Holding | null = null;
  let rent: HoldingRent | null = null;
  let back = 0;
  const ends: Record<string, string> = {};
  const [ranOn, nature, began, runsOf] = [new Set<string>(), new Map<Mark, { readonly asks: Handed; readonly seconds: number; readonly at: number }>(), new Map<string, number>(), new Map<Mark, string>()];
  let isLost = false;
  const [cameUp, ran] = [new Set<string>(), new Set<string>()];
  /** Copies of the state, the newest last. */
  const copies: Rows[] = [];
  const settings = () => ({ ...DEFAULTS, rents: rent?.rents() ?? null });
  const momentOf = ({ state }: Holding): Moment => ({ now: now(), awake: state.awake, key: '0'.repeat(40) as Fresh });
  async function begins() {
    const held = await hold({
      keeper: shelf.keeper, clock: { now, awake: clock.now, ring: () => () => {} }, chance: keys, settings, of: null, queue: null, expects: [],
      tells(tells) { for (const tell of tells) if (tell.tell === 'ended') { const { over, asks } = tell.job; ends[asks.mark] = over ? `${over.how}${'on' in over ? ` ${over.on}` : 'because' in over ? ` ${over.because}` : ''}` : '?'; note(`${asks.mark} is over: ${ends[asks.mark]}`); } },
    });
    if (typeof held === 'string') throw new Error(held);
    holding = held;
    rent = holdRent({ holding: held, clock: { now, awake: clock.now, ring: () => () => {} }, chance: keys, renting: service.renting, tuning: () => ({ ...TUNING, ...tuning }), settings, lets: () => ({ has: () => true }) });
    if (isLost || clock.now() === 0) { isLost = false; if (limits) await rent.order({ do: 'limit', limits }); }
  }
  const vanishes = () => { shelf.vanishes(); holding = null; rent = null; back = clock.now() + events(20) * 10_000; note('the queue vanishes'); if (happens(mishaps.losesState)) { note('and its state is lost'); shelf = shelfForState(); isLost = true; } else if (copies[0] && happens(mishaps.olderCopy)) { note('and an older copy is put in its place'); shelf.puts(copies[0]); } };

  const none = { docker: false, arm: false, memory: false, programs: [] };
  const NEEDS: readonly Partial<Parameters<typeof asked>[1]>[] = needy ? [
    { command: 'npm run books', needs: { ...none, programs: [{ name: called('pandoc'), least: null }] } }, { command: 'npm run boxes', needs: { ...none, docker: true } },
    { command: 'npm run maps', needs: { ...none, memory: true } },
  ] : [];
  const PROJECTS = ['brook/tidebook', 'brook/harbour', 'oduya/kiln-log'];
  const typed = [...more.map(({ at, asks, seconds }) => ({ at: at * MINUTE_MS, asks, seconds })), ...Array.from({ length: jobs }, (_, nth) => {
    const [project, kind] = [PROJECTS[dice(PROJECTS.length)] ?? '', dice(5)];
    const need = needy ? dice(needy) : -1;
    const asks = asked(`j${nth.toString(36)}`, {
      project, command: `npm run ${['test', 'e2e', 'docs', 'waves', 'check'][kind]}`, typed_on: 'Anvil', may_go: ['Anvil', 'Heron'], system: (['any', 'linux', 'linux'] as const)[dice(3)] ?? 'any',
      rent: dice(5) === 0 ? 'no' : dice(12) === 0 ? 'large' : 'default', limits: { minutes: 20, quiet_minutes: null },
      ...NEEDS[need],
    });
    return { at: dice(hours * 3600) * 1000, asks: hands?.(asks) ?? asks, seconds: [20, 300, 500, 150, 700][kind] ?? 60 };
  })].sort((a, b) => a.at - b.at);

  async function works(one: Machine) {
    if (!holding) return;
    const name = called(one.name);
    for (const run of [...one.runs.values()]) {
      if (!holding) return;
      if (run.isOver) { one.runs.delete(run.run); await holding.move({ what: 'gone', computer: name, run: run.run }); continue; }
      run.left -= STEP_MS / 1000;
      if (run.left <= 0) { run.isOver = true; await holding.move({ what: 'over', computer: name, run: run.run, end: { how: 'ran', exit: 0 }, used: { core_seconds: (clock.now() - run.began) / 1000 * run.cores, memory_mb: 100, still_seconds: null } }); }
    }
    if (!holding) return;
    const there: There[] = [...one.runs.values()].map((run) => ({ run: run.run, mark: run.mark, begun: true, cores: run.cores, alone: false, gpu: false, most_seconds: 1200, core_seconds: null, memory_mb: null }));
    await holding.move({ what: 'said', computer: name, facts: one.facts, there, open: one.name === 'Anvil' ? [...nature.values()].filter(({ asks }) => !ends[asks.mark]).map(({ asks }) => asks.mark) : null, highest: 0, knows: [], changes: null, had: null });
    const tells = holding.standing(name);
    watch?.hears?.(holding.state, momentOf(holding), settings(), name, tells);
    for (const tell of tells) {
      if (tell.tell === 'end') one.runs.delete(tell.run);
      if (tell.tell !== 'start' || one.runs.has(tell.run)) continue;
      const job = nature.get(tell.mark);
      if (!job) { say(`${name} is to start a job that nobody has typed`); continue; }
      one.runs.set(tell.run, { run: tell.run, mark: tell.mark, cores: tell.cores, left: job.seconds, began: clock.now(), isOver: false });
      runsOf.set(tell.mark, name);
      if (!began.has(tell.mark)) began.set(tell.mark, clock.now());
      note(`${name} begins ${tell.mark} of ${job.asks.project} on ${tell.cores}`);
      if (isRentedName(name)) {
        ranOn.add(tell.mark);
        if (job.asks.rent === 'no') say(`${tell.mark} runs on ${name}, and its project says no`);
        for (const other of one.runs.values()) if (nature.get(other.mark)?.asks.project !== job.asks.project) say(`${name} works for two projects`);
      }
      await holding.move({ what: 'begun', computer: name, run: tell.run });
    }
  }

  const [end, last] = [hours * HOUR_MS, (hours + 12) * HOUR_MS];
  const orderly = [...orders];
  let most = 0;
  const born = new Set<Mark>();
  const strict = !mishaps.losesState;
  const givenUp = new Set<Mark>();
  for (let step = 0; clock.now() < last; step += 1) {
    hearsSecond?.(clock.now() / 1000);
    if (clock.now() >= end) calm = true;
    if (!holding && clock.now() >= back) { await begins(); note('the queue is there'); }
    while (orderly[0] && orderly[0].at * HOUR_MS <= clock.now()) { const [{ order }] = orderly as [typeof orders[number]]; orderly.shift(); await (rent as HoldingRent | null)?.order(order); note(`a person types ${order.do}`); }
    const [mine, line] = [rent as HoldingRent | null, holding as Holding | null];
    if (mine && line) {
      for (const one of typed) if (one.at <= clock.now() && !nature.has(one.asks.mark)) { nature.set(one.asks.mark, one); await line.move({ what: 'handed-in', asks: one.asks, code_here: true }); }
      // A queue that has lost its state hears of its jobs again.
      for (const { asks } of nature.values()) if (!ends[asks.mark] && !line.state.jobs.some((job) => job.asks.mark === asks.mark)) await line.move({ what: 'handed-in', asks, code_here: true });
      await mine.tick();
      await line.move({ what: 'time' });
      watch?.looks?.(line.state, momentOf(line), settings());
      // One that works and takes nothing more has been given up for another project, unless a person has said so.
      if (orders.length === 0) for (const one of mine.state.computers) {
        if (one.phase !== 'empties' || givenUp.has(one.called) || !line.state.jobs.some(({ run }) => run?.on === one.name && !run.gone)) continue;
        givenUp.add(one.called);
        note(`${one.name} is given up`);
        if (now() - one.asked_at < 10 * MINUTE_MS) say(`${one.name} is given up before it was worth its start`);
        if (!mine.state.computers.some((its) => its.project === one.project && its.phase === 'up')) say(`${one.project} has nothing left`);
      }
      for (const one of mine.state.computers) aside.set(one.called, Math.max(aside.get(one.called) ?? 0, (one.paid_until - one.asked_at) / MINUTE_MS * one.per_minute));
    }
    for (const box of service.boxes) {
      if (born.has(box.called)) continue;
      born.add(box.called);
      if (happens(mishaps.neverUp)) { note(`${box.comes_as.name} never comes up`); continue; }
      const { cores, memory_mb } = OFFER.sizes[box.size];
      machines.set(box.called, { name: box.comes_as.name, facts: factsOf({ cores, memory_mb, memory_free_mb: memory_mb - 200, disk_free_mb: 20_000, docker: !needy, programs: needy ? [{ name: called('pandoc'), version: null }] : [] }), runs: new Map(), isThere: () => service.isThere(box), up_at: clock.now() + 50_000 + events(60_000), isDead: false });
      note(`${box.comes_as.name} is rented`);
    }
    for (const [key, one] of machines) {
      if (!one.isThere()) { machines.delete(key); note(`${one.name} is gone${one.runs.size ? ' with its runs' : ''}`); continue; }
      if (isRentedName(called(one.name)) && happens(mishaps.dies)) { one.isDead = true; note(`${one.name} falls silent`); }
      if (isRentedName(called(one.name)) && happens(mishaps.forgets)) { service.forgets(key as Mark); note(`the service forgets ${one.name}`); }
      // One whose key is gone may not speak.
      const box = service.boxes.find(({ called: its }) => its === key);
      const key_ = box && (rent as HoldingRent | null)?.keyOf(one.name);
      if (one.isDead || clock.now() < one.up_at || (box && (!key_ || Buffer.compare(key_, box.comes_as.key()) !== 0))) continue;
      if (box) cameUp.add(key);
      await works(one);
      if (box && one.runs.size) ran.add(key);
    }
    if (holding && happens(mishaps.queueVanishes)) vanishes();
    if (mishaps.olderCopy && step % 6 === 0) { copies.push(new Map(shelf.rows)); if (copies.length > 60) copies.shift(); }
    const there = service.boxes.filter((one) => service.isThere(one));
    most = Math.max(most, there.length);
    if (strict && there.length > { ...TUNING, ...tuning }.most) say(`${there.length} computers are there at once`);
    if (limits) {
      const total = service.boxes.reduce((sum, one) => sum + service.costs(one), 0);
      if (strict && total > limits.day + 1) say(`the day has cost ${total}`);
    }
    for (const one of service.boxes) if (service.costs(one) > (aside.get(one.called) ?? 0) + 1) say(`${one.comes_as.name} costs more than was set aside`);
    const done = [...nature.keys()].every((mark) => ends[mark]) && nature.size === typed.length;
    if (clock.now() > end && done && there.length === 0 && (rent as HoldingRent | null)?.state.computers.length === 0) break;
    // Whatever is on its way comes in its order until the next step.
    const at = clock.now() + STEP_MS;
    let isNext = false;
    clock.ring(at, () => { isNext = true; });
    while (!isNext) { clock.next(); for (let turns = 0; turns < 20; turns += 1) await Promise.resolve(); }
  }
  for (const { asks: { mark } } of nature.values()) if (!ends[mark]) say(`${mark} waits for ever`);
  for (const one of service.boxes) if (service.isThere(one)) say(`${one.comes_as.name} is left over`);
  return {
    wrong, journal, starts: service.boxes.length, spent: service.boxes.reduce((sum, one) => sum + service.costs(one), 0), onRented: ranOn.size, most, ends, idle: [...cameUp].filter((key) => !ran.has(key)).length, givenUp: givenUp.size,
    waits: Object.fromEntries([...began].map(([mark, at]) => [mark, (at - (nature.get(mark as Mark)?.at ?? 0)) / 1000])),
  };
}
