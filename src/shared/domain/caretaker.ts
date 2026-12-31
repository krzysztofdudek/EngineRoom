// What Caretaker says on this computer, a program that watches it for its person. It need not be there, and nothing here waits for it.
import { untouchedOf } from './presence.ts';
import { isName, type Name } from './texts.ts';

/** An answer that is older says nothing any more. */
const OLD_MS = 60_000;
/** A T3 that needs so long for an answer is slow. Two of them in a row are no chance, and one that did not come at all needs no second. */
const SLOW_MS = 2_000;

/** How T3 answers on a computer. `on`: its name, or `null` for this one. `ms`: `null` when no answer came. */
export type T3 = { readonly on: Name | null; readonly at: number; readonly ms: number | null; readonly late: boolean };
export type Care = {
  /** So long nobody has been there, `null` when it cannot tell. `unasked`: it says nothing of a person here, as on every Linux. */
  readonly untouched_ms: number | null | 'unasked';
  readonly t3: readonly T3[];
};
const fieldsOf = (some: unknown): Readonly<Record<string, unknown>> | undefined => typeof some === 'object' && some !== null && !Array.isArray(some) ? some as Readonly<Record<string, unknown>> : undefined;
const momentOf = (some: unknown): number => typeof some === 'string' ? Date.parse(some) : NaN;
const flagOf = (some: unknown): boolean | null => typeof some === 'boolean' ? some : null;
const amountOf = (some: unknown): number | null => typeof some === 'number' && Number.isFinite(some) && some >= 0 ? some : null;

function t3In(some: unknown, before: readonly T3[], isNew: (at: number) => boolean): readonly T3[] {
  const its = fieldsOf(some);
  const [at, on] = [momentOf(its?.at), its?.on ?? null];
  if (its?.what !== 't3' || !isNew(at) || (on !== null && !(typeof on === 'string' && isName(on)))) return [];
  const ms = amountOf(its.ms);
  // One that is gone or refuses is no slow computer: somebody has closed it, or it wants another key.
  if (ms === null && its.why !== 'late') return [];
  const old = before.find((one) => one.on === on);
  const isSlow = ms === null || ms >= SLOW_MS;
  const wasSlow = old !== undefined && (old.ms === null || old.ms >= SLOW_MS);
  return [{ on, at, ms, late: isSlow && (ms === null || (old?.at === at ? old.late : wasSlow)) }];
}
/** What its answer says now. `before`: what it said last. Nothing when it is no answer of Caretaker that this version knows. */
export function careIn(some: unknown, before: Care | null, now: number): Care | null {
  const its = fieldsOf(some);
  if (its?.form !== 1) return null;
  const isNew = (at: number) => Math.abs(now - at) <= OLD_MS;
  const person = fieldsOf(its.person);
  const seconds = amountOf(person?.idle_seconds);
  return {
    untouched_ms: !person ? 'unasked' : !isNew(momentOf(person.at)) ? null : untouchedOf({ idle_ms: seconds === null ? null : seconds * 1_000, locked: flagOf(person.locked), display_held: flagOf(person.display_held) }),
    t3: Array.isArray(its.answers) ? its.answers.flatMap((one) => t3In(one, before?.t3 ?? [], isNew)) : [],
  };
}
/** The port at which it answers on this computer, by its own settings. Nothing: nobody has opened that. */
export function doorIn(settings: unknown): number | null {
  const port = fieldsOf(fieldsOf(settings)?.door)?.port;
  return typeof port === 'number' && Number.isInteger(port) && port > 0 && port < 65_536 ? port : null;
}
