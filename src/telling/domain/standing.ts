// What stands still and why, in one code for each job that waits, and how all of it is: well, slow, paused or broken.
import { rankOf, soonest } from '../../line/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import { ENDS_OF, type EndsBy, type Is, type StandsStill } from './codes.ts';
import type { Money, NotThere, Stands, Unusual, Waits } from './stands.ts';
import { slowAfter, waitedFor, waitedIn, type Lately } from './today.ts';

/** `needs`, `free` and `most` are those of the job that waits longest. `most`: cores that jobs may have there. */
export type Why = { readonly why: StandsStill | null; readonly endsBy: EndsBy | null; readonly on: Name | null; readonly needs: number | null; readonly free: number | null; readonly most: number | null };
export type Standing = Why & { readonly project: Name | null; readonly count: number; readonly since: number };
export type State = { readonly is: Is; readonly why: StandsStill | Unusual['what'] | null; readonly since: number | null; readonly likelyDoneAt: number | null; readonly endsBy: EndsBy | null; readonly waitingSince: number | null; /** All work is paused until then, whatever else holds. */ readonly paused: { readonly until: number | null } | null };
/** A job with its reason, as one reader may hear it. */
export type Told = { readonly job: Waits; readonly why: Why };
/** What decides beside the job itself, as whoever reads it may see it. */
type Beside = Pick<Stands, 'pause' | 'pauses'> & { readonly groups: readonly Pick<Stands['groups'][number], 'computers' | 'held' | 'whole'>[]; readonly rented: Pick<Money, 'on' | 'whyNotMore' | 'more'> | null };

/** Somebody has to do something before that computer takes the job. All others pass when a job ends or a computer is back. */
const BY_PERSON: readonly NotThere['why'][] = ['system', 'lacks', 'chip', 'memory', 'gpu', 'may-not-go', 'no-jobs', 'lost-twice', 'not-prepared', 'takes-no-others', 'no-tools', 'docker', 'old-version', 'on-battery', 'short-disk', 'only-own-jobs'];
const NOWHERE = { on: null, needs: null, free: null, most: null } as const;
/** Then no rented computer comes before a person has done something. */
const NONE_COMES: readonly (Money['more']['whyNot'])[] = ['stopped', 'over-the-limit', 'off', 'money-of-the-day', 'money-of-the-month'];
const groupOf = ({ groups }: Beside, name: Name) => groups.find(({ computers }) => computers.some((one) => one.name === name));
function endsBy(beside: Beside, { why, on, until: ends }: NotThere): EndsBy {
  if (ends != null) return 'by-itself';
  if (why !== 'out') return BY_PERSON.includes(why) ? 'person' : 'by-itself';
  const held = groupOf(beside, on)?.held.filter((one) => one.on === null || one.on.includes(on)) ?? [];
  return held.some(({ by, until }) => by === 'person' && until === null) ? 'person' : 'by-itself';
}
/** Cores are not in use there now, and jobs that run have them. Nobody can say it where nobody measures the whole processor. */
function isReserved(beside: Beside, { on, cores }: NotThere): boolean {
  const whole = groupOf(beside, on)?.whole;
  return cores !== null && whole?.used != null && whole.processors - whole.used.cores >= cores.needs;
}
/** `names`: whether the reader may read the name of that computer, and with it its numbers. */
export function whyOf(job: Waits, beside: Beside, names: (on: Name) => boolean): Why {
  const its = reasonOf(job, beside);
  return its.on === null || names(its.on) ? its : { ...its, on: null, free: null, most: null };
}
function reasonOf(job: Waits, beside: Beside): Why {
  if (beside.pause) return { ...NOWHERE, why: 'paused', endsBy: 'person' };
  // A rented one would be the only way then. A Mac cannot be rented, so whoever needs one waits for a Mac.
  if (beside.rented?.on && job.onlyRented) {
    const { whyNotMore } = beside.rented;
    const never = job.neverRented ?? job.notRented;
    if (never !== null && never !== 'needs-a-mac') return { ...NOWHERE, why: never, endsBy: never === 'card-says-no' ? 'person' : 'project' };
    if (job.mayBeRented && (whyNotMore === 'money-of-the-day' || whyNotMore === 'money-of-the-month')) return { ...NOWHERE, why: 'money-used-up', endsBy: 'person' };
  }
  const best = soonest(job.reasons);
  const comes = beside.rented?.on && job.mayBeRented && !NONE_COMES.includes(beside.rented.more.whyNot);
  // It says nothing before it is up. Until then its cores are what the job waits for.
  if (comes && (!best || endsBy(beside, best) !== 'by-itself')) return { ...NOWHERE, why: 'cores', endsBy: 'by-itself' };
  if (!best) return { ...NOWHERE, why: null, endsBy: null };
  const could = job.reasons.filter((one) => rankOf(one) < 6);
  const [single] = could.length === 1 ? could : [];
  const cores = job.reasons.filter(({ why }) => why === 'cores');
  const needs = (single ?? cores[0])?.cores?.needs ?? null;
  const capped = cores.find(({ ceiling }) => ceiling);
  if (capped?.ceiling) return { why: 'ceiling', endsBy: 'by-itself', on: capped.on, needs: capped.cores?.needs ?? null, free: capped.ceiling.idle, most: capped.ceiling.most };
  const why = best.t3Late ? 't3-late' : best.why === 'cores' && cores.some((one) => isReserved(beside, one)) ? 'reserved' : best.why;
  return { why, endsBy: endsBy(beside, best), on: single?.on ?? (why === 'no-jobs' ? best.on : null), needs, free: single?.cores?.free ?? null, most: null };
}

