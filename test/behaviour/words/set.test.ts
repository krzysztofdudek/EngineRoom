// The words about what is changed from day to day: what is typed, what a person and a program read then, and what comes of an older program.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LONE, types, type Evening } from '../../../sim/things/typing.ts';
import { NOT_SET } from '../../../src/telling/domain/codes.ts';
import { judged, listed, SETTINGS, type HoldsNow } from '../../../src/telling/domain/settings.ts';
import { notSetForm, setForm, settingsForm, triedForm, type SetForm } from '../../../src/telling/forms/settings.ts';
import { typed } from '../../../src/words/offers.ts';
import { at, name } from '../../driver/alice.ts';
import { HOLDS, MORE, STEERS } from '../../driver/settings.ts';

const NOW = at('12:10:00');
const bytes = (form: object) => ({ form: new TextEncoder().encode(JSON.stringify(form)) });
const list = (holds: HoldsNow = HOLDS, sees = STEERS) => bytes(settingsForm(listed(sees, holds), NOW));
const standing = (id: string, holds: HoldsNow = MORE, of: string | null = null) => { const one = listed(STEERS, holds).settings.find((some) => some.id === id && (of === null || some.of === of)); assert.ok(one); return one; };
const says = async (line: string, settings: Evening['settings'], evening: Evening = {}) => { const { exit, screen, settings: asked } = await types(line.split(' '), { time: '14:10', settings: settings ?? [], ...evening }); return { exit, out: screen.out, err: screen.err, asked }; };

