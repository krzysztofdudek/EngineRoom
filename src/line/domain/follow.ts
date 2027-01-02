// The line of a computer that is in a queue. While the queue answers, it decides, and this line only knows what it said. When it is
// silent this line decides for what was typed here, and afterwards tells what it has begun.
import type { Mark, Name } from '../../shared/domain/texts.ts';
import { withJob } from './give.ts';
import type { Job, Note, Run } from './job.ts';
import { ended, jobOf, learned } from './life.ts';
import type { AtQueue, Had, Happened, HeldBeside, Line, Meanwhile, Moment, Queue, RunBeside, Tell } from './line.ts';
import { isOwn, isSilent, stillOn, strangersOn, besides, limitsOf, strangerWantsQuietOn, takenBy, takenByStranger, viewOf, wantsQuietOn } from './view.ts';
import type { Settings } from './tuning.ts';

/** A queue that has not answered yet. */
export const newQueue: Queue = { silent: false, beside: [], orders: [], jobs: [], changes: null, highest: 0 };
const UNKNOWN = { kept: false, on: null, agreed: false, said: [] };
export const atQueue = (line: Line, mark: Mark): AtQueue => line.queue?.jobs.find((one) => one.mark === mark) ?? { mark, ...UNKNOWN };
const hasResult = ({ over, run }: Job): boolean => over !== null && 'exit' in over && run !== null && !run.ends;
/** Whether the queue may still give out a job that is over here, because it has not heard so. */
export const isUnheard = (line: Line, { asks: { mark } }: Job): boolean => { const { kept, agreed } = atQueue(line, mark); return kept && !agreed; };
/** Whether another one decides who is next. */
export const isLed = ({ queue }: Line) => queue !== null && !queue.silent;

/**
 * The line of a computer that is called `name` now. Everything in it was typed on that computer, so whatever name stands there is an
 * older one of its own. The numbers stay, because somebody has read them.
 */
function called(line: Line, name: Name): Line {
  const own = new Set([...line.jobs.map(({ asks }) => asks.typed_on), ...line.computers.map((one) => one.name)]);
  if ([...own].every((one) => one === name)) return line;
  const now = (one: Name) => own.has(one) ? name : one;
  const at = <T extends { readonly on: Name | null }>(one: T): T => ({ ...one, on: one.on && now(one.on) });
  const noted = (note: Note): Note => note.note === 'joins' ? { ...note, typed_on: now(note.typed_on) } : 'on' in note ? at(note) : note;
  const over = (end: Job['over']) => !end ? end : 'on' in end ? at(end) : 'reasons' in end ? { ...end, reasons: end.reasons.map(at) } : end;
  const goes = (to: Job['asks']['may_go']) => to === 'home' ? to : { ...to, computers: [...new Set(to.computers.map(now))] };
  const [computer] = [...line.computers].sort((a, b) => Number(b.name === name) - Number(a.name === name));
  return {
    ...line, computers: computer ? [{ ...computer, name }] : [],
    jobs: line.jobs.map((job) => ({
      ...job, asks: { ...job.asks, typed_on: name, may_go: goes(job.asks.may_go) }, run: job.run && at(job.run), before: job.before.map(at),
      waited: job.waited.map(at), notes: job.notes.map(noted), over: over(job.over), ...job.held && { held: job.held.map(at) }, ...job.by_use && { by_use: at(job.by_use) },
    })),
  };
}
/**
 * The line of the computer `self`, which has joined a queue since, or left it, or is called something else. Its jobs stay, and what runs
 * goes on. What only the queue could decide begins anew, and in a queue the numbers of this line say whose they are, because the queue
 * gives the same ones to others. `self` is `null` for the queue, whose line holds many computers.
 */
export function movedTo(line: Line, self: Name | null, queue: Line['queue']): Line {
  const of = queue && self;
  const its = self === null ? line : called(line, self);
  if (line.of === of && (line.queue === null) === (queue === null)) return its;
  const isPlain = (number: Name) => /^[0-9]+$/.test(number);
  // What was said by hand was said for the line as it stood.
  return { ...its, of, queue, pause: null, modes: [], pauses: [], first: null, avoids: [], jobs: of === null ? its.jobs : its.jobs.map((job) => isPlain(job.number) ? { ...job, number: `${of}-${job.number}` as Name } : job) };
}

