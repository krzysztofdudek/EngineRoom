// A fault of this program harms the job that brings it, and no other one (architecture 5). Whatever the line decides is worked out here,
// so that a throw in it finds its job, and the rest goes on without that.
import { isName, type Mark, type Name } from '../../shared/domain/texts.ts';
import { heldIn, isWaiting, onceFor, waitingIn, without } from './among.ts';
import type { Computer } from './computer.ts';
import { withJob } from './give.ts';
import type { Aside, Job, Run } from './job.ts';
import { gathered, isResult, jobOf, newIn, putBack } from './life.ts';
import type { AtQueue, Fault, Happened, Line, Meanwhile, Moment, Step, Tell } from './line.ts';
import { placed } from './places.ts';
import { isRentedName } from './rents.ts';
import { atQueue, isLed, keyOf, ownNumber } from './follow.ts';
import { follows, isDone, lostOn, moved, news, passed, standing } from './step.ts';
import { sayings, type Saying } from './tell.ts';
import { DEFAULTS, on as onIt, type Settings } from './tuning.ts';
import { isOwn, limitsOf, mayRunOn, viewOf } from './view.ts';

type Marks = ReadonlySet<Mark>;
const NONE: Marks = new Set();
/** In one move so many are found at the most, or it would take too long for whoever waits. The next one goes on. */
const MOST_FOUND = 8;
/** From so many that wait on it is asked whether any one of the others could get a place. */
const MANY = 3;
const DAY_MS = 86_400_000;
/** So long until one that was set aside is tried again, the first time, the second time, and then always. */
const AGAIN_MS = [600_000, 1_200_000, 3_600_000] as const;
/** Of so many that were set aside before it is asked whether another one was the cause. */
const BACK = 8;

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

/** How long a run may last from the last word of its computer on, by what its own job says. */
function lasts({ settings, now }: { readonly settings: Settings; readonly now: Moment }, { heard, name }: Computer, job: Job, run: Run): number {
  const minutes = calmly(() => limitsOf(settings, job.asks, run).minutes, onIt(settings, name).minutes);
  return Math.max(0, minutes * 60 - (run.begun === null ? 0 : Math.max(0, (heard ?? now.awake) - run.begun) / 1_000));
}
/** The line without them. What they run stays taken, as the run of somebody whom nobody knows. */
export function spared(line: Line, marks: Marks, now: Moment, settings: Settings): Line {
  if (marks.size === 0) return line;
  const { those } = lotOf(line, marks);
  const held = heldIn(those);
  const withTheirs = (one: Computer): Computer => {
    const theirs = held.get(one.name) ?? [];
    if (!theirs.length) return one;
    const missing = theirs.filter(({ run }) => !one.there.some((its) => its.run === run.run));
    return { ...one, there: [
      ...one.there.map((its) => { const found = theirs.find(({ run }) => run.run === its.run); return found ? { ...its, most_seconds: lasts({ settings, now }, one, found.job, found.run) } : its; }),
      ...missing.map(({ job, run }) => ({ run: run.run, mark: job.asks.mark, begun: run.begun !== null, cores: run.cores, alone: job.asks.alone, gpu: job.asks.gpu, most_seconds: lasts({ settings, now }, one, job, run), core_seconds: null, memory_mb: null })),
    ] };
  };
  const computers = line.computers.map(withTheirs);
  const isTheirs = new Set(those);
  return { ...without(line, (job) => isTheirs.has(job)), computers: computers.every((one, at) => one === line.computers[at]) ? line.computers : computers };
}
/** Nobody waits longer for a run of theirs than for any other one, whether its computer says nothing any more or never took it. */
function withoutLost(line: Line, now: Moment, settings: Settings): readonly Job[] {
  // The queue judges no run of this line while it answers, and this line neither.
  if (isLed(line)) return line.jobs;
  const under = line.jobs.filter(({ run }) => run !== null && run.end === null);
  if (under.length === 0) return line.jobs;
  const view = viewOf({ ...line, jobs: [] }, now, settings);
  return under.reduce<Line>((next, { asks: { mark } }) => {
    const job = jobOf(next, mark);
    if (!job?.run || job.run.end) return next;
    const { run } = job;
    // In doubt it works in the person's folder, and then it is waited for.
    const lost = calmly(() => lostOn(view, run, calmly(() => isOwn(job), true)), 'waits');
    if (lost === null || lost === 'waits') return next;
    const end = { how: lost };
    return calmly(() => putBack(next, job, end, now), withJob(next, { ...job, ...job.over || run.ends ? { run: { ...run, end, ended: now.awake, ended_at: now.now } } : { run: null, before: [...job.before, { ...run, end, ended: now.awake, ended_at: now.now, gone: lost === 'not-taken' }] } }));
  }, line).jobs;
}
/** Puts them back at their places. */
function rejoined(from: Line, marks: Marks, done: Line, now: Moment, settings: Settings): Line {
  const { those, rest, runs } = lotOf(from, marks);
  // Whatever its shares have brought together is its end, also when nobody reckons with it.
  const its = withoutLost({ ...done, jobs: those }, now, settings);
  const kept = new Map(calmly(() => its.some(({ split }) => split) ? gathered({ ...from, jobs: its }, now).jobs : its, its)
    .filter(({ over, over_at, share }) => share || !over || now.now - (over_at ?? 0) < DAY_MS).map((job) => [job.asks.mark, job]));
  const had = new Set(from.jobs.map(({ asks }) => asks.mark));
  const next = new Map(done.jobs.map((job) => [job.asks.mark, job]));
  // The run for which it waited may have gone to nobody while it was left out. Then it waits for a place of its own.
  for (const [mark, job] of done.jobs === rest || isLed(from) ? [] : kept) {
    const main = job.with === null || job.over ? undefined : next.get(job.with);
    if (main && (main.over || main.with !== null)) kept.set(mark, { ...job, with: null });
  }
  const isSame = done.jobs === rest && kept.size === those.length && those.every((job) => kept.get(job.asks.mark) === job);
  const said = new Map(from.computers.map((one) => [one.name, one.there]));
  const own = (one: Computer): Computer => one.there.some(({ run }) => runs.has(run)) ? { ...one, there: said.get(one.name) ?? [] } : one;
  const { left_out: _, ...line } = done;
  return { ...line, computers: done.computers.map(own), jobs: isSame ? from.jobs : [...from.jobs.flatMap(({ asks: { mark } }) => kept.get(mark) ?? next.get(mark) ?? []), ...done.jobs.filter(({ asks }) => !had.has(asks.mark))] };
}

