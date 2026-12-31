// Reads renting as it was kept.
import { count, flag, list, one, orNull, shape, text, whole } from '../../line/offers.ts';
import { isCommandWord, isMark, isName, type Name } from '../../shared/domain/texts.ts';
import { TUNING, WANTED_MOST, type Computer, type State, type Tuning } from './state.ts';

const size = one('default', 'large');
/** For a field that came later. */
const since = <T>(read: (some: unknown) => T | undefined, before: T) => (some: unknown): T | undefined => some === undefined ? before : read(some);
const [mark, name] = [text(isMark), text(isName)];
const readComputer = shape<Computer>({
  called: mark, name, project: name, size, per_minute: count, asked_at: whole, paid_until: whole, goes_at: whole,
  phase: one('asked', 'rented', 'up', 'empties', 'goes'), idle_since: orNull(whole), again_at: whole,
  ran: since(flag, true), unseen: since(orNull(count), null), passed_since: since(orNull(whole), null), ends_since: since(orNull(whole), null), from: since(orNull(name), null),
});
export const readState = shape<State>({
  on: flag, until: orNull(whole), switched: since(orNull(shape<NonNullable<State['switched']>>({ on: flag, by: one('person', 'program'), since: whole })), null), limits: orNull(shape<NonNullable<State['limits']>>({ day: count, month: count })), computers: list(readComputer), wanted: since(orNull(count), null),
  went: list(shape<State['went'][number]>({ called: mark, name: since(orNull(name), null), from: whole, to: whole, per_minute: count })), listed_at: orNull(whole),
  billed: orNull(shape<NonNullable<State['billed']>>({ spent: count, ends_at: orNull(whole), at: whole })),
  stopped: orNull(shape<NonNullable<State['stopped']>>({ why: one('refuses-key', 'does-not-start'), since: whole })), failed: count,
  pause: orNull(shape<NonNullable<State['pause']>>({ until: whole, starts: flag })),
  too_large: list(shape<State['too_large'][number]>({ project: name, command: text(isCommandWord), at: whole })),
  no_large_at: since(orNull(whole), null),
  in_vain: since(list(shape<State['in_vain'][number]>({ job: mark, times: count, on: name, at: whole })), []),
  took: since(list(shape<State['took'][number]>({ project: name, minutes: count })), []),
  starts_left: since(orNull(count), null),
  lacks: since(list(shape<State['lacks'][number]>({ program: name, from: name, at: whole })), []),
  unread: since(orNull(shape<NonNullable<State['unread']>>({ since: whole, lists: count })), null),
  grown: since(orNull(shape<NonNullable<State['grown']>>({ from: whole, spent: count })), null),
});

const BOUNDS: Readonly<Record<keyof Tuning, readonly [number, number]>> = { most: [0, WANTED_MOST], waitSeconds: [0, 86_400], emptyMinutes: [0, 43_200] };
/** `holds`: what holds instead. `null`: the default. */
export type Wrong = { readonly path: readonly Name[]; readonly why: 'unknown-field' | 'wrong-value'; readonly holds: number | null };
/** Under this name it stands in the file. */
export const PART = 'rent' as Name;
/** Field by field. A value that is wrong keeps what held before. */
export function readFields(some: Readonly<Record<keyof Tuning, unknown>>, before: Tuning): { readonly tuning: Tuning; readonly wrong: readonly Wrong[] } {
  const tuning: { -readonly [field in keyof Tuning]: Tuning[field] } = { ...TUNING };
  const wrong: Wrong[] = [];
  for (const [called, value] of Object.entries(some)) {
    const path = isName(called) ? [PART, called] : [PART];
    const field = (Object.keys(BOUNDS) as (keyof Tuning)[]).find((one) => one === called);
    if (!field) { wrong.push({ path, why: 'unknown-field', holds: null }); continue; }
    const [least, most] = BOUNDS[field];
    const its = count(value);
    if (its === undefined || its < least || its > most) { wrong.push({ path, why: 'wrong-value', holds: before[field] === TUNING[field] ? null : before[field] }); Object.assign(tuning, { [field]: before[field] }); } else tuning[field] = its;
  }
  return { tuning, wrong };
}
