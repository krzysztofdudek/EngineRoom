// What becomes of a job and of its runs.
import type { CommandWord, Mark, Name } from '../../shared/domain/texts.ts';
import type { Computer } from './computer.ts';
import { withJob } from './give.ts';
import { KILLED, RESULTS, type Because, type Handed, type InVain, type Job, type Note, type NoResult, type Over, type Reason, type Refused, type Result, type Run, type Split, type Used } from './job.ts';
import type { Known, Line, Moment } from './line.ts';
import { hadTurn, sharesOf, wholeOver } from './shares.ts';
import { besides, EVERY, isOwn, mayRunOn, mayRunThere } from './view.ts';
import { asksOfRun, kindOf, programsOf, wayOf } from './ways.ts';

const DAY = 86_400_000;
export const isResult = (end: Run['end']): end is Result => end !== null && (RESULTS as readonly string[]).includes(end.how);
export const jobOf = (line: Line, mark: string) => line.jobs.find((one) => one.asks.mark === mark);
export const noted = (job: Job, ...notes: readonly Note[]): Job => ({ ...job, notes: [...job.notes, ...notes] });
export const isGreen = ({ asks }: Job, { how, exit }: { readonly how: string; readonly exit: number }) => how === 'ran' && (exit === 0 || exit === asks.gap);

/** Whether whoever asks can have the output of a run. One on the computer where its job was typed never leaves that, but that of shares stands together in the queue. */
const reaches = (job: Job, on: Name, asks: Handed) => job.split !== undefined || on !== job.asks.typed_on || asks.typed_on === on;
/** Those that wait with a job for a run that none of them could see stand in the line for themselves again, one of them for all. */
export function parted(line: Line, mark: Mark, on: Name): Line {
  const job = line.jobs.find((one) => one.asks.mark === mark);
  const [first, ...others] = job && on === job.asks.typed_on ? line.jobs.filter((one) => one.over === null && one.with === mark && !reaches(job, on, one.asks)) : [];
  if (!first) return line;
  return others.reduce((next, one) => withJob(next, { ...one, with: first.asks.mark }), withJob(line, { ...first, with: null }));
}

/** The end of a job. Those that wait for its run get the same, or one of them goes on in its place. */
export function ended(from: Line, job: Job, over: Over, now: Moment): Line {
  const line = 'on' in over && over.of === null && !job.split ? parted(from, job.asks.mark, over.on) : from;
  const others = line.jobs.filter((one) => one.over === null && one.with === job.asks.mark);
  // Shares go on for another job that waits with this one.
  const whole = job.split && !others.length ? withoutShares(line, job, now) : line;
  const next = withJob(whole, { ...job, over, over_at: now.now });
  if (over.how === 'withdrawn' || over.how === 'replaced' || over.how === 'not-now') return handedOn(next, job, others);
  const same: Over = 'exit' in over ? { ...over, of: job.number } : over;
  return { ...next, jobs: next.jobs.map((one) => others.some(({ asks }) => asks.mark === one.asks.mark) ? { ...one, over: same, over_at: now.now } : one) };
}
/** The first of those that waited for the same run takes it over, with its place. One of another computer first, so that the output goes on to where all can have it. */
function handedOn(line: Line, from: Job, all: readonly Job[]): Line {
  const heir = all.find(({ asks }) => asks.typed_on !== from.run?.on) ?? all[0];
  if (heir && from.split) return inherited(line, from, from.split, heir, all);
  if (!heir) return from.run && !from.run.end ? withJob(line, { ...jobOf(line, from.asks.mark) ?? from, run: { ...from.run, ends: 'withdrawn' } }) : line;
  let next = withJob(line, { ...jobOf(line, from.asks.mark) ?? from, run: null, before: [] });
  next = withJob(next, { ...heir, with: null, run: from.run, before: from.before, since: Math.min(heir.since, from.since), code_here: heir.code_here || (from.code_here && from.refused === null) });
  for (const other of all) if (other !== heir) next = withJob(next, { ...other, with: heir.asks.mark });
  return next;
}
/** The shares stay as they are, and belong to another job now. */
function inherited(line: Line, from: Job, split: Split, heir: Job, all: readonly Job[]): Line {
  const { split: _, ...left } = jobOf(line, from.asks.mark) ?? from;
  const { asks: { mark, typed_on }, number } = heir;
  return { ...line, jobs: line.jobs.map((one) => one.asks.mark === from.asks.mark ? left
    : one === heir || one.asks.mark === mark ? { ...one, with: null, split, since: Math.min(heir.since, from.since), code_here: true }
      : one.share?.of === from.asks.mark ? { ...one, number, asks: { ...one.asks, typed_on }, share: { ...one.share, of: mark } }
        : all.some(({ asks }) => asks.mark === one.asks.mark) ? { ...one, with: mark } : one) };
}
/** Ends the shares that are not over. */
export const withoutShares = (line: Line, { asks: { mark } }: Job, now: Moment): Line =>
  line.jobs.filter(({ share, over }) => share?.of === mark && !over).reduce((next, one) => ended(next, jobOf(next, one.asks.mark) ?? one, { how: 'withdrawn' }, now), line);
