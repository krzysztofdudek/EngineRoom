// Which programs of the person run outside of a job, and what they will still take of the memory.
import type { Name, WholePath } from '../../shared/domain/texts.ts';
import type { Seen } from './judge.ts';

/** By the name of its file or its whole path. `with`: each of them is one whole argument of it, in any order. */
export type OwnProgram = { readonly program: Name | WholePath; readonly with: readonly Name[]; readonly memory: number };
/** Everything in bytes. `will`: the memory that was named less what it and its children `held`. */
export type Takes = Pick<OwnProgram, 'program' | 'with'> & { readonly will: number; readonly held: number };
/** One of them, with all below it that is no job and has no entry of its own. */
export type Runs = { readonly own: OwnProgram; readonly all: readonly Seen[] };

const nameOf = (file: string) => file.slice(file.lastIndexOf('/') + 1);
/** An argument that is a path also fits by the name of its file. An option with a path in it is none. */
const hasAll = ([, ...given]: readonly string[], wanted: readonly string[]) => wanted.every((word) => given.some((one) => one === word || (!one.startsWith('-') && nameOf(one) === word)));

export function runsOf(seen: readonly Seen[], owns: readonly OwnProgram[], fileOf: (one: Seen) => string | null): readonly Runs[] {
  const [byNumber, children] = [new Map(seen.map((one) => [one.number, one])), Map.groupBy(seen, ({ parent }) => parent)];
  /** Those above it, the nearest first. */
  function above(one: Seen): readonly Seen[] {
    const all: Seen[] = [];
    for (let next = byNumber.get(one.parent); next && next !== one && !all.includes(next); next = byNumber.get(next.parent)) all.push(next);
    return all;
  }
  /** One that hides its environment is of a job when the nearest above it that shows its own is. */
  const isOfJob = (one: Seen) => one.job || (one.hidden === true && above(one).find(({ hidden }) => !hidden)?.job === true);
  const entries = new Map<Seen, OwnProgram>();
  for (const one of seen) {
    const file = fileOf(one);
    // Two entries can mean the same program, and then the larger one counts.
    const [own] = file === null ? [] : owns.filter((own) => (own.program === file || own.program === nameOf(file)) && hasAll(one.words, own.with)).sort((a, b) => b.memory - a.memory);
    if (own && !isOfJob(one)) entries.set(one, own);
  }
  return [...entries].flatMap(([top, own]) => {
    // It may start itself again for a part of its work, and that is still the same one.
    if (above(top).some((one) => entries.get(one) === own)) return [];
    const [all, met]: [Seen[], Set<Seen>] = [[], new Set()];
    for (const next = [top]; next.length;) {
      const one = next.pop() as Seen;
      if (met.has(one) || isOfJob(one) || (entries.get(one) ?? own) !== own) continue;
      met.add(one);
      all.push(one);
      next.push(...children.get(one.number) ?? []);
    }
    return [{ own, all }];
  });
}
