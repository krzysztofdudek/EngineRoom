// What is changed from day to day, at the queue: the list for each reader, a change, what refuses it, where it stands and how it ends.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Facts } from '../../../src/line/offers.ts';
import type { Name } from '../../../src/shared/domain/texts.ts';
import type { RentOrder, SettingOrder } from '../../../src/talk/offers.ts';
import type { SetForm, SettingForm, SettingsForm, TriedForm } from '../../../src/telling/offers.ts';
import { invented, OFFER } from '../../../sim/ports/rent/renting.ts';
import { SERVICE_KEY } from '../../../sim/things/queue.ts';
import { ANVIL, HERON, KETTLE, name } from '../../../sim/worlds/two-computers.ts';
import { desk } from '../../driver/desk.ts';
import { FACTS, job, LAPTOP, OWN, read } from '../../driver/way.ts';

const LIMIT = { do: 'limit', day: 6_000_000, month: 40_000_000, key: SERVICE_KEY } as const;
const MINUTE = 60_000, HOUR = 60 * MINUTE;
const FERRIES = name('Osprey Ferries');
const FIRST = name('Rented 1');
type Queue = Awaited<ReturnType<typeof desk>>;
type Wish = Partial<Omit<SettingOrder, 'id' | 'of'>> & { readonly of?: Name };
const list = async (queue: Queue, from: Name = KETTLE): Promise<SettingsForm> => { const said = await queue.asks.settings(from, null); if ('refused' in said) throw new Error(said.refused); return JSON.parse(read(said.form)); };
const sets = async (queue: Queue, id: string, value: SettingOrder['value'], { of, ...more }: Wish = {}, from: Name = KETTLE): Promise<SetForm> => {
  const said = await queue.asks.settings(from, { id: name(id), of: of ?? null, value, until: null, was: null, tries: false, through: null, ...more });
  if ('refused' in said) throw new Error(said.refused);
  return JSON.parse(read(said.form));
};
const one = async (queue: Queue, id: string, of: Name | null = null): Promise<SettingForm> => { const found = (await list(queue)).settings.find((some) => some.id === id && some.of.name === of); assert.ok(found, id); return found; };
const value = async (queue: Queue, id: string, of: Name | null = null) => (await one(queue, id, of)).value;
const refused = (form: SetForm) => 'refused' in form ? form.refused : 'done';
const file = (queue: Queue) => JSON.parse(queue.place.lies('computers') ?? 'null') as { readonly computers: Readonly<Record<string, Record<string, unknown>>> };
const rented = (queue: Queue) => file(queue).computers['Rented']?.['rented'] as Record<string, unknown> | undefined;
const rent = async (queue: Queue, order: RentOrder, from: Name = KETTLE) => { const said = await queue.asks.rent(from, order); assert.ok(!('refused' in said), JSON.stringify(said)); };
/** What the record says of one of them, in the order in which it happened. */
const told = (queue: Queue, called: string) => queue.place.record.changes.filter((some) => some.name === called).map(({ from, to, until, word }) => [from, to, until, word.by, word.on, word.from]);
/** All that lies where the queue keeps things. */
const lies = (queue: Queue) => JSON.stringify([[...queue.place.state.rows], queue.place.lies('computers'), queue.place.record.changes, queue.place.record.words]);

/** With a limit, and with the file that the first start makes. */
async function kettle(more: Parameters<typeof desk>[0] = {}) {
  const queue = await desk({ self: KETTLE, computers: [[HERON, LAPTOP], [ANVIL, FACTS], [KETTLE, { ...FACTS, areas: [FERRIES] }]], ...more });
  queue.place.judges({ rented: [OWN], letsRent: () => true, letsRentNow: async () => true, rules: 'none' as never, looks: async () => 'may leave' });
  await rent(queue, LIMIT);
  await queue.later(10_000);
  return queue;
}
/** The same one, and time has gone on far enough for what ends then. */
const until = async (queue: Queue, at: number) => { await queue.later(at - queue.clock.now() + 1_000); };

