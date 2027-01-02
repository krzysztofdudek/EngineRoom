// Minutes in the day of a queue, played through the line itself, for whoever reads `lease status --json`: computers, projects and
// people are invented, as in docs/design.md.
import { DEFAULTS, newLine, standing, step, type Facts, type Handed, type Happened, type Line, type Moment, type Settings } from '../../src/line/offers.ts';
import { isCommandWord, type Fresh, type Name } from '../../src/shared/domain/texts.ts';
import { given } from '../../sim/worlds/one-job.ts';
import type { Sees, Stands } from '../../src/telling/offers.ts';
import { standsOf } from '../../src/telling/offers.ts';
import { at, CLIENT, name, TREE } from './alice.ts';
import { ASKS, FACTS, mark } from './lines.ts';

const OWN = name('Own work');
const [ANVIL, HERON, GABLE] = ['Anvil', 'Heron', 'Gable'].map(name) as [Name, Name, Name];
const MILL = name('Mill');
export const COMPUTERS: ReadonlyMap<Name, Partial<Facts>> = new Map([
  [ANVIL, { system: 'linux', cores: 8, areas: [OWN], load_percent: 9 }],
  [HERON, { system: 'macos', arm: true, cores: 6, areas: [OWN], load_percent: 14, disk_free_mb: 96_000, memory_mb: 24_000, memory_free_mb: 7_400 }],
  [GABLE, { system: 'linux', cores: 4, areas: [CLIENT.area], load_percent: 6, disk_free_mb: 58_000, memory_mb: 16_000, memory_free_mb: 5_100 }],
]);
/** Of these commands somebody has said how many cores they take. */
export const TUNED: Settings = {
  ...DEFAULTS, setAside: [['brook/tidebook', 'npm test', 6], ['brook/harbour', 'make check', 5], ['osprey/booking', 'npm test', 3]].map(([project, command, cores]) => ({
    project: name(project as string), command: given(isCommandWord, command as string), cores: cores as number, on: null,
  })),
};

/** A queue that somebody plays by hand. Moments are those of the wall, and it was never asleep. Every computer speaks every 20 seconds, unless it is `quiet`. */
export function playing(computers: ReadonlyMap<Name, Partial<Facts>> = COMPUTERS) {
  const names = [...computers.keys()];
  let line: Line = newLine(null);
  let keys = 0;
  const begun = at('11:30:00');
  let last = begun;
  const [quiet, facts] = [new Set<Name>(), new Map([...computers].map(([one, more]): [Name, Facts] => [one, { ...FACTS, ...more }]))];
  const moment = (now: number): Moment => ({ now, awake: now - begun, key: `${++keys}`.padStart(6, '0').padEnd(40, '0') as Fresh });
  const move = (now: number, all: readonly Happened[]) => { for (const one of all) line = step(line, one, moment(now), TUNED).state; };
  const says = (now: number) => move(now, names.filter((one) => !quiet.has(one)).map((one): Happened => ({
    what: 'said', computer: one, facts: facts.get(one) ?? FACTS, open: null, highest: 0, knows: [], changes: null, had: null,
    there: line.jobs.flatMap(({ asks, run }) => run?.on === one && !run.end ? [{ run: run.run, mark: asks.mark, begun: run.begun !== null, cores: run.cores, alone: asks.alone, gpu: asks.gpu, most_seconds: 1_800, core_seconds: null, memory_mb: null }] : []),
  })));
  const tenths = (cores: number) => Math.round(cores * 10) / 10;
  /**
   * What its jobs use, three quarters of what they were given and 1.5 on the graphics card, and beside them as much as `load_percent` says. The systems inside a Mac
   * are in its numbers. Only the status hears it, so that no example decides anything by it.
   */
  function uses(one: Name): Facts {
    const its = facts.get(one) ?? FACTS;
    const those = names.filter((other) => other !== one && its.group && facts.get(other)?.group?.name === its.group.name);
    const inside = its.system === 'macos' ? tenths(those.reduce((sum, other) => sum + (uses(other).used_cores ?? 0), 0)) : null;
    const jobs = line.jobs.reduce((sum, { asks, run }) => sum + (run?.on === one && !run.end && run.begun !== null ? asks.gpu ? 1.5 : run.cores * 0.75 : 0), 0);
    const used = Math.min(its.processors, (its.load_percent ?? 0) / 100 * its.processors + (inside ?? 0) + jobs);
    return { ...its, used_cores: tenths(used), outside_cores: tenths(used - jobs), inside_cores: inside };
  }
  const measured = (): Line => ({ ...line, computers: line.computers.map((one) => ({ ...one, facts: uses(one.name) })) });
  const until = (now: number) => { for (; last < now; last = Math.min(now, last + 20_000)) says(last); };
  const happens = (time: string, ...all: readonly Happened[]) => { until(at(time)); move(at(time), all); };
  const runOf = (job: string) => { const run = line.jobs.find(({ asks }) => asks.mark === mark(job))?.run; if (!run) throw new Error(`${job} has no run`); return { computer: run.on, run: run.run }; };
  move(begun, [{ what: 'begins', expects: names }]);
  says(begun);
  return {
    happens,
    types(time: string, called: string, on: Name, asks: Partial<Handed>) {
      // The cards of an area name the computers that do its work.
      const its = names.filter((one) => computers.get(one)?.areas?.includes(asks.area ?? OWN));
      happens(time, { what: 'handed-in', asks: { ...ASKS, mark: mark(called), typed_on: on, typed_at: at(time), tree: TREE, may_go: { computers: its, rented: false }, ...asks }, code_here: true });
    },
    begins(time: string, called: string) { until(at(time)); happens(time, { what: 'begun', ...runOf(called) }); },
    ends(time: string, called: string) { until(at(time)); const its = runOf(called); happens(time, { what: 'over', ...its, end: { how: 'ran', exit: 0 }, used: { core_seconds: 900, memory_mb: 1_800, still_seconds: null } }, { what: 'gone', ...its }); },
    changes(time: string, one: Name, more: Partial<Facts>) { until(at(time)); facts.set(one, { ...FACTS, ...facts.get(one), ...more }); says(at(time)); },
    falls(time: string, one: Name) { until(at(time)); quiet.add(one); },
    stands(time: string): Stands { until(at(time)); const now = moment(at(time)); return standsOf(measured(), names.flatMap((one) => standing(line, one, now, TUNED)), now, TUNED); },
  };
}
const TIDES = { project: name('brook/tidebook'), title: name('Tides page'), command: given(isCommandWord, 'npm test') };
const WAVES = { project: name('brook/harbour'), title: name('Harbour waves'), command: given(isCommandWord, 'make check') };
const BOOKING = { project: name('osprey/booking'), title: name('Booking form'), command: given(isCommandWord, 'npm test'), area: CLIENT.area };