const isPlaceless = ({ over, run, split }: Job) => !over && !run && !split;
/** That it waits, from its own row alone. */
const waitsPlainly = (line: Line, { asks: { mark, typed_on, system, limits }, number, refused, with: of, waited }: Job, place: number): Extract<Tell, { tell: 'waits' }> => ({
  tell: 'waits', to: typed_on, mark, number, place, after: null, lone: line.of !== null || line.computers.length === 1, system, usual_seconds: null, minutes: limits.minutes ?? 0, why: waited.at(-1)?.why ?? 'listens',
  reasons: [], with: of === null ? null : jobOf(line, of)?.number ?? null, renting: null, never_rented: null, stays: refused,
});
/** What is told of them comes from their own rows alone. */
function asideSayings(line: Line, marks: Marks, to: Name, now: Moment, settings: Settings): readonly Saying[] {
  const { those, rest } = lotOf(line, marks);
  const its = those.filter(({ share }) => !share);
  const place = waitingIn(rest).length + 1;
  return its.flatMap((job): readonly Saying[] => {
    const { asks: { mark, typed_on, limits }, number } = job;
    if (isLed(line) && !job.over && !job.run) {
      // The queue decides about it, and its command hears what that says.
      const { kept, said } = atQueue(line, mark);
      return typed_on !== to || job.missed >= 2 ? [] : [...kept ? [] : [{ key: `hand-in ${mark}`, tell: () => ({ tell: 'hand-in', to, mark } as const) }], ...said.map((one) => ({ key: keyOf(one), tell: () => one }))];
    }
    if (isPlaceless(job)) {
      return typed_on !== to || job.missed >= 2 ? [] : [{ key: `aside ${mark}`, tell: () => ({ ...waitsPlainly({ ...line, jobs: those }, job, place), why: 'listens', aside: true }) }, ...runsOnly(job)];
    }
    const [says, { over }] = [runsOnly(job), job];
    if (!over || typed_on !== to || job.missed >= 2 || says.some(({ key }) => key === `over ${mark}`)) return says;
    return [...says, { key: `over ${mark}`, tell: () => ({ tell: 'over', to, mark, number, over, minutes: limits.minutes ?? 0, quiet_minutes: limits.quiet_minutes ?? 0 }) }];
  });
  function runsOnly(job: Job): readonly Saying[] {
    const only = without({ ...line, queue: line.queue && { ...line.queue, orders: [] } }, (one) => one !== job && one.share?.of !== job.asks.mark);
    return calmly(() => sayings(viewOf(only, now, settings), to, () => [], isPlaceless(job) ? [] : [job]).filter(({ tell }) => { const one = tell(); return 'mark' in one || one.tell === 'end'; }), []);
  }
}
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
  return [...standing(spared(line, marks, now, settings), computer, now, settings, looks), ...asideSayings(line, marks, computer, now, settings).map(({ tell }) => tell())];
}
/** What is told when no job is the cause: of those that wait that they do, or their computers would hand them in again at each look, and of all others what there is to start, to end and to hear. */
export function standingStill(line: Line, computer: Name, now: Moment, settings: Settings): readonly Tell[] {
  const waits = isLed(line) ? [] : waitingIn(line.jobs);
  return [
    ...calmly(() => standing(without(line, isPlaceless), computer, now, settings), []),
    ...isLed(line) ? [] : line.jobs.flatMap((job) => isPlaceless(job) && !job.share && job.asks.typed_on === computer && job.missed < 2 ? calmly(() => [waitsPlainly(line, job, Math.max(0, waits.indexOf(job)) + 1)], []) : []),
  ];
}

