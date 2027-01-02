// What `lease settings` and `lease set` read of the queue. The command puts the words beside each setting, because the queue makes no sentence.
import type { Instant, Name } from '../../shared/domain/texts.ts';
import type { HeldBy, NotSet, SettingKind, SettingOf, Unit, WhyFixed, WhyIdle } from '../domain/codes.ts';
import type { HiddenOf, listed, SettingId, SettingValue, Standing } from '../domain/settings.ts';
import type { Currency } from '../domain/stands.ts';
import { instant, orNull } from './status.ts';

export const FORM = 1;

export type SettingForm = {
  readonly id: SettingId; readonly of: { readonly kind: SettingOf; readonly name: Name | null };
  /** `null` as `value`: nothing was ever said. `null` as `default`: nothing holds without a word. */
  readonly value: SettingValue | null; readonly default: SettingValue | null; readonly kind: SettingKind;
  /** Of a number alone. */
  readonly min?: number; readonly max?: number; readonly step?: number; readonly unit?: Unit;
  /** Of a choice alone. The command puts the label beside each value. */
  readonly choices?: readonly { readonly value: Name }[];
  /** With `money` alone. */
  readonly currency?: Currency; readonly decimals?: number;
  readonly used: number | null; readonly spends: boolean; readonly daily: boolean; readonly can: boolean; readonly why_not: WhyFixed | null;
  /** For the words of the command alone. An older queue does not say it. */
  readonly idle_for?: WhyIdle;
  /** `by`, `on` and `from` are `null` for a change that somebody made in the file. `on` and `from` alone: this reader may not see that computer. `null` for all of it: nobody has changed it since 0.18. */
  readonly set: { readonly by: HeldBy | null; readonly on: Name | null; readonly since: Instant; readonly from: Name | null } | null;
  /** `then`: the value that comes back at `until`. */
  readonly until: Instant | null; readonly then: SettingValue | null;
};
export type SettingsForm = { readonly form: number; readonly at: Instant; readonly settings: readonly SettingForm[]; readonly hidden: number; /** An older queue does not say it. */ readonly hidden_of?: HiddenOf };
/** What came of an order. `setting`: how it stands now, also beside a refusal when the reader may see it. */
export type SetForm = { readonly form: number; readonly at: Instant; readonly setting: SettingForm } | { readonly form: number; readonly refused: NotSet; readonly setting?: SettingForm } | TriedForm;
/** What would follow. Money is in whole units of the currency. `until`: when the month of the bill ends. `then`: the value that would come back at the end of the order, and `null` when it has none, or when several were tried. */
export type TriedForm = { readonly form: number; readonly at: Instant; readonly ends_at: Instant | null; readonly costs_at_most: number | null; readonly until: Instant | null; readonly currency: Currency | null; readonly then: SettingValue | null };

const DECIMALS = 2;
const settingForm = ({ row, id, of, value, max, used, whyNot, idleFor, set, until, then }: Standing): SettingForm => ({
  id, of: { kind: row.of, name: of }, value, default: row.default, kind: row.kind,
  ...row.unit && { min: row.min ?? 0, ...max !== null && { max }, step: row.step ?? 1, unit: row.unit }, ...row.choices && { choices: row.choices.map((one) => ({ value: one })) }, ...row.unit === 'money' && { currency: 'USD', decimals: DECIMALS },
  used, spends: row.spends, daily: row.daily, can: whyNot === null, why_not: whyNot, ...idleFor && { idle_for: idleFor }, set: set && { by: set.by, on: set.on, since: instant(set.since), from: set.from }, until: orNull(until), then,
});
export const settingsForm = ({ settings, hidden, hidden_of }: ReturnType<typeof listed>, at: number): SettingsForm => ({ form: FORM, at: instant(at), settings: settings.map(settingForm), hidden, hidden_of });
export const setForm = (one: Standing, at: number): SetForm => ({ form: FORM, at: instant(at), setting: settingForm(one) });
export const notSetForm = (refused: NotSet, one?: Standing): SetForm => ({ form: FORM, refused, ...one && { setting: settingForm(one) } });
/** What a computer shows once it has read the marks: an area whose mark it cannot read has no name, and is only counted. */
export function readHere<T extends SettingsForm | SetForm>(form: T): T | SettingsForm | SetForm {
  const isUnread = ({ of }: SettingForm) => of.kind === 'area' && of.name === null;
  if ('settings' in form) { const settings = form.settings.filter((one) => !isUnread(one)); const unread = form.settings.length - settings.length; return { ...form, settings, hidden: form.hidden + unread, ...form.hidden_of && { hidden_of: { ...form.hidden_of, area: form.hidden_of.area + unread } } }; }
  return 'setting' in form && form.setting && isUnread(form.setting) ? notSetForm('unknown-setting') : form;
}
/** Money in millionths, as it is reckoned. Nothing for a setting that has nothing to do with money. */
export const triedForm = (its: { readonly ends_at: number | null; readonly costs_at_most: number | null; readonly until: number | null } | null, at: number, then: SettingValue | null = null): TriedForm =>
  ({ form: FORM, at: instant(at), ends_at: orNull(its?.ends_at ?? null), costs_at_most: its && its.costs_at_most !== null ? Math.round(its.costs_at_most / 10_000) / 100 : null, until: orNull(its?.until ?? null), currency: its && 'USD', then });
