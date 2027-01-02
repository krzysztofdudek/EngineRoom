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
