// What a line says of its computers and jobs, in the words of the status and of the record. What stands in the line and has no
// field here is told to nobody.
import { asksOfRun, latestWay, coresTogether, isRed, mayRunThere, isTunedOut, sharesOf, settingsFor, noCoresOn, processorOf, isRentedName, rankOf, resortedIn, whoseIs, wholeOf, type Alone as OfLine, type Computer as Kept, type Handed, type Job as Of, type First, type Line, type Met, type Mode, type Moment, type RanShares, type Reason, type Run, type Settings, type Tell } from '../../line/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import { KNOWS_VOLUMES } from '../../shared/domain/volumes.ts';
import { isSign, KINDS } from '../../shared/domain/ways.ts';
import { COULD_NOT, type Because, type ComputerState, type How, type Limit, type RunEndedBy, type WaitedFor, type WhyWaiting } from './codes.ts';
import type { Ended, HeldFor, RanInShares, Try, Waited } from './ended.ts';
import { moneyOf, notRentedOf, unusualIn, type Renting } from './rented.ts';
import { seen, seesComputer, type Sees } from './sees.ts';
import type { Lately } from './today.ts';
import { numberOf, type Alone, type Computer, type Group, type Held, type InShares, type Job, type JobNumber, type NotThere, type Avoids, type OfProject, type Runs, type Stands, type Unusual, type Waits } from './stands.ts';

/** What goes to a computer. That a job ended, or what the brake would do, is for the record alone. */
type ToReader = Exclude<Tell, { readonly tell: 'ended' | 'brake' | 'memory' | 'last-resort' | 'said' }>;

const MINUTE_MS = 60_000;
/** So long a job may hold a computer that another one waits for, before that is unusual. */
const HOLDS_LONG_MS = 20 * MINUTE_MS;
const MB = 1_024;
const DAY_MS = 86_400_000;
/** A system that spoke so short a time ago is there, and one that has spoken again for so long has not only just woken. */
const [SPEAKS_MS, AWAKE_MS] = [MINUTE_MS, 2 * MINUTE_MS];

const on = (settings: Settings, name: Name) => ({ ...settings.everywhere, ...settings.some.get(name) });
const isHere = ({ run }: Of): boolean => run !== null && !run.gone;
const onlyThere = (asks: Handed): boolean => asks.may_go === 'home' || asks.runs !== 'copy';

function stateOf(line: Line, one: Kept, now: Moment, settings: Settings): ComputerState {
  const limit = on(settings, one.name).silentSeconds * 1_000;
  // Until a holder has listened for a while, whoever has not spoken to it is no news.
  const isSilent = one.heard === null ? line.listens === null && now.now - one.heard_at > limit : now.awake - one.heard > limit;
  if (one.facts.asleep) return 'asleep';
  if (isSilent) return 'silent';
  return line.jobs.some((job) => isHere(job) && job.run?.on === one.name) ? 'works' : 'free';
}
const heldBy = ({ name, outs }: Kept, now: number) => outs.filter(({ until }) => until === null || until > now).map((out) => ({ by: out.as === null ? 'person' : 'program', why: out.because, until: out.until, on: name, pause: JSON.stringify([out.as, out.since]) } as const));
/** A pause of a whole group stands in each of its computers, and is told once. Two of them that look the same are told once too, but only one that holds everywhere is a pause of the group. */
function heldIn(all: readonly Kept[], now: number): readonly Held[] {
  const held = all.flatMap((one) => heldBy(one, now));
  return [...Map.groupBy(held, ({ by, why, until }) => JSON.stringify([by, why, until])).values()].flatMap((same) => {
    const isWhole = [...Map.groupBy(same, ({ pause }) => pause).values()].some(({ length }) => length === all.length);
    return same.slice(0, 1).map(({ by, why, until }) => ({ by, why, until, on: isWhole ? null : [...new Set(same.map(({ on }) => on))] }));
  });
}
function limitsOf({ name, facts }: Kept, settings: Settings): readonly Limit[] {
  const { jobs, takes } = settings.computers.get(name) ?? {};
  const is: Readonly<Record<Limit, boolean>> = {
    'short-memory': facts.memory_short, 'short-disk': facts.disk_free_mb !== null && facts.disk_free_mb < on(settings, name).fullDiskGb * MB, 'on-battery': facts.battery, hot: facts.hot,
    'only-landings': takes === 'bound', 'one-at-a-time': !settings.rooms?.has(name) && (facts.cores === null || jobs === 1),
  };
  return (Object.keys(is) as Limit[]).filter((limit) => is[limit]);
}
/** With so little free it takes no job from others. Those that share a processor share the disk too. */
function takesOnlyItsOwn(all: readonly Kept[], settings: Settings): boolean {
  const free = Math.min(...all.map(({ facts }) => facts.disk_free_mb ?? Infinity));
  return all.map(({ name }) => on(settings, name)).some(({ fullDiskGb, guestDiskGb }) => free >= fullDiskGb * MB && free < guestDiskGb * MB);
}