test('the list has every setting in its order, each with its bounds, and what holds', async () => {
  const queue = await kettle();
  const { settings, hidden, form } = await list(queue);
  assert.deepEqual([form, hidden], [1, 0]);
  assert.deepEqual(settings.map(({ id, of }) => [id, of.name]), [
    ...['rent.on', 'rent.most', 'rent.day', 'rent.month', 'rent.stays'].map((id) => [id, null]),
    ...[HERON, ANVIL, KETTLE].flatMap((who) => ['in_queue', 'gives.shared', 'person'].map((id) => [id, who])),
    ['rented', FERRIES], ['rented', OWN],
  ]);
  const { set, ...month } = await one(queue, 'rent.month');
  assert.deepEqual(month, { id: 'rent.month', of: { kind: 'rented', name: null }, value: 40, default: null, kind: 'number', min: 0, max: 1000, step: 0.5, unit: 'money', currency: 'USD', decimals: 2, used: 0, spends: true, daily: true, can: true, why_not: null, until: null, then: null });
  assert.deepEqual([set?.by, set?.on, set?.from], ['person', KETTLE, null], 'the command of before is known too');
  assert.deepEqual((await one(queue, 'rent.most')).set, null, 'what nobody has changed names nobody');
  assert.deepEqual(settings.filter(({ spends }) => spends).map(({ id }) => id), ['rent.day', 'rent.month'], 'only these raise the most that can be spent');
  assert.deepEqual([await one(queue, 'rented', OWN), await one(queue, 'rented', FERRIES), await one(queue, 'gives.shared', ANVIL)].map((some) => [some.value, some.can, some.why_not]), [[true, false, 'no-effect-now'], [false, false, 'card-says-no'], [70, false, 'no-effect-now']]);
});

test('whoever may not see one hears only how many there are, and may change nothing but whether its own computer takes jobs', async () => {
  const queue = await kettle();
  const { settings, hidden } = await list(queue, HERON);
  assert.deepEqual([settings.filter(({ can }) => can).map(({ id, of }) => [id, of.name]), hidden], [[['in_queue', HERON]], 4]);
  assert.ok(!JSON.stringify(settings).includes(FERRIES));
  assert.deepEqual([settings.find(({ id }) => id === 'rent.month')?.why_not, settings.find(({ id }) => id === 'rented')?.of.name], ['may-not-steer', OWN]);
  const before = lies(queue);
  assert.ok(!JSON.stringify([await list(queue, HERON), await sets(queue, 'rent.month', 50, {}, HERON)]).includes(KETTLE), 'nor where one was set');
  assert.equal(refused(await sets(queue, 'rent.month', 50, {}, HERON)), 'may-not-steer');
  assert.equal(refused(await sets(queue, 'in_queue', false, { of: ANVIL }, HERON)), 'may-not-steer');
  assert.deepEqual(await sets(queue, 'in_queue', false, { of: KETTLE }, HERON), { form: 1, refused: 'unknown-setting' }, 'of a hidden one not even that it is there');
  assert.equal(lies(queue), before);
  assert.equal(refused(await sets(queue, 'in_queue', false, {}, HERON)), 'done');
  assert.equal(await value(queue, 'in_queue', HERON), false);
  assert.deepEqual(await queue.asks.settings(FIRST, null), { refused: 'may-not-steer' }, 'what runs on a rented one hears nothing');
});

test('each change stands where its command of before keeps it, and each goes into the record with who made it', async () => {
  const queue = await kettle();
  const until = queue.clock.now() + 3 * HOUR;
  for (const [id, to, of] of [['rent.most', 5], ['rent.day', 7.5], ['rent.month', 55.25], ['rent.stays', true], ['rent.on', false], ['person', 0, ANVIL], ['in_queue', false, ANVIL]] as const) {
    const now = await sets(queue, id, to, { ...of && { of }, through: name('page') });
    assert.ok('setting' in now && !('refused' in now), id);
    assert.deepEqual([now.setting?.value, now.setting?.set?.by, now.setting?.set?.on, now.setting?.set?.from], [to, 'person', KETTLE, 'page'], id);
  }
  assert.deepEqual([rented(queue), file(queue).computers['Anvil']], [{ service: 'boat', day: 7.5, month: 55.25, most: 5, empty_minutes: 0 }, { person: 'never' }]);
  const { rented: money, groups } = await queue.status(KETTLE);
  assert.deepEqual([money?.on, money?.wanted, money?.limit_day, money?.limit_month], [false, 5, 7.5, 55.25]);
  assert.deepEqual(groups.find((some) => some.name === ANVIL)?.held?.map(({ by }) => by), ['person']);
  const who = ['person', KETTLE, 'page'];
  assert.deepEqual([told(queue, 'rent.limit.month').at(-1), told(queue, 'rent.on').at(-1), told(queue, 'computers.Anvil.in_queue').at(-1), told(queue, 'computers.Anvil.person').at(-1)], [[40, 55.25, null, ...who], [true, false, null, ...who], [true, false, null, ...who], [null, 'never', null, ...who]]);
  await sets(queue, 'rent.month', 60, { until });
  assert.deepEqual(told(queue, 'rent.limit.month').at(-1), [55.25, 60, until, 'person', KETTLE, null]);
  for (const [id, of] of [['person', ANVIL], ['in_queue', ANVIL], ['rent.stays'], ['rent.most']] as const) assert.equal(refused(await sets(queue, id, null, of && { of })), 'done');
  assert.deepEqual([await value(queue, 'person', ANVIL), await value(queue, 'in_queue', ANVIL), await value(queue, 'rent.stays'), await value(queue, 'rent.most'), file(queue).computers['Anvil']], [10, true, false, 3, {}], 'and what holds without a word comes back');
});

