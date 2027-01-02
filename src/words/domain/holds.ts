// What a job waits for, as one thing, and whether that is another one than before.
import { isRentedName, isTooBig, rankOf, soonest, TO_MEND } from '../../line/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Reason, State } from '../../talk/offers.ts';

type Waits = Extract<State, { what: 'waits' }>;
/** `key`: what it waits for and what can be done. `on`: the computer that was named. `passes`: it ends by itself, so nobody has to read of it in the first minute. */
export type On = { readonly key: string; /** The part of it that is about rented computers. */ readonly rented: string; readonly on: Name | null; readonly reason: Reason | null; readonly starts: number | null; readonly passes: boolean };

/** All of these wait for a turn at the cores, and which of them it is changes with every job that begins there. */
const TURN: readonly Reason['why'][] = ['cores', 'one-at-a-time', 'enough-of-others', 'enough-copies', 'kept-for-another', 'busy-beside'];
/** Nobody is asked to do anything about these, and a laptop that wakes for a moment all night is no news. */
const AWAY: readonly Reason['why'][] = ['out', 'silent', 'group-waits', 'just-back'];
const FULL_DISK: readonly Reason['why'][] = ['short-disk', 'only-own-jobs'];
/** An hour that was said counts as passed so long after it. */
export const PASSED_MS = 120_000;
export const isLate = ({ starts }: Pick<On, 'starts'>, now: number) => starts !== null && now > starts + PASSED_MS;

/** Only what somebody could change. That a project has said no, or that the job cannot work there, is no news. */
const NOT_RENTED = ['card-says-no', 'queue-card-says-no', 'older-version', 'settings-unknown', 'brings-packages', 'client-file', 'not-compared'] as const satisfies readonly NonNullable<Waits['never_rented']>[];
export type OfRented = 'full' | Exclude<Waits['renting'], null | 'most-at-once'> | (typeof NOT_RENTED)[number];
const isRented = ({ on }: Reason) => on !== null && isRentedName(on);
/** Whether one that is on would take the job, and is only busy or not ready. */
export const isRentedOn = (reasons: readonly Reason[]) => reasons.some((one) => isRented(one) && rankOf(one) <= 3);
/** Its own computers are what it waits for, unless none of them takes it by itself and a rented one that is on does. */
export const isForRented = (reason: Reason) => isRented(reason) && (TURN.includes(reason.why) || reason.why === 'short-memory');
/**
 * What the sentence says of rented computers. `soon` and `comes` only when no other computer would take the job by itself. Nothing when
 * something else comes first, or when nobody has heard yet what the others can do.
 */
export function ofRented({ reasons, renting, never_rented: never, comes_first }: Waits, reason: Reason | null): OfRented | null {
  const rank = reason === null ? null : rankOf(reason);
  if (rank === 0 || rank === 3 || (comes_first && (rank === null || rank < 3))) return null;
  if (rank === 5 && reasons.some(isForRented)) return 'full';
  if (renting === null) return NOT_RENTED.find((one) => one === never) ?? null;
  if (renting === 'soon' || renting === 'comes') return rank === null || rank > 3 ? renting : null;
  return renting === 'most-at-once' ? 'money-set-aside' : renting;
}
/** What comes first is what it waits for, unless its own computer needs somebody meanwhile. */
export const isBehind = ({ comes_first }: Waits, reason: Reason | null) => comes_first !== undefined && (reason === null || rankOf(reason) <= 3);

/** The one that is said. Of several that never end, the one that whoever waits can change. */
export function reasonOf({ reasons }: Waits, last: Name | null = null): Reason | null {
  const own = soonest(reasons.filter((one) => !isRented(one)), last);
  // What somebody has to mend is said, though a rented computer is only full.
  const reason = own && (rankOf(own) <= 2 || TO_MEND.includes(own.why)) ? own : soonest(reasons, last) ?? null;
  return reason && rankOf(reason) >= 7 ? reasons.find(isTooBig) ?? reason : reason;
}
function groupOf(state: Waits, reason: Reason | null): string {
  if (state.paused) return `paused ${state.paused.until}`;
  if (isBehind(state, reason)) return `first ${state.comes_first?.what} ${state.comes_first?.number}`;
  if (reason === null) return state.renting === null ? 'turn' : 'rented';
  const { why, on } = reason;
  if (isForRented(reason)) return 'rented';
  if (reason.why === 'busy-beside' && reason.late) return `t3 ${on}`;
  if (TURN.includes(why)) return 'turn';
  if (AWAY.includes(why)) return 'away';
  if (reason.why === 'kept-off') return `kept-off ${on} ${reason.until}`;
  if (reason.why === 'no-jobs' && reason.tuned) return `no-cores ${on} ${reason.tuned.until}`;
  if (FULL_DISK.includes(why)) return `disk ${on}`;
  const rank = rankOf(reason);
  return rank === 3 ? `unheard ${on}` : rank >= 5 ? `${why} ${on}` : why;
}
/** Nothing while it waits for the run of another job, of which a line of its own has told. */
export function waitsOn(state: Waits, last: Name | null, now: number): On | null {
  const { renting, starts, comes_first, paused } = state;
  if (comes_first?.what === 'same') return null;
  if (state.aside) return { key: 'aside', rented: '', on: null, reason: null, starts: null, passes: false };
  if (paused) return { key: groupOf(state, null), rented: '', on: null, reason: null, starts: null, passes: false };
  const reason = reasonOf(state, last);
  const rented = ofRented(state, reason);
  const isWell = rented === null || rented === 'soon' || rented === 'comes' || rented === 'full';
  const news = isWell ? '' : rented;
  return {
    // A rented computer that comes as it should is no news.
    key: `${groupOf(state, reason)}|${news}`, rented: news, on: reason?.on ?? null, reason, starts: starts && !isBehind(state, reason) && starts.at >= now ? starts.at : null,
    passes: isBehind(state, reason) || (reason === null ? renting === null || isWell : rankOf(reason) <= 3),
  };
}
