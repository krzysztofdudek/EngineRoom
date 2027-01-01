// Reads one value that a person wrote for the queue, alone or with the hour at which another one takes its place.
import { isName, type CommandWord } from '../../shared/domain/texts.ts';
import { list, text } from './read.ts';
import { GONE, type Entry, type Gone } from './tuning.ts';

const LONG = ['value', 'until', 'then', 'because', 'on'];
export const fieldsOf = (some: unknown): readonly (readonly [string, unknown])[] | undefined => typeof some === 'object' && some !== null && !Array.isArray(some) ? Object.entries(some) : undefined;
const names = list(text(isName));
/** Read by its own time zone, or it would mean another moment on another computer. */
const momentOf = (some: unknown): number | undefined => typeof some === 'string' && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(some) && Number.isFinite(Date.parse(some)) ? Date.parse(some) : undefined;
export type Reads = (value: unknown) => Entry['value'] | undefined;
/** `names`: it may say on which computers it holds. `nests`: what comes after the hour may have an hour of its own. `ends`: nobody has to say what comes after it. */
export type May = { readonly names?: boolean; readonly nests?: boolean; readonly ends?: boolean };

export function entryOf(path: Entry['path'], some: unknown, reads: Reads, may: May): Entry | undefined {
  const long = fieldsOf(some);
  if (!long) { const value = reads(some); return value === undefined ? undefined : { path, value, until: null, then: null, on: null }; }
  const { value: raw, until: end, then: said, on: those } = Object.fromEntries(long);
  const after = may.ends && end !== undefined && said === undefined ? null : said;
  const [value, until, on] = [reads(raw), end === undefined ? null : momentOf(end), those === undefined ? null : may.names ? names(those) : undefined];
  const next = may.nests && fieldsOf(after) ? entryOf(path, after, reads, { nests: true }) : undefined;
  // Whoever sets a value for some time says what holds after it, or what stood there before would be lost with the next restart.
  const then = next ? next.value : after === null || (after === undefined && end === undefined) ? null : reads(after);
  if (value === undefined || until === undefined || then === undefined || (after !== undefined && end === undefined) || on === undefined || long.some(([name]) => !LONG.includes(name))) return undefined;
  return { path, value, until, then, on, ...next && next.until !== null && { later: { until: next.until, then: next.then, ...next.later && { later: next.later } } } };
}
export const readerOf = (all: Readonly<Record<string, Reads>>, name: unknown): Reads | undefined => typeof name === 'string' && Object.hasOwn(all, name) ? all[name] : undefined;
/** The ways to the fields in a file of before 0.16 that have no meaning any more. */
export function goneWays(some: unknown): readonly { readonly path: readonly CommandWord[]; readonly name: Gone }[] {
  const goneOf = (path: readonly string[], all: unknown) => (fieldsOf(all) ?? []).flatMap(([field]) => GONE.filter((name) => name === field).map((name) => ({ path: [...path, field] as readonly string[] as readonly CommandWord[], name })));
  const computers = Object.fromEntries(fieldsOf(some) ?? []).computers;
  return [...goneOf([], some), ...(fieldsOf(computers) ?? []).flatMap(([name, its]) => goneOf(['computers', name], its))];
}
