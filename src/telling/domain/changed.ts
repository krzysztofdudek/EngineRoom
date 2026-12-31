// The numbers that somebody has set by hand, each under one name, and what became of them. A file does not say who has changed it.
import type { Entry, Line } from '../../line/offers.ts';
import type { Limits } from '../../rent/offers.ts';
import { isName, type Name } from '../../shared/domain/texts.ts';

export type Value = Entry['value'];
/** `name`: the way to it, such as `computers.Anvil.cores`. `until`: when it ends by itself. */
export type Setting = { readonly name: Name; readonly value: Value; readonly until: number | null };
/** Nothing in `from` or `to`: nobody has set it, so the program decides. */
export type Changed = { readonly name: Name; readonly from: Value | null; readonly to: Value | null; readonly at: number; readonly until: number | null };

/** Limits are kept in millionths of a dollar, and people type dollars. */
const DOLLAR = 1_000_000;
const named = (way: readonly string[], value: Value | null, until: number | null = null): readonly Setting[] => {
  const name = way.join('.').slice(0, 200).toWellFormed();
  return value !== null && isName(name) ? [{ name, value, until }] : [];
};
/** What holds at a moment. `last` is what held before: of a computer that says nothing true of its cores just now that stays. */
export function settingsSet({ entries, rent, limits, size, computers }: { readonly entries: readonly Entry[]; readonly rent: Readonly<Record<string, number | null>>; readonly limits: Limits | null; readonly size: number | null; readonly computers: Line['computers'] }, last: readonly Setting[], now: number): readonly Setting[] {
  return [
    ...entries.flatMap(({ path, value, until, then, on }) => named(on ? [...path, on.join('+')] : path, until !== null && now >= until ? then : value, until !== null && now >= until ? null : until)),
    ...Object.entries(rent).flatMap(([name, value]) => named(['rent', name], value)),
    ...named(['rent', 'size'], size),
    ...limits ? [...named(['rent', 'limit', 'day'], limits.day / DOLLAR), ...named(['rent', 'limit', 'month'], limits.month / DOLLAR)] : [],
    ...computers.flatMap(({ name, facts }) => facts.tools ? [...named(['gives', name], facts.cores), ...facts.group ? named(['gives', facts.group.name, 'all'], facts.group.cores) : []] : last.filter((one) => one.name === `gives.${name}`)),
  ];
}
export function changedIn(last: readonly Setting[], next: readonly Setting[], at: number): readonly Changed[] {
  const [before, after] = [last, next].map((all) => new Map(all.map((one) => [one.name, one])));
  return [...new Set([...last, ...next].map(({ name }) => name))].flatMap((name) => {
    const [was, is] = [before?.get(name), after?.get(name)];
    return was?.value === is?.value && was?.until === is?.until ? [] : [{ name, from: was?.value ?? null, to: is?.value ?? null, at, until: is?.until ?? null }];
  });
}