export type Blamed = { readonly mark: Mark; readonly number: Name; readonly at: Name | null };
/** `freed`: those that were set aside before, and only because another one is the cause. */
export type Found = { readonly blamed: readonly Blamed[]; readonly freed: readonly Mark[] };
export type Searched<T> = Found & ({ readonly is: T } | { readonly fault: unknown; /** With none of the jobs it goes well, so more of them are the cause than were found. */ readonly goesOn: boolean });
/** One that runs loses nothing when it is set aside, so it is taken before one that waits, and one that was set aside before one that never was. */
const rank = ({ over, run, asides }: Job) => run && !over ? 3 : asides ? 2 : over ? 0 : 1;
/** Does something with the line, and finds the jobs without which it goes well when it throws. `does` gets those that are left out. `isForAll`: when it goes well for none that waits, no job is the cause. */
export function searched<T>({ jobs }: Line, marks: Marks, does: (marks: Marks) => T, isForAll = true): Searched<T> {
  let came = attempt(() => does(marks));
  if ('is' in came) return { ...came, blamed: [], freed: [] };
  let blamed: Blamed[] = [];
  const freed = new Set<Mark>();
  const leaving = (left: Iterable<Mark>, ...some: readonly (readonly Job[])[]) => attempt(() => does(new Set([...left, ...some.flat().map(({ asks }) => asks.mark)])));
  /** Whoever is left out takes those with it that wait for its run. So each of them stands behind it, or it would pay for them. */
  const mainOf = (job: Job) => (job.with === null ? null : jobs.find(({ asks }) => asks.mark === job.with)) ?? job;
  const isHeld = (job: Job, left: Marks) => !job.share && isPlaceless(job) && left.has(job.asks.mark);
  /** One that brings the fault only beside another is mostly the younger of the two. When it is not the first one that would pay, that other one is asked for. */
  function other(its: Job, left: Marks, before: readonly Job[], after: readonly Job[]): { readonly cause: Job; readonly back: readonly Mark[] } | null {
    const held = jobs.filter((job) => isHeld(job, left));
    if (held.length < 2) return null;
    const rest = new Set([...left].filter((mark) => mark !== its.asks.mark));
    const isAlone = (most: number) => 'fault' in leaving(rest, after, before.slice(0, most));
    if (isAlone(before.length)) return null;
    let [bad, well] = [0, before.length];
    while (well - bad > 1) { const most = (well + bad) >> 1; if (isAlone(most)) bad = most; else well = most; }
    const cause = before[bad];
    if (!cause) return null;
    const theirs = held.slice(-BACK).map(({ asks }) => asks.mark);
    const goes = (back: readonly Mark[]) => 'is' in leaving([...left].filter((mark) => !back.includes(mark)), after, [cause]);
    const back = goes(theirs) ? theirs : theirs.reduce<readonly Mark[]>((all, mark) => goes([...all, mark]) ? [...all, mark] : all, []);
    return back.length >= 2 && back.includes(its.asks.mark) ? { cause, back } : null;
  }
  /** The jobs that are over without which it goes well with this one. Nobody waits for them, so they are set aside before one that does. */
  function ended(left: Marks, before: readonly Job[], after: readonly Job[]): readonly Job[] | null {
    const all = before.filter(({ over }) => over !== null);
    const goes = (some: readonly Job[]) => 'is' in leaving(left, after, some);
    if (all.length === 0 || !goes(all)) return null;
    const causes: Job[] = [];
    while (causes.length < MOST_FOUND) {
      let [bad, well] = [0, all.length];
      while (well - bad > 1) { const most = (well + bad) >> 1; if (goes([...causes, ...all.slice(0, most)])) well = most; else bad = most; }
      const cause = all[well - 1];
      if (!cause || causes.includes(cause)) return null;
      causes.push(cause);
      if (goes(causes)) return causes;
    }
    return null;
  }
  while ('fault' in came) {
    const left = new Set([...[...marks].filter((mark) => !freed.has(mark)), ...blamed.map(({ mark }) => mark)]);
    // Of those that only together bring the fault the last one in this row is taken.
    const row = jobs.filter(({ share, asks }) => !share && !left.has(asks.mark)).toSorted((a, b) => rank(mainOf(a)) - rank(mainOf(b)) || mainOf(a).since - mainOf(b).since || Number(a.with !== null) - Number(b.with !== null));
    const first = (most: number) => leaving(left, row.slice(most));
    const none = first(0);
    if ('fault' in none) return { ...none, goesOn: false, blamed, freed: [...freed] };
    if (blamed.length >= MOST_FOUND) return { ...came, goesOn: true, blamed, freed: [...freed] };
    let [well, bad, at] = [0, row.length, came.fault];
    while (bad - well > 1) {
      const most = (well + bad) >> 1;
      const next = first(most);
      if ('fault' in next) [bad, at] = [most, next.fault]; else well = most;
    }
    const its = row[bad - 1];
    if (!its) return { ...came, goesOn: false, blamed, freed: [...freed] };
    const over = isPlaceless(its) ? ended(left, row.slice(0, bad - 1), row.slice(bad)) : null;
    if (over) {
      for (const { asks: { mark }, number } of over) { blamed.push({ mark, number, at: placeOf(at) }); left.add(mark); }
      came = attempt(() => does(left));
      continue;
    }
    blamed.push({ mark: its.asks.mark, number: its.number, at: placeOf(at) });
    left.add(its.asks.mark);
    const pays = isPlaceless(its) ? other(its, left, row.slice(0, bad - 1), row.slice(bad)) : null;
    if (pays) {
      const { cause, back } = pays;
      blamed = [...blamed.filter(({ mark }) => !back.includes(mark)), { mark: cause.asks.mark, number: cause.number, at: placeOf(at) }];
      left.add(cause.asks.mark);
      for (const mark of back) { left.delete(mark); if (marks.has(mark)) freed.add(mark); }
    }
    const others = row.filter((job) => !left.has(job.asks.mark));
    const waits = others.filter((job) => isPlaceless(job) || (job.split && jobs.some((one) => one.share?.of === job.asks.mark && isWaiting(one))));
    if (isForAll && isPlaceless(its) && jobs.filter((job) => isHeld(job, left)).length >= MANY && !waits.toReversed().some((one) => 'is' in leaving(left, others.filter((job) => job !== one)))) return { fault: at, goesOn: false, blamed: [], freed: [] };
    came = attempt(() => does(left));
  }
  return { ...came, blamed, freed: [...freed] };
}

