// The file by which the queue was tuned up to 0.15. It is read once more, when `computers.json` is made from it. Each value is judged by itself.
import { isCommandWord, isName, type Name } from '../../shared/domain/texts.ts';
import { entryOf, fieldsOf, readerOf } from '../domain/timed.ts';
import { FIELDS, GONE, type Entry, type Tuned, type Wrong } from '../domain/tuning.ts';

export const FORM = 1;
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
    const entry = entryOf(path, value, reads, { names: mayName });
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
    else if (name === 'setAside') inside([name], value, (path, one) => inside(path, one, (deep, each) => take(deep, each, FIELDS.setAside, true)));
    else take([name], value, readerOf({ ...FIELDS.whole, ...FIELDS.computer }, name), name in FIELDS.computer);
  }
  return { entries, wrong };
}
const first = ([one]: readonly unknown[]): Name => one as Name;
