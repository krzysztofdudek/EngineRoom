// A queue in the hand of a test, with one computer of its own and an invented renting service. Nothing passes unless the test says so.
import { DEFAULTS, hold, NOTHING_KNOWN, standing, type Facts, type Handed, type NoResult, type Result, type There } from '../../src/line/offers.ts';
import { holdRent, TUNING, type HoldingRent, type Limits, type Tuning } from '../../src/rent/offers.ts';
import type { Mark, Name } from '../../src/shared/domain/texts.ts';
import { invented, type Fate } from '../../sim/ports/rent/renting.ts';
import { keysFrom } from '../../sim/ports/shared/chance.ts';
import { shelfForState } from '../../sim/ports/shared/keeper.ts';
import { chanceOf } from '../../sim/things/chance.ts';
import { asked, called } from '../../sim/things/queued.ts';

/** Two in the afternoon of a day in April, by the clock on the wall. */
export const AFTERNOON = new Date(2027, 3, 14, 14).getTime();
export const LIMITS: Limits = { day: 6_000_000, month: 40_000_000 };
const facts = (its: Partial<Facts>): Facts => ({ ...NOTHING_KNOWN, processors: its.cores ?? 4, docker: true, memory_mb: 32_768, memory_free_mb: 28_000, disk_free_mb: 200_000, outside_cores: 0, outside_memory_mb: 0, ...its });

