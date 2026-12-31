// The file by which the queue is tuned. It holds only what differs from the defaults, and each value is judged by itself.
import { isCommandWord, isName, type Name } from '../../shared/domain/texts.ts';
import { list, text } from '../domain/read.ts';
import { FIELDS, GONE, idleIn, UNTUNED, type Entry, type Gone, type Limit, type Tuned, type Wrong } from '../domain/tuning.ts';

export const FORM = 1;
const LONG = ['value', 'until', 'then', 'because', 'on'];

const fieldsOf = (some: unknown) => typeof some === 'object' && some !== null && !Array.isArray(some) ? Object.entries(some) : undefined;
const names = list(text(isName));
/** Read by its own time zone, or it would mean another moment on another computer. */
const momentOf = (some: unknown): number | undefined => typeof some === 'string' && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(some) && Number.isFinite(Date.parse(some)) ? Date.parse(some) : undefined;

function entryOf(path: Entry['path'], some: unknown, reads: (value: unknown) => Entry['value'] | undefined, mayName: boolean): Entry | undefined {
  const long = fieldsOf(some);
  if (!long) { const value = reads(some); return value === undefined ? undefined : { path, value, until: null, then: null, on: null }; }
  const { value: raw, until: end, then: after, on: those } = Object.fromEntries(long);
  const [value, until, on] = [reads(raw), end === undefined ? null : momentOf(end), those === undefined ? null : mayName ? names(those) : undefined];
  // Whoever sets a value for some time says what holds after it, or what stood there before would be lost with the next restart.
  const then = after === null || (after === undefined && end === undefined) ? null : reads(after);
  return value === undefined || until === undefined || then === undefined || (after !== undefined && end === undefined) || on === undefined || long.some(([name]) => !LONG.includes(name)) ? undefined : { path, value, until, then, on };
}

/**
 * What the file says. A value that is wrong keeps what it was before, and else its default. `undefined`: it is no tuning at all, or one
 * of a later number, so all of it stays as it was.
 */
export function read(some: unknown, before: Tuned): Tuned | undefined {
  const fields = fieldsOf(some);
  if (!fields || Object.fromEntries(fields).form !== FORM) return undefined;
  const [entries, wrong]: [Entry[], Wrong[]] = [[], []];
  const isPath = (path: readonly unknown[]): path is Entry['path'] => path.every((one, at) => typeof one === 'string' && (at < 2 ? isName(one) : isCommandWord(one)));
  const bad = (path: Entry['path'], why: Wrong['why']) => {
    const old = why === 'unknown-field' ? undefined : before.entries.find((one) => one.path.join('\n') === path.join('\n'));
    if (old) entries.push(old);
    wrong.push({ path, why, holds: old?.value ?? null });
  };
  const isGone = (name: unknown) => (GONE as readonly unknown[]).includes(name);
  const take = (path: readonly unknown[], value: unknown, reads: ((one: unknown) => Entry['value'] | undefined) | undefined, mayName: boolean) => {
    if (!isPath(path)) return bad([first(path)], 'wrong-value');
    if (!reads) return bad(path, 'unknown-field');
    const entry = entryOf(path, value, reads, mayName);
    if (entry) entries.push(entry); else bad(path, 'wrong-value');
  };
  const inside = (path: readonly unknown[], value: unknown, each: (path: readonly unknown[], value: unknown) => void) => {
    const those = fieldsOf(value);
    if (!those) take(path, value, () => undefined, false);
    else for (const [name, one] of those) each([...path, name], one);
  };
  for (const [name, value] of fields) {
    // What is rented is judged by whoever rents.
    if (name === 'form' || name === 'rent' || isGone(name)) continue;
    if (name === 'computers') inside([name], value, (path, one) => inside(path, one, (deep, each) => {
      if (deep[2] === 'gives') inside(deep, each, (way, its) => take(way, its, readerOf(FIELDS.gives, way[3]), false));
      else if (!isGone(deep[2])) take(deep, each, readerOf({ ...FIELDS.computer, ...FIELDS.only }, deep[2]), false);
    }));
    else if (name === 'ahead') inside([name], value, (path, one) => take(path, one, FIELDS.ahead, false));
    else if (name === 'setAside') inside([name], value, (path, one) => inside(path, one, (deep, each) => take(deep, each, FIELDS.setAside, true)));
    else take([name], value, readerOf({ ...FIELDS.whole, ...FIELDS.computer }, name), name in FIELDS.computer);
  }
  return { entries, wrong };
}
/** The fields in it that have no meaning any more, each once. */
export function goneIn(some: unknown): readonly Gone[] {
  const all = fieldsOf(some) ?? [];
  const computers = all.flatMap(([name, value]) => name === 'computers' ? fieldsOf(value) ?? [] : []);
  const names = new Set([all, ...computers.map(([, its]) => fieldsOf(its) ?? [])].flat().map(([name]) => name));
  return GONE.filter((name) => names.has(name));
}
/** The limits in it that say nothing at that moment, because what is really used decides wherever they stand. */
export const idleLimits = (some: unknown, now: number): readonly Limit[] => idleIn(read(some, UNTUNED) ?? UNTUNED, now);
const first = ([one]: readonly unknown[]): Name => one as Name;
const readerOf = (all: Readonly<Record<string, (one: unknown) => Entry['value'] | undefined>>, name: unknown) => typeof name === 'string' && Object.hasOwn(all, name) ? all[name] : undefined;
