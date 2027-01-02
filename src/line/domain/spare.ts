// A fault of this program harms the job that brings it, and no other one (architecture 5). Whatever the line decides is worked out here,
// so that a throw in it finds its job, and the rest goes on without that.
import { isName, type Mark, type Name } from '../../shared/domain/texts.ts';
import { heldIn, onceFor, waitingIn } from './among.ts';
import type { Computer } from './computer.ts';
import { withJob } from './give.ts';
import type { Aside, Job, Run } from './job.ts';
import { gathered, isResult, jobOf, newIn } from './life.ts';
import type { Fault, Happened, Line, Moment, Step, Tell } from './line.ts';
import { placed } from './places.ts';
import { isRentedName } from './rents.ts';
import { follows, isDone, moved, news, standing } from './step.ts';
import { sayings, type Saying } from './tell.ts';
import type { Settings } from './tuning.ts';
import { viewOf } from './view.ts';

type Marks = ReadonlySet<Mark>;
/** In one move so many are found at the most, or it would take too long for whoever waits. The next one goes on. */
const MOST_FOUND = 8;
/** From so many that wait on it is asked whether any one of the others could get a place. */
const MANY = 3;
const DAY_MS = 86_400_000;
/** So long a run may be there of which its computer has not told yet. */
const THERE_SECONDS = 86_400;

/** The first place of this program in the stack, without the folder in which it lies. What the error says may hold a name, so it is told to nobody. */
export function placeOf(error: unknown): Name | null {
  const at = error instanceof Error ? /[\\/]src[\\/]([\w./\\-]+:\d+)/.exec(error.stack ?? '')?.[1]?.replaceAll('\\', '/') ?? null : null;
  return at !== null && isName(at) ? at : null;
}
type Came<T> = { readonly is: T } | { readonly fault: unknown };
function attempt<T>(does: () => T): Came<T> {
  try { return { is: does() }; } catch (fault) { /* What is tried here changes nothing, so any failure leaves all as it was, and whoever asks gets it to judge. */ return { fault }; }
}
const calmly = <T>(does: () => T, otherwise: T): T => { const came = attempt(does); return 'is' in came ? came.is : otherwise; };

/** The jobs that are set aside by themselves. Most lines have none, and then all goes its usual way. */
const asideIn = onceFor((jobs: readonly Job[]): Marks => new Set(jobs.flatMap(({ aside, asks }) => aside ? [asks.mark] : [])));
export const asideOf = ({ jobs }: Pick<Line, 'jobs'>): Marks => asideIn(jobs);
type Lot = { /** With their shares, and with those that wait for the same run. */ readonly those: readonly Job[]; readonly rest: readonly Job[]; readonly runs: ReadonlySet<Mark> };
function parts(jobs: readonly Job[], marks: Marks): Lot {
  const isIts = ({ asks: { mark }, with: of, share }: Job) => marks.has(mark) || (of !== null && marks.has(of)) || (share !== undefined && marks.has(share.of));
  const those = jobs.filter(isIts);
  return { those, rest: jobs.filter((job) => !isIts(job)), runs: new Set(those.flatMap(({ run, before }) => [...run ? [run] : [], ...before]).map(({ run }) => run)) };
}
const usualParts = onceFor((jobs: readonly Job[]) => parts(jobs, asideIn(jobs)));
const lotOf = ({ jobs }: Line, marks: Marks) => marks === asideIn(jobs) ? usualParts(jobs) : parts(jobs, marks);

