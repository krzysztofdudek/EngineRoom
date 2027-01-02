// Every setting that somebody changes from day to day, in one table. The list, the bounds, the refusals and the line of the record all come from it.
import type { Mend } from '../../rent/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { SetBy } from './changed.ts';
import type { MendedWhy, NotSet, SettingKind, SettingOf, Unit, WhyFixed, WhyIdle } from './codes.ts';
import { seesArea, seesComputer, seesMoney, type Sees } from './sees.ts';
import type { Mended } from './stands.ts';

/** A text is one of the values of a `choice`. */
export type SettingValue = number | boolean | Name;
/** `spends`: more of it raises the most that can be spent. `daily`: it is changed from day to day. `default`: nothing where nobody but a person may say a value. */
type Row = {
  readonly of: SettingOf; readonly kind: SettingKind; readonly default: SettingValue | null; readonly daily: boolean; readonly spends: boolean;
  readonly min?: number; readonly max?: number; readonly step?: number; readonly unit?: Unit;
  /** Words of their own, and none that reads as a number or as a switch. */
  readonly choices?: readonly Name[];
};
const MONEY = { of: 'rented', kind: 'number', default: null, daily: true, spends: true, min: 0, max: 1000, step: 0.5, unit: 'money' } as const;
const SWITCH = { kind: 'switch', spends: false } as const;
/** The order is that of a page. */
export const SETTINGS = [
  { id: 'rent.on', of: 'rented', ...SWITCH, default: null, daily: true },
  { id: 'rent.most', of: 'rented', kind: 'number', default: 3, daily: true, spends: false, min: 0, max: 100, step: 1, unit: 'computers' },
  { id: 'rent.day', ...MONEY },
  { id: 'rent.month', ...MONEY },
  { id: 'rent.stays', of: 'rented', ...SWITCH, default: false, daily: false },
  { id: 'in_queue', of: 'computer', ...SWITCH, default: true, daily: true },
  { id: 'gives.shared', of: 'computer', kind: 'number', default: 70, daily: true, spends: false, min: 10, max: 100, step: 5, unit: 'percent' },
  { id: 'person', of: 'computer', kind: 'number', default: 10, daily: false, spends: false, min: 0, max: 1440, step: 5, unit: 'minutes' },
  { id: 'rented', of: 'area', ...SWITCH, default: false, daily: false },
] as const satisfies readonly (Row & { readonly id: string })[];
export type SettingId = typeof SETTINGS[number]['id'];
/** Nothing for one that only a newer queue knows. */
export const kindOf = (id: string): SettingKind | undefined => SETTINGS.find((one) => one.id === id)?.kind;

/** What holds of one setting. `until`: when it ends by itself. `used`: what there is of it. */
export type Holds = { readonly value: SettingValue | null; readonly until?: number | null; /** What holds after that. */ readonly then?: SettingValue | null; readonly used?: number | null; /** It would change nothing. */ readonly idle?: boolean; readonly idle_for?: WhyIdle };
type Of<O extends SettingOf> = Extract<typeof SETTINGS[number], { of: O }>['id'];
/** All that holds now. `areas` of the rented ones: those whose card lets work go there. `sets`: who set what last, and `ends`: when it ends by itself and what comes back then, by the key of `keyOf`. */
export type HoldsNow = {
  readonly rented: { readonly areas: readonly Name[]; readonly holds: Readonly<Record<Of<'rented'>, Holds>> };
  readonly computers: readonly { readonly name: Name; readonly areas: readonly Name[]; readonly holds: Readonly<Record<Of<'computer'>, Holds>> }[];
  /** `unnamed`: in place of its name stands a mark, and only a computer that works for it can read that. */
  readonly areas: readonly { readonly name: Name; readonly rented: boolean; readonly unnamed?: boolean }[];
  readonly sets: ReadonlyMap<string, SetBy>; readonly ends: ReadonlyMap<string, { readonly until: number; readonly then: SettingValue | null }>;
};
/** One of them as a reader sees it. */
export type Standing = { readonly row: Row; readonly id: SettingId; readonly of: Name | null; readonly value: SettingValue | null; readonly max: number | null; readonly used: number | null; readonly whyNot: WhyFixed | null; readonly idleFor?: WhyIdle; readonly set: SetBy | null; readonly until: number | null; readonly then: SettingValue | null };
export const keyOf = (id: SettingId, of: Name | null) => of === null ? id : `${id} ${of}`;