/** The one that stands for a group, whose numbers its brakes go by. */
const headOf = (all: readonly Kept[]): Name | undefined => all.findLast(({ name, facts }) => facts.group === null || facts.group.alone === name)?.name;
function brakeOf({ brakes }: Line, group: Name, of: Name | undefined): Group['brake'] {
  const its = brakes.find((one) => one.group === group);
  return of !== undefined && its && its.since !== null ? { of, since: its.since, load: its.load, processors: its.processors, cores: its.cores } : null;
}
function memoryBrakeOf({ shortages }: Line, group: Name, of: Name | undefined): Group['memoryBrake'] {
  const its = shortages.find((one) => one.group === group);
  return of !== undefined && its?.held ? { of, since: its.held.since, freeMb: its.free_mb, acts: true } : null;
}
function lastResortOf({ jobs }: Line, all: readonly Kept[], now: Moment): Group['lastResort'] {
  const those = resortedIn(jobs).flatMap(({ run: { on, ended_at: at }, its }) => at !== null && now.now - at < DAY_MS && all.some(({ name }) => name === on) ? [{ of: on, at, ...its }] : []);
  return those.toSorted((a, b) => b.at - a.at)[0] ?? null;
}
function modeOf(line: Line, now: Moment, settings: Settings, one: Kept): Group['mode'] {
  const [of, others] = [processorOf(one), line.modes.filter((its) => its.of !== processorOf(one))];
  const its = line.modes.find((mode) => mode.of === of);
  const ceilingIn = (is: Mode) => wholeOf({ ...line, modes: [...others, { of, is, since: now.now, until: now.now + 1 }] }, now, settings, one).ceiling;
  return one.facts.processors > 0 ? { is: its?.is ?? settings.rooms?.get(one.name)?.mode.is ?? 'shared', said: its ? { since: its.since, until: its.until } : null, cores: { full: ceilingIn('full'), shared: ceilingIn('shared') } } : null;
}
function groupsOf(line: Line, now: Moment, tuned: Settings): readonly Group[] {
  const settings = settingsFor(line, now, tuned);
  const own = line.computers.filter(({ name }) => !isRentedName(name));
  const names = [...new Set(own.map(processorOf))];
  return names.map((name) => {
    const all = own.filter((one) => processorOf(one) === name);
    const computers = all.map((one): Computer => {
      const state = stateOf(line, one, now, settings);
      const isThere = state === 'works' || state === 'free';
      return {
        name: one.name, areas: one.facts.areas ?? [], state, since: isThere ? null : one.heard_at,
        loadPercent: isThere ? one.facts.load_percent : null, diskFreeMb: one.facts.disk_free_mb, memoryFreeMb: isThere ? one.facts.memory_free_mb : null,
        gpu: !one.facts.gpu ? null : line.jobs.some((job) => job.asks.gpu && isHere(job) && all.some(({ name }) => name === job.run?.on)) ? 'works' : 'free',
        noCores: noCoresOn(settings, one),
      };
    });
    // What one that is not there said last holds nobody back. When none is there, it is all that anybody knows.
    const there = all.filter((_, at) => computers[at]?.since === null);
    const speak = there.length ? there : all;
    return {
      name, cores: all[0] ? coresTogether(line, now, settings, all[0].name) : 0,
      held: heldIn(all, now.now), limits: [...new Set(speak.flatMap((one) => limitsOf(one, settings)))], onlyOwnJobs: takesOnlyItsOwn(speak, settings), brake: brakeOf(line, name, headOf(all)), memoryBrake: memoryBrakeOf(line, name, headOf(all)), lastResort: lastResortOf(line, all, now), computers, mode: all[0] ? modeOf(line, now, settings, all[0]) : null,
      whole: all[0] ? wholeOf(line, now, settings, all[0]) : { processors: 0, ceiling: 0, used: null },
    };
  });
}