/** The line without them. What they run stays taken, as the run of somebody whom nobody knows. */
export function spared(line: Line, marks: Marks): Line {
  if (marks.size === 0) return line;
  const { those, rest } = lotOf(line, marks);
  const held = heldIn(those);
  const withTheirs = (one: Computer): Computer => {
    const missing = (held.get(one.name) ?? []).filter(({ run }) => !one.there.some((its) => its.run === run.run));
    return missing.length ? { ...one, there: [...one.there, ...missing.map(({ job: { asks: { mark, alone, gpu } }, run: { run, begun, cores } }) => ({ run, mark, begun: begun !== null, cores, alone, gpu, most_seconds: THERE_SECONDS, core_seconds: null, memory_mb: null }))] } : one;
  };
  const computers = line.computers.map(withTheirs);
  return { ...line, jobs: rest, computers: computers.every((one, at) => one === line.computers[at]) ? line.computers : computers };
}
/** Puts them back at their places. */
function rejoined(from: Line, marks: Marks, done: Line, now: Moment): Line {
  const { those, rest, runs } = lotOf(from, marks);
  // Whatever its shares have brought together is its end, also when nobody reckons with it.
  const kept = new Map(calmly(() => those.some(({ split }) => split) ? gathered({ ...from, jobs: those }, now).jobs : those, those)
    .filter(({ over, over_at, share }) => share || !over || now.now - (over_at ?? 0) < DAY_MS).map((job) => [job.asks.mark, job]));
  const had = new Set(from.jobs.map(({ asks }) => asks.mark));
  const next = new Map(done.jobs.map((job) => [job.asks.mark, job]));
  const isSame = done.jobs === rest && kept.size === those.length && those.every((job) => kept.get(job.asks.mark) === job);
  const named = new Map(from.computers.map((one) => [one.name, new Set(one.there.map(({ run }) => run))]));
  const own = (one: Computer): Computer => { const there = one.there.filter(({ run }) => !runs.has(run) || named.get(one.name)?.has(run)); return there.length === one.there.length ? one : { ...one, there }; };
  return { ...done, computers: done.computers.map(own), jobs: isSame ? from.jobs : [...from.jobs.flatMap(({ asks: { mark } }) => kept.get(mark) ?? next.get(mark) ?? []), ...done.jobs.filter(({ asks }) => !had.has(asks.mark))] };
}

const isPlaceless = ({ over, run, split }: Job) => !over && !run && !split;
/** What is told of them comes from their own rows alone. */
function asideSayings(line: Line, marks: Marks, to: Name, now: Moment, settings: Settings): readonly Saying[] {
  const { those, rest, runs } = lotOf(line, marks);
  const its = those.filter(({ share }) => !share);
  const place = waitingIn(rest).length + 1;
  return its.flatMap((job): readonly Saying[] => {
    const { asks: { mark, typed_on, system, limits }, number, refused } = job;
    if (isPlaceless(job)) {
      const main = job.with === null ? null : those.find((one) => one.asks.mark === job.with)?.number ?? null;
      return typed_on !== to || job.missed >= 2 ? [] : [{ key: `aside ${mark}`, tell: () => ({
        tell: 'waits', to, mark, number, place, after: null, lone: line.of !== null || line.computers.length === 1, system, usual_seconds: null, minutes: limits.minutes ?? 0, why: 'listens', reasons: [], with: main, renting: null, never_rented: null, stays: refused, aside: true,
      }) }, ...runsOnly(job)];
    }
    const [says, { over }] = [runsOnly(job), job];
    if (!over || typed_on !== to || job.missed >= 2 || says.some(({ key }) => key === `over ${mark}`)) return says;
    return [...says, { key: `over ${mark}`, tell: () => ({ tell: 'over', to, mark, number, over, minutes: limits.minutes ?? 0, quiet_minutes: limits.quiet_minutes ?? 0 }) }];
  });
  function runsOnly(job: Job): readonly Saying[] {
    const only: Line = { ...line, jobs: [job, ...those.filter(({ share }) => share?.of === job.asks.mark)] };
    return calmly(() => sayings(viewOf(only, now, settings), to, () => [], isPlaceless(job) ? [] : [job]).filter(({ tell }) => { const one = tell(); return 'mark' in one ? marks.has(one.mark) || those.some(({ asks }) => asks.mark === one.mark) : 'run' in one && runs.has(one.run); }), []);
  }
}
/** To its computer such a run is one that nobody knows, and it is not to be ended for that. */
const notTheirs = (runs: ReadonlySet<Mark>) => (tell: Tell) => tell.tell !== 'end' || !runs.has(tell.run);
function asideNews(before: Line, after: Line, marks: Marks, now: Moment, settings: Settings): readonly Tell[] {
  const { those } = lotOf(after, marks);
  const was = lotOf(before, marks).those;
  if (those.length === was.length && those.every((job, at) => job === was[at])) return [];
  const names = new Set(those.flatMap(({ asks, run }) => run ? [asks.typed_on, run.on] : [asks.typed_on]));
  const isNew = new Set(those.filter(({ aside, asks }) => aside && !jobOf(before, asks.mark)?.aside).map(({ asks }) => asks.mark));
  return [
    ...[...names].flatMap((to) => {
      const said = new Set(asideSayings(before, marks, to, now, settings).map(({ key }) => key));
      return asideSayings(after, marks, to, now, settings).filter(({ key }) => !said.has(key) || [...isNew].some((mark) => key === `aside ${mark}`)).map(({ tell }) => tell());
    }),
    ...those.filter((job) => !job.share && isDone(job) && !was.some((one) => one.asks.mark === job.asks.mark && isDone(one))).map((job): Tell => ({ tell: 'ended', to: null, job, ...job.split && { shares: those.filter(({ share }) => share?.of === job.asks.mark) } })),
  ];
}

