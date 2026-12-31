// What stands still and why, in one code for each job that waits, and how all of it is: well, slow, paused or broken.
import { rankOf, soonest } from '../../line/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import { ENDS_OF, type EndsBy, type Is, type StandsStill } from './codes.ts';
import type { Money, NotThere, Stands, Unusual, Waits } from './stands.ts';
import { slowAfter, type Lately } from './today.ts';

/** `needs`, `free` and `most` are those of the job that waits longest. `most`: cores that jobs may have there. */
export type Why = { readonly why: StandsStill | null; readonly endsBy: EndsBy | null; readonly on: Name | null; readonly needs: number | null; readonly free: number | null; readonly most: number | null };
export type Standing = Why & { readonly project: Name | null; readonly count: number; readonly since: number };
export type State = { readonly is: Is; readonly why: StandsStill | Unusual['what'] | null; readonly since: number | null; readonly likelyDoneAt: number | null; readonly endsBy: EndsBy | null; readonly waitingSince: number | null };
/** What decides beside the job itself, as whoever reads it may see it. */
type Beside = Pick<Stands, 'pause'> & { readonly groups: readonly Pick<Stands['groups'][number], 'computers' | 'held' | 'whole'>[]; readonly rented: Pick<Money, 'on' | 'whyNotMore'> | null };

/** Somebody has to do something before that computer takes the job. All others pass when a job ends or a computer is back. */
const BY_PERSON: readonly NotThere['why'][] = ['system', 'lacks', 'chip', 'memory', 'gpu', 'may-not-go', 'no-jobs', 'lost-twice', 'not-prepared', 'takes-no-others', 'no-tools', 'docker', 'old-version', 'on-battery', 'short-disk', 'only-own-jobs'];
const NOWHERE = { on: null, needs: null, free: null, most: null } as const;
const groupOf = ({ groups }: Beside, name: Name) => groups.find(({ computers }) => computers.some((one) => one.name === name));
function endsBy(beside: Beside, { why, on }: NotThere): EndsBy {
  if (why !== 'out') return BY_PERSON.includes(why) ? 'person' : 'by-itself';
  const held = groupOf(beside, on)?.held.filter((one) => one.on === null || one.on.includes(on)) ?? [];
  return held.some(({ by, until }) => by === 'person' && until === null) ? 'person' : 'by-itself';
}
/** Cores are not in use there now, and jobs that run have them. Nobody can say it where nobody measures the whole processor. */
function isReserved(beside: Beside, { on, cores }: NotThere): boolean {
  const whole = groupOf(beside, on)?.whole;
  return cores !== null && whole?.used != null && whole.processors - whole.used.cores >= cores.needs;
}
export function whyOf(job: Waits, beside: Beside): Why {
  if (beside.pause) return { ...NOWHERE, why: 'paused', endsBy: 'person' };
  // A rented one would be the only way then. A Mac cannot be rented, so whoever needs one waits for a Mac.
  if (beside.rented?.on && job.onlyRented) {
    const { whyNotMore } = beside.rented;
    const never = job.neverRented ?? job.notRented;
    if (never !== null && never !== 'needs-a-mac') return { ...NOWHERE, why: never, endsBy: never === 'card-says-no' ? 'person' : 'project' };
    if (job.mayBeRented && (whyNotMore === 'money-of-the-day' || whyNotMore === 'money-of-the-month')) return { ...NOWHERE, why: 'money-used-up', endsBy: 'person' };
  }
  const best = soonest(job.reasons);
  if (!best) return { ...NOWHERE, why: null, endsBy: null };
  const could = job.reasons.filter((one) => rankOf(one) < 6);
  const [single] = could.length === 1 ? could : [];
  const cores = job.reasons.filter(({ why }) => why === 'cores');
  const needs = (single ?? cores[0])?.cores?.needs ?? null;
  const capped = cores.find(({ ceiling }) => ceiling);
  if (capped?.ceiling) return { why: 'ceiling', endsBy: 'by-itself', on: capped.on, needs: capped.cores?.needs ?? null, free: capped.ceiling.idle, most: capped.ceiling.most };
  const why = best.why === 'cores' && cores.some((one) => isReserved(beside, one)) ? 'reserved' : best.why;
  return { why, endsBy: endsBy(beside, best), on: single?.on ?? null, needs, free: single?.cores?.free ?? null, most: null };
}

/** Jobs of one project that stand still for the same reason at the same place, the largest group first. */
export function standingOf(jobs: readonly Waits[], beside: Beside): readonly Standing[] {
  const all = jobs.map((job) => ({ job, why: whyOf(job, beside) }));
  return [...Map.groupBy(all, ({ job, why }) => JSON.stringify([job.project, why.why, why.on])).values()].map((its) => {
    const oldest = its.reduce((so, one) => one.job.sinceAt < so.job.sinceAt ? one : so);
    return { project: oldest.job.project, count: its.length, since: oldest.job.sinceAt, ...oldest.why };
  }).toSorted((a, b) => b.count - a.count || a.since - b.since);
}

/** When all that waits is likely to be over. Nothing as soon as it cannot be foreseen for one of them. */
function doneAt(jobs: readonly Waits[], now: number): number | null {
  const each = jobs.map(({ startsAbout, usualSeconds }) => startsAbout === null || usualSeconds === null ? null : Math.max(startsAbout, now) + usualSeconds * 1_000);
  return each.length === 0 || each.includes(null) ? null : Math.max(...each.map((one) => one ?? 0));
}
/** `jobs`: all of which the reader may know that they are there, with or without a name. */
export function stateOf(jobs: readonly Waits[], beside: Beside, unusual: readonly Unusual[], lately: Lately | null, now: number): State {
  const waitingSince = jobs.length ? Math.min(...jobs.map(({ sinceAt }) => sinceAt)) : null;
  const [broken] = unusual.filter(({ what }) => ENDS_OF[what] === 'needs-a-person');
  if (broken) return { is: 'broken', why: broken.what, since: broken.since, likelyDoneAt: null, endsBy: 'person', waitingSince };
  if (beside.pause) return { is: 'paused', why: 'paused', since: beside.pause.since, likelyDoneAt: null, endsBy: 'person', waitingSince };
  const after = slowAfter(lately);
  // One that only waits until somebody switches a computer on is not slow, and neither is one that waits for its code.
  const slow = jobs.filter(({ reasons, sinceAt }) => now - sinceAt >= after && reasons.some((one) => { const rank = rankOf(one); return rank === 1 || rank === 2; })).toSorted((a, b) => a.sinceAt - b.sinceAt)[0];
  if (!slow) return { is: 'well', why: null, since: null, likelyDoneAt: null, endsBy: null, waitingSince };
  const { why, endsBy: by } = whyOf(slow, beside);
  return { is: 'slow', why, since: slow.sinceAt + after, likelyDoneAt: doneAt(jobs, now), endsBy: by, waitingSince };
}
