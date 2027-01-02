// What somebody types about the settings of day to day, and what the queue is asked then.
import { isName, type Name } from '../../shared/domain/texts.ts';
import type { SettingAsked, SettingValue } from '../../talk/offers.ts';
import { kindOf } from '../../telling/offers.ts';
import { hourOrDay, nextOf, type When } from './hours.ts';

type Wanted = { readonly id: Name; readonly value: SettingValue | null; readonly was: SettingValue | null };
/** `value`: `null` for what holds without a word. `more`: the others that are tried together with it. */
export type SetTyped = Wanted & { readonly more?: readonly Wanted[]; readonly of: Name | null; readonly until: When | { readonly at: number } | null; readonly tries: boolean; readonly from: Name | null; readonly json: boolean };

const WORDS: Readonly<Record<string, SettingValue>> = { on: true, yes: true, true: true, off: false, no: false, false: false, never: 0 };
/** `on`, `off`, `6`, `6.50` or `$6`, and any other word only where a choice can take it. */
function valueOf(id: string, text: string): SettingValue | undefined {
  const word = text.toLowerCase(), kind = kindOf(id);
  if (Object.hasOwn(WORDS, word)) return WORDS[word];
  if (/^\$?\d{1,7}(?:\.\d{1,6})?$/.test(text)) return Number(text.replace('$', ''));
  return kind !== 'number' && kind !== 'switch' && isName(text) ? text : undefined;
}
const MOMENT = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/;
const whenOf = (text: string): SetTyped['until'] | undefined => MOMENT.test(text) ? Number.isNaN(Date.parse(text)) ? undefined : { at: Date.parse(text) } : hourOrDay(text);

/** Nothing when it is no such command. */
export function setTyped(words: readonly string[]): SetTyped | undefined {
  const left = [...words], alone: string[] = [], before: string[] = [], said = new Map<string, string>();
  for (let word = left.shift(); word !== undefined; word = left.shift()) {
    const [name = '', beside] = word.startsWith('--') ? word.slice(2).split(/=(.*)/s) : [];
    if (!word.startsWith('--')) { alone.push(word); continue; }
    if (said.has(name) && name !== 'was') return undefined;
    if (['json', 'try', 'default'].includes(name)) { if (beside !== undefined) return undefined; said.set(name, ''); continue; }
    const value = ['of', 'until', 'was', 'from'].includes(name) ? beside ?? left.shift() : undefined;
    if (value === undefined || !isName(value)) return undefined;
    if (name === 'was') before.push(value);
    said.set(name, value);
  }
  const [of, end, from] = ['of', 'until', 'from'].map((name) => said.get(name));
  const until = end === undefined ? null : whenOf(end);
  const step = said.has('default') ? 1 : 2;
  const ids = alone.filter((_, nth) => nth % step === 0);
  const all = ids.flatMap((id, nth): Wanted[] => {
    const typed = step === 1 ? null : alone[nth * step + 1], held = before[nth];
    const [value, was] = [typed === null ? null : typed === undefined ? undefined : valueOf(id, typed), held === undefined ? null : valueOf(id, held)];
    return isName(id) && value !== undefined && was !== undefined ? [{ id, value, was }] : [];
  });
  const [one, ...more] = all;
  if (!one || all.length !== ids.length || until === undefined || (before.length && before.length !== all.length)) return undefined;
  if (more.length && (!said.has('try') || step === 1 || new Set(ids).size !== ids.length)) return undefined;
  return { ...one, ...more.length && { more }, of: of as Name | undefined ?? null, until, tries: said.has('try'), from: from as Name | undefined ?? null, json: said.has('json') };
}
export function settingAsked({ id, of, value, was, more, until: end, tries, from }: SetTyped, now: number): SettingAsked {
  const until = end === null ? null : 'at' in end ? end.at : nextOf(end, now);
  return more ? { together: [{ id, value, was }, ...more].map((one) => ({ ...one, of })), until } : { id, of, value, was, until, tries, through: from };
}