/** A share cannot be told of any more, so the whole begins anew, and nothing that was printed until now counts. */
export function unsplit(line: Line, job: Job, now: Moment): Line {
  const next = withoutShares(line, job, now);
  const { split: _, ...whole } = job;
  // What still runs of them is told to end. They belong to nobody now.
  const then = { ...next, jobs: next.jobs.map((one) => one.asks.mark === job.asks.mark ? whole : one.share?.of === job.asks.mark ? { ...one, share: { ...one.share, of: one.asks.mark } } : one) };
  // It runs where it was typed, and those of other computers could not see that.
  return job.refused === null ? then : parted(then, job.asks.mark, job.asks.typed_on);
}
/** Ends the jobs whose shares are all over. */
export function gathered(line: Line, now: Moment): Line {
  let next = line;
  for (const job of line.jobs) {
    if (!job.split || job.over) continue;
    // No computer can get the code for a share that still waits. The whole can run where it was typed.
    const isStuck = job.refused !== null && sharesOf(next, job).some((one) => !one.run && !one.over);
    const over = isStuck ? 'torn' : wholeOver(next, job);
    if (over === 'torn') next = unsplit(next, job, now);
    else if (over) next = ended(next, jobOf(next, job.asks.mark) ?? job, over, now);
  }
  return next;
}
export const failed = (line: Line, job: Job, because: Because, reasons: readonly Reason[], now: Moment) => ended(line, job, { how: 'did-not-run', because, reasons, stays: null }, now);
/** Its code goes nowhere, and the computer where it was typed can never run it. */
export const stayed = (line: Line, job: Job, refused: Refused, reasons: readonly Reason[], now: Moment) =>
  ended(line, job, { how: 'did-not-run', because: refused === 'looks-like-password' ? refused : 'stays-home', reasons, stays: refused }, now);
/**
 * Whoever keeps the code gives it to nobody. The job keeps its place, for the computer where it was typed alone. Those of other computers
 * that wait with it stand for themselves again, because they could not see such a run.
 */
export function refused(from: Line, { asks: { mark, typed_on } }: Job, why: Refused): Line {
  const its = jobOf(from, mark);
  const line = its?.run && its.run.on !== typed_on ? from : parted(from, mark, typed_on);
  const job = jobOf(line, mark);
  if (!job || job.over) return line;
  // A card that does not name that computer keeps the job from it too, and then nobody can run it.
  return withJob(line, { ...job, refused: why, ...mayRunOn(job.asks, typed_on) && { asks: { ...job.asks, may_go: { computers: [typed_on], rented: false } }, code_here: true } });
}
/** Whether anything ran on another computer with the same processor while this run did. */
function hadCompany(line: Line, { on, begun, given }: Run): boolean {
  const others = line.computers.filter((one) => one.name === on).flatMap((one) => besides(line, one)).filter(({ name }) => name !== on);
  const known = line.jobs.flatMap((job) => job.run ? [job.run, ...job.before] : job.before);
  return others.some(({ name, there }) => known.some((one) => one.on === name && one.begun !== null && (one.ended ?? Infinity) > (begun ?? given))
    || there.some(({ run, begun: hasBegun }) => hasBegun && !known.some((one) => one.run === run)));
}
/** Whether nothing was noted on that computer while the run was there: no lack of memory, no silence, and nobody held it still. */
function wasInOrder({ computers }: Line, { on, begun, given, used }: Run): boolean {
  const one = computers.find(({ name }) => name === on);
  const since = begun ?? given;
  const isBefore = (at: number | null) => at === null || at < since;
  return !!one && one.heard !== null && one.short_from === null && isBefore(one.short_since) && isBefore(one.back) && one.steady_since !== null && one.steady_since <= since && !used?.still_seconds;
}
const resulted = (line: Line, job: Job, run: Run, { how, exit, last_resort }: Result, now: Moment) => ended(line, job, { how, exit, ...last_resort && { last_resort }, on: run.on, run: run.run, of: null, from_memory: false, missing: null, had_company: job.asks.alone ? hadCompany(line, run) : null, still_seconds: run.used?.still_seconds ?? null, in_order: exit !== KILLED && wasInOrder(line, run), ...wayOf(line, job.asks, run.on) }, now);