/** What has to be another one before such a job is tried again. Rented computers come and go all day. */
const triedWith = ({ computers }: Line, release: Name | null): readonly Name[] => [release ?? 'no version', ...computers.filter(({ name }) => !isRentedName(name))
  .flatMap(({ name, facts: { system, arm, gpu, processors, cores, memory_mb, docker, programs } }) => [`${name} ${system} ${arm} ${gpu} ${processors} ${cores} ${memory_mb} ${docker}`, ...programs.map((one) => `${name} has ${one.name} ${one.version}`)]).map((one) => one.slice(0, 200)).toSorted()].filter(isName);
/** With what was found, and without the mark of those that are to be tried again: all of them with another version or other computers, and else the one that has waited the longest. */
function marked(line: Line, { blamed, freed }: Found, now: Moment, release: Name | null, before: Line | null = null): Line {
  if (blamed.length === 0 && asideOf(line).size === 0) return line;
  const tried = triedWith(line, release);
  const isOld = ({ tried: its }: Aside) => its.length !== tried.length || its.some((one, at) => one !== tried[at]);
  const due = before ? null : line.jobs.filter(({ aside }) => aside && now.awake >= aside.again).reduce<Job | null>((first, job) => first?.aside && job.aside && first.aside.again <= job.aside.again ? first : job, null);
  const jobs = line.jobs.map((job) => {
    const its = blamed.find(({ mark }) => mark === job.asks.mark);
    if (its) {
      const asides = (job.asides ?? 0) + 1;
      const again = now.awake + (AGAIN_MS[Math.min(asides, AGAIN_MS.length) - 1] ?? 0);
      return { ...job, aside: { since: (before && jobOf(before, its.mark)?.aside?.since) ?? now.now, at: its.at, tried, again }, asides, ...job.asks.now && isPlaceless(job) && !isLed(line) && { over: { how: 'not-now' }, over_at: now.now } } satisfies Job;
    }
    if (!job.aside) return job;
    if (freed.includes(job.asks.mark) || isOld(job.aside)) return unmarked(job);
    if (job !== due) return job;
    const { aside: _, ...again } = job;
    return again;
  });
  return jobs.every((job, at) => job === line.jobs[at]) ? line : { ...line, jobs };
}
/** As if it had never been set aside. */
function unmarked({ aside: _, asides: __, ...job }: Job): Job { return job; }