/** From now on this line decides. Its jobs that the queue has never numbered get numbers of its own. */
export function falls(line: Line): Line {
  const { queue } = line;
  if (!queue || queue.silent) return line;
  let { count } = line;
  const jobs = line.jobs.map((job) => job.over || job.run || atQueue(line, job.asks.mark).kept ? job : { ...job, number: ownNumber(line, count += 1) });
  // A job may have come there though no answer did, so all that are open now can be given out by it later.
  const open = jobs.flatMap((job) => job.over ? [] : [{ ...atQueue(line, job.asks.mark), kept: true }]);
  const others = queue.jobs.filter(({ mark }) => !open.some((one) => one.mark === mark));
  return { ...line, count, jobs, queue: { ...queue, silent: true, orders: [], jobs: [...others, ...open] } };
}
export const ownNumber = ({ of }: Line, count: number) => (of === null ? `${count}` : `${of}-${count}`) as Name;

/** What this line has given while it decided, and its computer has not taken yet, is the queue's again. */
const notTaken = (line: Line, now: Moment): Line => line.jobs.some(({ run }) => run && !run.heard && !run.end) ? {
  ...line, jobs: line.jobs.map((job) => job.run && !job.run.heard && !job.run.end
    ? { ...job, run: null, before: [...job.before, { ...job.run, end: { how: 'not-taken' as const }, ended: now.awake, ended_at: now.now, gone: true }] } : job),
} : line;
export function told(line: Line, { tells, beside, changes, highest }: Extract<Happened, { what: 'told' }>, now: Moment): Line {
  if (!line.queue) return line;
  let next = notTaken(line, now);
  const jobs: AtQueue[] = [];
  const tellsOf = Map.groupBy(tells.filter((one) => one.tell !== 'start'), (one) => 'mark' in one ? one.mark : null);
  for (const one of line.jobs) {
    const { asks: { mark } } = one;
    const job = next === line ? one : jobOf(next, mark);
    if (!job) continue;
    const said = tellsOf.get(mark) ?? [];
    const place = said.find((one) => one.tell === 'given' || one.tell === 'begun');
    const over = said.find((one) => one.tell === 'over');
    const number = said.flatMap((one) => 'number' in one ? [one.number] : [])[0];
    const agreed = over !== undefined || (place !== undefined && place.run === job.run?.run);
    if (job.over) {
      // The queue tells of an end only until it is heard, so this is remembered. Of one without a result it hears nothing but that nobody waits for it any more.
      const kept = hasResult(job) || said.length > 0;
      if (job.run || kept) jobs.push({ mark, kept, on: null, agreed: agreed || atQueue(line, mark).agreed, said: [] });
      continue;
    }
    // What it began while the queue was silent keeps its number, because somebody has read it.
    if (number && !job.run && number !== job.number) next = withJob(next, { ...job, number });
    const its = next === line ? job : jobOf(next, mark);
    if (over && its && !its.over) { next = ended({ ...next, jobs: next.jobs.map((one) => one.with === mark ? { ...one, with: null } : one) }, its, over.over, now); continue; }
    jobs.push({ mark, kept: said.length > 0, on: place?.on ?? null, agreed, said });
  }
  // In whole minutes, never too early, so that it stays the same from one answer to the next.
  const until = ({ seconds, ...held }: (typeof beside)[number]): RunBeside => ({ ...held, until: Math.ceil((now.awake + seconds * 1000) / 60_000) * 60_000 });
  // What was withdrawn here while nobody could tell the queue does not begin, and nothing runs twice in a person's folder.
  const isOver = (tell: Tell) => {
    const job = tell.tell === 'start' ? jobOf(next, tell.mark) : undefined;
    return tell.tell === 'start' && job && (job.over || (isOwn(job) && job.run && job.run.begun !== null && job.run.run !== tell.run));
  };
  const isAsked = tells.some(({ tell }) => tell === 'what-ended');
  return { ...next, queue: { silent: false, jobs, highest: highest ?? 0,
    // It stays until the queue has the answer, whatever becomes of both meanwhile.
    changes: isAsked ? line.queue.changes : changes,
    beside: beside.map(until), orders: tells.filter((one) => (one.tell === 'start' || one.tell === 'end' || one.tell === 'look-for' || one.tell === 'what-ended') && !isOver(one)) } };
}

/** What a run used that the queue has given to a job of which it knows no name. */
export function measured(line: Line, { mark, run, exit, cores, told: processes, seconds, used, held_mb = null, last_resort }: Extract<Happened, { what: 'measured' }>, now: Moment): Line {
  const job = jobOf(line, mark);
  const own = job?.run?.run === run ? job.run : null;
  // What this line decides itself it learns with the end of the run.
  if (!job || (own && (own.used || !isLed(line)))) return line;
  const begun = atQueue(line, mark).said.find((one) => one.tell === 'begun' && one.run === run);
  const wants = (begun?.tell === 'begun' && begun.fewer?.usual_cores) || cores;
  const next = own ? withJob(line, { ...job, run: { ...own, used } }) : line;
  return learned(next, job, { on: job.asks.typed_on, cores, wants, told: processes, seconds, used, held_mb }, last_resort ? { how: 'full-disk', exit, last_resort } : { how: 'ran', exit }, now);
}