export const has = ({ facts }: Computer, program: Name) => facts.programs.some(({ name, version }) => name === program && version !== null);
/** One that has said so already. Nobody has looked for the program anywhere else yet. */
export const whoHas = (line: Line, { asks }: Job, program: Name, on: Name): Name | null =>
  line.computers.find((one) => has(one, program) && mayRunThere(asks, one) && (asks.system === 'any' || asks.system === one.facts.system) && (!asks.on || one.facts.system === kindOf(line, on)))?.name ?? null;
/** Why no run of a job got as far as its command, when it was the same for all of them. A place that was not taken says nothing of the job, and neither does what lies at the queue. */
export function inVain({ before, asks: { runs } }: Job): InVain | null {
  const all = before.filter(({ end }) => end?.how !== 'not-taken' && !(end && 'at_queue' in end));
  const how = (['no-code', 'no-room'] as const).find((one) => one === all[0]?.end?.how);
  return how && runs === 'copy' && all.every(({ end }) => end?.how === how && !('behind' in end)) ? { how, times: all.length } : null;
}
/** A run has ended without a result. The job goes back into its place, unless a second try would do harm or bring nothing. */
export function putBack(from: Line, job: Job, end: NonNullable<Run['end']>, now: Moment): Line {
  let line = from;
  if (!job.run) return line;
  const run: Run = { ...job.run, end, ended: now.awake, ended_at: now.now, gone: job.run.gone || end.how === 'not-taken' };
  if (job.over || run.ends) return withJob(line, { ...job, run });
  let back: Job = { ...job, run: null, before: [...job.before, run] };
  const isLast = isOwn(job) && run.begun !== null;
  // Where a program was missing, nobody can say yet what comes of it.
  if (end.how !== 'lacks' && !isLast) back = noted(back, { note: 'back', on: run.on, run: run.run, end, there_is: null });
  // While its disk is full the code still lies in the queue.
  const isCodeGone = end.how === 'no-code' && !('at_queue' in end && end.at_queue === 'full');
  if (isCodeGone) back = { ...back, code_here: false, code_since: now.awake };
  // Whoever typed the whole brings its code.
  const whole = isCodeGone && job.share ? jobOf(line, job.share.of) : undefined;
  if (whole) line = withJob(line, { ...whole, code_here: false, code_since: now.awake });
  const kind = job.asks.on && kindOf(line, run.on);
  if (end.how === 'lacks' && !programsOf(job, kind ?? 'linux').some(({ name }) => name === end.program)) back = { ...back, also_needs: [...back.also_needs, { name: end.program, least: null, ...kind && { system: kind } }] };
  // What it waits for now is no turn of theirs any more.
  const next = job.refused === null || run.on === job.asks.typed_on ? withJob(line, back) : parted(withJob(line, back), job.asks.mark, job.asks.typed_on);
  if (end.how === 'not-believed') return failed(next, back, 'not-believed', [], now);
  if (isLast) return end.how === 'lacks' ? resulted(next, back, run, { how: 'ran', exit: end.exit }, now) : failed(next, back, 'in-own-folder', [], now);
  if (end.how === 'no-docker') return { ...next, computers: next.computers.map((one) => one.name === run.on ? { ...one, facts: { ...one.facts, docker: false } } : one) };
  return next;
}

