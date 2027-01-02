// What somebody types about the settings of day to day, and what the queue is asked then.
import { isName, type Name } from '../../shared/domain/texts.ts';
import type { SettingOrder, SettingValue } from '../../talk/offers.ts';
import { hourOrDay, nextOf, type When } from './hours.ts';

/** `value`: `null` for what holds without a word. */
export type SetTyped = { readonly id: Name; readonly of: Name | null; readonly value: SettingValue | null; readonly was: SettingValue | null; readonly until: When | { readonly at: number } | null; readonly tries: boolean; readonly from: Name | null; readonly json: boolean };

const WORDS: Readonly<Record<string, SettingValue>> = { on: true, yes: true, true: true, off: false, no: false, false: false, never: 0 };
/** `on`, `off`, `6`, `6.50` or `$6`. */
function valueOf(text: string): SettingValue | undefined {
  const word = text.toLowerCase();
  if (Object.hasOwn(WORDS, word)) return WORDS[word];
  return /^\$?\d{1,7}(?:\.\d{1,6})?$/.test(text) ? Number(text.replace('$', '')) : undefined;
}
const MOMENT = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/;
const whenOf = (text: string): SetTyped['until'] | undefined => MOMENT.test(text) ? Number.isNaN(Date.parse(text)) ? undefined : { at: Date.parse(text) } : hourOrDay(text);

/** Nothing when it is no such command. */
export function setTyped(words: readonly string[]): SetTyped | undefined {
  const left = [...words], alone: string[] = [], said = new Map<string, string>();
  for (let word = left.shift(); word !== undefined; word = left.shift()) {
    const [name = '', beside] = word.startsWith('--') ? word.slice(2).split(/=(.*)/s) : [];
    if (!word.startsWith('--')) { alone.push(word); continue; }
    if (said.has(name)) return undefined;
    if (['json', 'try', 'default'].includes(name)) { if (beside !== undefined) return undefined; said.set(name, ''); continue; }
    const value = ['of', 'until', 'was', 'from'].includes(name) ? beside ?? left.shift() : undefined;
    if (value === undefined || !isName(value)) return undefined;
    said.set(name, value);
  }
  const [id, typed, ...more] = alone;
  const [of, was, end, from] = ['of', 'was', 'until', 'from'].map((name) => said.get(name));
  if (id === undefined || !isName(id) || more.length || (typed === undefined) !== said.has('default')) return undefined;
  const [value, before, until] = [typed === undefined ? null : valueOf(typed), was === undefined ? null : valueOf(was), end === undefined ? null : whenOf(end)];
  if (value === undefined || before === undefined || until === undefined) return undefined;
  return { id, of: of as Name | undefined ?? null, value, was: before, until, tries: said.has('try'), from: from as Name | undefined ?? null, json: said.has('json') };
}
export const settingOrder = ({ id, of, value, was, until, tries, from }: SetTyped, now: number): SettingOrder =>
  ({ id, of, value, was, until: until === null ? null : 'at' in until ? until.at : nextOf(until, now), tries, through: from });