/** What a computer says to its queue of what that may have lost. `ended`: all runs that had a result here within a day. */
export const rememberedOf = ({ count, queue }: Line, ended: () => readonly Had[]): { readonly highest: number; readonly changes: number | null; readonly had: readonly Had[] | null } =>
  ({ highest: Math.max(count, queue?.highest ?? 0), changes: queue?.changes ?? null, had: queue?.orders.some(({ tell }) => tell === 'what-ended') ? ended() : null });
/** The jobs typed here that have no result yet, for `said`. */
export const openOf = (line: Line): readonly Mark[] => line.jobs.flatMap(({ asks, over }) => over === null && (line.of === null || asks.typed_on === line.of) ? [asks.mark] : []);
/** What this line has begun by itself and its computer has taken, and the queue does not know yet. It is told before anything else when the queue is back. */
export const meanwhileOf = (line: Line): readonly Meanwhile[] => line.queue === null ? [] : line.jobs.flatMap((job) =>
  job.run?.heard && !job.run.ends && (job.over === null || hasResult(job)) && !atQueue(line, job.asks.mark).agreed ? [{ number: job.number, asks: job.asks, run: job.run }] : []);

/** What the others with the same processor run, for the one of them that goes on by itself when the queue is silent. */
export function besideOf(state: Line, name: Name, now: Moment, settings: Settings): readonly (HeldBeside & { readonly seconds: number })[] {
  const view = viewOf(state, now, settings);
  const computer = view.line.computers.find((one) => one.name === name);
  if (!computer) return [];
  return besides(view.line, computer).filter((one) => one !== computer).flatMap((one) => {
    const left = (run: Run, job: Job) => Math.max(0, limitsOf(view.settings, job.asks, run).minutes * 60 - (run.begun === null ? 0 : view.now.awake - run.begun) / 1000);
    const strange = isSilent(view, one) ? [] : strangersOn(view, one).map((its) => ({ run: its.run, cores: takenByStranger(one, its), gpu: its.gpu, alone: its.alone && strangerWantsQuietOn(one, computer), seconds: its.most_seconds }));
    return [...stillOn(view, one).map(({ job, run }) => ({ run: run.run, cores: takenBy(one, { job, run }), gpu: job.asks.gpu, alone: job.asks.alone && wantsQuietOn(view.line, job.asks, one.name, computer), seconds: Math.ceil(left(run, job)) })), ...strange];
  });
}

/** Nothing without a pause, so that a key is as it was. */
export const pausedKey = (paused: { readonly since: number; readonly until: number | null } | null | undefined): string => paused ? ` paused ${paused.since} ${paused.until ?? ''}` : '';
/** Each thing that the queue said, by what makes it another one. */
export function keyOf(tell: Tell): string {
  switch (tell.tell) {
    case 'what-ended': return tell.tell;
    case 'look-for': return `look-for ${tell.programs.join(' ')}`;
    case 'hand-in': case 'code': return `${tell.tell} ${tell.mark}`;
    case 'start': case 'end': return `${tell.tell} ${tell.run}`;
    // A run goes on for another job when the first one was taken back.
    case 'given': case 'begun': return `${tell.tell} ${tell.mark} ${tell.run}`;
    case 'waits': return `waits ${tell.mark} ${tell.why} ${tell.place} ${tell.with ?? ''} ${tell.renting ?? ''} ${tell.never_rented ?? ''} ${tell.stays ?? ''} ${tell.reasons.map((one) => `${one.on} ${one.why}${one.why === 'no-jobs' && one.tuned?.until ? ` ${one.tuned.until}` : one.why === 'kept-off' ? ` ${one.until} ${one.because}` : ''}`).join(' ')}${pausedKey(tell.paused)}${tell.other_system ? ` other ${tell.other_system.free.join(' ')}` : ''}`;
    case 'note': return `note ${tell.mark} ${tell.nth}`;
    case 'over': return `over ${tell.mark}`;
    case 'ended': return `ended ${tell.job.asks.mark}`;
    case 'brake': return `brake ${tell.change.group} ${tell.change.at}`;
    case 'memory': return `memory ${tell.change.does} ${tell.change.does === 'free' ? '' : tell.change.group} ${tell.change.at}`;
    case 'last-resort': return `last-resort ${tell.change.group} ${tell.change.at}`;
    case 'said': return `said ${tell.change.what} ${tell.change.of ?? ''} ${tell.change.to} ${tell.change.at}`;
  }
}