/** `isLate`: it may have ended long before now, and nobody can say when. */
export function cameOver(from: Line, job: Job, end: Result | NoResult, used: Used | null, now: Moment, isLate = false): Line {
  let line = from;
  if (!job.run || job.run.end) return line;
  const { run: { on, run: its } } = job;
  const held_mb = line.computers.find(({ name }) => name === on)?.there.find(({ run }) => run === its)?.memory_mb ?? null;
  const run: Run = { ...job.run, used, heard: true, begun: isResult(end) ? job.run.begun ?? job.run.given : job.run.begun, begun_at: isResult(end) ? job.run.begun_at ?? job.run.given_at : job.run.begun_at };
  if (!isResult(end)) return putBack(end.how === 'withdrawn' ? line : cutOff(line, job.asks, { ...run, held_mb }), { ...job, run }, end, now);
  const whole: Job = { ...job, run: { ...run, end, ended: now.awake, ended_at: now.now } };
  line = hadTurn(line, job, now);
  if (job.over || run.ends) return withJob(cutOff(line, job.asks, { ...run, held_mb }), whole);
  const next = withJob(line, whole);
  // Only a run of which this line has learned already has such numbers before its end.
  return resulted(isLate || job.run.used ? next : learned(next, whole, { ...run, held_mb, seconds: run.begun === null ? null : (now.awake - run.begun) / 1000 }, end, now), whole, run, end, now);
}

/** The last three runs of a command say how long it takes and what it needs, and the last ten of an entry what an unknown command under it does. */
export function learned(line: Line, job: Job, run: Pick<Run, 'on' | 'cores' | 'wants' | 'told' | 'used'> & { readonly seconds: number | null; readonly held_mb: number | null }, end: Result, now: Moment): Line {
  const asks = asksOfRun(line, job.asks, run);
  // Nobody can say of which system it speaks.
  if (asks.on) return line;
  const { project, command, entry } = asks;
  const { seconds } = run;
  if (end.last_resort && project !== null && command !== null) return heldBy(line, asks, project, command, run, Math.min(end.last_resort.held_mb, (line.computers.find(({ name }) => name === run.on)?.facts.memory_mb ?? 0) / 3), now);
  if (project === null || command === null) return line;
  if (end.how !== 'ran') return cutOff(line, asks, run);
  if (seconds === null || run.told === 0) return line;
  // How long it takes and how many cores it uses shows only on all of its cores. What it held there counts all the same.
  if (run.cores < run.wants) {
    if (!isShown(job, end, seconds) || memoryOf(run) === null) return line;
    const isKnown = line.known.some((one) => isOf(one, asks));
    return withRow(isKnown ? line : { ...line, known: [...line.known, { project, command, ...kindIn(asks), at: now.now, ...NEVER_WHOLE }] }, asks, (old) => ({ ...old, by_cores: ranOn(old, run) }));
  }
  const next = remembered(line, job, asks, project, command, 3, { ...run, seconds }, end, now);
  return entry === null || entry === command ? next : remembered(next, job, asks, project, entry, 10, { ...run, seconds }, end, now);
}
type Held = Pick<Run, 'on' | 'cores' | 'used'> & { readonly held_mb: number | null };
const memoryOf = ({ used, held_mb }: Held) => used?.memory_mb ?? held_mb;
/** What its last ten runs held, with this one. */
function ranOn(old: Pick<Known, 'by_cores'> | undefined, run: Held): NonNullable<Known['by_cores']> {
  const [all, memory_mb] = [old?.by_cores ?? [], memoryOf(run)];
  return memory_mb === null ? all : [...all, { cores: run.cores, memory_mb, on: run.on }].slice(-10);
}
/** A command that no run has shown on all of its cores. */
const NEVER_WHOLE = { seconds: [], red_seconds: [], cores: [], given: [], memory_mb: [] } satisfies Partial<Known>;
/** The same words on another system, or for another processor, are another command. */
const kindIn = ({ needs: { arm }, way }: Handed): Pick<Known, 'arm' | 'system'> => ({ arm, ...way && { system: way } });
const isAlike = (one: Known, { needs: { arm }, way }: Handed) => one.arm === arm && one.system === way;
const isOf = (one: Known, asks: Handed) => one.project === asks.project && one.command === asks.command && isAlike(one, asks);
/** Of a command that nobody knows a part of a run says nothing. */
function withRow(line: Line, asks: Handed, change: (old: Known) => Known): Line {
  const old = line.known.find((one) => isOf(one, asks));
  return old ? { ...line, known: [...line.known.filter((one) => one !== old), change(old)] } : line;
}
/** A run that did not come to its end would have held no less, so it teaches only when it held more than all others. One that a person withdrew teaches nothing. */
const cutOff = (line: Line, all: Handed, run: Held, asks = asksOfRun(line, all, run)): Line => asks.on ? line : withRow(line, asks, (old) =>
  (memoryOf(run) ?? 0) > Math.max(...old.memory_mb, ...old.by_cores?.map(({ memory_mb }) => memory_mb) ?? [], 0) ? { ...old, by_cores: ranOn(old, run) } : old);
