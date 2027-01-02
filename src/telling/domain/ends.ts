// Settings that hold only until an hour, and what comes back then.
import type { SettingValue } from './settings.ts';

/** `value` was set until then, and `back` stood there before, as it was written. */
export type End<Back> = { readonly value: SettingValue; readonly until: number; readonly back: Back };
/** The one that holds now stands last, and each ends before the one in front of it. */
export type Pile<Back> = readonly End<Back>[];

/** The pile after another value was set. Those that would end before it have nothing to come back to, and a value without an end stays for good. */
export function piled<Back>(pile: Pile<Back>, { value, until, back }: Omit<End<Back>, 'until'> & { readonly until: number | null }): Pile<Back> {
  if (until === null) return [];
  const stays = pile.filter((one) => one.until > until);
  return [...stays, { value, until, back: pile[stays.length]?.back ?? back }];
}
/** What is to be done now. `drops`: somebody has said something else meanwhile, and that holds. */
export function dueIn<Back>(pile: Pile<Back>, value: SettingValue | null, now: number): 'nothing' | 'drops' | { readonly back: Back; readonly rest: Pile<Back> } {
  const last = pile.at(-1);
  if (!last) return 'nothing';
  if (last.value !== value) return 'drops';
  const rest = pile.filter((one) => one.until > now);
  const due = pile[rest.length];
  return due ? { back: due.back, rest } : 'nothing';
}

/** A change whose value and end lie in two places. It is written down before the value, so that the next start can tell whether that came to stand. `next`: the piles that belong to the values in `to`. */
export type Change<Back> = { readonly was: Readonly<Record<string, SettingValue | null>>; readonly to: Readonly<Record<string, SettingValue>>; readonly next: Readonly<Record<string, Pile<Back>>> };
/** Which of the two holds, whole. When each value is that of both, nothing was written yet. `neither`: somebody has said something else in the file meanwhile. */
export function heldOf<Back>({ was, to }: Change<Back>, now: (key: string) => SettingValue | null): 'before' | 'after' | 'neither' {
  const keys = Object.keys(to);
  return keys.every((key) => now(key) === was[key]) ? 'before' : keys.every((key) => now(key) === to[key]) ? 'after' : 'neither';
}
/** What holds one after the other: each value with the moment until which it holds, and `null` for the last one. `then`: the value of what comes back. */
export function courseOf<Back>(pile: Pile<Back>, value: SettingValue | null, then: (back: Back, until: number) => SettingValue | null): readonly { readonly value: SettingValue | null; readonly until: number | null }[] {
  const ends = pile.toReversed();
  return ends.length === 0 || ends[0]?.value !== value ? [{ value, until: null }] : [{ value, until: ends[0].until }, ...ends.map(({ back, until }, at) => ({ value: then(back, until), until: ends[at + 1]?.until ?? null }))];
}