type Misses = (fault: unknown, number: Name) => void;
/** A run that is over, and its job with it when it has brought a result. */
function endedPlainly(line: Line, job: Job, run: Run, its: Run['end'], now: Moment): Line {
  const over = its === null ? null : isResult(its) ? { how: its.how, exit: its.exit, ...its.last_resort && { last_resort: its.last_resort }, on: run.on, run: run.run, from_memory: false, missing: null, had_company: null, still_seconds: null } : undefined;
  const ends = { ...run, heard: true, end: its, ended: now.awake, ended_at: now.now };
  if (!over) return withJob(line, job.over ? { ...job, run: ends } : { ...job, run: null, before: [...job.before, ends] });
  if (job.over) return withJob(line, { ...job, run: ends });
  return { ...line, jobs: line.jobs.map((one) => one === job ? { ...job, run: ends, over: { ...over, of: null }, over_at: now.now } : one.with === job.asks.mark && !one.over ? { ...one, over: { ...over, of: job.number }, over_at: now.now } : one) };
}
/** What was said, with as little as can be looked at. Nothing when that is not enough, and then the word is refused. `misses` hears of each job with which the usual way throws. */
function plainly(line: Line, happened: Happened, now: Moment, settings: Settings, misses: Misses): Line | null {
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
    case 'over': { const job = on(line, happened.computer, happened.run); return job?.run && !job.run.end ? endedPlainly(line, job, { ...job.run, used: happened.used }, happened.end, now) : line; }
    case 'gone': {
      const job = on(line, happened.computer, happened.run);
      if (!job?.run) return line;
      return job.run.end ? withJob(line, { ...job, run: { ...job.run, gone: true } }) : endedPlainly(line, job, { ...job.run, gone: true }, { how: job.run.heard ? 'lost' : 'not-taken' }, now);
    }
    case 'said': {
      const { computer } = happened;
      const old = line.computers.find(({ name }) => name === computer);
      const hears = (marks: Marks) => moved({ ...line, jobs: parts(line.jobs, marks).rest }, happened, now, settings);
      const came = searched(line, NONE, hears, false);
      const heard = 'is' in came && typeof came.is !== 'string' ? came.is : null;
      if (!heard && !old) return null;
      const jobs = new Map(heard?.jobs.map((job) => [job.asks.mark, job]));
      const next: Line = heard ? { ...heard, jobs: line.jobs.map((job) => jobs.get(job.asks.mark) ?? job) }
        : { ...line, count: Math.max(line.count, happened.highest), computers: line.computers.map((one) => one === old ? { ...old, facts: { ...happened.facts, group: old.facts.group }, heard: now.awake, heard_at: now.now, there: happened.there, knows: happened.knows } : one) };
      const named = new Set(happened.there.map(({ run }) => run));
      // At its first word to a new holder it is asked for the end of what it does not name.
      const gone = old && old.heard !== null ? next.jobs.flatMap(({ asks: { mark }, run }) => !jobs.has(mark) && run?.on === computer && run.heard && !run.gone && !named.has(run.run) ? [run.run] : []) : [];
      return gone.reduce<Line>((all, run) => plainly(all, { what: 'gone', computer, run }, now, settings, misses) ?? all, happened.there.reduce<Line>((all, { run, begun }) => there(all, computer, run, begun), next));
    }
    case 'meanwhile': return happened.jobs.reduce((next, one) => {
      const came = attempt(() => moved(next, { ...happened, jobs: [one] }, now, settings));
      if ('is' in came && typeof came.is !== 'string') return came.is;
      if ('fault' in came) misses(came.fault, one.number);
      return calmly(() => ranMeanwhile(next, happened.computer, one, now), next);
    }, line);
    case 'silent': return fallen(line);
    case 'told': return toldPlainly(line, happened, now);
    case 'code-here': return { ...line, jobs: line.jobs.map((job) => job.asks.mark === happened.mark || job.share?.of === happened.mark ? { ...job, code_here: true } : job) };
    case 'code-refused': return { ...line, jobs: line.jobs.map((job) => {
      if ((job.asks.mark !== happened.mark && job.share?.of !== happened.mark) || job.over) return job;
      const { asks } = job;
      return { ...job, refused: happened.because, ...calmly(() => mayRunOn(asks, asks.typed_on), false) && { asks: { ...asks, may_go: { computers: [asks.typed_on], rented: false } }, code_here: true } };
    }) };
    case 'leaves': return happened.asked ? null : leftBy(line, happened, now, settings, misses);
    default: return null;
  }
}
/** What a computer has begun while the queue was silent. Nobody else may begin it once more, so its run is taken whatever else cannot be reckoned. */
function ranMeanwhile(line: Line, computer: Name, { number, asks, run }: Meanwhile, now: Moment): Line {
  if (asks.typed_on !== computer) return line;
  const old = jobOf(line, asks.mark);
  if (old?.over) return withJob(line, { ...old, missed: 0 });
  if (old?.run?.run === run.run || (!isResult(run.end) && old?.before.some((one) => one.run === run.run && one.heard && one.gone && one.end?.how !== 'silent' && one.end?.how !== 'not-taken'))) return line;
  const { split, ...job } = old ?? { ...newIn(line, asks, false, now).job, number };
  // The shares of a job that its computer has run as a whole count no more.
  const shares = split ? line.jobs.map((one) => one.share?.of === asks.mark && !one.over ? { ...one, run: one.run && { ...one.run, ends: 'not-counting' as const }, over: { how: 'withdrawn' as const }, over_at: now.now } : one) : line.jobs;
  const until = Math.min(run.ended_at ?? now.now, now.now);
  const age = (at: number | null) => at === null ? null : Math.max(0, now.awake - Math.max(0, until - at));
  const its: Run = { ...run, on: computer, heard: true, asked: now.awake, end: null, ended: null, ended_at: null, given: age(run.given_at) ?? now.awake, begun: age(run.begun_at) };
  const taken: Job = { ...job, with: null, before: [...job.before.filter((one) => one.run !== run.run), ...job.run ? [{ ...job.run, ends: 'not-counting' as const }] : []], run: its };
  const next: Line = { ...line, jobs: old ? shares.map((one) => one.asks.mark === asks.mark ? taken : one) : [...shares, taken] };
  return run.end === null || run.end.how === 'silent' || run.end.how === 'not-taken' ? next : endedPlainly(next, taken, its, run.end, now);
}
/** From now on this line decides, and each job has a number that no other one has. */
function fallen(line: Line): Line {
  const { queue } = line;
  if (!queue || queue.silent) return line;
  const had = new Map(queue.jobs.map((one) => [one.mark, one]));
  let { count } = line;
  const jobs = line.jobs.map((job) => job.over || job.run || had.get(job.asks.mark)?.kept ? job : { ...job, number: ownNumber(line, count += 1) });
  for (const { over, asks: { mark } } of jobs) if (!over) had.set(mark, { ...had.get(mark) ?? { mark, on: null, agreed: false, said: [] }, kept: true });
  return { ...line, count, jobs, queue: { ...queue, silent: true, orders: [], jobs: [...had.values()] } };
}
/** What the queue has said is taken for all jobs but those with which that throws. For these only its plain word counts: an end, a place, and that it has them. */
function toldPlainly(line: Line, happened: Extract<Happened, { what: 'told' }>, now: Moment): Line | null {
  const hears = (marks: Marks) => moved({ ...line, jobs: line.jobs.filter(({ asks }) => !marks.has(asks.mark)) }, happened, now, { ...DEFAULTS });
  const came = searched(line, NONE, hears, false);
  const next = 'is' in came ? came.is : calmly(() => hears(new Set(line.jobs.map(({ asks }) => asks.mark))), null);
  if (!next || typeof next === 'string' || !next.queue) return null;
  const heard = new Map(next.jobs.map((job) => [job.asks.mark, job]));
  const [jobs, entries, never]: [Job[], AtQueue[], Set<Mark>] = [[], [], new Set()];
  for (const old of line.jobs) {
    const { mark } = old.asks;
    const its = heard.get(mark);
    if (its) { jobs.push(its); continue; }
    const said = happened.tells.filter((tell) => tell.tell !== 'start' && 'mark' in tell && tell.mark === mark);
    const over = said.find((tell) => tell.tell === 'over'), place = said.find((tell) => tell.tell === 'given' || tell.tell === 'begun');
    const isTaken = old.run && !old.run.heard && !old.run.end;
    const job: Job = isTaken && old.run ? { ...old, run: null, before: [...old.before, { ...old.run, end: { how: 'not-taken' }, ended: now.awake, ended_at: now.now, gone: true }] } : old;
    jobs.push(over && !job.over ? { ...job, with: null, over: over.over, over_at: now.now } : job);
    const before = line.queue?.jobs.find((one) => one.mark === mark);
    entries.push({ mark, kept: said.length > 0 || (old.over !== null && before?.kept === true), on: old.over ? null : place?.on ?? null, agreed: over !== undefined || (place !== undefined && place.run === job.run?.run) || (old.over !== null && before?.agreed === true), said: old.over || over ? [] : said });
    // What is over here does not begin, and nothing begins twice in the folder of a person.
    if (job.over || over || (job.run?.begun != null && calmly(() => isOwn(job), true))) never.add(mark);
  }
  return { ...next, jobs, queue: { ...next.queue, jobs: [...next.queue.jobs, ...entries], orders: next.queue.orders.filter((tell) => tell.tell !== 'start' || !never.has(tell.mark)) } };
}
/** A computer that has left. What it ran is lost, each run by itself, so that one that cannot be reckoned keeps no other one there. */
function leftBy(line: Line, happened: Extract<Happened, { what: 'leaves' }>, now: Moment, settings: Settings, misses: Misses): Line {
  const { computer } = happened;
  let next = line;
  for (const { run, before, number } of line.jobs) for (const one of run ? [run, ...before] : before) if (one.on === computer && !one.gone) {
    const gone = { what: 'gone', computer, run: one.run } as const;
    const came = attempt(() => moved(next, gone, now, settings));
    if ('fault' in came) misses(came.fault, number);
    next = 'is' in came && typeof came.is !== 'string' ? came.is : plainly(next, gone, now, settings, misses) ?? next;
  }
  const all = calmly(() => moved(next, happened, now, settings), 'unknown-computer' as const);
  return typeof all !== 'string' ? all : {
    ...next, jobs: next.jobs.map((job) => job.asks.typed_on === computer && job.over ? { ...job, missed: Math.max(job.missed, 2) } : job), computers: next.computers.filter(({ name }) => name !== computer), expects: next.expects.filter((name) => name !== computer), avoids: next.avoids.filter(({ of }) => of !== computer),
  };
}