/** A job for the graphics card that fails at once has not loaded yet what it takes. */
const isShown = (job: Job, end: Result, seconds: number) => !job.asks.gpu || isGreen(job, end) || seconds >= SHOWN_SECONDS;
/**
 * Of a run that was ended as a last resort only the memory counts: how long it would have run nobody knows. It is never more than a third of
 * what its computer has and takes the place of what earlier runs held, or the next one could wait for good, however small somebody makes it.
 * The entry learns nothing.
 */
function heldBy(line: Line, asks: Handed, project: Name, command: CommandWord, { on, cores }: Pick<Run, 'on' | 'cores'>, held_mb: number, now: Moment): Line {
  const old = line.known.find((one) => one.project === project && one.command === command && isAlike(one, asks));
  const known: Known = { project, command, ...kindIn(asks), seconds: [], red_seconds: [], cores: [], given: [], ...old, at: now.now, memory_mb: [held_mb], by_cores: [{ cores, memory_mb: held_mb, on }] };
  return { ...line, known: [...line.known.filter((one) => one !== old), known] };
}
const SHOWN_SECONDS = 60;
function remembered(line: Line, job: Job, asks: Handed, project: Name, command: CommandWord, runs: number, run: Held & { readonly seconds: number }, end: Result, now: Moment): Line {
  const { seconds } = run;
  const old = line.known.find((one) => one.project === project && one.command === command && isAlike(one, asks));
  const last = (numbers: readonly number[] | undefined, one: number | null, most = runs) => one === null ? numbers ?? [] : [...numbers ?? [], one].slice(-most);
  const green = isGreen(job, end);
  const shows = isShown(job, end, seconds);
  const lasted = last(old?.lasted ?? old?.seconds, green ? seconds : null, 5);
  const known: Known = {
    project, command, ...kindIn(asks), at: now.now, ...lasted.length > 0 && { lasted },
    seconds: last(old?.seconds, green ? seconds : null), red_seconds: last(old?.red_seconds, green ? null : seconds),
    cores: last(old?.cores, run.used && seconds >= 1 ? run.used.core_seconds / seconds : null), given: last(old?.given, run.used && seconds >= 1 ? run.cores : null, 10), memory_mb: last(old?.memory_mb, shows ? memoryOf(run) : null),
    // The entry only suggests something for others, and for that the memory alone is enough.
    ...command === job.asks.command && { uses: last(old?.uses ?? old?.cores, run.used && seconds >= 1 ? run.used.core_seconds / seconds : null, 10), by_cores: shows ? ranOn(old, run) : old?.by_cores ?? [] },
  };
  return { ...line, known: [...line.known.filter((one) => one !== old), known] };
}

/** The same command on the same code, asked for in a way that the same run can answer. */
const isTwin = (a: Handed, b: Handed) => a.exactly !== null && a.exactly === b.exactly && a.system === b.system && a.needs.arm === b.needs.arm && a.gpu === b.gpu && a.runs === b.runs && !b.alone;
/** Nobody waits for the turn of one that has fewer computers to choose from. */
const isAsFree = (a: Handed, b: Handed) => (a.area === b.area || b.may_go === 'home' || !b.may_go.computers.includes(EVERY)) && [b.typed_on, ...b.may_go === 'home' ? [] : b.may_go.computers].every((name) => mayRunOn(a, name) || !mayRunOn(b, name));
const allows = (a: Handed, b: Handed) => a.short === b.short && (a.limits.minutes ?? 0) >= (b.limits.minutes ?? 0);

