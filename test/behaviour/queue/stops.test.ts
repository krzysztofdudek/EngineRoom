// A change of a setting is there whole or not at all, wherever the queue stops and whichever write fails: its value, its end and what comes back.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Name } from '../../../src/shared/domain/texts.ts';
import type { RentOrder, SettingOrder } from '../../../src/talk/offers.ts';
import type { SetForm, SettingsForm, TriedForm } from '../../../src/telling/offers.ts';
import { invented } from '../../../sim/ports/rent/renting.ts';
import { SERVICE_KEY } from '../../../sim/things/queue.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { ANVIL, HERON, KETTLE, name } from '../../../sim/worlds/two-computers.ts';
import { desk } from '../../driver/desk.ts';
import { FACTS, LAPTOP, read } from '../../driver/way.ts';

const HOUR = 3_600_000;
type Queue = Awaited<ReturnType<typeof desk>>;
type Value = SettingOrder['value'];
type Does = (queue: Queue, from: number) => Promise<unknown>;
const ofOne = (id: string): Name | null => id.startsWith('rent') ? null : ANVIL;
const asks = async (queue: Queue, id: string, value: Value, until: number | null, tries = false): Promise<SetForm> => {
  const said = await queue.asks.settings(KETTLE, { id: name(id), of: ofOne(id), value, until, was: null, tries, through: null });
  return 'refused' in said ? { form: 1, refused: 'not-kept' } : JSON.parse(read(said.form));
};
/** `hours` from the moment when the test began. */
const sets = (id: string, value: Value, hours: number | null = null): Does => (queue, from) => asks(queue, id, value, hours === null ? null : from + hours * HOUR);
const rent = (order: RentOrder): Does => (queue) => queue.asks.rent(KETTLE, order);
const order = (what: 'out' | 'in'): Does => (queue) => queue.asks.order(KETTLE, what === 'in' ? { do: 'in', of: ANVIL, as: null } : { do: 'out', of: ANVIL, until: null, as: null, because: null });
/** Until this hour, and the queue looks at the clock. */
const goes = (hours: number): Does => async (queue, from) => { queue.clock.sleeps(from + hours * HOUR + 1_000 - queue.clock.now()); await queue.tick(); };
const shows = async (queue: Queue, id: string) => {
  const said = await queue.asks.settings(KETTLE, null);
  if ('refused' in said) throw new Error(said.refused);
  const its = (JSON.parse(read(said.form)) as SettingsForm).settings.find((one) => one.id === id && one.of.name === ofOne(id));
  return [its?.value, its?.until, its?.then];
};
/** What holds, until when and what comes then, now and after each hour in which something ends. */
async function course(queue: Queue, id: string, from: number): Promise<string> {
  const all = [await shows(queue, id)];
  for (const hours of [1, 2, 3, 5, 8]) if (from + hours * HOUR >= queue.clock.now()) { await goes(hours)(queue, from); all.push(await shows(queue, id)); }
  return JSON.stringify(all);
}
/** The service bills in ten days. */
async function kettle() {
  const queue = await desk({ self: KETTLE, service: (now) => invented({ now, bills_at: 240 * HOUR }), computers: [[HERON, LAPTOP], [ANVIL, FACTS], [KETTLE, FACTS]] });
  await queue.asks.rent(KETTLE, { do: 'limit', day: 6_000_000, month: 40_000_000, key: SERVICE_KEY });
  await queue.later(10_000);
  return queue;
}
const plays = async (all: readonly Does[]) => { const queue = await kettle(), from = queue.clock.now(); for (const one of all) await one(queue, from); return { queue, from }; };

