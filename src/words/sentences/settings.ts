// All words about the settings that somebody changes from day to day: how each is called, what it does, why it cannot be changed here, and what came of a change.
import type { SettingForm, SettingId, WhyFixed, WhyIdle } from '../../telling/offers.ts';
import type { Says } from '../domain/says.ts';
import { atTime, untilTime } from './pieces.ts';
import { money } from './rented.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;
/** `label`: at most 40 signs. `says`: one sentence of at most 140. */
type Words = { readonly label: string; readonly says: string; /** Only where the code is not enough. */ readonly why?: Readonly<Partial<Record<WhyFixed, string>>>; /** By the values of a choice. */ readonly choices?: Readonly<Record<string, string>> };
const NO_LIMIT = { 'no-effect-now': 'Nothing is rented before somebody types on the computer that keeps the queue: lease rent limit <day> <month>' } as const;
const WORDS: Readonly<Record<SettingId, Words>> = {
  'rent.on': { label: 'Rent computers', says: 'When it is off, no new computer is rented, and those that are there finish their jobs.', why: NO_LIMIT },
  'rent.most': { label: 'Rented computers at once', says: 'No more than so many are there at the same time.', why: NO_LIMIT },
  'rent.day': { label: 'Money for rented computers in a day', says: 'No other computer is rented once this is used up, until midnight.', why: NO_LIMIT },
  'rent.month': { label: 'Money for rented computers in a month', says: 'No other computer is rented once this is used up, until the month of the bill ends.', why: NO_LIMIT },
  'rent.stays': { label: 'Keep an empty rented computer', says: 'It stays and costs money until a job needs its place or its money.', why: NO_LIMIT },
  in_queue: { label: 'Takes new jobs', says: 'When it is off, no new job begins there, and those that run go on to their end.' },
  'gives.shared': { label: 'Share of cores while you work there', says: 'Jobs may use so much of its processor while somebody is there.', why: { 'no-effect-now': 'It has no effect there now.' } },
  person: { label: 'Nobody is there after', says: 'So long after the last touch jobs may use more of it. 0 means that nobody ever sits there.', why: { 'no-effect-now': 'It runs inside another computer, so nobody sits at it.' } },
  rented: { label: 'May use rented computers', says: 'Whether work of this area may go to rented computers.', why: { 'no-effect-now': 'The card of the area allows it, and only the card can change that.', 'card-says-no': 'The card of the area does not allow it, and only the card can change that.' } },
};
const IDLE: Readonly<Record<WhyIdle, string>> = {
  'fixed-cores': 'It has no effect yet: this queue still counts cores by fixed numbers.', 'inside-another': 'It has no effect here: this computer runs inside another one, and the share of that one counts.',
};
const wordsOf = (id: string): Words | undefined => Object.hasOwn(WORDS, id) ? WORDS[id as SettingId] : undefined;
/** Of one that only a newer queue knows: how it is called there, and no sentence. */
export const settingWords = ({ id, part, why, idle_for }: Of<'setting-words'>): string => {
  const its = wordsOf(id);
  return part === 'why' ? idle_for && id === 'gives.shared' ? IDLE[idle_for] : why ? its?.why?.[why] ?? '' : '' : its?.[part] ?? (part === 'label' ? id : '');
};

export const settingChoice = ({ id, value }: Of<'setting-choice'>): string => wordsOf(id)?.choices?.[value] ?? value;