test('a new start, another look at the file and another run take nothing of it back', async () => {
  const queue = await kettle();
  for (const [id, to, of] of [['rent.most', 5], ['rent.month', 55], ['rent.on', false], ['person', 25, ANVIL], ['in_queue', false, ANVIL]] as const) await sets(queue, id, to, of && { of });
  const before = (await list(queue)).settings;
  for (let times = 0; times < 2; times += 1) {
    await queue.again();
    await queue.speak();
    await queue.later(10_000);
    assert.deepEqual((await list(queue)).settings, before);
  }
});

test('a number that somebody writes into the file by hand holds from then on, and nobody is named for it', async () => {
  const queue = await kettle();
  await sets(queue, 'rent.most', 5);
  queue.place.sets((queue.place.lies('computers') ?? '').replace('"most": 5', '"most": 2'));
  await queue.later(10_000);
  const now = await one(queue, 'rent.most');
  assert.deepEqual([now.value, now.set?.by, now.set?.on], [2, null, null]);
  assert.deepEqual(told(queue, 'rent.size').at(-1)?.slice(3), [null, null, null]);
});

test('each thing that cannot be is refused with its own word, and changes nothing', async () => {
  const queue = await kettle();
  const before = lies(queue);
  const now = queue.clock.now();
  const all: readonly (readonly [string, SettingOrder['value'], Wish, string])[] = [
    ['rent.month', 1_000.5, {}, 'out-of-bounds'], ['rent.month', -1, {}, 'out-of-bounds'], ['rent.month', 10.005, {}, 'out-of-bounds'], ['rent.month', true, {}, 'out-of-bounds'], ['rent.month', null, {}, 'out-of-bounds'], ['rent.day', null, {}, 'out-of-bounds'], ['rent.on', null, {}, 'out-of-bounds'],
    ['rent.most', 2.5, {}, 'out-of-bounds'], ['rent.most', 101, {}, 'out-of-bounds'], ['rent.on', 1, {}, 'out-of-bounds'], ['person', 1_441, { of: ANVIL }, 'out-of-bounds'], ['rent.month', 50, { until: now }, 'out-of-bounds'],
    ['rent.month', 50, { was: 30 }, 'changed-meanwhile'], ['rent.on', false, { was: false }, 'changed-meanwhile'],
    ['rented', true, { of: FERRIES }, 'card-says-no'], ['rented', false, { of: OWN }, 'no-effect-now'], ['gives.shared', 50, { of: ANVIL }, 'no-effect-now'],
    ['rent.weekly', 5, {}, 'unknown-setting'], ['person', 5, { of: name('Gable') }, 'unknown-setting'], ['constructor', 5, {}, 'unknown-setting'],
  ];
  for (const [id, to, more, why] of all) {
    assert.equal(refused(await sets(queue, id, to, more)), why, `${id} ${to}`);
    assert.equal(refused(await sets(queue, id, to, { ...more, tries: true })), why, `${id} ${to}, tried`);
  }
  const late = await sets(queue, 'rent.month', 50, { was: 30 });
  assert.equal('setting' in late && late.setting?.value, 40, 'and the refusal says what holds');
  assert.equal(lies(queue), before);
  assert.equal(refused(await sets(queue, 'rent.month', 50, { was: 40 })), 'done');
});

test('before the first limit nothing of renting can be set, so nobody begins to spend from a page', async () => {
  const queue = await desk({ self: KETTLE });
  for (const [id, to] of [['rent.on', true], ['rent.most', 5], ['rent.day', 5], ['rent.month', 5], ['rent.stays', true]] as const) {
    assert.equal(refused(await sets(queue, id, to)), 'no-effect-now', id);
  }
  assert.deepEqual([await value(queue, 'rent.day'), await value(queue, 'rent.on')], [null, false]);
});

test('a file that cannot be written refuses the change, and what held holds', async () => {
  const queue = await kettle();
  queue.place.locks();
  await queue.again();
  await queue.speak();
  for (const [id, to, of] of [['rent.month', 80], ['rent.most', 9], ['rent.stays', true], ['person', 5, ANVIL]] as const) {
    const before = await value(queue, id, of ?? null);
    assert.equal(refused(await sets(queue, id, to, { ...of && { of }, until: queue.clock.now() + HOUR })), 'not-kept', id);
    const after = await one(queue, id, of ?? null);
    assert.deepEqual([after.value, after.until], [before, null], id);
  }
});