/** All that a computer has to know now, of those that are set aside too. */
export function standingWith(line: Line, marks: Marks, computer: Name, now: Moment, settings: Settings, looks = false): readonly Tell[] {
  if (marks.size === 0) return standing(line, computer, now, settings, looks);
  return [...standing(spared(line, marks), computer, now, settings, looks).filter(notTheirs(lotOf(line, marks).runs)), ...asideSayings(line, marks, computer, now, settings).map(({ tell }) => tell())];
}
/** What is told when no job is the cause: of those that wait nothing, and of all others what there is to start, to end and to hear. */
export const standingStill = (line: Line, computer: Name, now: Moment, settings: Settings): readonly Tell[] =>
  calmly(() => standing({ ...line, jobs: line.jobs.filter((job) => !isPlaceless(job)) }, computer, now, settings), []);

export type Blamed = { readonly mark: Mark; readonly number: Name; readonly at: Name | null };
export type Searched<T> = { readonly is: T; readonly blamed: readonly Blamed[] } | { readonly fault: unknown; /** With none of the jobs it goes well, so more of them are the cause than were found. */ readonly goesOn: boolean; readonly blamed: readonly Blamed[] };
/** One that runs loses nothing when it is set aside, so it is taken before one that waits. */
const rank = ({ over, run }: Job) => over ? 0 : run ? 2 : 1;
/** Does something with the line, and finds the jobs without which it goes well when it throws. `does` gets those that are left out. `isForAll`: when it goes well for none that waits, no job is the cause. */
export function searched<T>({ jobs }: Line, marks: Marks, does: (marks: Marks) => T, isForAll = true): Searched<T> {
  let came = attempt(() => does(marks));
  const blamed: Blamed[] = [];
  while ('fault' in came) {
    const left = new Set([...marks, ...blamed.map(({ mark }) => mark)]);
    // Of those that only together bring the fault the last one in this row is taken.
    const row = jobs.filter(({ share, asks }) => !share && !left.has(asks.mark)).toSorted((a, b) => rank(a) - rank(b) || a.since - b.since);
    const first = (most: number) => attempt(() => does(new Set([...left, ...row.slice(most).map(({ asks }) => asks.mark)])));
    const none = first(0);
    if ('fault' in none) return { ...none, goesOn: false, blamed };
    if (blamed.length === MOST_FOUND) return { ...came, goesOn: true, blamed };
    let [well, bad, at] = [0, row.length, came.fault];
    while (bad - well > 1) {
      const most = (well + bad) >> 1;
      const next = first(most);
      if ('fault' in next) [bad, at] = [most, next.fault]; else well = most;
    }
    const its = row[bad - 1];
    if (!its) return { ...came, goesOn: false, blamed };
    blamed.push({ mark: its.asks.mark, number: its.number, at: placeOf(at) });
    left.add(its.asks.mark);
    const waits = row.filter((job) => isPlaceless(job) && !left.has(job.asks.mark));
    if (isForAll && isPlaceless(its) && jobs.filter((job) => !job.share && isPlaceless(job) && left.has(job.asks.mark)).length >= MANY
      && !waits.toReversed().some((one) => 'is' in attempt(() => does(new Set([...left, ...waits.flatMap((job) => job === one ? [] : [job.asks.mark])]))))) return { fault: at, goesOn: false, blamed: [] };
    came = attempt(() => does(left));
  }
  return { ...came, blamed };
}

