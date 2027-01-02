// What `computers.json` says of each computer, as `lease check` shows it, and what of it has changed since it was made of the files of before.
import type { Name } from '../../shared/domain/texts.ts';
import { placed } from '../../shared/domain/placed-json.ts';
import { idleIn, saysAt, type Entry, type Limit, type MadeOnce, type SaidOfComputers, type Wrong } from '../../line/offers.ts';

/** One thing that is said now. `until`: when another one takes its place. */
export type SaidNow = { readonly what: string; readonly value: Entry['value']; readonly until: number | null };
/** `line`: where its entry begins. `null`: it has none, so the defaults hold. */
export type OfOne = {
  readonly name: Name; readonly line: number | null; readonly shut: boolean;
  readonly inside: Name | null; readonly around: readonly Name[]; readonly only_for: readonly Name[];
  readonly programs: readonly { readonly program: Name; readonly memory_gb: number }[];
  readonly rented: SaidOfComputers['rented']; readonly says: readonly SaidNow[];
};
export type Computers = { readonly all: readonly SaidNow[]; readonly each: readonly OfOne[]; readonly wrong: readonly Wrong[]; readonly idle: readonly Limit[] };
/** What is there of the files. `unread`: from this line on nobody can read it, or nobody can read it at all. */
export type Stands = Computers | 'absent' | { readonly unread: number | null };

/** As many as the queue rents when nobody has said a number. */
const MOST_RENTED = 3;
/** What holds for the rented ones, as the queue says it. `null` for each of which it says nothing. */
export type RentHolds = Readonly<Record<'most' | 'day' | 'month', number | null>>;
/** The file, with the numbers of the rented ones that hold. A higher one in the file is named. */
function withHolds(said: SaidOfComputers, holds: RentHolds): Pick<SaidOfComputers, 'rented'> & { readonly wrong: readonly Wrong[] } {
  const { rented, tuned: { wrong } } = said;
  if (!rented) return { rented, wrong };
  const written = { most: rented.unsure_most ? null : rented.most ?? MOST_RENTED, day: rented.money?.day ?? null, month: rented.money?.month ?? null };
  const higher = (['most', 'day', 'month'] as const).flatMap((what): readonly Wrong[] => {
    const [its, number] = [written[what], holds[what]];
    return its === null || number === null || its <= number ? [] : [{ path: ['computers', rented.name, 'rented', what] as readonly string[] as Wrong['path'], why: 'more-than-set', holds: number, line: rented.lines[what] }];
  });
  const { day, month } = holds;
  return {
    rented: { ...rented, most: holds.most ?? rented.most, money: day !== null && month !== null ? { day, month } : rented.money },
    wrong: [...wrong.map((one) => one.keeps && holds.most !== null ? { ...one, holds: holds.most } : one), ...higher].toSorted((a, b) => (a.line ?? 0) - (b.line ?? 0)),
  };
}

/** `known`: those that have a key here. A computer without an entry is shown with them. */
export function computersIn(said: SaidOfComputers, known: readonly Name[], now: number, holds: RentHolds): Computers {
  const { tuned: { entries, places }, lines, own_programs } = said;
  const { rented, wrong } = withHolds(said, holds);
  const inNow = (all: readonly Entry[], from: number) => all.flatMap((entry): readonly SaidNow[] => {
    const { value, until } = saysAt(entry, now);
    return value === null ? [] : [{ what: entry.path.slice(from).join('.'), value, until }];
  });
  const names = [...lines.keys(), ...known.filter((name) => !lines.has(name)).toSorted()];
  return {
    all: inNow(entries.filter(({ path }) => path[0] !== 'computers'), 0), wrong, idle: idleIn(said.tuned, now),
    each: names.map((name) => ({
      name, line: lines.get(name) ?? null, shut: places?.all_shut != null || places?.shut.has(name) === true,
      inside: places?.inside.get(name) ?? null, around: [...places?.inside ?? []].flatMap(([inner, on]) => on === name ? [inner] : []), only_for: places?.only_for.get(name) ?? [],
      programs: (own_programs.get(name) ?? []).map(({ program, memory_gb }) => ({ program, memory_gb })), rented: rented?.name === name ? rented : null,
      // `takes` stands there once for each of the two things that it says, and a word under `older` comes after it and goes before it.
      says: inNow(entries.filter(({ path }) => path[0] === 'computers' && path[1] === name), 2).filter(({ what, value }, at, all) =>
        (what !== 'last' || value === 'last') && (what !== 'takes' || (value !== 'last' && all.findLastIndex((one) => one.what === what) === at))),
    })),
  };
}

const isMany = (some: unknown): some is Readonly<Record<string, unknown>> => typeof some === 'object' && some !== null && !Array.isArray(some);
function waysIn(some: unknown, path: readonly string[] = []): ReadonlyMap<string, string> {
  if (!isMany(some)) return new Map([[path.join('.'), JSON.stringify(some)]]);
  return new Map(Object.entries(some).flatMap(([name, its]) => [...waysIn(its, [...path, name])]));
}
/** Ways to what is another one now. A version before this file knows these three of the rented ones from its own state. */
const KEPT = /\.rented\.(?:service|most|day|month)$/;
export function changedSince({ text }: Pick<MadeOnce, 'text'>, now: string): readonly string[] {
  const [before, after] = [text, now].map((one) => { const its = placed(one); return 'value' in its ? waysIn(its.value) : undefined; });
  if (!before || !after) return [];
  return [...new Set([...before.keys(), ...after.keys()])].filter((way) => before.get(way) !== after.get(way) && !KEPT.test(way));
}

/** What a check says where the queue is kept. `isNew`: the file was made within a day. `changed`: what is another one in it since then. `hasOld`: the file of before still lies there. */
export type OfQueue = { readonly stands: Stands; readonly made: Pick<MadeOnce, 'wrote' | 'dropped' | 'at'> | null; readonly isNew: boolean; readonly changed: readonly string[]; readonly hasOld: boolean; /** The queue answers. */ readonly runs: boolean; readonly now: number };