export async function desk({ limits = LIMITS, tuning = {}, bills_at = null, from = AFTERNOON }: { readonly limits?: Limits | null; readonly tuning?: Partial<Tuning>; readonly bills_at?: number | null; readonly from?: number } = {}) {
  let passed = 0;
  const now = () => from + passed;
  const fates: Partial<Record<string, Fate>> = {};
  let held: (() => void)[] | null = null;
  const service = invented({ now, bills_at: () => own.bills_at, price: () => own.price, fate: (word) => fates[word] ?? 'done', waits: () => held ? new Promise((resolve) => { held?.push(resolve); }) : Promise.resolve(), old: () => own.old });
  /** What the service says of the money, in place of its own sum. */
  let tells: (() => { readonly spent: number; readonly ends_at: number | null }) | null = null;
  const shelf = shelfForState();
  const clock = { now, awake: () => passed, ring: () => () => {} };
  const keys = keysFrom(chanceOf(7));
  let rent: HoldingRent | undefined;
  const settings = () => ({ ...DEFAULTS, rents: rent?.rents() ?? null });
  const ended: string[] = [];
  /** `renting.rent` throws, or `rejects renting.rent`: its promise is broken. */
  let throws: string | null = null;
  const breaks = <T extends object>(called: string, port: T): T => new Proxy(port, { get(its, word) {
    if (throws === `${called}.${String(word)}`) throw new Error(throws);
    return throws === `rejects ${called}.${String(word)}` ? () => Promise.reject(new Error(throws ?? '')) : Reflect.get(its, word) as unknown;
  } });
  const opens = async () => {
    rent = undefined;
    const holding = await hold({ keeper: shelf.keeper, clock, chance: keys, settings, of: null, queue: null, expects: [], tells(tells) { for (const tell of tells) if (tell.tell === 'ended') ended.push(tell.job.asks.mark); } });
    if (typeof holding === 'string') throw new Error(holding);
    rent = holdRent({
      holding: breaks('holding', holding), clock: breaks('clock', clock), chance: breaks('chance', keys), renting: breaks('renting', { ...service.renting, spent: async () => tells ? tells() : await service.renting.spent() }), settings, lets: () => ({ has: () => true }),
      tuning: () => { if (throws === 'tuning') throw new Error(throws); return { ...TUNING, waitSeconds: 60, ...tuning, ...own.tuned }; },
    });
    return { holding, rent };
  };
  let both = await opens();
  const run = (mark: string) => { const its = both.holding.state.jobs.find(({ asks }) => asks.mark === mark)?.run; if (!its) throw new Error(`${mark} has no place`); return its; };
  const own = {
    /** What the tuning says from now on. */
    tuned: {} as Partial<Tuning>,
    old: 0, bills_at, price: 1, service, fates, shelf, ended,
    get rent() { return both.rent; },
    get state() { return both.rent.state; },
    get line() { return both.holding.state; },
    now,
    set throws(what: string | null) { throws = what; },
    set tells(says: typeof tells) { tells = says; },
    /** The phase of each computer, by its name. */
    get phases() { return Object.fromEntries(both.rent.state.computers.map(({ name, phase }) => [name, phase])); },
    /** From here on no word comes to the service, until the function that comes back is called. */
    holds() { held = []; return () => { const all = held ?? []; held = null; for (const goes of all) goes(); }; },
    pass(seconds: number) { passed += seconds * 1000; },
    /** Time goes by in looks of ten seconds. Whoever is named speaks each time, and the service answers. */
    async goes(seconds: number, ...speak: readonly string[]) { await own.looks(10, seconds, ...speak); },
    /** The same in looks of so many seconds. Half a minute is as long as nobody who speaks in each of them counts as silent. */
    async looks(every: number, seconds: number, ...speak: readonly string[]) {
      for (let at = 0; at < seconds; at += every) {
        passed += every * 1000;
        for (const name of speak) await own.says(name);
        await own.tick();
      }
    },
    async tick() { const how = await both.rent.tick(); if (!held) await both.rent.answers(); await both.holding.move({ what: 'time' }); return how; },
    async says(name: string, its: Partial<Facts> = {}) {
      const machine = service.boxes.find((one) => one.comes_as.name === name && service.isThere(one));
      const size = machine && service.renting.offer.sizes[machine.size];
      const there: There[] = both.holding.state.jobs.flatMap(({ asks, run: one }) => one?.on === name && (one.begun !== null || one.heard) && !one.gone && !one.end ? [{ run: one.run, mark: asks.mark, begun: one.begun !== null, cores: one.cores, alone: false, gpu: false, most_seconds: 1200, core_seconds: null, memory_mb: null }] : []);
      await both.holding.move({ what: 'said', computer: called(name), facts: facts(size ? { cores: size.cores, memory_mb: size.memory_mb, memory_free_mb: size.memory_mb, disk_free_mb: 20_000, ...its } : { cores: 1, ...its }), there, open: null, highest: 0, knows: [], changes: null, had: null });
    },
    async hands(mark: string, some: Parameters<typeof asked>[1] = {}, code_here = true) {
      const asks: Handed = asked(mark, { typed_on: 'Anvil', may_go: ['Anvil'], command: mark, limits: { minutes: 20, quiet_minutes: null }, measured: { cores: 4, memory_mb: 100, seconds: 300 }, ...some });
      await both.holding.move({ what: 'handed-in', asks, code_here });
    },
    on: (mark: string) => both.holding.state.jobs.find(({ asks }) => asks.mark === mark)?.run?.on ?? null,
    over: (mark: string) => both.holding.state.jobs.find(({ asks }) => asks.mark === mark)?.over ?? null,
    /** What stands in the way of a job, as its command hears it. */
    waits: (mark: string) => standing(both.holding.state, 'Anvil' as Name, { now: now(), awake: both.holding.state.awake, key: '' }, settings()).flatMap((tell) => tell.tell === 'waits' && tell.mark === mark ? tell.reasons.map(({ on, why }) => [on, why]) : []),
    /** Why it goes to no rented computer, as its command hears it. */
    never: (mark: string) => standing(both.holding.state, 'Anvil' as Name, { now: now(), awake: both.holding.state.awake, key: '' }, settings()).flatMap((tell) => tell.tell === 'waits' && tell.mark === mark ? [tell.never_rented] : [])[0],
    async starts(mark: string) { const its = run(mark); await both.holding.move({ what: 'begun', computer: its.on, run: its.run }); },
    /** Its computer has kept the job and prepares its copy. */
    async hears(mark: string) { const its = run(mark); await both.holding.move({ what: 'heard', computer: its.on, run: its.run }); },
    async ends(mark: string, end: Result | NoResult = { how: 'ran', exit: 0 }) { const its = run(mark); await both.holding.move({ what: 'over', computer: its.on, run: its.run, end, used: null }); await both.holding.move({ what: 'gone', computer: its.on, run: its.run }); },
    /** Hours go by, and each rented computer speaks from 90 seconds after it was asked for, with `its` facts, or those of so many seconds after its first word. */
    async lives(seconds: number, its: Partial<Facts> | ((spoken: number) => Partial<Facts>) = {}) {
      // After a while without a computer a look every half a minute sees as much.
      for (let at = 0, step = 10; at < seconds; at += step) {
        step = at >= 600 && at + 30 <= seconds && !service.boxes.some((box) => service.isThere(box)) ? 30 : 10;
        for (const box of service.boxes) {
          const spoken = (now() - box.from) / 1000 - 90;
          if (service.isThere(box) && spoken >= 0) await own.says(box.comes_as.name, typeof its === 'function' ? its(spoken) : its);
        }
        passed += step * 1000;
        await own.says('Anvil');
        await own.tick();
      }
    },
    /** A person has every empty one go at once, and lets three come again. */
    async clears() { await both.rent.order({ do: 'size', most: 0 }); await own.goes(20, 'Anvil'); await both.rent.order({ do: 'size', most: 3 }); },
    async withdraws(mark: string) { await both.holding.move({ what: 'cancel', mark: mark as Mark, by: null }); },
    /** The program of the queue is gone and comes again. `anew`: with nothing of its state. */
    async restarts(anew = false) { shelf.vanishes(); if (anew) shelf.puts(new Map()); both = await opens(); },
    /** Anvil is busy with a job that can go nowhere else, so whatever comes now waits. */
    async isFull() { await own.says('Anvil'); await own.hands('filler', { rent: 'no', project: 'brook/letters', measured: { cores: 1, memory_mb: 100, seconds: 9000 } }); await own.starts('filler'); await own.says('Anvil'); await own.tick(); },
  };
  if (limits) await both.rent.order({ do: 'limit', limits });
  return own;
}