/** The longest of the last three green runs of the command, and of the red ones while there is none. */
function usualOf(line: Line, { project, command, measured, way, needs: { arm } }: Handed): number | null {
  const known = line.known.find((one) => one.project === project && one.command === command && one.arm === arm && one.system === way);
  const seconds = known?.seconds.length ? known.seconds : known?.red_seconds ?? [];
  return seconds.length ? Math.max(...seconds) : measured?.seconds ?? null;
}
const dragsAfter = (usual: number) => Math.max(2 * usual, usual + 300);

/** As the status and the record name it. How long it takes, and all else that decides something, is asked of the job itself. */
const toldOf = ({ known_as, ...asks }: Handed): Handed => known_as ? { ...asks, ...known_as, needs: { ...asks.needs, programs: ('programs' in known_as ? known_as.programs : []).map((name) => ({ name, least: null })) } } : asks;
function jobOf({ number, asks: its }: Of): Job {
  const asks = toldOf(its);
  return {
    number: numberOf(number), area: asks.area, outside: asks.seen_outside, typedOn: asks.typed_on, project: asks.project, title: asks.title, system: asks.system, gpu: asks.gpu, landing: asks.landing,
    stays: onlyThere(asks), tree: asks.tree, commandSum: null, typedAt: asks.typed_at,
  };
}
/** Where a run is, with the system when the job has a way for each. */
function placeOf(line: Pick<Line, 'computers'>, { asks }: Of, run: Pick<Run, 'on'>): Pick<Runs, 'on' | 'onSystem'> { const { way } = asksOfRun(line, asks, run); return { on: run.on, ...way && { onSystem: way } }; }
function runOf(line: Line, job: Of, run: Run, now: Moment): Runs {
  const usual = usualOf(line, asksOfRun(line, job.asks, run));
  const drags = usual !== null && run.begun !== null && (now.awake - run.begun) / 1_000 > dragsAfter(usual);
  const isFewer = run.cores > 0 && run.cores < run.wants;
  return {
    ...jobOf(job), run: run.run, ...placeOf(line, job, run), cores: run.cores, givenAt: run.given_at, beganAt: run.begun_at, usualSeconds: usual, fewerCores: isFewer, expectedSeconds: usual === null ? null : Math.round(isFewer ? usual * run.wants / run.cores : usual),
    state: run.begun === null ? 'starts' : drags ? 'drags' : 'runs',
  };
}

/** How the shares of a job stand, and nothing when it has none. */
function inShares(line: Line, job: Of): InShares | null {
  if (!job.split) return null;
  const all = sharesOf(line, job), here = all.filter(isHere);
  return {
    of: job.split.n, done: all.filter((one) => one.over && !isHere(one)).length, red: all.filter((one) => one.over && isRed(one, one.over)).length, notRun: all.filter((one) => one.over?.how === 'did-not-run').length, waits: all.filter((one) => !one.over && !one.run).length,
    running: here.flatMap(({ share, run, asks }) => share && run ? [{ share: share.k, run: run.run, ...placeOf(line, { ...job, asks }, run), cores: run.cores, givenAt: run.given_at, beganAt: run.begun_at }] : []),
  };
}
/** All that run, a job in shares once. */
function runsOf(line: Line, now: Moment): readonly Runs[] {
  return line.jobs.flatMap((job): readonly Runs[] => {
    if (!job.split) return !job.share && job.run && isHere(job) ? [runOf(line, job, job.run, now)] : [];
    const shares = job.over ? null : inShares(line, job), [first] = shares?.running ?? [];
    if (!shares || !first) return [];
    const began = sharesOf(line, job).flatMap(({ run, before }) => [...run ? [run] : [], ...before]).flatMap(({ begun_at }) => begun_at ?? []);
    return [{
      ...jobOf(job), shares, run: first.run, on: first.on, ...first.onSystem && { onSystem: first.onSystem }, cores: shares.running.reduce((sum, { cores }) => sum + cores, 0), givenAt: first.givenAt, beganAt: began.length ? Math.min(...began) : null,
      usualSeconds: null, fewerCores: false, expectedSeconds: null, state: began.length ? 'runs' : 'starts',
    }];
  });
}