/** What has to be another one before such a job is tried again. Rented computers come and go all day. */
const triedWith = ({ computers }: Line, release: Name | null): readonly Name[] => [release ?? 'no version', ...computers.filter(({ name }) => !isRentedName(name))
  .flatMap(({ name, facts: { system, arm, gpu, processors, cores, memory_mb, docker, programs } }) => [`${name} ${system} ${arm} ${gpu} ${processors} ${cores} ${memory_mb} ${docker}`, ...programs.map((one) => `${name} has ${one.name} ${one.version}`)]).map((one) => one.slice(0, 200)).toSorted()].filter(isName);
/** With the jobs that somebody who only looked has found, and without the mark of those that are to be tried again. */
function marked(line: Line, blamed: readonly Blamed[], now: Moment, release: Name | null): Line {
  if (blamed.length === 0 && asideOf(line).size === 0) return line;
  const tried = triedWith(line, release);
  const isOld = ({ tried: its }: Aside) => its.length !== tried.length || its.some((one, at) => one !== tried[at]);
  const jobs = line.jobs.map((job) => {
    const its = blamed.find(({ mark }) => mark === job.asks.mark);
    if (its) return { ...job, aside: { since: now.now, at: its.at, tried }, ...job.asks.now && isPlaceless(job) && { over: { how: 'not-now' }, over_at: now.now } } satisfies Job;
    if (!job.aside || !isOld(job.aside)) return job;
    const { aside: _, ...again } = job;
    return again;
  });
  return jobs.every((job, at) => job === line.jobs[at]) ? line : { ...line, jobs };
}

/** What was said, with as little as can be looked at. Nothing when it is no word of a job, of a run or of a computer. */
function plainly(line: Line, happened: Happened, now: Moment): Line | null {
  const end = (job: Job, run: Run, its: Run['end']): Line => {
    const over = its === null ? null : isResult(its) ? { how: its.how, exit: its.exit, ...its.last_resort && { last_resort: its.last_resort }, on: run.on, run: run.run, from_memory: false, missing: null, had_company: null, still_seconds: null } : undefined;
    const ends = { ...run, heard: true, end: its, ended: now.awake, ended_at: now.now };
    if (!over) return withJob(line, job.over ? { ...job, run: ends } : { ...job, run: null, before: [...job.before, ends] });
    if (job.over) return withJob(line, { ...job, run: ends });
    return { ...line, jobs: line.jobs.map((one) => one === job ? { ...job, run: ends, over: { ...over, of: null }, over_at: now.now } : one.with === job.asks.mark && !one.over ? { ...one, over: { ...over, of: job.number }, over_at: now.now } : one) };
  };
  const on = (from: Line, computer: Name, run: Mark) => from.jobs.find((job) => job.run?.run === run && job.run.on === computer);
  const there = (from: Line, computer: Name, run: Mark, begun: boolean): Line => {
    const job = on(from, computer, run);
    return !job?.run || (job.run.heard && (!begun || job.run.begun !== null)) ? from : withJob(from, { ...job, run: { ...job.run, heard: true, ...begun && job.run.begun === null && { begun: now.awake, begun_at: now.now } } });
  };
  switch (happened.what) {
    case 'time': return line;
    case 'handed-in': {
      if (jobOf(line, happened.asks.mark)) return line;
      const { job, next } = newIn(line, happened.asks, happened.code_here, now);
      return { ...next, jobs: [...next.jobs, job] };
    }
    case 'cancel': {
      const job = jobOf(line, happened.mark);
      if (!job || job.over || (happened.by !== null && happened.by !== job.asks.typed_on)) return null;
      const ends = (run: Run | null) => run && !run.end ? { ...run, ends: 'withdrawn' as const } : run;
      return { ...line, jobs: line.jobs.map((one) => one === job || (one.share?.of === happened.mark && !one.over) ? { ...one, run: ends(one.run), over: { how: 'withdrawn' }, over_at: now.now } : one.with === happened.mark ? { ...one, with: null } : one) };
    }
    case 'heard': case 'begun': return there(line, happened.computer, happened.run, happened.what === 'begun');
    case 'over': { const job = on(line, happened.computer, happened.run); return job?.run && !job.run.end ? end(job, { ...job.run, used: happened.used }, happened.end) : line; }
    case 'gone': {
      const job = on(line, happened.computer, happened.run);
      if (!job?.run) return line;
      return job.run.end ? withJob(line, { ...job, run: { ...job.run, gone: true } }) : end(job, { ...job.run, gone: true }, { how: job.run.heard ? 'lost' : 'not-taken' });
    }
    case 'said': {
      const old = line.computers.find(({ name }) => name === happened.computer);
      if (!old) return null;
      const heard: Computer = { ...old, facts: { ...happened.facts, group: old.facts.group }, heard: now.awake, heard_at: now.now, there: happened.there, knows: happened.knows };
      return happened.there.reduce<Line>((next, { run, begun }) => there(next, old.name, run, begun), { ...line, count: Math.max(line.count, happened.highest), computers: line.computers.map((one) => one === old ? heard : one) });
    }
    default: return null;
  }
}