/** The same words, some of them, or the same command with more words behind it, as whoever names a single test does. */
function isPart(whole: string, part: string) {
  const [all, some] = [whole.split(' '), part.split(' ')];
  return some[0] === all[0] && (all.every((word, at) => word === some[at]) || some.every((word) => all.includes(word)));
}
/** Whether a command may run in the person's folder because they asked for it: it has failed as a job, or cannot be one. */
function mayRunHere(line: Line, asks: Handed, now: Moment) {
  if (asks.runs !== 'asked' || asks.no_job || line.listens !== null) return true;
  const { project, command } = asks;
  // Only the queue sees what the others typed, and nobody can ask it now. It cannot compare what it may not know by name.
  if (line.queue && (line.queue.silent || asks.seen_outside === 'all')) return true;
  if (project === null || command === null) return true;
  return line.jobs.some((one) => {
    const { asks: its, over } = one;
    if (its.runs !== 'copy' || its.project !== project || its.command === null || !over || now.now - (one.over_at ?? 0) >= DAY) return false;
    if (!('exit' in over ? !isGreen(one, over) : over.how === 'did-not-run')) return false;
    const isSameAgent = asks.agent !== null && its.agent !== null ? asks.agent === its.agent : asks.typed_on === its.typed_on;
    return its.command === command || (isSameAgent && isPart(its.command, command));
  });
}

/** The queue gives numbers and looks for the same work, unless it is silent. */
const isLed = ({ queue }: Line) => queue !== null && !queue.silent;
/** A job as it comes in, and the line with its number. */
export function newIn(line: Line, asks: Handed, code_here: boolean, now: Moment): { readonly job: Job; readonly next: Line } {
  const count = isLed(line) ? line.count : line.count + 1;
  const number = (line.of === null ? `${line.count + 1}` : `${line.of}-${line.count + 1}`) as Name;
  return { next: { ...line, count }, job: { number, asks, since: now.awake, code_here, code_since: now.awake, refused: null, first: null, with: null, run: null, missed: 0, before: [], also_needs: [], waited: [], notes: [], over: null, over_at: null, let_go: false } };
}
export function handedIn(line: Line, asks: Handed, code_here: boolean, now: Moment): Line {
  const old = jobOf(line, asks.mark);
  if (old) return code_here && !old.code_here ? withJob(line, { ...old, code_here }) : line;
  let { job, next } = newIn(line, asks, code_here, now);
  const { number } = job;
  const enter = (one: Job): Line => ({ ...next, jobs: [...next.jobs, one] });

  if (!mayRunHere(line, asks, now)) return ended(enter(job), job, { how: 'not-for-here' }, now);
  if (isLed(line)) return enter(job);
  if (!asks.again && !asks.alone) {
    const ran = line.jobs.filter((one) => isTwin(asks, one.asks) && one.over !== null && 'exit' in one.over && one.over.of === null && now.now - (one.over_at ?? 0) < DAY).reverse();
    const [last] = ran;
    if (last?.over && 'exit' in last.over && last.over.how === 'ran') {
      const { exit, on } = last.over;
      const kept = ran.find((one) => one.over && 'on' in one.over && one.over.exit === 0 && !one.let_go && reaches(one, one.over.on, asks));
      if (exit === 0 && kept?.over && 'on' in kept.over) return ended(enter(job), job, { how: 'ran', exit, on: kept.over.on, run: kept.over.run, of: kept.number, from_memory: true, missing: null, had_company: null, still_seconds: null, ...kept.over.system && { system: kept.over.system }, ...kept.over.shares && { shares: kept.over.shares } }, now);
      if (!isGreen(last, last.over)) job = noted(job, { note: 'red-before', number: last.number, title: last.asks.title, on, exit, at: last.over_at ?? now.now });
    }
    const twin = line.jobs.find((one) => one.over === null && one.with === null && isTwin(asks, one.asks) && allows(one.asks, asks) && !one.asks.again && (one.run === null ? one.split !== undefined || isAsFree(one.asks, asks) : reaches(one, one.run.on, asks)));
    if (twin) return enter(noted({ ...job, with: twin.asks.mark }, { note: 'joins', number: twin.number, title: twin.asks.title, typed_on: twin.asks.typed_on, runs: twin.run !== null || twin.split !== undefined }));
  }
  for (const older of line.jobs) {
    if (asks.same === null || older.over || older.asks.same !== asks.same || older.asks.typed_on !== asks.typed_on) continue;
    if (older.run || older.split || line.queue?.jobs.some(({ mark, on }) => mark === older.asks.mark && on !== null)) { job = noted(job, { note: 'older-runs', number: older.number }); continue; }
    const now_older = jobOf(next, older.asks.mark);
    if (!now_older || now_older.run) continue;
    job = { ...job, since: Math.min(job.since, older.since), first: older.first ?? job.first };
    next = ended(next, now_older, { how: 'replaced', by: number }, now);
  }
  return enter(job);
}