/** Three computers on which both areas work. One command ran before, so it is known how long it takes. */
function afternoon() {
  const queue = playing();
  queue.types('11:50:00', 'a1', HERON, { ...TIDES, system: 'linux' });
  queue.begins('11:50:05', 'a1');
  queue.ends('11:56:05', 'a1');
  queue.types('12:03:00', 'a2', GABLE, BOOKING);
  queue.begins('12:03:05', 'a2');
  queue.types('12:06:00', 'a3', HERON, { ...TIDES, system: 'linux' });
  queue.begins('12:06:05', 'a3');
  queue.changes('12:06:30', ANVIL, { load_percent: 71 });
  queue.changes('12:06:30', GABLE, { load_percent: 52 });
  return queue;
}
/** Whoever has a key for both areas, or only for one. */
export const BOTH: Sees = { self: null, areas: [OWN, CLIENT.area], steers: true };
export const LOOKS: Sees = { self: null, areas: [OWN], steers: false };

function ordinary(): Stands {
  const queue = afternoon();
  queue.types('12:08:00', 'a4', ANVIL, { ...WAVES, system: 'linux', title: name('Timetable import') });
  queue.types('12:09:00', 'a5', GABLE, { ...BOOKING, title: name('Prices') });
  return queue.stands('12:10:00');
}
function nobody(): Stands {
  const queue = playing();
  queue.happens('11:58:00', { what: 'out', of: ANVIL, by: null, out: { until: null, as: null, because: name('Updating the system') } });
  queue.types('12:07:00', 'a6', HERON, { ...WAVES, system: 'linux' });
  return queue.stands('12:10:00');
}
function twoOut(): Stands {
  const queue = afternoon();
  queue.happens('12:07:30', { what: 'out', of: ANVIL, by: null, out: { until: null, as: null, because: name('Needed for a call') } });
  queue.happens('12:08:30', { what: 'out', of: HERON, by: null, out: { until: at('12:40:00'), as: name('Front Desk'), because: name('Recording a film') } });
  queue.types('12:09:00', 'a7', HERON, { ...WAVES, system: 'macos' });
  return queue.stands('12:10:00');
}
function troubled(): Stands {
  const queue = afternoon();
  queue.falls('12:07:50', GABLE);
  queue.changes('12:09:00', HERON, { memory_short: true, memory_free_mb: 310, load_percent: 88 });
  return queue.stands('12:10:00');
}
/** Anvil before and after a person has taken it out. */
function afterOut(): Stands {
  const queue = afternoon();
  queue.happens('12:10:00', { what: 'out', of: ANVIL, by: null, out: { until: null, as: null, because: name('Needed for a call') } });
  return queue.stands('12:10:00');
}
/** Heron and the virtual machine Mill on it have one processor, and Mill works for `area`. */
function desk(area: Name, out: Name | null = null): Stands {
  const group = { name: name('Desk'), cores: 12, alone: HERON };
  const queue = playing(new Map([[ANVIL, COMPUTERS.get(ANVIL) ?? {}], [HERON, { ...COMPUTERS.get(HERON), group }], [MILL, { system: 'linux', cores: 8, areas: [area], group, load_percent: 21, disk_free_mb: 88_000, memory_mb: 16_000, memory_free_mb: 6_300 }]]));
  queue.types('12:02:00', 'b1', HERON, { ...WAVES, system: 'macos' });
  queue.begins('12:02:05', 'b1');
  queue.types('12:04:00', 'b2', MILL, { ...area === OWN ? TIDES : BOOKING, area, system: 'linux', may_go: { computers: [MILL], rented: false } });
  queue.begins('12:04:05', 'b2');
  if (out) queue.happens('12:07:30', { what: 'out', of: out, by: null, out: { until: null, as: null, because: name('Needed for a call') } });
  return queue.stands('12:10:00');
}
function startsAndDrags(): Stands {
  const queue = playing();
  queue.types('11:40:00', 'c1', HERON, { ...TIDES, system: 'linux' });
  queue.begins('11:40:05', 'c1');
  queue.ends('11:46:05', 'c1');
  queue.types('11:57:00', 'c2', HERON, { ...TIDES, system: 'linux' });
  queue.begins('11:57:05', 'c2');
  queue.types('12:09:57', 'c3', HERON, { ...WAVES, system: 'macos' });
  return queue.stands('12:10:00');
}
/** Heron has a graphics card, and two jobs that need it. */
function onTheCard(): Stands {
  const heron = COMPUTERS.get(HERON);
  // Its memory was free until the first of them had begun.
  const queue = playing(new Map([...COMPUTERS, [HERON, { ...heron, gpu: true, memory_mb: 64_000, memory_free_mb: 48_000 }]]));
  queue.types('12:02:00', 'e1', HERON, { ...TIDES, gpu: true });
  queue.begins('12:02:05', 'e1');
  queue.changes('12:05:55', HERON, { memory_mb: FACTS.memory_mb, memory_free_mb: FACTS.memory_free_mb, ...heron });
  queue.types('12:06:00', 'e2', ANVIL, { ...WAVES, gpu: true });
  return queue.stands('12:10:00');
}
/** Anvil has the program and is out, and Heron has an older one. */
function lacks(): Stands {
  const pnpm = (version: string) => ({ programs: [{ name: name('pnpm'), version: name(version) }] });
  const queue = playing();
  queue.changes('12:00:00', ANVIL, pnpm('10.4.1'));
  queue.changes('12:00:00', HERON, pnpm('9.12.0'));
  queue.happens('12:05:00', { what: 'out', of: ANVIL, by: null, out: { until: null, as: null, because: name('Updating the system') } });
  queue.types('12:07:00', 'd1', HERON, { ...TIDES, needs: { ...ASKS.needs, programs: [{ name: name('pnpm'), least: name('10') }] } });
  return queue.stands('12:10:00');
}
/** The queue has a fault in itself, and two jobs wait that meet it. Of all others none begins for a while, and one is not shown. */
function setAside(): Stands {
  const stands = ordinary();
  const since = at('12:09:00');
  const met = (number: string | null, does: Stands['faults'][number]['does'], where: string) => ({ at: name(where), number: number === null ? null : name(number), does, since });
  const [first, ...rest] = stands.waits;
  return { ...stands, waits: first ? [{ ...first, aside: true, why: null, on: null, notRented: null, startsAbout: null, reasons: [] }, ...rest] : [], faults: [met(null, 'nothing-begins', 'line/domain/room.ts:57'), met(null, 'not-shown', 'telling/domain/line.ts:212'), met(`${first?.number}`, 'set-aside', 'line/domain/bars.ts:424')] };
}
/** Each with the name of its example in `test/saved/telling/status`. */
export const MINUTES: readonly (readonly [example: string, stands: () => Stands, reader: Sees])[] = [
  ['An ordinary minute', ordinary, BOTH],
  ['A job that nobody can take', nobody, BOTH],
  ['One computer out by a person and one by a program', twoOut, BOTH],
  ['A silent computer and one short of memory', troubled, BOTH],
  ['A reader who may not steer and sees one area', ordinary, LOOKS],
  ['After out', afterOut, BOTH],
  ['Two computers with one processor', () => desk(OWN), BOTH],
  ['Two computers with one processor and one of them hidden', () => desk(CLIENT.area), LOOKS],
  ['One of two computers with one processor out', () => desk(OWN, HERON), BOTH],
  ['A job that starts and one that drags', startsAndDrags, BOTH],
  ['A job that lacks a program', lacks, BOTH],
  ['A job on the graphics card and one that waits for it', onTheCard, BOTH],
  ['A fault of Engine Room itself', setAside, BOTH],
];