test('to try one says what would follow, and changes nothing at all', async () => {
  const queue = await kettle({ service: (now) => invented({ now, bills_at: 10 * 24 * HOUR }) });
  await queue.later(HOUR);
  const before = lies(queue);
  const tried = async (id: string, to: SettingOrder['value'], more: Wish = {}) => await sets(queue, id, to, { ...more, tries: true }) as TriedForm;
  const month = await tried('rent.month', 10);
  assert.deepEqual([month.costs_at_most, month.currency, month.ends_at], [10, 'USD', null]);
  assert.equal(Date.parse(month.until ?? ''), 10 * 24 * HOUR);
  assert.equal((await tried('rent.month', 1_000)).costs_at_most, 11 * 6, 'what the eleven days that are left may cost holds too');
  assert.equal((await tried('rent.on', false)).costs_at_most, 0);
  assert.deepEqual([(await tried('person', 5, { of: ANVIL })).costs_at_most, (await tried('in_queue', false, { of: ANVIL })).currency], [null, null]);
  assert.equal(lies(queue), before);
});

test('several that are tried at once are judged as one change, and cost more than each of them alone', async () => {
  const queue = await kettle({ service: (now) => invented({ now, bills_at: 10 * 24 * HOUR }) });
  await queue.later(HOUR);
  const tried = async (together: readonly (readonly [string, SettingOrder['value'], SettingOrder['was']?, Name?])[], until: number | null = null): Promise<SetForm> => {
    const said = await queue.asks.settings(KETTLE, { together: together.map(([id, to, was = null, of = null]) => ({ id: name(id), of, value: to, was })), until });
    if ('refused' in said) throw new Error(said.refused);
    return JSON.parse(read(said.form));
  };
  const costs = async (...all: Parameters<typeof tried>) => { const form = await tried(...all); return 'costs_at_most' in form ? form.costs_at_most : form; };
  // Six dollars a day for eleven days, and forty in the month.
  assert.deepEqual([await costs([['rent.day', 9]]), await costs([['rent.month', 80]]), await costs([['rent.day', 9], ['rent.month', 80]])], [40, 66, 80]);
  const at = queue.clock.now() + HOUR, before = lies(queue);
  assert.equal(await costs([['rent.month', 80, 40], ['rent.day', 9, 6]]), 80, 'in any order, each with its own value of before');
  assert.equal(await costs([['person', 5, null, ANVIL], ['in_queue', false, null, ANVIL]]), null);
  assert.ok(Number(await costs([['rent.day', 9], ['rent.month', 80]], at)) <= 40, 'what comes back at the end holds too');
  const late = await tried([['rent.day', 9, 6], ['rent.month', 80, 30]]);
  assert.deepEqual([refused(late), 'setting' in late && late.setting?.id], ['changed-meanwhile', 'rent.month']);
  assert.deepEqual([refused(await tried([['rent.day', 9], ['rent.month', 5_000]])), refused(await tried([['rent.weekly', 9], ['rent.month', 50]]))], ['out-of-bounds', 'unknown-setting']);
  assert.equal(lies(queue), before);
});

test('what is set until an hour goes back to what stood there, each in its own way', async () => {
  const queue = await kettle();
  await sets(queue, 'person', 25, { of: ANVIL });
  const before = [await value(queue, 'rent.most'), file(queue)];
  const at = queue.clock.now() + HOUR;
  const all = [['rent.on', false], ['rent.most', 9], ['rent.day', 2], ['rent.month', 90], ['rent.stays', true], ['person', 0, ANVIL], ['in_queue', false, ANVIL]] as const;
  const were = new Map<string, unknown>();
  for (const [id, to, of] of all) {
    were.set(id, await value(queue, id, of ?? null));
    const now = await sets(queue, id, to, { ...of && { of }, until: at });
    assert.deepEqual('setting' in now && [now.setting?.value, Date.parse(now.setting?.until ?? '')], [to, at], id);
  }
  await until(queue, at - 2 * MINUTE);
  for (const [id, to, of] of all) assert.equal(await value(queue, id, of ?? null), to, `${id} still holds`);
  await until(queue, at);
  for (const [id, , of] of all) { const now = await one(queue, id, of ?? null); assert.deepEqual([now.value, now.until], [were.get(id), null], id); }
  assert.deepEqual([await value(queue, 'rent.most'), { ...file(queue).computers['Anvil'] }], [before[0], { person: 25 }]);
  assert.deepEqual(told(queue, 'rent.limit.month').at(-1), [90, 40, null, 'program', null, null]);
  assert.deepEqual(told(queue, 'computers.Anvil.in_queue').at(-1)?.slice(0, 4), [false, true, null, 'program']);
});

test('when the hour comes while the queue is off, its next start puts back what stood there before it rents anything', async () => {
  const queue = await kettle();
  const at = queue.clock.now() + HOUR;
  await sets(queue, 'rent.month', 90, { until: at });
  await sets(queue, 'rent.most', 9, { until: at });
  queue.clock.sleeps(2 * HOUR);
  await queue.again();
  const { rented: money } = await queue.status(KETTLE);
  assert.deepEqual([money?.limit_month, money?.wanted, rented(queue)?.['month']], [40, 3, 40]);
});