const WHY: Readonly<Record<Of['waited'][number]['why'], { readonly status: WhyWaiting | null; readonly record: WaitedFor }>> = {
  'no-free-cores': { status: 'no-free-cores', record: 'no-free-cores' }, 'no-free-mac': { status: 'no-free-mac', record: 'no-free-mac' }, 'no-free-memory': { status: 'no-free-memory', record: 'no-free-memory' },
  'one-computer-only': { status: 'one-computer-only', record: 'one-computer-only' }, 'after-other-work': { status: 'after-other-work', record: 'after-other-work' },
  'needs-quiet': { status: 'needs-quiet', record: 'needs-quiet' }, 'starts-now': { status: 'starts-now', record: 'starts-now' },
  'nobody-can': { status: 'nobody-takes-work', record: 'nobody-can' }, listens: { status: null, record: 'queue-listens' }, 'code-on-its-way': { status: null, record: 'code-on-its-way' },
};
/** A number that stands for no job of this line is told to nobody. */
function aloneIn(line: Line, one: Reason): Alone | null {
  if ((one.why !== 'needs-quiet' && one.why !== 'kept-for-another') || !one.alone) return null;
  const { on: where, number, project, since } = one.alone;
  const its = line.jobs.find((job) => job.number === number)?.asks, asks = its && toldOf(its);
  return { on: where, area: asks?.area ?? null, outside: asks?.seen_outside ?? 'nothing', typedOn: asks?.typed_on ?? null, number: number === null ? null : numberOf(number), project: asks?.project ?? project, since };
}
const cardIn = (one: Reason): Pick<NotThere, 'memory'> => one.why === 'short-memory' && one.card && one.needs_mb !== null && one.free_mb !== null
  ? { memory: { needsMb: one.needs_mb, freeMb: one.free_mb, spareMb: one.card.spare_mb, guess: one.card.guess } } : {};
const brakeIn = (one: Reason): Pick<NotThere, 'brake'> => one.why === 'short-memory' && one.brake && one.free_mb !== null ? { brake: { since: one.brake.since, freeMb: one.free_mb } } : {};
const notThere = (line: Line) => (one: Reason): readonly NotThere[] => {
  const why = COULD_NOT.find((code) => code === one.why);
  return why ? [{ on: one.on, why, program: one.why === 'lacks' ? one.program : null, cores: one.why === 'cores' || one.why === 'busy-beside' ? { needs: one.needs, free: one.free } : null, tuned: one.why === 'cores' ? one.tuned : isTunedOut(one) ? { jobs: null, cores: 0 } : null, ...one.why === 'no-jobs' && one.tuned && { until: one.tuned.until }, ...one.why === 'kept-off' && { until: one.until, because: one.because }, ...one.why === 'busy-beside' && one.late && { t3Late: one.late }, ...one.why === 'cores' && one.ceiling && { ceiling: { idle: one.ceiling.idle, most: one.ceiling.most } }, keptMb: one.why === 'short-memory' ? one.kept_mb : null, alone: aloneIn(line, one), ...cardIn(one), ...brakeIn(one) }] : [];
};
/** Whether no own computer that is on, busy or not, says it. A rented one says nothing of what others can. */
const cannotEver = (one: Reason): boolean => one.on !== null && (isRentedName(one.on) || rankOf(one) >= 7 || one.why === 'silent' || one.why === 'group-waits');
/** Of each job that waits its place and why. `told` is what the line tells the computers where they were typed. */
const sinceOf = ({ asks, before }: Of) => Math.max(asks.typed_at, ...before.map(({ ended_at }) => ended_at ?? 0));
const waitsOf = (line: Line, told: readonly Tell[], notRented: ReturnType<typeof notRentedOf>, rentable: ReadonlySet<string>): readonly Waits[] => told.flatMap((one) => {
  const job = one.tell === 'waits' && line.jobs.find(({ asks }) => asks.mark === one.mark);
  if (!job) return [];
  // Of a job in shares the first that waits stands for all.
  const its = sharesOf(line, job).find(({ run, over }) => !run && !over) ?? job, { mark } = its.asks;
  const shares = inShares(line, job);
  return [{ ...jobOf(job), ...shares && { shares }, ...one.aside && { aside: one.aside }, why: WHY[one.why].status, on: one.why === 'one-computer-only' || one.why === 'no-free-memory' ? its.waited.at(-1)?.on ?? null : null, ahead: one.place - 1, notRented: notRented.get(mark)?.not ?? null, neverRented: notRented.get(mark)?.never ?? null, startsAbout: one.starts?.at ?? null, ...one.other_system && { otherSystem: one.other_system }, sinceAt: sinceOf(job), usualSeconds: usualOf(line, latestWay(line.known, job.asks)), mayBeRented: rentable.has(mark), onlyRented: one.reasons.every(cannotEver), reasons: one.reasons.flatMap(notThere(line)) }];
}).toSorted((a, b) => a.ahead - b.ahead);