/** Jobs of one project that stand still for the same reason at the same place, the largest group first. */
export function standingOf(jobs: readonly Told[]): readonly Standing[] {
  return [...Map.groupBy(jobs, ({ job, why }) => JSON.stringify([job.project, why.why, why.on])).values()].map((its) => {
    const oldest = its.reduce((so, one) => one.job.sinceAt < so.job.sinceAt ? one : so);
    return { project: oldest.job.project, count: its.length, since: oldest.job.sinceAt, ...oldest.why };
  }).toSorted((a, b) => b.count - a.count || a.since - b.since);
}

/** Jobs that wait for a system of which no computer is on, while others are free. `on`: all of these that one of them could have. */
export type OtherIsFree = { readonly needs: 'linux' | 'macos'; readonly has: 'linux' | 'macos'; readonly count: number; readonly on: readonly Name[] };
export type OtherSystems = OtherIsFree & { readonly since: number };
export const otherSystemsOf = (jobs: readonly Waits[]): readonly OtherSystems[] => (['linux', 'macos'] as const).flatMap((needs) => {
  const those = jobs.flatMap(({ system, sinceAt, otherSystem: its }) => system === needs && its ? [{ sinceAt, ...its }] : []);
  const [one] = those;
  return one ? [{ needs, has: one.has, count: those.length, since: Math.min(...those.map(({ sinceAt }) => sinceAt)), on: [...new Set(those.flatMap(({ free }) => free))] }] : [];
});

/** When all that waits is likely to be over. Nothing as soon as it cannot be foreseen for one of them. */
function doneAt(jobs: readonly Waits[], now: number): number | null {
  const each = jobs.map(({ startsAbout, usualSeconds }) => startsAbout === null || usualSeconds === null ? null : Math.max(startsAbout, now) + usualSeconds * 1_000);
  return each.length === 0 || each.includes(null) ? null : Math.max(...each.map((one) => one ?? 0));
}
/** `nothingBegins`: since when a fault of Engine Room itself keeps all jobs from a place. `jobs`: all of which the reader may know that they are there, with or without a name. */
export function stateOf(told: readonly Told[], beside: Beside, unusual: readonly Unusual[], lately: Lately | null, now: number, nothingBegins: number | null = null): State {
  const jobs = told.map(({ job }) => job);
  const paused = beside.pause && { until: beside.pause.until };
  const waitingSince = jobs.length ? Math.min(...jobs.map(({ sinceAt }) => sinceAt)) : null;
  if (nothingBegins !== null) return { is: 'broken', why: null, since: nothingBegins, likelyDoneAt: null, endsBy: 'person', waitingSince, paused };
  const [broken] = unusual.filter(({ what }) => ENDS_OF[what] === 'needs-a-person');
  if (broken) return { is: 'broken', why: broken.what, since: broken.since, likelyDoneAt: null, endsBy: 'person', waitingSince, paused };
  if (beside.pause) return { is: 'paused', why: 'paused', since: beside.pause.since, likelyDoneAt: null, endsBy: 'person', waitingSince, paused };
  const after = slowAfter(lately, beside.pauses);
  // One that only waits until somebody switches a computer on is not slow, and neither is one that waits for its code.
  const slow = told.filter(({ job: { reasons, sinceAt } }) => waitedIn({ from: sinceAt, to: now }, beside.pauses) >= after && reasons.some((one) => { const rank = rankOf(one); return rank === 1 || rank === 2; })).toSorted((a, b) => a.job.sinceAt - b.job.sinceAt)[0];
  if (!slow) return { is: 'well', why: null, since: null, likelyDoneAt: null, endsBy: null, waitingSince, paused };
  const { why, endsBy: by } = slow.why;
  return { is: 'slow', why, since: waitedFor(after, slow.job.sinceAt, beside.pauses), likelyDoneAt: doneAt(jobs, now), endsBy: by, waitingSince, paused };
}