test('whoever says something else meanwhile, by a command or in the file, has the last word', async () => {
  const queue = await kettle();
  const at = queue.clock.now() + HOUR;
  await sets(queue, 'rent.month', 90, { until: at });
  await rent(queue, { ...LIMIT, month: 20_000_000, key: null });
  await sets(queue, 'rent.most', 9, { until: at });
  queue.place.sets((queue.place.lies('computers') ?? '').replace('"most": 9', '"most": 1'));
  await queue.later(10_000);
  await sets(queue, 'person', 25, { of: ANVIL, until: at });
  await sets(queue, 'person', 25, { of: ANVIL });
  await sets(queue, 'in_queue', false, { of: ANVIL, until: at });
  await queue.asks.order(KETTLE, { do: 'in', of: ANVIL, as: null });
  await queue.asks.order(KETTLE, { do: 'out', of: ANVIL, until: null, as: null, because: null });
  await until(queue, at);
  assert.deepEqual([await value(queue, 'rent.month'), await value(queue, 'rent.most'), await value(queue, 'person', ANVIL), await value(queue, 'in_queue', ANVIL)], [20, 1, 25, false]);
});

test('a higher limit comes back only when somebody had set it', async () => {
  const queue = await kettle();
  const at = queue.clock.now() + HOUR;
  await sets(queue, 'rent.month', 10, { until: at });
  await until(queue, at);
  assert.equal(await value(queue, 'rent.month'), 40, 'the 40 that a person had set');
  await sets(queue, 'rent.month', 90, { until: at + 3 * HOUR });
  await sets(queue, 'rent.month', 20, { until: at + 2 * HOUR });
  await until(queue, at + 2 * HOUR);
  const now = await one(queue, 'rent.month');
  assert.deepEqual([now.value, Date.parse(now.until ?? '')], [90, at + 3 * HOUR], 'the 90, and only as long as it was meant');
  await until(queue, at + 3 * HOUR);
  assert.equal(await value(queue, 'rent.month'), 40);
  await sets(queue, 'rent.month', 90, { until: at + 4 * HOUR });
  await sets(queue, 'rent.month', 20, { until: at + 5 * HOUR });
  await until(queue, at + 4 * HOUR);
  assert.equal(await value(queue, 'rent.month'), 20, 'an end that is over before the one that holds brings nothing back');
  await until(queue, at + 5 * HOUR);
  assert.equal(await value(queue, 'rent.month'), 40);
});