/** A computer that gives no cores by itself and has no card for jobs only types and keeps the queue. All others are shown, whatever the tuning says. */
export const takesPart = ({ cores, computers }: Pick<Group, 'cores' | 'computers'>): boolean => cores > 0 || computers.some(({ gpu, noCores }) => gpu !== null || noCores !== null);

function unusualOf(line: Line, groups: readonly Group[], now: Moment): readonly Unusual[] {
  const silent = groups.filter(takesPart).flatMap(({ computers }) => computers).filter(({ name, state }) => state === 'silent' && mustBeOn(line, name, now))
    .map(({ name, since }): Unusual => ({ what: 'computer-silent', computer: name, since: since ?? now.now }));
  return [...silent, ...heldWithoutNeed(line, now)];
}
/**
 * A silent computer is mostly off, asleep or without network, and that is nobody's fault. Only when a system inside it speaks it has to
 * be on, so its receiver has fallen. Both may just have woken, and the one inside was sooner, so that one has to be back for a while.
 */
function mustBeOn({ computers }: Line, name: Name, now: Moment): boolean {
  const its = computers.find((one) => one.name === name);
  const others = computers.filter((one) => one !== its && one.facts.group !== null && one.facts.group.name === its?.facts.group?.name);
  if (!its || !others.every(({ facts }) => (facts.memory_mb ?? 0) < (its.facts.memory_mb ?? 0))) return false;
  return others.some(({ heard, back, facts }) => !facts.asleep && heard !== null && now.awake - heard < SPEAKS_MS && now.awake - (back ?? -Infinity) >= AWAKE_MS);
}
/** A job that others could take holds a computer, and one that can run nowhere else waits for it, both for long. */
function heldWithoutNeed(line: Line, now: Moment): readonly Unusual[] {
  return line.computers.flatMap(({ name }): readonly Unusual[] => {
    const holds = line.jobs.find(({ run, asks }) => run?.on === name && !run.gone && now.awake - run.given >= HOLDS_LONG_MS && !onlyThere(asks) && couldGo(line, asks, name));
    const waits = line.jobs.find(({ run, over, waited }) => !run && !over && waited.at(-1)?.why === 'one-computer-only' && waited.at(-1)?.on === name && now.awake - (waited.at(-1)?.since ?? now.awake) >= HOLDS_LONG_MS);
    return holds?.run && waits ? [{ what: 'held-without-need', computer: name, since: holds.run.given_at }] : [];
  });
}
const couldGo = (line: Line, asks: Handed, not: Name) => asks.may_go !== 'home' && asks.may_go.computers.length > 0
  && line.computers.some((one) => one.name !== not && mayRunThere(asks, one) && one.facts.cores !== 0 && (asks.system === 'any' || one.facts.system === asks.system));

/** Its jobs of the last day say best whose a project is. Without one it is what was known when the word was said. */
function ofProject({ jobs }: Line, one: First): OfProject {
  const { area, seen_outside } = whoseIs(jobs, one.project) ?? one;
  return { project: one.project, area, outside: seen_outside, since: one.since, until: one.until, typedOn: one.typed_on };
}
const avoidsIn = (line: Line): readonly Avoids[] => line.avoids.map((one) => ({ ...ofProject(line, one), on: one.of, because: one.because }));
export const firstIn = (line: Line): OfProject | null => line.first && ofProject(line, line.first);

