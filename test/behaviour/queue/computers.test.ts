// `computers.json` at the queue: how the first start makes it, what holds when it is wrong, and what a receiver hears of it.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Facts } from '../../../src/line/offers.ts';
import { ANVIL, HERON, KETTLE, mark, name } from '../../../sim/worlds/two-computers.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { SERVICE_KEY } from '../../../sim/things/queue.ts';
import { desk } from '../../driver/desk.ts';
import { COMPUTES, two, typed } from '../../driver/two.ts';
import { FACTS, job, LAPTOP } from '../../driver/way.ts';

const LIMIT = { do: 'limit', day: 6_000_000, month: 40_000_000, key: SERVICE_KEY } as const;
type Queue = Awaited<ReturnType<typeof desk>>;
const said = (queue: Queue) => JSON.parse(queue.place.lies('computers') ?? 'null') as { readonly computers?: Readonly<Record<string, unknown>> } | null;
const money = async (queue: Queue) => { const its = (await queue.status(KETTLE)).rented; return its && [its.on, its.limit_day, its.limit_month]; };
const DESK = { name: name('Desk'), cores: 9, alone: ANVIL };
const own = (called: string, on = ANVIL) => job(called, { may_go: { computers: [on], rented: false }, same: mark(`s${called}`) });

test('the first start makes the file of all that was said before, leaves the old one as it is, and never makes it again', async () => {
  const tuning = '{"form":1,"copies":3,"ahead":{"brook/tidebook":0.5},"rent":{"emptyMinutes":60},"computers":{"Anvil":{"jobs":3}}}';
  const queue = await desk({ self: KETTLE, tuning: '{', computers: [[HERON, { ...LAPTOP, group: DESK }], [ANVIL, { ...FACTS, group: DESK }], [KETTLE, { ...FACTS, last: true } satisfies Facts]] });
  await queue.asks.rent(KETTLE, LIMIT);
  await queue.later(10_000);
  assert.deepEqual([queue.place.lies('computers'), (await queue.status(KETTLE)).wrong_tuning], [undefined, [{ path: ['tuning.json'], why: 'wrong-value', holds: null }]], 'of a file that nobody can read nothing is made');
  queue.place.tunes(tuning);
  await queue.later(10_000); await queue.later(10_000);
  const first = { Anvil: { limits: { jobs: 3 } }, Heron: { inside: 'Anvil' }, Kettle: { takes: 'last' }, Rented: { rented: { service: 'boat', day: 6, month: 40, empty_minutes: 60 } } };
  assert.deepEqual([said(queue)?.computers, queue.place.lies('tuning'), await money(queue)], [first, tuning, [true, 6, 40]]);
  const moved = JSON.parse(queue.place.lies('moved') ?? '');
  assert.deepEqual([moved.text, moved.dropped], [queue.place.lies('computers'), [{ path: ['ahead'], why: 'gone' }, { path: ['copies'], why: 'default' }]]);
  queue.place.tunes('{"form":1,"computers":{"Anvil":{"jobs":1}}}');
  await queue.again();
  await queue.later(10_000);
  assert.deepEqual(said(queue)?.computers, first, 'the old file counts no more');
});
test('a file that nobody can read takes nothing away, also after a new start, and before the first right one nothing begins', async () => {
  const queue = await desk({ self: KETTLE });
  queue.place.sets('{"form":1,"computers":{"Anvil":{"only_for":["Osprey"]}}}');
  await queue.later(10_000);
  queue.place.sets('{\n "form": 1,\n "computers": {,}\n}');
  const wrong = [{ path: ['computers.json'], why: 'wrong-value', holds: null, line: 3 }];
  for (const again of [false, true]) {
    if (again) await queue.again();
    await queue.types(HERON, own(`j${again}`));
    await queue.later(10_000);
    assert.deepEqual([await queue.begins(ANVIL), (await queue.status(KETTLE)).wrong_tuning], [[], wrong], `after a new start: ${again}`);
  }
  const fresh = await desk({ self: KETTLE });
  const { state } = fresh.place;
  const rows = new Map([...state.rows].filter(([one]) => one !== 'beside computers'));
  state.vanishes();
  state.puts(rows);
  fresh.place.sets('{');
  await fresh.again();
  await fresh.types(HERON, own('j1'));
  await fresh.later(10_000);
  assert.deepEqual([await fresh.begins(ANVIL), (await fresh.status(KETTLE)).wrong_tuning], [[], [{ path: ['computers.json'], why: 'wrong-value', holds: null, line: 1, shuts: { on: null } }]]);
  fresh.place.sets('{"form":1}');
  await fresh.later(10_000);
  assert.equal((await fresh.begins(ANVIL)).length, 1, 'and once it is mended it goes on by itself');
});
test('a mistake in what keeps something away from a computer stops that one alone, and what runs there goes on', async () => {
  const queue = await desk({ self: KETTLE, computers: [[HERON, FACTS], [ANVIL, FACTS]] });
  await queue.types(HERON, own('j1'));
  const [run] = await queue.begins(ANVIL);
  assert.ok(run);
  queue.place.sets('{"form":1,"computers":{"Anvil":{"inside":4}}}');
  await queue.later(10_000);
  await queue.types(HERON, own('j2')); await queue.types(HERON, own('j3', HERON));
  assert.deepEqual([(await queue.tells(ANVIL)).filter(({ tell }) => tell === 'end'), (await queue.begins(ANVIL)).length, (await queue.begins(HERON)).length], [[], 0, 1]);
  assert.deepEqual((await queue.status(KETTLE)).wrong_tuning, [{ path: ['computers', 'Anvil', 'inside'], why: 'wrong-value', holds: null, line: 1, shuts: { on: 'Anvil' } }]);
});
test('a limit of money that a command sets stands in the file, and one that somebody writes there holds', async () => {
  const queue = await desk({ self: KETTLE });
  queue.place.sets('{\n  "form": 1,\n  "computers": {\n    "Anvil": { "person": "never" }\n  }\n}\n');
  await queue.later(10_000);
  await queue.asks.rent(KETTLE, LIMIT);
  await queue.asks.rent(KETTLE, { do: 'size', most: 2 });
  assert.deepEqual(said(queue)?.computers, { Anvil: { person: 'never' }, Rented: { rented: { service: 'boat', day: 6, month: 40, most: 2 } } });
  queue.place.sets((queue.place.lies('computers') ?? '').replace('"day": 6', '"day": 2.5'));
  await queue.later(10_000);
  assert.deepEqual(await money(queue), [true, 2.5, 40]);
  await queue.again();
  await queue.later(10_000);
  assert.deepEqual(await money(queue), [true, 2.5, 40]);
  queue.place.sets('{');
  assert.deepEqual(await queue.asks.rent(KETTLE, { ...LIMIT, key: null }), { refused: 'not-kept' }, 'nobody writes into a file that nobody can read');
  queue.place.sets('{"form":1}');
  await queue.later(10_000);
  assert.equal((await money(queue))?.[0], false, 'without an entry for rented ones none is rented');
});
test('a computer hears with whom it shares its processor, and while the queue is silent only the outer one works, also after a new start of both', async () => {
  const { clock, place, queue, heron, anvil } = await two({ heron: { facts: COMPUTES } });
  place.sets('{"form":1,"computers":{"Heron":{"inside":"Anvil"}}}');
  await passes(clock, 20_000);
  await queue.close();
  for (const one of [heron, anvil]) { one.receivers.at(-1)?.end(); one.serves(); }
  const [inner, outer] = [heron.types(typed('h1')), anvil.types(typed('a1'))];
  const over = await passing(clock, outer.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
  await passes(clock, 60_000);
  assert.equal(heron.really.size, 0);
  const silent = inner.states().filter((one) => one === 'queue');
  assert.ok(silent.length > 0);
  await place.begin();
  const late = await passing(clock, inner.over);
  assert.ok(typeof late === 'object' && 'what' in late && late.how === 'ran', JSON.stringify(late));
});
test('each computer hears of its own entry alone, and only what it needs while the queue is silent', async () => {
  const queue = await desk({ self: KETTLE, computers: [[HERON, FACTS], [ANVIL, FACTS], [KETTLE, FACTS]] });
  queue.place.sets('{"form":1,"computers":{"Heron":{"inside":"Anvil"},"Kettle":{"own_programs":[{"program":"modeller","memory_gb":24}]}}}');
  await queue.later(10_000);
  const group = { name: 'Anvil', cores: 12, alone: 'Anvil' };
  assert.deepEqual([HERON, ANVIL, KETTLE].map((one) => { const { changes: _, highest: __, ...rest } = queue.asks.howFar(one); return rest; }), [{ nobody_after: 10, group }, { nobody_after: 10, group }, { nobody_after: 10, own_programs: [{ program: 'modeller', memory_gb: 24 }] }]);
});
