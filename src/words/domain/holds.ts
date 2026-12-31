// What a job waits for, as one thing, and whether that is another one than before.
import { BARS, rankOf, soonest, TO_MEND } from '../../line/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Reason, State } from '../../talk/offers.ts';

type Waits = Extract<State, { what: 'waits' }>;
/** `key`: what it waits for and what can be done. `on`: the computer that was named. `passes`: it ends by itself, so nobody has to read of it in the first minute. */
export type On = { readonly key: string; readonly on: Name | null; readonly reason: Reason | null; readonly starts: number | null; readonly passes: boolean };

/** All of these wait for a turn at the cores, and which of them it is changes with every job that begins there. */
const TURN: readonly Reason['why'][] = ['cores', 'one-at-a-time', 'enough-of-others', 'enough-copies', 'kept-for-another', 'busy-beside'];
/** Nobody is asked to do anything about these, and a laptop that wakes for a moment all night is no news. */
const AWAY: readonly Reason['why'][] = ['out', 'silent', 'group-waits', 'just-back'];
/** A rented computer that comes as it should is no news. */
const GOES_WELL: readonly Waits['renting'][] = [null, 'soon', 'comes'];
/** An hour that was said counts as passed so long after it. */
export const PASSED_MS = 120_000;
export const isLate = ({ starts }: On, now: number) => starts !== null && now > starts + PASSED_MS;

/** Whether only a rented computer is left to wait for: none of the others would take it by itself. */
export const waitsForRented = ({ renting }: Waits, reason: Reason | null) => renting !== null && (reason === null || rankOf(reason) > 3);
/** Nothing while it waits for the run of another job, of which a line of its own has told. */
export function waitsOn(state: Waits, last: Name | null): On | null {
  const { reasons, renting, never_rented } = state;
  const reason = soonest(reasons, last) ?? null;
  if (!reason && renting === null) return null;
  const { why } = reason ?? { why: null };
  const group = waitsForRented(state, reason) || why === null ? 'rented' : TURN.includes(why) ? 'turn' : AWAY.includes(why) ? 'away' : TO_MEND.includes(why) || (BARS.never as readonly string[]).includes(why) ? `${why} ${reason?.on ?? ''}` : why;
  return {
    key: `${group}|${GOES_WELL.includes(renting) ? '' : renting}|${never_rented ?? ''}`, on: reason?.on ?? null, reason, starts: state.starts?.at ?? null,
    passes: reason !== null && rankOf(reason) <= 3 || (reason === null && GOES_WELL.includes(renting)),
  };
}