/** `told` is what `standing` of the line says to every computer. */
export function standsOf(line: Line, told: readonly Tell[], now: Moment, settings: Settings, wrongTuning: Stands['wrongTuning'] = [], renting: Renting | null = null, lately: Lately | null = null, faults: readonly Met[] = []): Stands {
  const groups = groupsOf(line, now, settings);
  return {
    at: now.now, groups, runs: runsOf(line, now), waits: waitsOf(line, told, renting ? notRentedOf(renting) : new Map(), new Set(renting?.jobs.flatMap(({ mark, not }) => not === null ? [mark] : []))),
    pause: line.pause, pauses: line.pauses, first: firstIn(line), avoids: avoidsIn(line), lately, typed: line.jobs.filter(({ share }) => !share).map(({ asks }) => toldOf(asks)).map((asks) => ({ area: asks.area, outside: asks.seen_outside, typedOn: asks.typed_on, project: asks.project, typedAt: asks.typed_at })),
    rented: renting && moneyOf(line, renting), unusual: [...unusualOf(line, groups, now), ...renting ? unusualIn(renting, now.now) : []], wrongTuning, faults,
  };
}

const ENDED_BY: Readonly<Record<NonNullable<Run['end']>['how'], RunEndedBy>> = {
  ran: 'itself', 'too-long': 'too-long', hung: 'hung', 'full-disk': 'no-room', 'full-queue': 'no-room', withdrawn: 'withdrawn', lost: 'ended-outside', silent: 'computer-silent', 'not-taken': 'not-taken', 'not-prepared': 'not-prepared',
  'no-code': 'no-code', 'no-docker': 'no-docker', 'no-room': 'no-room', 'no-memory': 'no-memory', 'not-believed': 'not-believed', lacks: 'lacks-program',
};
/** A computer of another area could never have taken the job, and its name is nothing for this one. */
const NOBODYS: readonly Reason['why'][] = ['may-not-go'];
function becauseOf(over: NonNullable<Of['over']>): Because | null {
  if (over.how !== 'did-not-run') return null;
  if (over.because === 'in-own-folder') return 'again-in-folder';
  if (over.because !== 'nobody-can') return over.because;
  const why = new Set(over.reasons.filter((one) => !NOBODYS.includes(one.why)).map((one) => one.why));
  return why.has('lacks') ? 'no-program' : why.has('memory') ? 'no-memory' : 'no-place';
}
/** Each reason lasts until the next one, or until a run begins to count. */
function waitedOf({ waited, over }: Of, runs: readonly Run[], end: number): readonly Waited[] {
  const stops = [...waited.map(({ since }) => since), ...runs.map(({ given }) => given), end].toSorted((a, b) => a - b);
  const reasons = over?.how === 'did-not-run' ? over.reasons.flatMap(({ on: name, why }) => { const known = COULD_NOT.find((one) => one === why); return known && !NOBODYS.includes(why) ? [{ on: name, why: known }] : []; }) : [];
  return waited.map(({ why, on: name, since }, at) => ({
    why: WHY[why].record, on: name, seconds: Math.max(0, Math.round(((stops.find((one) => one > since) ?? since) - since) / 1_000)),
    ...why === 'nobody-can' && at === waited.length - 1 && { nobody: reasons },
  }));
}
/** The same of each row that says what held it. The numbers of a computer that nobody may name are not said either. */
function heldFor({ held }: Of, runs: readonly Run[], end: number): readonly HeldFor[] {
  const stops = [...(held ?? []).map(({ from }) => from), ...runs.map(({ given }) => given), end].toSorted((a, b) => a - b);
  return (held ?? []).map((one): HeldFor => ({
    why: one.why === 'listens' ? 'queue-listens' : one.why, on: one.on, fromAt: one.from_at, seconds: Math.max(0, Math.round(((stops.find((at) => at > one.from) ?? one.from) - one.from) / 1_000)),
    freeCores: one.free_cores, needsCores: one.needs_cores, ceiling: one.ceiling, ceilingBy: one.ceiling_by, freeMemoryMb: one.free_memory_mb, needsMemoryMb: one.needs_memory_mb, ...one.joined !== undefined && { joined: one.joined },
  }));
}
/** A command that names a place from the root or from a home is not written down: the record holds no path. */
const commandOf = ({ command }: Handed) => command !== null && !/(^|[\s=:,'"])[/~]/.test(command) ? command : null;
/** Of a job with a way for each system, what any of them needs. */
const needsOf = ({ needs, on }: Handed): readonly Name[] => [...new Set([...needs.programs, ...KINDS.flatMap((kind) => on?.[kind]?.programs ?? [])].map(({ name }) => name))].filter((name) => name !== KNOWS_VOLUMES && !isSign(name));

function howOf({ how }: NonNullable<Of['over']>): How {
  if (how === 'full-disk' || how === 'full-queue') return 'short-disk';
  return how === 'not-for-here' ? 'refused' : how;
}
/** So many cores at the most were set aside for these at once. */
const mostAtOnce = (runs: readonly Run[]): number => Math.max(0, ...runs.map(({ given }) => runs.filter((one) => one.given <= given && (one.ended ?? Infinity) > given).reduce((sum, { cores }) => sum + cores, 0)));
const ranIn = ({ n, ks }: NonNullable<Of['split']>, shares: RanShares | undefined): RanInShares => ({ of: n, ran: ks.filter((k) => !shares?.not_run.includes(k)), red: shares?.red ?? [], notRun: shares?.not_run ?? [] });
/** The line of the record for a job that is over. `usual` is what was expected of it before it ran. With `shares` its runs are theirs, and it is still one line. */
export function endedOf(job: Of, now: Moment, usual: number | null, shares: readonly Of[] = [], line: Pick<Line, 'computers'> | null = null): Ended {
  const { over } = job, asks = toldOf(job.asks);
  const all = [job, ...shares].flatMap((one) => [...one.before, ...one.run ? [one.run] : []].map((run) => ({ run, k: one.share?.k }))).toSorted((a, b) => shares.length ? a.run.given - b.run.given : 0);
  const runs = all.map(({ run }) => run);
  const last = runs.at(-1);
  const began = shares.length ? runs.flatMap(({ begun_at }) => begun_at ?? []).toSorted((a, b) => a - b)[0] ?? null : last?.begun_at ?? null;
  const endedAt = shares.length ? Math.max(...runs.map(({ ended_at }) => ended_at ?? now.now), job.over_at ?? 0) : last?.ended_at ?? now.now;
  const used = shares.length ? runs.flatMap((one) => one.used ?? []) : last?.used ? [last.used] : [];
  const cpu = used.length ? used.reduce((sum, { core_seconds }) => sum + core_seconds, 0) : null;
  const counted = { job: numberOf(job.number), coresSetAside: shares.length ? mostAtOnce(runs) : last?.cores ?? null, typedAt: asks.typed_at, startedAt: began, endedAt };
  if (!over || asks.area === null || asks.project === null || (asks.may_go === 'home' && !job.asks.known_as)) return { ...counted, known: null };
  const lasted = began ? (endedAt - began) / 1_000 : 0;
  const took = 'of' in over ? over.of : null;
  const other: JobNumber | null = took === null ? null : numberOf(took);
  return {
    ...counted,
    known: {
      area: asks.area, outside: asks.seen_outside, mark: asks.mark, project: asks.project, command: commandOf(asks), what: asks.what, title: asks.title, system: asks.system, landing: asks.landing,
      folder: null, thread: null, loose: null, typedOn: asks.typed_on, limitMinutes: asks.limits.minutes, needs: needsOf(asks), expectedSeconds: usual,
      waited: waitedOf(job, runs, now.awake), ...job.held && { heldBy: heldFor(job, runs, now.awake) }, ...job.by_use && { byUse: { at: job.by_use.from_at, on: job.by_use.on, cores: job.by_use.cores } },
      runs: all.map(({ run: one, k }): Try => ({ ...k !== undefined && { share: k }, run: one.run, ...line ? placeOf(line, job, one) : { on: one.on }, givenAt: one.given_at, begunAt: one.begun_at, endedAt: one.ended_at ?? endedAt, cores: one.cores, endedBy: one.end ? ENDED_BY[one.end.how] : 'withdrawn' })),
      coresTold: last?.told ?? null, coresUsed: cpu !== null && lasted > 0 ? Math.round(cpu / lasted * 10) / 10 : null, cpuSeconds: cpu, memoryMb: used.length ? used.reduce<number | null>((most, { memory_mb }) => memory_mb === null ? most : Math.max(most ?? 0, memory_mb), null) : null,
      how: howOf(over), exit: 'exit' in over ? over.exit : null, because: becauseOf(over), stays: asks.runs === 'asked' ? 'here' : asks.runs === 'card' ? 'as-you' : null, hereAfterFence: null,
      ...job.split && { shares: ranIn(job.split, 'shares' in over ? over.shares : undefined) },
      ...'exit' in over && over.last_resort && { lastResort: over.last_resort },
      fromMemory: 'from_memory' in over && over.from_memory ? other : null, runsWith: 'from_memory' in over && !over.from_memory ? other : null,
      tree: asks.tree, commandSum: null,
    },
  };
}
export const expectedOf = (line: Line, job: Of): number | null => usualOf(line, latestWay(line.known, job.asks));

const OF_RENTED: readonly Reason['why'][] = ['lacks', 'rented-in-vain', 'over-the-limit', 'kept-off'];
/** Without what this reader may not see: computers and jobs of other areas. Nothing when nothing of it is left. */
export function tellFor(line: Line, sees: Sees, tell: Tell): ToReader | null {
  const jobOfNumber = (number: Name | null) => line.jobs.find((one) => one.number === number);
  const whole = (number: Name | null) => { const job = jobOfNumber(number); return !!job && seen(sees, { area: job.asks.area, outside: job.asks.seen_outside }) === 'whole'; };
  const own = (number: Name | null) => jobOfNumber(number)?.asks.typed_on === sees.self;
  const known = (number: Name | null) => own(number) || whole(number);
  const hasSeen = (name: Name) => { const one = line.computers.find((some) => some.name === name); return name === sees.self || (!!one && seesComputer(sees, { name, areas: one.facts.areas ?? [] })); };
  /** One that is rented belongs to a project. What keeps a job of another one from it, and that it is about to go, is said to nobody. */
  const isHeard = (one: Reason) => isRentedName(one.on) ? rankOf(one) <= 3 || OF_RENTED.includes(one.why) : hasSeen(one.on) && (one.why !== 'with-its-pair' || hasSeen(one.pair));
  const aloneFor = (alone: OfLine) => ({ ...alone, on: alone.on !== null && hasSeen(alone.on) ? alone.on : null, ...!known(alone.number) && { number: null, project: null } });
  /** Who is first there is said only to whoever may know of that job. */
  function byFor(one: Reason): Reason { if (!('by' in one) || one.by === undefined || known(one.by)) return one; const { by: _hidden, ...rest } = one; return rest as Reason; }
  const reasonsFor = (reasons: readonly Reason[]) => reasons.filter(isHeard)
    .map((one) => one.why === 'cores' ? { ...one, holds: one.holds.map((job) => known(job.number) ? job : { ...job, number: null, project: null }) }
        : (one.why === 'needs-quiet' || one.why === 'kept-for-another') && one.alone ? { ...one, alone: aloneFor(one.alone) }
      : one.why === 'busy-beside' && one.late?.on != null && !hasSeen(one.late.on) ? { ...one, late: { ...one.late, on: null } }
      : one.why === 'group-waits' && one.head !== null && one.on !== sees.self && !hasSeen(one.head) ? { ...one, head: null } : one).map(byFor);
  switch (tell.tell) {
    case 'ended': case 'brake': case 'memory': case 'last-resort': case 'said': return null;
    case 'waits': { const { other_system: other, ...rest } = tell, free = other?.free.filter(hasSeen) ?? []; return { ...rest, ...other && free.length && { other_system: { ...other, free } }, after: known(tell.after) ? tell.after : null, reasons: reasonsFor(tell.reasons), ...(tell.left_out || !tell.reasons.every(isHeard)) && { left_out: true }, ...tell.starts && { starts: { ...tell.starts, after: tell.starts.after.map((number) => known(number) ? number : null) } }, ...tell.comes_first && { comes_first: { ...tell.comes_first, number: known(tell.comes_first.number) ? tell.comes_first.number : null } } }; }
    case 'over': return tell.over.how === 'did-not-run' ? { ...tell, over: { ...tell.over, reasons: reasonsFor(tell.over.reasons) } } : tell;
    case 'note': return !('number' in tell.note) || known(tell.note.number) ? tell : null;
    default: return tell;
  }
}