/** How many of each kind a reader may not see. */
export type HiddenOf = Readonly<Record<SettingOf, number>>;
/** What this reader may see of them, in the order of the table, and how many more there are. */
export function listed(sees: Sees, { rented, computers, areas, sets, ends }: HoldsNow): { readonly settings: readonly Standing[]; readonly hidden: number; readonly hidden_of: HiddenOf } {
  const rows: readonly (Row & { readonly id: SettingId })[] = SETTINGS;
  const names = (name: Name | null) => name !== null && (sees.steers || name === sees.self || computers.some((one) => one.name === name && seesComputer(sees, one)));
  const reads = ({ name, unnamed }: HoldsNow['areas'][number]) => seesArea(sees, name) && (!unnamed || computers.some((one) => one.name === sees.self && one.areas.includes(name)));
  /** A reader that may not see where it was typed learns only that a person did it. */
  const setBy = (its: SetBy | undefined): SetBy | null => !its ? null : its.on === null || names(its.on) ? its : { ...its, on: null, from: null };
  const stands = (row: typeof rows[number], of: Name | null, { value, until = null, then = null, used = null, idle_for }: Holds, whyNot: WhyFixed | null): Standing =>
    ({ row, id: row.id, of, value, max: row.max === undefined ? null : Math.max(row.max, typeof value === 'number' ? value : 0), used, whyNot, ...whyNot === 'no-effect-now' && idle_for && { idleFor: idle_for }, set: setBy(sets.get(keyOf(row.id, of))), ...ends.get(keyOf(row.id, of)) ?? { until, then: until === null ? null : then } });
  const every = [
    ...rows.filter(({ of }) => of === 'rented').map((row) => { const holds = rented.holds[row.id as Of<'rented'>]; return { isSeen: seesMoney(sees, rented), its: stands(row, null, holds, !sees.steers ? 'may-not-steer' : holds.idle ? 'no-effect-now' : null) }; }),
    ...computers.flatMap((one) => rows.filter(({ of }) => of === 'computer').map((row) => {
      const holds = one.holds[row.id as Of<'computer'>];
      const mayChange = sees.steers || (row.id === 'in_queue' && sees.self === one.name);
      return { isSeen: sees.steers || seesComputer(sees, one), its: stands(row, one.name, holds, !mayChange ? 'may-not-steer' : holds.idle ? 'no-effect-now' : null) };
    })),
    ...areas.flatMap((one) => rows.filter(({ of }) => of === 'area').map((row) => ({ isSeen: reads(one), its: stands(row, one.name, { value: one.rented }, one.rented ? 'no-effect-now' : 'card-says-no') }))),
  ];
  const settings = every.filter(({ isSeen }) => isSeen).map(({ its }) => its);
  const hiddenOf = (kind: SettingOf) => every.filter(({ isSeen, its: { row } }) => !isSeen && row.of === kind).length;
  return { settings, hidden: every.length - settings.length, hidden_of: { rented: hiddenOf('rented'), computer: hiddenOf('computer'), area: hiddenOf('area') } };
}

/** What somebody wants to set. `value`: `null` for what holds without a word. `was_until`: what it was has to end then too, and with `null` never. Not there: whenever it ends. */
export type Wish = { readonly value: SettingValue | null; readonly until: number | null; readonly was: SettingValue | null; readonly was_until?: number | null };
/** The value that would hold, or why nothing changes. */
export function judged(one: Standing | undefined, { value: said, until, was, was_until }: Wish, now: number): { readonly value: SettingValue } | { readonly refused: NotSet } {
  if (!one) return { refused: 'unknown-setting' };
  if (one.whyNot) return { refused: one.whyNot };
  if (was !== null && was !== one.value) return { refused: 'changed-meanwhile' };
  if (was_until !== undefined && inSeconds(was_until) !== inSeconds(one.until)) return { refused: 'changed-meanwhile' };
  const { row, max } = one;
  const value = said ?? row.default;
  const isNumber = (some: number) => some >= (row.min ?? 0) && some <= (max ?? Infinity) && (row.unit === 'money' ? Math.abs(some * CENTS - Math.round(some * CENTS)) < 1e-6 : Number.isInteger(some));
  const fits = value !== null && (typeof value === 'number' ? row.kind === 'number' && isNumber(value) : typeof value === 'string' ? row.choices?.includes(value) === true : row.kind === 'switch');
  return fits && (until === null || until > now) ? { value } : { refused: 'out-of-bounds' };
}
const CENTS = 100;
/** Whoever says an end has read it in the list, where it stands in whole seconds. */
const inSeconds = (at: number | null) => at === null ? null : Math.floor(at / 1000);

const DOLLAR = 1_000_000;
const MENDS = { on: ['rent.on', 'off'], most: ['rent.most', 'most-at-once'], day: ['rent.day', 'money-of-the-day'], month: ['rent.month', 'money-of-the-month'] } as const satisfies Readonly<Record<Mend['of'], readonly [SettingId, MendedWhy]>>;
/** Money is told in the steps in which somebody sets it, and never less than it needs. */
export function mendedBy({ of, at_least }: Mend): Mended {
  const [id, why] = MENDS[of];
  return { id, why, atLeast: at_least === null || of === 'most' || of === 'on' ? at_least : Math.ceil(at_least / DOLLAR / MONEY.step - 1e-9) * MONEY.step };
}