/** One rented computer that runs a job. */
async function busy() {
  const queue = await kettle();
  await queue.asks.order(KETTLE, { do: 'out', of: ANVIL, until: null, as: null, because: null });
  await queue.asks.order(KETTLE, { do: 'out', of: KETTLE, until: null, as: null, because: null });
  const may = { may_go: { computers: [ANVIL], rented: true }, rent: 'default' } as const;
  await queue.types(HERON, job('j1', may));
  await queue.later(5_000);
  queue.facts.set(FIRST, { ...FACTS, cores: 4, processors: 4, areas: null, memory_mb: OFFER.sizes.default.memory_mb, memory_free_mb: 7_000 } satisfies Facts);
  queue.there.set(FIRST, []);
  await queue.later(10_000);
  const [run] = await queue.begins(FIRST);
  assert.equal(run?.mark, 'j1');
  return { queue, may };
}
test('no change and no end of one ends a job that runs', async () => {
  const { queue } = await busy();
  const at = queue.clock.now() + 2 * MINUTE;
  for (const [id, to] of [['rent.month', 0], ['rent.day', 0], ['rent.most', 0], ['rent.on', false]] as const) await sets(queue, id, to);
  await sets(queue, 'rent.on', true, { until: at });
  await queue.later(10_000);
  await until(queue, at);
  assert.deepEqual([await value(queue, 'rent.on'), (await queue.status(KETTLE)).rented?.runs.length], [false, 1]);
  assert.deepEqual((await queue.tells(FIRST)).filter((tell) => tell.tell === 'end'), []);
  assert.equal(queue.place.service.boxes[0]?.ended, null);
});
test('the status names the settings that keep the next one away, and none while one comes or nobody needs it', async () => {
  const { queue, may } = await busy();
  const mends = async () => (await queue.status(KETTLE)).rented?.mends;
  assert.deepEqual(await mends(), []);
  await sets(queue, 'rent.most', 1);
  assert.deepEqual(await mends(), [], 'no job needs another one');
  for (const more of ['j2', 'j3']) await queue.types(HERON, job(more, may));
  for (let times = 0; times < 3; times += 1) await queue.later(10_000);
  assert.deepEqual(await mends(), [{ id: 'rent.most', why: 'most-at-once', at_least: 2 }]);
  await sets(queue, 'rent.month', 0);
  await sets(queue, 'rent.on', false);
  const all = await mends();
  assert.deepEqual(all?.map(({ id, why }) => [id, why]), [['rent.on', 'off'], ['rent.most', 'most-at-once'], ['rent.month', 'money-of-the-month']]);
  for (const { id, at_least } of all ?? []) await sets(queue, id, at_least ?? true);
  await queue.later(10_000);
  assert.deepEqual([await mends(), queue.place.service.boxes.length], [[], 2], 'and what it names is enough');
});
test('the share while somebody works there can be set where it counts, and ends like the others', async () => {
  const queue = await kettle();
  queue.place.sets(JSON.stringify({ ...file(queue), all: { room: 'by-use' } }));
  await queue.later(10_000);
  const at = queue.clock.now() + HOUR;
  const before = await one(queue, 'gives.shared', ANVIL);
  assert.deepEqual([before.value, before.can], [70, true]);
  assert.equal(refused(await sets(queue, 'gives.shared', 40, { of: ANVIL })), 'done');
  assert.equal(refused(await sets(queue, 'gives.shared', 20, { of: ANVIL, until: at })), 'done');
  assert.deepEqual(file(queue).computers['Anvil'], { gives: { shared: 20 } });
  await until(queue, at);
  assert.equal(await value(queue, 'gives.shared', ANVIL), 40);
});
test('the commands of before and the page show the same, whichever of them was used', async () => {
  const queue = await kettle();
  await rent(queue, { do: 'size', most: 7 });
  await rent(queue, { do: 'off', now: false });
  await queue.asks.order(HERON, { do: 'out', of: null, until: null, as: null, because: null });
  assert.deepEqual([await value(queue, 'rent.most'), await value(queue, 'rent.on'), await value(queue, 'in_queue', HERON)], [7, false, false]);
  assert.deepEqual([(await one(queue, 'rent.most')).set?.on, (await one(queue, 'in_queue', HERON)).set?.on], [KETTLE, HERON]);
  const at = queue.clock.now() + HOUR;
  await rent(queue, { do: 'on', until: at });
  assert.equal(Date.parse((await one(queue, 'rent.on')).until ?? ''), at);
  await until(queue, at);
  assert.equal(await value(queue, 'rent.on'), false);
});
test('the value that comes back is said beside the end, in the list, after a change and when one only tries', async () => {
  const queue = await kettle();
  const at = queue.clock.now() + HOUR;
  const thens = async (id: string, to: SettingOrder['value'], more: Wish) => {
    const [tried, done] = [await sets(queue, id, to, { ...more, tries: true }) as TriedForm, await sets(queue, id, to, more)];
    return [tried.then, 'setting' in done ? done.setting?.then : done, (await one(queue, id, more.of ?? null)).then];
  };
  for (const [id, to, back, of] of [['rent.month', 90, 40], ['rent.day', 2.9, 6], ['rent.most', 9, 3], ['rent.stays', true, false], ['rent.on', false, true], ['person', 0, 10, ANVIL], ['in_queue', false, true, ANVIL]] as const)
    assert.deepEqual(await thens(id, to, { ...of && { of }, until: at }), [back, back, back], id);
  assert.deepEqual(await thens('rent.month', 20, { until: at - 10 * MINUTE }), [90, 90, 90], 'the one below it');
  assert.deepEqual(await thens('rent.month', 30, { until: null }), [null, null, null], 'without an end nothing comes back');
});
test('a value that ends in the file says what comes then, and one that somebody has changed since has no end', async () => {
  const queue = await kettle();
  const at = queue.clock.now() + HOUR;
  queue.place.sets(JSON.stringify({ ...file(queue), computers: { ...file(queue).computers, Anvil: { person: { value: 30, until: new Date(at).toISOString().replace('.000', ''), then: 15 } } } }));
  await queue.later(10_000);
  const now = await one(queue, 'person', ANVIL);
  assert.deepEqual([now.value, Date.parse(now.until ?? ''), now.then], [30, at, 15]);
  await sets(queue, 'rent.month', 90, { until: at });
  await rent(queue, { ...LIMIT, month: 20_000_000, key: null });
  const month = await one(queue, 'rent.month');
  assert.deepEqual([month.value, month.until, month.then], [20, null, null]);
  assert.equal(told(queue, 'rent.limit.month').at(-1)?.[2], null, 'and the record names no end either');
});
test('a sum is taken to the cent, whatever the stride of a button is', async () => {
  const queue = await kettle();
  for (const sum of [2.9, 0.01, 999.99]) { await sets(queue, 'rent.day', sum); assert.deepEqual([await value(queue, 'rent.day'), (await queue.status(KETTLE)).rented?.limit_day], [sum, sum]); }
});
test('the last word is the one that holds, also when it says the same value or comes before the next look at the clock', async () => {
  const queue = await kettle();
  const at = queue.clock.now() + HOUR;
  const limit = (month: number) => rent(queue, { do: 'limit', day: 6_000_000, month: month * 1_000_000, key: null });
  await sets(queue, 'rent.month', 10, { until: at });
  await limit(10);
  await sets(queue, 'rent.most', 5, { until: at });
  await rent(queue, { do: 'size', most: 5 });
  await queue.asks.order(KETTLE, { do: 'out', of: ANVIL, until: null, as: null, because: null });
  await sets(queue, 'in_queue', true, { of: ANVIL, until: at });
  await queue.asks.order(KETTLE, { do: 'in', of: ANVIL, as: null });
  assert.deepEqual([(await one(queue, 'rent.month')).until, (await one(queue, 'rent.most')).until, (await one(queue, 'in_queue', ANVIL)).until], [null, null, null]);
  await until(queue, at);
  assert.deepEqual([await value(queue, 'rent.month'), await value(queue, 'rent.most'), await value(queue, 'in_queue', ANVIL)], [10, 5, true]);
  await limit(40);
  const then = queue.clock.now() + HOUR;
  await sets(queue, 'rent.month', 30, { until: then });
  await limit(20);
  await sets(queue, 'rent.month', 15, { until: then + HOUR });
  await until(queue, then + HOUR);
  assert.equal(await value(queue, 'rent.month'), 20, 'by a command');
  const last = queue.clock.now() + HOUR;
  await sets(queue, 'rent.month', 30, { until: last });
  queue.place.sets((queue.place.lies('computers') ?? '').replace('"month": 30', '"month": 25'));
  await sets(queue, 'rent.month', 15, { until: last + HOUR });
  await until(queue, last + HOUR);
  assert.equal(await value(queue, 'rent.month'), 25, 'and by hand in the file');
  await sets(queue, 'rent.month', 10, { until: last + 3 * HOUR });
  await limit(20);
  await limit(10);
  await until(queue, last + 3 * HOUR);
  assert.equal(await value(queue, 'rent.month'), 10, 'and by two commands at once');
});
test('without the entry of the rented ones nothing of them comes back, and nothing writes it again', async () => {
  const queue = await kettle();
  const at = queue.clock.now() + HOUR;
  await sets(queue, 'rent.on', false, { until: at });
  await sets(queue, 'rent.month', 90, { until: at });
  const { Rented: _, ...computers } = file(queue).computers;
  queue.place.sets(JSON.stringify({ ...file(queue), computers }));
  await queue.later(10_000);
  await until(queue, at);
  assert.deepEqual([rented(queue), await value(queue, 'rent.on')], [undefined, false]);
});
test('whoever took a computer out before comes back into force after it was out for an hour', async () => {
  const queue = await kettle();
  const at = queue.clock.now() + HOUR;
  const tomorrow = at + 20 * HOUR;
  const now = async () => { const { value: is, until: ends, then } = await one(queue, 'in_queue', ANVIL); return [is, ends && Date.parse(ends), then]; };
  await queue.asks.order(KETTLE, { do: 'out', of: ANVIL, until: tomorrow, as: null, because: name('a talk') });
  assert.equal((await sets(queue, 'in_queue', false, { of: ANVIL, until: at, tries: true }) as TriedForm).then, false);
  await sets(queue, 'in_queue', false, { of: ANVIL, until: at });
  assert.deepEqual(await now(), [false, at, false]);
  await until(queue, at);
  assert.deepEqual(await now(), [false, tomorrow, true]);
  assert.equal((await queue.status(KETTLE)).groups.find((some) => some.name === ANVIL)?.held?.[0]?.why, 'a talk');
  for (const [to, hours] of [[false, 4], [true, 3], [false, 2]] as const) await sets(queue, 'in_queue', to, { of: ANVIL, until: at + hours * HOUR });
  const all = [];
  for (const hours of [2, 3, 4]) { all.push((await now())[0]); await until(queue, at + hours * HOUR); }
  assert.deepEqual([all, await now()], [[false, true, false], [false, tomorrow, true]], 'also out of several');
});
test('what a program says of its own pause changes only what comes back of that', async () => {
  const queue = await kettle();
  const at = queue.clock.now() + HOUR;
  const game = { of: ANVIL, as: name('game') } as const;
  await queue.asks.order(KETTLE, { do: 'out', until: null, because: null, ...game });
  await sets(queue, 'in_queue', true, { of: ANVIL, until: at });
  await queue.asks.order(KETTLE, { do: 'in', ...game });
  await until(queue, at);
  assert.equal(await value(queue, 'in_queue', ANVIL), true);
});
test('no job begins in between on a computer that stays out', async () => {
  const queue = await kettle();
  const at = queue.clock.now() + HOUR;
  await queue.asks.order(KETTLE, { do: 'out', of: ANVIL, until: null, as: null, because: null });
  await sets(queue, 'in_queue', false, { of: ANVIL, until: at });
  await queue.later(at - queue.clock.now() - 2_000);
  await queue.later(2_001);
  await queue.types(HERON, job('j1', { may_go: { computers: [ANVIL], rented: false } }));
  assert.deepEqual(await queue.begins(ANVIL), []);
});
test('what was refused as not kept does not hold later, and where nobody can promise that, it is said', async () => {
  const queue = await kettle();
  const later = async () => { await queue.again(); await queue.speak(); await queue.later(10_000); return [await value(queue, 'rent.month'), rented(queue)?.['month']]; };
  const { state } = queue.place;
  state.lacksRoomFor('beside rent');
  assert.equal(refused(await sets(queue, 'rent.month', 90)), 'not-kept');
  assert.deepEqual(await queue.asks.rent(KETTLE, { ...LIMIT, month: 80_000_000, key: null }), { refused: 'not-kept' });
  state.lacksRoomFor(null);
  assert.deepEqual(await later(), [40, 40]);
  const other = (month: number) => JSON.stringify({ ...file(queue), computers: { ...file(queue).computers, Rented: { rented: { ...rented(queue), month } } } });
  state.lacksRoomFor('beside rent');
  // Looked at, written, looked at again: by then somebody else has written the file.
  queue.place.setsAfter(READS_TO_TAKE_BACK, other(70));
  assert.equal(refused(await sets(queue, 'rent.month', 90)), 'may-still-hold');
  assert.equal(rented(queue)?.['month'], 70, 'and what that one wrote stays');
});
/** One look at the file by the order, two before it writes, one at what it wrote, and one before it takes that back. */
const READS_TO_TAKE_BACK = 5;
test('what somebody writes by hand while a change is written stays, and the change is refused', async () => {
  const queue = await kettle();
  for (const [id, to, of] of [['rent.month', 90], ['person', 5, ANVIL]] as const) {
    const written = JSON.stringify({ ...file(queue), all: { room: of ? 'by-limits' : 'by-use' } });
    queue.place.setsAfter(2, written);
    assert.equal(refused(await sets(queue, id, to, of && { of })), 'not-kept', id);
    assert.equal(queue.place.lies('computers'), written, id);
  }
});
test('whoever sets the value that holds already finds it in the file too', async () => {
  const queue = await kettle();
  queue.place.sets((queue.place.lies('computers') ?? '').replace('"month": 40', '"month": 90'));
  queue.place.state.puts(new Map([...queue.place.state.rows].filter(([row]) => row !== 'beside money')));
  await queue.again();
  await queue.speak();
  assert.deepEqual([await value(queue, 'rent.month'), rented(queue)?.['month']], [40, 90], 'the lower one holds');
  assert.equal(refused(await sets(queue, 'rent.month', 40)), 'done');
  assert.equal(rented(queue)?.['month'], 40);
});
test('when the state is damaged the ends are gone with it, and the values that the file says stay', async () => {
  const queue = await kettle();
  await sets(queue, 'person', 25, { of: ANVIL, until: queue.clock.now() + HOUR });
  queue.place.state.damages();
  await queue.again();
  await queue.speak();
  const now = await one(queue, 'person', ANVIL);
  assert.deepEqual([now.value, now.until], [25, null]);
});