type Case = readonly [what: string, id: string, before: readonly Does[], change: Does];
const month = (value: number, hours: number | null = null) => sets('rent.month', value, hours);
const CASES: readonly Case[] = [
  ['40 for good over a 90', 'rent.month', [month(90, 5)], month(40)],
  ['a limit by its own command', 'rent.month', [month(90, 5)], rent({ do: 'limit', day: 6_000_000, month: 40_000_000, key: null })],
  ['60 for longer', 'rent.month', [month(90, 5)], month(60, 8)],
  ['20 for less', 'rent.month', [month(90, 5)], month(20, 2)],
  ['the first end', 'rent.month', [], month(90, 5)],
  ['the same for good', 'rent.month', [month(90, 5)], month(90)],
  ['the end of the 20', 'rent.month', [month(90, 5), month(20, 2)], goes(2)],
  ['the end of the 90', 'rent.month', [month(90, 5)], goes(5)],
  ['the end of both', 'rent.month', [month(90, 3), month(20, 2)], goes(3)],
  ['renting off for good', 'rent.on', [sets('rent.on', false), sets('rent.on', true, 5)], rent({ do: 'off', now: false })],
  ['renting off for a while', 'rent.on', [], sets('rent.on', false, 2)],
  ['renting off within an on', 'rent.on', [sets('rent.on', false), sets('rent.on', true, 5)], sets('rent.on', false, 2)],
  ['the end of renting', 'rent.on', [sets('rent.on', false), sets('rent.on', true, 5)], goes(5)],
  ['a computer out for good', 'in_queue', [order('out'), sets('in_queue', true, 5)], order('out')],
  ['a computer in for good', 'in_queue', [order('out'), sets('in_queue', true, 5)], order('in')],
  ['a computer in for a while', 'in_queue', [order('out')], sets('in_queue', true, 5)],
  ['the end of a computer that is in', 'in_queue', [order('out'), sets('in_queue', true, 5)], goes(5)],
  ['rent.stays for good', 'rent.stays', [sets('rent.stays', true, 5)], sets('rent.stays', false)], ['person for good', 'person', [sets('person', 25, 5)], sets('person', 10)],
  ...([['rent.day', 9, 2.9], ['rent.most', 9, 1], ['rent.stays', true, false], ['person', 25, 0]] as const).flatMap(([id, high, low]): readonly Case[] => [
    [`${id} for less`, id, [sets(id, high, 5)], sets(id, low, 2)], [`the end of ${id}`, id, [sets(id, high, 5)], goes(5)],
  ]),
];
/** What holds without the change, and what holds with all of it, when nothing goes wrong. */
async function bothOf([, id, before, change]: Case) {
  const old = await plays(before), next = await plays([...before, change]);
  // An end that came is the same moment for both, and what was before goes on to it with the next start.
  if (next.queue.clock.now() > old.queue.clock.now()) await goes((next.queue.clock.now() - old.from - 1_000) / HOUR)(old.queue, old.from);
  return [await course(old.queue, id, old.from), await course(next.queue, id, next.from)] as const;
}
/** The same for whatever goes wrong afterwards, so it is worked out once. */
const courses = new Map<Case, ReturnType<typeof bothOf>>();
/** Each write of one change in turn. It gives how often what was before held, and how often what was after. */
async function tries(one: Case, then: 'stops' | 'fails' | 'full') {
  const [what, id, before, change] = one;
  const both = courses.get(one) ?? bothOf(one);
  courses.set(one, both);
  const [was, is] = await both;
  const found = { before: 0, after: 0 };
  for (let left = 0; left < 40; left += 1) {
    const { queue, from } = await plays(before);
    queue.place.afterWrites(left, then);
    const answer = JSON.stringify(await change(queue, from)) ?? '';
    if (queue.place.lets !== null && queue.place.lets > 0) { assert.ok(left > 0, `${what}: nothing was written`); return found; }
    queue.place.afterWrites(null);
    await queue.again();
    await queue.tick();
    const now = await course(queue, id, from);
    assert.ok(now === is || now === was, `${what}, ${then} after ${left}: ${now}\nwas ${was}\nis  ${is}`);
    if (then !== 'stops' && answer.includes('"not-kept"')) assert.equal(now, was, `${what}, ${then} after ${left}: it was refused`);
    if (then !== 'stops' && answer.includes('"setting"') && !answer.includes('"refused"')) assert.equal(now, is, `${what}, ${then} after ${left}: it was answered as done`);
    found[now === is ? 'after' : 'before'] += 1;
  }
  throw new Error(`${what} writes without an end`);
}
for (const [then, says] of [['stops', 'the queue stops'], ['fails', 'one write fails'], ['full', 'each write fails from then on']] as const) {
  test(`what was before or what is after holds whole when ${says}, at each write of a change and of an end`, async () => {
    for (const one of CASES) { const { before, after } = await tries(one, then); assert.ok(before + after > 2, one[0]); }
  });
}

test('the queue that is asked to close ends a change under way first, and a change behind that is refused', async () => {
  for (const [id, high, low] of [['rent.month', 90, 20], ['person', 25, 5]] as const) for (let steps = 0; steps < 120; steps += 6) {
    const { queue, from } = await plays([sets(id, high, 5)]);
    const [change, behind] = [sets(id, low, 2)(queue, from), steps % 12 ? sets(id, high + 1)(queue, from) : null];
    for (let step = 0; step < steps; step += 1) await Promise.resolve();
    await queue.again();
    const [done, more] = [await change, await behind].map((one) => one !== null && 'setting' in (one as SetForm) && !('refused' in (one as SetForm)));
    const [value, until] = await shows(queue, id);
    assert.deepEqual([value, until === null], more ? [high + 1, true] : done ? [low, false] : [high, false], `${id} after ${steps} steps`);
  }
});