export type Reckoned = Omit<Step, 'refused'> & { readonly refused: Step['refused'] | 'not-reckoned'; readonly faults: readonly Fault[] };
/** One move of the line (`step`), whatever becomes of it. `blamed`: what somebody who only looked at it has found since the last one. */
export function reckoned(before: Line, happened: Happened, now: Moment, settings: Settings, release: Name | null, blamed: readonly Blamed[] = []): Reckoned {
  const from = marked(before, blamed, now, release);
  const faults: Fault[] = [];
  const takes = () => moved(placed(from, settings), happened, now, settings);
  // A holder that cannot even begin has nothing to go on from.
  const said = happened.what === 'begins' ? { is: takes() } : attempt(takes);
  let taken: Line;
  if ('is' in said) {
    if (typeof said.is === 'string') return { state: before, tells: [], refused: said.is, faults };
    taken = said.is;
  } else {
    const plain = calmly(() => plainly(from, happened, now), null);
    faults.push({ at: placeOf(said.fault), number: 'mark' in happened ? jobOf(from, happened.mark)?.number ?? null : null, does: 'passed-over' });
    if (!plain) return { state: before, tells: [], refused: 'not-reckoned', faults };
    taken = plain;
  }
  const goes = (line: Line, marks: Marks): Step => {
    if (marks.size === 0) return follows(before, line, happened, now, settings);
    const done = follows(spared(before, marks), spared(line, marks), happened, now, settings);
    const state = rejoined(line, marks, done.state, now);
    const all = { ...state, changes: state.jobs === before.jobs ? before.changes : before.changes + 1 };
    return { ...done, state: all, tells: [...done.tells.filter(notTheirs(lotOf(all, marks).runs)), ...asideNews(before, all, marks, now, settings)] };
  };
  const all = searched(taken, asideOf(taken), (marks) => goes(taken, marks));
  if ('is' in all && all.blamed.length === 0) return { ...all.is, faults };
  faults.push(...all.blamed.map(({ at, number }): Fault => ({ at, number, does: 'set-aside' })));
  const line = marked(taken, all.blamed, now, release);
  const came = 'is' in all ? attempt(() => goes(line, asideOf(line))) : all;
  if ('is' in came) return { ...came.is, faults };
  const isNobodys = !('goesOn' in came) || !came.goesOn;
  if (isNobodys) faults.push({ at: placeOf(came.fault), number: null, does: 'nothing-begins' });
  const state: Line = { ...line, ...isNobodys && { jobs: line.jobs.map((job): Job => {
    if (!isPlaceless(job)) return job;
    const { aside: _, ...its } = job;
    return its.asks.now ? { ...its, over: { how: 'not-now' }, over_at: now.now } : its;
  }) }, awake: now.awake, changes: line.jobs === before.jobs ? before.changes : before.changes + 1 };
  return { state, tells: stillNews(before, state, now, settings), refused: null, faults };
}
/** What is new of all that do not wait. When not even that can be told, each computer asks for it again by itself, and only the record has to hear it now. */
function stillNews(before: Line, after: Line, now: Moment, settings: Settings): readonly Tell[] {
  const without = (line: Line): Line => ({ ...line, jobs: line.jobs.filter((job) => !isPlaceless(job)) });
  return calmly(() => news(without(before), without(after), { view: viewOf(without(after), now, settings), kept: [] }),
    after.jobs.flatMap((job): readonly Tell[] => !job.share && isDone(job) && !before.jobs.some((one) => one.asks.mark === job.asks.mark && isDone(one)) ? [{ tell: 'ended', to: null, job }] : []));
}
