// Asks the queue what can be set, or has it set one of them, and says what came of it to a person or to a program.
import type { Clock } from '../../shared/ports/clock.ts';
import type { Refusal, SettingAsked, ToOwnQueue, ToReceiver } from '../../talk/offers.ts';
import { notSetForm, type NotSet, type SetForm, type SettingForm, type SettingsForm } from '../../telling/offers.ts';
import type { Mine, Says } from '../domain/says.ts';
import { settingAsked, type SetTyped } from '../domain/settings.ts';
import type { Speaks } from '../domain/speaks.ts';
import type { Show } from './show.ts';

type Parts = { readonly receiver: ToReceiver; readonly queue: ToOwnQueue; readonly speaks: Speaks; readonly clock: Clock; readonly mine: Mine };
type Lacks = Extract<Says, { say: 'setting-not-set' }>['lacks'];
const [DONE, NOT_DONE] = [0, 1];
const formOf = <T>({ form }: { readonly form: Uint8Array }) => JSON.parse(new TextDecoder().decode(form)) as T;
const REFUSED: Readonly<Partial<Record<Refusal['refused'], NotSet>>> = { 'may-not-steer': 'may-not-steer', 'not-kept': 'not-kept' };

/** What a version before 0.20.0 does not know, though it knows the settings. */
const isSince20 = (order: SettingAsked) => 'together' in order || 'held' in order || isWord(order);
const isWord = ({ value, was }: Pick<SetTyped, 'value' | 'was'>) => typeof value === 'string' || typeof was === 'string';
const isNewer = (typed: SetTyped) => typed.more !== undefined || typed.was_until !== undefined || isWord(typed);
/** What came, or why nothing did. An older program closes the door at a word that it does not know, so whoever answers a word that it knows is older. */
async function asks<T>(order: SettingAsked | null, { receiver, queue, mine: { lone } }: Parts): Promise<{ readonly came: T } | 'nobody' | { readonly why: NotSet; readonly lacks: Lacks }> {
  const ask = (some: SettingAsked | null) => lone ? queue.settings(some) : receiver.settings(some);
  const came = await ask(order);
  if (came === 'nobody') return came;
  if (typeof came === 'object' && 'form' in came) return { came: formOf<T>(came) };
  const isRefused = typeof came === 'object' && 'refused' in came;
  const why = isRefused ? REFUSED[came.refused] : undefined;
  if (why) return { why, lacks: null };
  const list = order ? await ask(null) : came;
  const knows = typeof list === 'object' && 'form' in list;
  // The own door of an older queue only closes. Its list shows that it is older, and trying changes nothing. Of any other change nobody can say whether it was done.
  if (knows && order && isSince20(order) && (isRefused || typeof came === 'string' || (lone && ('together' in order || order.tries || !('hidden_of' in formOf<object>(list)))))) return { why: 'too-old', lacks: lone || isRefused ? 'queue' : 'receiver' };
  const older = knows ? 'no answer' : await (lone ? queue.rent(null) : receiver.status());
  return typeof older === 'object' && 'form' in older ? { why: 'too-old', lacks: lone || isRefused ? 'queue' : 'receiver' } : { why: 'connection-ended', lacks: null };
}

export async function settings(json: boolean, shown: Show, parts: Parts): Promise<number> {
  const { speaks, clock } = parts;
  const its = await asks<SettingsForm>(null, parts);
  if (its === 'nobody') { if (json) await writes({ form: 1, at: new Date(clock.now()).toISOString().replace(/\.\d+Z$/, 'Z'), settings: [], hidden: 0, hidden_of: { rented: 0, computer: 0, area: 0 } }, shown); else await shown.answer({ say: 'no-settings-here' }); return DONE; }
  if ('why' in its) return refuses(notSetForm(its.why), null, its.lacks, json, shown, parts);
  const { came } = its;
  if (json) await writes({ ...came, settings: came.settings.map((one) => withWords(one, speaks)) }, shown); else await shown.answer({ say: 'settings', form: came, now: clock.now() });
  return DONE;
}
export async function set(typed: SetTyped, shown: Show, parts: Parts): Promise<number> {
  const { speaks, clock } = parts, { json } = typed;
  const its = await asks<SetForm>(settingAsked(typed, clock.now()), parts);
  if (its === 'nobody') return refuses(notSetForm('unknown-setting'), typed, null, json, shown, parts);
  if ('why' in its) return refuses(notSetForm(its.why), typed, its.lacks, json, shown, parts);
  const { came } = its;
  if ('refused' in came) return refuses(came, typed, null, json, shown, parts);
  if (json) await writes('setting' in came ? { ...came, setting: withWords(came.setting, speaks) } : came, shown);
  else await shown.answer('setting' in came ? { say: 'setting-set', setting: came.setting, now: clock.now() } : { say: 'setting-tried', tried: came, now: clock.now() });
  return DONE;
}
const writes = (some: object, shown: Show) => shown.form(new TextEncoder().encode(JSON.stringify(some)));
async function refuses(came: SetForm, typed: SetTyped | null, lacks: Lacks, json: boolean, shown: Show, { speaks, clock }: Parts): Promise<number> {
  if (!('refused' in came)) return NOT_DONE;
  const { setting, refused } = came;
  const ids = setting ? [setting.id] : typed ? [typed, ...typed.more ?? []].map(({ id }) => id) : [];
  if (json) await writes({ ...came, ...setting && { setting: withWords(setting, speaks) } }, shown);
  else await shown.lines([{ say: 'setting-not-set', why: refused, ids, since: typed && isNewer(typed) ? '0.20.0' : '0.18.0', of: typed?.of ?? null, setting: setting ?? null, lacks, now: clock.now() }]);
  return NOT_DONE;
}
/** The words stand before the value, where a person who reads the form looks for them. */
function withWords({ id, of, why_not, idle_for, set, until, then, choices, ...rest }: SettingForm, { say }: Speaks): object {
  const part = (what: 'label' | 'says' | 'why') => say({ say: 'setting-words', id, part: what, why: why_not, idle_for });
  return { id, of, label: part('label'), says: part('says'), ...rest, ...choices && { choices: choices.map(({ value }) => ({ value, label: say({ say: 'setting-choice', id, value }) })) }, why_not, why_says: part('why') || null, set, until, then };
}
