import { fieldsOf, isCount } from '../domain/fields.ts';
import { readNotReady, type NotReady } from '../domain/progress.ts';

export const LARGEST = 1_024;

/** The copy is ready, or cannot be. */
export type Place = { readonly ready: true } | { readonly ready: false } & NotReady;
/** `processes` becomes LEASE_CORES. After `wait` the worker asks again in a second. */
export type Placed = { readonly do: 'begin'; readonly processes: number } | { readonly do: 'wait' | 'leave' };

export function readPlace(json: unknown): Place | undefined {
  const said = fieldsOf(json);
  if (said?.ready === true) return { ready: true };
  if (said?.ready !== false) return undefined;
  const why = readNotReady(said);
  return why && { ready: false, ...why };
}

/** A copy that cannot be made ready has nothing to begin and nothing to wait for. */
export function readPlaced(json: unknown, said: Place): Placed | undefined {
  const heard = fieldsOf(json);
  if (heard?.do === 'leave') return { do: 'leave' };
  if (!said.ready) return undefined;
  if (heard?.do === 'wait') return { do: 'wait' };
  return heard?.do === 'begin' && isCount(heard.processes) && heard.processes > 0 ? { do: 'begin', processes: heard.processes } : undefined;
}
