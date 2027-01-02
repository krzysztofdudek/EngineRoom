// The values that somebody has set, each under one name, and what became of them. A command says who has changed one, and a file does not.
import type { Entry, Line } from '../../line/offers.ts';
import type { Limits } from '../../rent/offers.ts';
import { isName, type Name } from '../../shared/domain/texts.ts';

export type Value = Entry['value'] | boolean;
/** Who has changed it. `on`: the computer where it was typed. `from`: what the program calls itself that asked. */
export type Word = { readonly by: 'person' | 'program' | null; readonly on: Name | null; readonly from: Name | null };
const NOBODY: Word = { by: null, on: null, from: null };
export type SetBy = Word & { readonly since: number };
/** `name`: the way to it, such as `computers.Anvil.cores`. `until`: when it ends by itself. `set`: the last change, when there was one since 0.18. */
export type Setting = { readonly name: Name; readonly value: Value; readonly until: number | null; readonly set?: SetBy };
/** Nothing in `from` or `to`: nobody has set it, so the program decides. */
export type Changed = { readonly name: Name; readonly from: Value | null; readonly to: Value | null; readonly at: number; readonly until: number | null; readonly word: Word };

/** Limits are kept in millionths of a dollar, and people type dollars. */
const DOLLAR = 1_000_000;
const named = (way: readonly string[], value: Value | null, until: number | null = null): readonly Setting[] => {
  const name = way.join('.').slice(0, 200).toWellFormed();
  return value !== null && isName(name) ? [{ name, value, until }] : [];
};
const [ON, IN_QUEUE] = ['rent.on', '.in_queue'];
/** One that was always there and that a version before 0.18 did not write down. That it comes or goes is no change. */
const isAlways = (name: string) => name === ON || name.endsWith(IN_QUEUE);
/** Until when a computer is out, or nothing when it is in. `null`: until somebody says otherwise. */
export function outUntil({ outs }: Pick<Line['computers'][number], 'outs'>, now: number): number | null | undefined {
  const all = outs.flatMap(({ until }) => until === null || until > now ? [until ?? Infinity] : []);
  return all.length === 0 ? undefined : Math.max(...all) === Infinity ? null : Math.max(...all);
}
/** What holds at a moment. `last` is what held before: of a computer that says nothing true of its cores just now that stays. `ends`: when one ends that says nothing of it itself, by its name. */
export function settingsSet({ entries, rent, limits, size, computers, on, ends }: { readonly entries: readonly Entry[]; readonly rent: Readonly<Record<string, number | null>>; readonly limits: Limits | null; readonly size: number | null; readonly computers: Line['computers']; readonly on: { readonly is: boolean; readonly until: number | null }; readonly ends: ReadonlyMap<string, number> }, last: readonly Setting[], now: number): readonly Setting[] {
  const all = [
    ...entries.flatMap(({ path, value, until, then, on }) => named(on ? [...path, on.join('+')] : path, until !== null && now >= until ? then : value, until !== null && now >= until ? null : until)),
    ...Object.entries(rent).flatMap(([name, value]) => named(['rent', name], value)),
    ...named(['rent', 'size'], size),
    ...limits ? [...named(['rent', 'limit', 'day'], limits.day / DOLLAR), ...named(['rent', 'limit', 'month'], limits.month / DOLLAR), ...named([ON], on.is, on.until)] : [],
    ...computers.flatMap(({ name, facts }) => facts.tools ? [...named(['gives', name], facts.cores), ...facts.group ? named(['gives', facts.group.name, 'all'], facts.group.cores) : []] : last.filter((one) => one.name === `gives.${name}`)),
    ...computers.flatMap((one) => { const until = outUntil(one, now); return named([`computers.${one.name}${IN_QUEUE}`], until === undefined, until ?? null); }),
  ];
  return all.map(({ set: _, ...one }) => ({ ...one, until: ends.get(one.name) ?? one.until }));
}
/** `word`: who has just changed the one of that name. */
export function changedIn(last: readonly Setting[], next: readonly Setting[], at: number, word: (name: Name) => Word | undefined = () => undefined): readonly Changed[] {
  const [before, after] = [last, next].map((all) => new Map(all.map((one) => [one.name, one])));
  return [...new Set([...last, ...next].map(({ name }) => name))].flatMap((name) => {
    const [was, is] = [before?.get(name), after?.get(name)];
    if ((was?.value === is?.value && was?.until === is?.until) || (isAlways(name) && (!was || !is))) return [];
    return [{ name, from: was?.value ?? null, to: is?.value ?? null, at, until: is?.until ?? null, word: word(name) ?? NOBODY }];
  });
}
/** What is kept until the next look: what holds, with the last change of each. */
export function withSets(last: readonly Setting[], next: readonly Setting[], changes: readonly Changed[]): readonly Setting[] {
  const [known, now] = [new Map(last.map(({ name, set }) => [name, set])), new Map(changes.map(({ name, word, at }) => [name, { ...word, since: at }]))];
  return next.map((one) => { const set = now.get(one.name) ?? known.get(one.name); return set ? { ...one, set } : one; });
}