test('what is typed to set one, and what is no such command', () => {
  const set = (line: string) => { const what = typed(['set', ...line.split(' ').filter(Boolean)]); return what.do === 'set' ? what.set : what; };
  const NONE = { of: null, was: null, until: null, tries: false, from: null, json: false };
  for (const [line, more] of [
    ['rent.month 60', { value: 60 }], ['rent.month $6.50', { value: 6.5 }], ['rent.month on', { value: true }], ['rent.month OFF', { value: false }], ['rent.month --default', { value: null }], ['--default rent.month --json', { value: null, json: true }],
    ['rent.month 60 --was 40 --try --from page --json', { value: 60, was: 40, tries: true, from: 'page', json: true }], ['rent.month --was=off --of=Anvil on', { value: true, was: false, of: 'Anvil' }],
    ['rent.month 60 --until 18:00', { value: 60, until: { minutes: 1080 } }], ['rent.month 60 --until 2027-04-14T18:00:00Z', { value: 60, until: { at: at('18:00:00') } }], ['rent.month 60 --until 2027-04-14T20:00+02:00', { value: 60, until: { at: at('18:00:00') } }],
  ] as const) assert.deepEqual(set(line), { id: 'rent.month', ...NONE, ...more }, line);
  for (const line of ['', 'rent.month', 'rent.month 60 70', 'rent.month 60 --default', 'rent.month many', 'rent.month -1', 'rent.month 6,5', 'rent.month 60 --until', 'rent.month 60 --until never', 'rent.month 60 --until 2027-04-14T18:00:00', 'rent.month 60 --until 2027-14-14T18:00:00Z', 'rent.month 60 --was some', 'rent.month 60 --try --try', 'rent.month 60 --try=yes', 'rent.month 60 --with 5'])
    assert.deepEqual(set(line), { do: 'wrong', wrong: { why: 'usage', of: 'set' } }, line);
  assert.deepEqual([typed(['settings']), typed(['settings', '--json'])], [{ do: 'settings', json: false }, { do: 'settings', json: true }]);
  for (const line of [['settings', 'rent'], ['settings', '--json', 'rent']]) assert.deepEqual(typed(line), { do: 'wrong', wrong: { why: 'usage', of: 'settings' } });
});
test('a person reads too what is hidden, what ends by itself, and that nothing can be changed from there', async () => {
  const { out } = await says('settings', [list(MORE)]);
  assert.match(out, /\$40\.00 until .*, \$21\.40 used \(rent\.month\)\n/);
  assert.match(out, /Heron\n {2}Takes new jobs: off until .* \(in_queue\)\n {2}.*: 50 % \(gives\.shared\)\n {2}.*: never anybody \(person\)\n/);
  assert.match((await says('settings', [list(MORE, { self: null, areas: [name('Own work')], steers: false })])).out, /\n4 more that this computer may not see\nNone of them can be changed from here\n$/);
  assert.equal((await says('settings', [], { mine: LONE })).out, 'This computer keeps no queue and is in none, so there is nothing to set\n');
});
test('a program gets the words beside each of them, and of one that this command does not know its name alone', async () => {
  const form = settingsForm(listed(STEERS, MORE), NOW);
  const newer = { ...form, settings: [...form.settings, { ...form.settings[0], id: 'rent.week', kind: 'choice', why_not: 'not-today' }] };
  const { exit, out } = await says('settings --json', [bytes(newer)]);
  const { settings, ...rest } = JSON.parse(out) as { settings: readonly Record<string, unknown>[] };
  assert.deepEqual([exit, rest], [0, { form: 1, at: '2027-04-14T12:10:00Z', hidden: 0 }]);
  for (const [nth, one] of form.settings.entries()) {
    const { label, says: sentence, why_says, ...more } = settings[nth] ?? {};
    assert.deepEqual(more, JSON.parse(JSON.stringify(one)));
    assert.ok(label && sentence);
    assert.equal(typeof why_says === 'string', one.why_not === 'card-says-no' || one.why_not === 'no-effect-now', one.id);
  }
  const last = settings.at(-1);
  assert.deepEqual([last?.['label'], last?.['says'], last?.['why_says'], last?.['kind']], ['rent.week', '', null, 'choice']);
});
test('each has words that fit a page, and so has each reason why it cannot be changed', async () => {
  const idle: HoldsNow = { ...MORE, rented: { ...MORE.rented, holds: Object.fromEntries(Object.entries(MORE.rented.holds).map(([id, holds]) => [id, { ...holds, idle: true }])) as unknown as HoldsNow['rented']['holds'] } };
  const all = await Promise.all([MORE, idle].map(async (holds) => (JSON.parse((await says('settings --json', [list(holds)])).out) as { settings: readonly { id: string; label: string; says: string; why_says: string | null }[] }).settings));
  assert.deepEqual(new Set(all.flat().map(({ id }) => id)), new Set(SETTINGS.map(({ id }) => id)));
  for (const { id, label, says: sentence, why_says } of all.flat()) assert.ok(label && label.length <= 40 && sentence && sentence.length <= 140 && !/\n/.test(label + sentence + why_says), id);
});
test('what was set is said as it stands then, and the queue hears all that was typed', async () => {
  const { exit, out, asked } = await says('set rent.month 40 --until 18:00 --was 30 --from page', [bytes(setForm(standing('rent.month'), NOW))]);
  assert.equal(exit, 0);
  assert.match(out, /^Money for rented computers in a month: \$40\.00 until .+\n$/);
  const [order] = asked;
  assert.deepEqual({ ...order, until: null }, { id: 'rent.month', of: null, value: 40, until: null, was: 30, tries: false, through: 'page' });
  assert.ok(order?.until && order.until > NOW - 86_400_000);
  const json = JSON.parse((await says('set rent.month 40 --json', [bytes(setForm(standing('rent.month'), NOW))])).out) as { setting: Record<string, unknown> };
  assert.deepEqual([json.setting['label'], json.setting['value'], json.setting['set']], ['Money for rented computers in a month', 40, { by: 'person', on: 'Anvil', since: '2027-04-12T07:30:00Z', from: 'page' }]);
});
test('what would follow is said, and only what is known', async () => {
  const tried = async (its: Parameters<typeof triedForm>[0], more = '') => says(`set rent.month 60 --try${more}`, [bytes(triedForm(its, NOW))]);
  const all = { ends_at: at('12:58:00'), costs_at_most: 60_000_000, until: at('09:00:00') + 13 * 86_400_000 };
  assert.match((await tried(all)).out, /^nothing changed\. This month costs at most \$60\.00 then; it ends .+\. With as many at work as jobs need now the money lasts until .+\n$/);
  assert.equal((await tried({ ends_at: null, costs_at_most: 60_000_000, until: null })).out, 'nothing changed. This month costs at most $60.00 then\n');
  assert.equal((await tried(null)).out, 'nothing changed\n');
  assert.deepEqual(JSON.parse((await tried(all, ' --json')).out), { form: 1, at: '2027-04-14T12:10:00Z', ends_at: '2027-04-14T12:58:00Z', costs_at_most: 60, until: '2027-04-27T09:00:00Z', currency: 'USD', then: null });
});
test('each refusal ends with 1, says that nothing changed, and is a form for a program', async () => {
  for (const why of NOT_SET) {
    const one = why === 'unknown-setting' ? undefined : why === 'card-says-no' ? standing('rented', MORE, 'Osprey Ferries') : why === 'no-effect-now' ? standing('gives.shared', MORE, 'Anvil') : standing('rent.month');
    const form: SetForm = notSetForm(why, one);
    const person = await says('set rent.month 60', [bytes(form)]);
    assert.deepEqual([person.exit, person.out], [1, ''], why);
    assert.match(person.err, why === 'connection-ended' ? /^lease: no answer came\. .*lease settings\n$/ : why === 'may-still-hold' ? /^lease: [^\n]+ it may hold all the same\. [^\n]+ lease settings\n$/ : /^lease: [^\n]+\. Nothing changed\n$/, why);
    const program = await says('set rent.month 60 --json', [bytes(form)]);
    const { setting, ...rest } = JSON.parse(program.out) as { setting?: { label: string } };
    assert.deepEqual([program.exit, rest, !!setting?.label], [1, { form: 1, refused: why }, one !== undefined], why);
  }
});
test('an older queue and an older receiver are named, and an answer that never came is never called a refusal', async () => {
  const set = async (settings: Evening['settings'], evening: Evening = {}) => { const { exit, err } = await says('set rent.month 60', settings, evening); assert.equal(exit, 1); return err; };
  assert.match(await set([{ refused: 'connection-ended' }, { refused: 'connection-ended' }]), /^lease: the queue is older than 0\.18\.0 .* on the computer that keeps the queue\. Nothing changed\n$/);
  assert.match(await set(['no answer', 'no answer']), /^lease: the part of Engine Room that keeps the jobs of this computer is older .* here\. Nothing changed\n$/);
  assert.match(await set([{ unsure: null }, list()]), /^lease: no answer came\. If you changed something, nobody can say whether that was done\./);
  assert.match(await set(['no answer', 'no answer'], { form: 'no answer' }), /^lease: no answer came\./);
  const { exit, out } = await says('settings --json', ['no answer']);
  assert.deepEqual([exit, JSON.parse(out)], [1, { form: 1, refused: 'too-old' }]);
  const seen = await says('settings', ['no answer'], { form: 'no answer' });
  assert.deepEqual([seen.exit, seen.out], [1, '']);
});
test('a computer without a queue says so, and has nothing to set', async () => {
  const json = await says('settings --json', [], { mine: LONE });
  const { at: _, ...rest } = JSON.parse(json.out) as Record<string, unknown>;
  assert.deepEqual([json.exit, rest], [0, { form: 1, settings: [], hidden: 0 }]);
  const set = await says('set rent.month 60', [], { mine: LONE });
  assert.equal(set.exit, 1);
  assert.match(set.err, /there is no setting rent\.month here/);
});
test('several are typed with --try alone, and count as one', async () => {
  const set = (line: string) => { const what = typed(['set', ...line.split(' ')]); return what.do === 'set' ? what.set : what; };
  const NONE = { of: null, until: null, tries: true, from: null, json: false };
  assert.deepEqual(set('rent.day 4 rent.month 20 --try'), { id: 'rent.day', value: 4, was: null, more: [{ id: 'rent.month', value: 20, was: null }], ...NONE });
  assert.deepEqual(set('--was 3 rent.day 4 rent.month 20 --try --was 10 --json'), { id: 'rent.day', value: 4, was: 3, more: [{ id: 'rent.month', value: 20, was: 10 }], ...NONE, json: true });
  for (const line of ['rent.day 4 rent.month 20', 'rent.day 4 rent.month --try', 'rent.day rent.month --default --try', 'rent.day 4 rent.day 5 --try', 'rent.day 4 rent.month 20 --try --was 3', 'rent.day 4 --was 3 --was 4', 'rent.day 4 rent.month many --try'])
    assert.deepEqual(set(line), { do: 'wrong', wrong: { why: 'usage', of: 'set' } }, line);
  const line = 'set rent.day 4 rent.month 20 --was 3 --was 10 --try';
  const { exit, out, asked } = await says(`${line} --json`, [bytes(triedForm({ ends_at: null, costs_at_most: 20_000_000, until: null }, NOW))]);
  assert.deepEqual([exit, (JSON.parse(out) as { costs_at_most: number }).costs_at_most], [0, 20]);
  assert.deepEqual(asked, [{ together: [{ id: 'rent.day', of: null, value: 4, was: 3 }, { id: 'rent.month', of: null, value: 20, was: 10 }], until: null }]);
  assert.match((await says(line, [bytes(notSetForm('changed-meanwhile', standing('rent.month')))])).err, /^lease: somebody has changed rent\.month meanwhile\. It stands at \$40\.00\. Nothing changed\n$/);
  assert.match((await says(line, [bytes(notSetForm('unknown-setting'))])).err, /^lease: there is no setting rent\.day or rent\.month here\./);
});
test('a version that knows the settings and not several at once, or no word as a value, is named', async () => {
  for (const line of ['set rent.day 4 rent.month 20 --try', 'set rent.pace fast']) {
    assert.match((await says(line, [{ refused: 'connection-ended' }, list()])).err, /^lease: the queue is older than 0\.20\.0 and does not know such a change\. .* on the computer that keeps the queue\. Nothing changed\n$/);
    assert.match((await says(line, ['no answer', list()])).err, /^lease: the part of Engine Room that keeps the jobs of this computer is older than 0\.20\.0 .* here\. Nothing changed\n$/);
  }
  assert.match((await says('set rent.pace fast', [{ unsure: null }, list()])).err, /^lease: no answer came\./);
});
test('one of a few words is taken, shown and refused with the words that it can be', async () => {
  const pace = { ...standing('rent.most'), id: 'rent.pace', value: 'slow', row: { of: 'rented', kind: 'choice', default: 'slow', daily: true, spends: false, choices: ['slow', 'fast'] }, max: null, used: null } as unknown as ReturnType<typeof standing>;
  const wish = { until: null, was: null };
  assert.deepEqual([judged(pace, { ...wish, value: name('fast') }, NOW), judged(pace, { ...wish, value: null, was: name('slow') }, NOW)], [{ value: 'fast' }, { value: 'slow' }]);
  for (const value of [name('quick'), name('FAST'), 2, true]) assert.deepEqual(judged(pace, { ...wish, value }, NOW), { refused: 'out-of-bounds' });
  assert.deepEqual(judged(pace, { ...wish, value: name('fast'), was: name('fast') }, NOW), { refused: 'changed-meanwhile' });
  for (const [id, value] of [['rent.month', name('40')], ['rent.on', name('on')]] as const) assert.deepEqual(judged(standing(id), { ...wish, value }, NOW), { refused: 'out-of-bounds' }, id);
  const { asked, out } = await says('set rent.pace fast --was slow --json', [bytes(setForm({ ...pace, value: name('fast') }, NOW))]);
  assert.deepEqual(asked.map((one) => one && 'id' in one && [one.id, one.value, one.was]), [['rent.pace', 'fast', 'slow']]);
  const { setting } = JSON.parse(out) as { setting: Record<string, unknown> };
  assert.deepEqual([setting['kind'], setting['value'], setting['choices']], ['choice', 'fast', [{ value: 'slow', label: 'slow' }, { value: 'fast', label: 'fast' }]]);
  assert.match((await says('set rent.pace quick', [bytes(notSetForm('out-of-bounds', pace))])).err, /^lease: rent\.pace takes slow or fast, and --until .* Nothing changed\n$/);
});