test('a change that holds only while the earlier value ends then is refused once it ends at another time or never, also when it is tried', async () => {
  const queue = await kettle();
  const ends = queue.clock.now() + 3 * HOUR;
  const held = async (value: number, until: number | null, tries = false) => {
    const said = await queue.asks.settings(KETTLE, { id: name('rent.month'), of: null, value: 50, until: null, tries, through: null, held: { value, until } });
    assert.ok('form' in said);
    return refused(JSON.parse(read(said.form)) as SetForm);
  };
  assert.deepEqual([await held(40, ends), await held(30, null), await held(40, null, true)], ['changed-meanwhile', 'changed-meanwhile', 'done']);
  await sets(queue, 'rent.month', 60, { until: ends });
  const shown = (await one(queue, 'rent.month')).until;
  assert.deepEqual([await held(60, null), await held(60, null, true), await held(60, ends + 1_000)], ['changed-meanwhile', 'changed-meanwhile', 'changed-meanwhile'], 'nobody makes it lasting who did not see the end');
  assert.equal((await one(queue, 'rent.month')).until, shown);
  const all = await queue.asks.settings(KETTLE, { together: [{ id: name('rent.day'), of: null, value: 4, was: null }, { id: name('rent.month'), of: null, value: 50, held: { value: 60, until: null } }], until: null });
  assert.ok('form' in all);
  assert.equal(refused(JSON.parse(read(all.form)) as SetForm), 'changed-meanwhile');
  assert.equal(await held(60, Date.parse(shown ?? '')), 'done', 'the end as the list shows it');
  assert.deepEqual([(await one(queue, 'rent.month')).value, (await one(queue, 'rent.month')).until], [50, null]);
});