const labelOf = ({ id, of }: Pick<SettingForm, 'id' | 'of'>) => `${settingWords({ say: 'setting-words', id, part: 'label', why: null })}${of.name === null ? '' : ` (${of.name})`}`;
function shown(value: SettingForm['value'], { id, unit }: Pick<SettingForm, 'id' | 'unit'>): string {
  if (value === null) return 'nothing yet';
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  if (typeof value === 'string') return settingChoice({ say: 'setting-choice', id, value });
  return unit === 'money' ? money(value) : unit === 'percent' ? `${value} %` : unit === 'minutes' ? value === 0 ? 'never anybody' : `${value} min` : `${value}`;
}
const end = ({ until }: SettingForm, now: number) => untilTime(until, now);
const line = (one: SettingForm, now: number) => `  ${settingWords({ say: 'setting-words', id: one.id, part: 'label', why: null })}: ${shown(one.value, one)}${end(one, now)}${one.used === null ? '' : `, ${shown(one.used, one)} used`} (${one.id})${one.can ? '' : ', cannot be changed here'}`;
export function settings({ form, now }: Of<'settings'>): string {
  const groups = Map.groupBy(form.settings, ({ of }) => `${of.kind} ${of.name}`);
  const lines = [...groups.values()].flatMap((all) => [all[0]?.of.name ?? 'Rented computers', ...all.map((one) => line(one, now))]);
  const hidden = form.hidden ? [`${form.hidden} more that this computer may not see`] : [];
  return [...lines, ...hidden, form.settings.some(({ can }) => can) ? 'Change one with: lease set <id> <value>, and --of "<name>" for one of a computer' : 'None of them can be changed from here'].join('\n');
}
export const noSettingsHere = (): string => 'This computer keeps no queue and is in none, so there is nothing to set';
export const settingSet = ({ setting, now }: Of<'setting-set'>): string => `${labelOf(setting)}: ${shown(setting.value, setting)}${end(setting, now)}`;
export function settingTried({ tried, now }: Of<'setting-tried'>): string {
  const { costs_at_most: most, until, ends_at } = tried;
  const cost = most === null ? [] : [`this month costs at most ${money(most)} then${until === null ? '' : `; it ends ${atTime(Date.parse(until), now)}`}`];
  const lasts = ends_at === null ? [] : [`with as many at work as jobs need now the money lasts until ${atTime(Date.parse(ends_at), now).replace(/^at /, '')}`];
  return `nothing changed${[...cost, ...lasts].map((one) => `. ${one.slice(0, 1).toUpperCase()}${one.slice(1)}`).join('')}`;
}
export function settingNotSet({ why, ids, since, of, setting, lacks, now: at }: Of<'setting-not-set'>): string {
  const what = `${ids.length ? ids.join(' or ') : 'this'}${of === null ? '' : ` of ${of}`}`;
  const now = setting ? `. It stands at ${shown(setting.value, setting)}${end(setting, at)}` : '';
  const more = setting?.why_not ? settingWords({ say: 'setting-words', id: setting.id, part: 'why', why: setting.why_not, idle_for: setting.idle_for }) : '';
  const says = (): string => {
    switch (why) {
      case 'out-of-bounds': {
        const bounds = setting?.kind === 'number' ? `${what} takes ${shown(setting.min ?? 0, setting)} to ${shown(setting.max ?? 0, setting)}${setting.unit === 'money' ? ', to the cent' : ', in whole numbers'}` : setting?.choices ? `${what} takes ${setting.choices.map(({ value }) => value).join(' or ')}` : `${what} takes on or off`;
        return `${bounds}${setting?.default === null ? ', has no default' : ''}, and --until takes only a time that is still to come`;
      }
      case 'changed-meanwhile': return `somebody has changed ${what} meanwhile${now}`;
      case 'may-not-steer': return `${what} can be changed only on the computer that keeps the queue`;
      case 'card-says-no': case 'no-effect-now': return more ? `${what} cannot be changed here. ${more.replace(/\.$/, '')}` : `a change of ${what} would have no effect now`;
      case 'unknown-setting': return `there is no setting ${what} here. All of them: lease settings`;
      case 'not-kept': return `${what} could not be kept. The disk is full, or computers.json is not there, cannot be read or cannot be written. Look with: lease check`;
      case 'may-still-hold': return `${what} could not be kept, because the disk is full or takes no change, and it may hold all the same. Make room, then look with: lease settings`;
      case 'too-old': return `${lacks === 'receiver' ? 'the part of Engine Room that keeps the jobs of this computer' : 'the queue'} is older than ${since} and ${since === '0.18.0' ? 'knows no settings' : 'does not know such a change'}. Update Engine Room ${lacks === 'receiver' ? 'here' : 'on the computer that keeps the queue'}`;
      case 'connection-ended': return 'no answer came. If you changed something, nobody can say whether that was done. Look with: lease settings';
    }
  };
  return `lease: ${says()}${why === 'connection-ended' || why === 'may-still-hold' ? '' : '. Nothing changed'}`;
}