export type Reckoned = Omit<Step, 'refused'> & { readonly refused: Step['refused'] | 'not-reckoned'; readonly faults: readonly Fault[] };
/** One move of the line (`step`), whatever becomes of it. `found`: what somebody who only looked at it has found since the last one. */
export function reckoned(before: Line, happened: Happened, now: Moment, settings: Settings, release: Name | null, found: Found = { blamed: [], freed: [] }): Reckoned {
  // While the queue answers it decides about all jobs, so what this line met while it decided counts no more.
  const isHanded = before.queue !== null && (happened.what === 'told' || happened.what === 'begins');
  const from = isHanded ? { ...before, jobs: asideOf(before).size ? before.jobs.map((job) => job.aside ? unmarked(job) : job) : before.jobs } : marked(before, found, now, release);
  const faults: Fault[] = [];
  const takes = () => moved(placed(from, settings), happened, now, settings);
  // A holder that cannot even begin has nothing to go on from.
  const said = happened.what === 'begins' ? { is: takes() } : attempt(takes);
  let taken: Line;
  if ('is' in said) {
    if (typeof said.is === 'string') return { state: before, tells: [], refused: said.is, faults };
    taken = said.is;
  } else {
    const plain = calmly(() => plainly(from, happened, now, settings, (fault, number) => { faults.push({ at: placeOf(fault), number, does: 'passed-over' }); }), null);
    if (!faults.length) faults.push({ at: placeOf(said.fault), number: 'mark' in happened ? jobOf(from, happened.mark)?.number ?? null : null, does: 'passed-over' });
    if (!plain) return { state: before, tells: [], refused: 'not-reckoned', faults };
    taken = plain;
  }
  const goes = (line: Line, marks: Marks): Step => {
    if (marks.size === 0) return follows(before, line, happened, now, settings);
    const done = follows(spared(before, marks, now, settings), spared(line, marks, now, settings), happened, now, settings);
    const state = rejoined(line, marks, done.state, now, settings);
    const all = { ...state, changes: state.jobs === before.jobs ? before.changes : before.changes + 1 };
    return { ...done, state: all, tells: [...done.tells, ...asideNews(before, all, marks, now, settings)] };
  };
  const all = searched(taken, asideOf(taken), (marks) => goes(taken, marks));
  if ('is' in all && all.blamed.length === 0) return { ...all.is, faults };
  const sets = ({ blamed }: Found) => { faults.push(...blamed.map(({ at, number }): Fault => ({ at, number, does: 'set-aside' }))); };
  sets(all);
  let line = marked(taken, all, now, release, before);
  const came = 'is' in all ? attempt(() => goes(line, asideOf(line))) : all;
  if ('is' in came) return { ...came.is, faults };
  const isNobodys = !('goesOn' in came) || !came.goesOn;
  if (isNobodys) faults.push({ at: placeOf(came.fault), number: null, does: 'nothing-begins' });
  // Nobody gets a place, and for all that runs the time goes on.
  const still = (marks: Marks) => rejoined(line, marks, passed(spared(line, marks, now, settings), null, now, settings), now, settings);
  const rests = searched(line, new Set([...asideOf(line), ...line.jobs.flatMap((job) => isPlaceless(job) ? [job.asks.mark] : [])]), still, false);
  if ('is' in rests) { sets(rests); line = marked(rests.is, rests, now, release, before); }
  const state: Line = { ...line, ...isNobodys && { jobs: line.jobs.map((job): Job => {
    if (!isPlaceless(job)) return job;
    const its = job.aside ? unmarked(job) : job;
    return its.asks.now && !isLed(line) ? { ...its, over: { how: 'not-now' }, over_at: now.now } : its;
  }) }, awake: now.awake, changes: line.jobs === before.jobs ? before.changes : before.changes + 1 };
  return { state, tells: stillNews(before, state, now, settings), refused: null, faults };
}
/** What is new of all that do not wait. When not even that can be told, each computer asks for it again by itself, and only the record has to hear it now. */
function stillNews(before: Line, after: Line, now: Moment, settings: Settings): readonly Tell[] {
  const [was, is] = [without(before, isPlaceless), without(after, isPlaceless)];
  return calmly(() => news(was, is, { view: viewOf(is, now, settings), kept: [] }),
    after.jobs.flatMap((job): readonly Tell[] => !job.share && isDone(job) && !before.jobs.some((one) => one.asks.mark === job.asks.mark && isDone(one)) ? [{ tell: 'ended', to: null, job }] : []));
}