const RUNS = 6;
/** The last word holds until its end, then the one before it as long as that was meant, and a word for good forgets all. */
type Model = readonly { readonly value: Value; readonly until: number }[];
const says = (model: Model, value: Value, until: number): Model => [...model.filter((one) => one.until > until), { value, until }];
const holds = (model: Model, now: number) => { const all = model.filter(({ until }) => until > now), [next, last] = all.slice(-2); return JSON.stringify(last && next ? [last.value, last.until, next.value] : [next?.value, null, null]); };
test('whatever is said one after the other, with stops in between, it holds as a plain model says', async () => {
  const chance = chanceOf(18);
  const pick = <T>(all: readonly T[]): T => all[chance(all.length)] as T;
  const VALUES: Readonly<Record<string, readonly Exclude<Value, null>[]>> = { 'rent.month': [20, 40, 60, 90], 'rent.most': [1, 3, 9], 'rent.on': [true, false], person: [0, 10, 25], in_queue: [true, false] };
  const ids = Object.keys(VALUES);
  for (let run = 0; run < RUNS; run += 1) {
    const { queue, from } = await plays([]);
    /** More than one while nobody can see yet which of two came to stand. */
    let can: readonly Readonly<Record<string, Model>>[] = [Object.fromEntries(([['rent.month', 40], ['rent.most', 3], ['rent.on', true], ['person', 10], ['in_queue', true]] as const).map(([id, value]) => [id, [{ value, until: Infinity }]]))];
    const told: string[] = [];
    for (let nth = 0, hour = 0; nth < 25; nth += 1) {
      const isStopped = chance(5) < 2;
      if (isStopped) queue.place.afterWrites(chance(7), pick(['stops', 'fails', 'full'] as const));
      if (chance(4) === 0) { hour += 1; told.push(`hour ${hour}`); await goes(hour)(queue, from); } else {
        const id = pick(ids), value = pick(VALUES[id] ?? []), hours = chance(3) === 0 ? null : hour + 1 + chance(5);
        told.push(`${id} ${value} ${hours}${isStopped ? ' stopped' : ''}`);
        await sets(id, value, hours)(queue, from);
        const next = can.map((one) => ({ ...one, [id]: says(one[id] ?? [], value, hours === null ? Infinity : from + hours * HOUR) }));
        can = isStopped ? [...can, ...next] : next;
      }
      if (isStopped) { queue.place.afterWrites(null); await queue.again(); await queue.tick(); }
      const now = Object.fromEntries(await Promise.all(ids.map(async (id) => { const [value, until, then] = await shows(queue, id); return [id, JSON.stringify([value, until && Date.parse(until as string), then])] as const; })));
      can = can.filter((one) => ids.every((id) => holds(one[id] ?? [], queue.clock.now()) === now[id]));
      assert.ok(can.length, `run ${run}: ${told.join(', ')}: ${JSON.stringify(now)}`);
    }
  }
});

test('to try one that holds for a while reckons with what comes back, and with what else ends', async () => {
  const { queue, from } = await plays([]);
  await queue.later(10 * 60_000);
  const tried = async (id: string, value: Value, hours: number | null = null) => await asks(queue, id, value, hours === null ? null : from + hours * HOUR, true) as TriedForm;
  const all = (await tried('rent.month', 40)).costs_at_most;
  assert.equal(all, 40);
  for (const [id, low] of [['rent.month', 1], ['rent.day', 1], ['rent.on', false], ['rent.most', 0]] as const) assert.equal((await tried(id, low, 1)).costs_at_most, all, id);
  assert.deepEqual([(await tried('rent.month', 1)).costs_at_most, (await tried('rent.on', false)).costs_at_most], [1, 0], 'for good it is less');
  await asks(queue, 'rent.month', 20, null);
  assert.equal((await tried('rent.month', 30, 5)).costs_at_most, 20, 'the days that are left of a higher one count only as far as it lasts');
});

test('a third number that somebody writes before the next start, and a file that nobody can read then, leave no higher limit for good', async () => {
  // The first write keeps the last good text of the file, the second the note of the change, and the third is the file.
  const cut = async (written: (text: string) => string, writes = 2) => {
    const { queue, from } = await plays([month(90, 5)]);
    queue.place.afterWrites(writes);
    await month(20, 2)(queue, from);
    const text = queue.place.lies('computers') ?? '';
    queue.place.sets(written(text));
    await queue.again();
    await queue.tick();
    return { queue, from, text };
  };
  for (const [third, then] of [[60, 40], [30, 30]] as const) {
    const { queue } = await cut((text) => text.replace('"month": 90', `"month": ${third}`));
    assert.deepEqual([await shows(queue, 'rent.month'), /"month": (\d+)/.exec(queue.place.lies('computers') ?? '')?.[1]], [[then, null, null], `${then}`]);
  }
  for (const writes of [2, 3]) {
    const { queue, from, text } = await cut(() => '{ "computers": ', writes);
    queue.place.sets(text);
    await queue.tick();
    for (const [hours, value] of [[2, 90], [5, 40]] as const) { await goes(hours)(queue, from); assert.equal((await shows(queue, 'rent.month'))[0], value, `${writes}, after ${hours}`); }
  }
});
