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
  assert.deepEqual(await queue.asks.rent(KETTLE, { ...LIMIT, key: null }), { refused: 'computers-unread' }, 'nobody writes into a file that nobody can read');
  queue.place.removes('computers');
  for (const order of [{ do: 'size', most: 1 }, { ...LIMIT, key: null }, { do: 'on', until: null }] as const) assert.deepEqual(await queue.asks.rent(KETTLE, order), { refused: 'computers-not-there' }, order.do);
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

const wrongNow = async (queue: Queue) => (await queue.status(KETTLE)).wrong_tuning.map(({ path, why, holds, line, shuts }) => [path.join('.'), why, holds, line, ...shuts ? [shuts.on] : []]);
/** What a version before 0.16 leaves: it knows none of the newer rows, and keeps what was ordered there. */
function was015(queue: Queue, rent: object) {
  const { state } = queue.place;
  const rows = new Map([...state.rows].filter(([one]) => one !== 'beside computers' && one !== 'beside money').map(([one, text]) => [one, one === 'beside rent' ? JSON.stringify({ ...JSON.parse(text), ...rent }) : text] as const));
  state.vanishes();
  state.puts(rows);
}
test('a file that somebody deletes takes nothing away and is named, also after a new start', async () => {
  const queue = await desk({ self: KETTLE, tuning: '{"form":1}' });
  queue.place.sets('{"form":1,"computers":{"Anvil":{"only_for":["Osprey"]}}}');
  await queue.later(10_000);
  queue.place.removes('computers');
  for (const [nth, again] of [false, true, true].entries()) {
    if (again) await queue.again();
    await queue.later(10_000);
    await queue.types(HERON, own(`j${nth}`));
    await queue.later(10_000);
    assert.deepEqual([await queue.begins(ANVIL), await wrongNow(queue), queue.place.lies('computers')], [[], [['computers.json', 'not-there', null, undefined]], undefined], `after a new start: ${again}`);
  }
  queue.place.sets('{"form":1}');
  await queue.later(10_000);
  await queue.types(HERON, own('j9'));
  assert.deepEqual([(await queue.begins(ANVIL)).length, await wrongNow(queue)], [1, []]);
});
test('a computer that somebody has taken out stays out through the first start, every later one and the way back', async () => {
  const queue = await desk({ self: KETTLE, computers: [[HERON, FACTS], [ANVIL, FACTS], [KETTLE, FACTS]], tuning: '{"form":1,"computers":{"Anvil":{"person":"never"}}}' });
  const end = queue.clock.now() + 2 * 3_600_000;
  const out = { do: 'out', until: null, as: null, because: null } as const;
  assert.deepEqual([await queue.asks.order(ANVIL, { ...out, of: null }), await queue.asks.order(KETTLE, { ...out, of: HERON, until: end }), await queue.asks.order(KETTLE, { ...out, of: null, as: name('Notes') })], ['done', 'done', 'done']);
  await queue.types(HERON, own('j1'));
  const held = async () => (await queue.status(KETTLE)).groups.map((group) => [group.name, group.held?.map(({ by, until }) => [by, until])]);
  const was = await held();
  assert.deepEqual(was.map(([, its]) => its?.length), [1, 1, 1]);
  const older = () => { for (const one of ['computers', 'moved'] as const) queue.place.removes(one); was015(queue, {}); };
  for (const [what, before] of [['the first start', older], ['a later one', () => {}], ['after the way back and forward', () => was015(queue, {})], ['the file is gone', () => queue.place.removes('computers')]] as const) {
    before();
    await queue.again();
    await queue.later(10_000);
    assert.deepEqual([await held(), (await queue.begins(ANVIL)).length + (await queue.begins(HERON)).length + (await queue.begins(KETTLE)).length], [was, 0], what);
    if (what === 'the first start') assert.deepEqual(said(queue)?.computers?.Anvil, { person: 'never' }, 'the new file was made');
  }
  await queue.later(end - queue.clock.now());
  assert.deepEqual((await held()).filter(([, its]) => its?.length === 0).map(([of]) => of), [HERON], 'an end that was said still comes');
});
test('a name that the queue does not know is said, and holds again for nobody once it is mended', async () => {
  const queue = await desk({ self: KETTLE, computers: [[HERON, FACTS], [ANVIL, FACTS]] });
  queue.place.sets('{\n"form":1,"computers":{\n"anvil":{"only_for":["Osprey"]},\n"Heron":{"inside":"Anvli"},\n"Rented":{"rented":{"service":"boat"}}\n}}');
  await queue.later(10_000);
  assert.deepEqual(await wrongNow(queue), [['computers.anvil', 'unknown-name', null, 3], ['computers.Heron.inside', 'unknown-name', null, 4]]);
  queue.place.sets('{"form":1,"computers":{"Anvil":{"only_for":["Osprey"]},"Heron":{"inside":"Anvil"}}}');
  await queue.later(10_000);
  assert.deepEqual(await wrongNow(queue), []);
});
test('while the entry of the rented ones says what it cannot say none is rented and the one there gets nothing new, and then it goes on', async () => {
  const queue = await desk({ self: KETTLE });
  await queue.asks.rent(KETTLE, LIMIT);
  await queue.asks.order(KETTLE, { do: 'out', of: ANVIL, until: null, as: null, because: null });
  const right = queue.place.lies('computers') ?? '';
  queue.place.sets(right.replace('"rented":', '"only_for": ["Osprey"], "rented":'));
  await queue.later(10_000);
  assert.deepEqual((await wrongNow(queue)).map(([path, why, , , on]) => [path, why, on]), [['computers.Rented.only_for', 'wrong-value', 'Rented']]);
  await queue.types(HERON, job('j1', { may_go: { computers: [ANVIL], rented: true }, rent: 'default' }));
  await queue.later(10_000); await queue.later(60_000);
  assert.deepEqual([queue.place.service.boxes.length, (await money(queue))?.[0]], [0, true]);
  queue.place.sets(right);
  await queue.later(10_000); await queue.later(10_000);
  assert.equal(queue.place.service.boxes.length, 1);
});
test('money never rises by itself: after a way back and forward the lower number holds and is named, until somebody says another one', async () => {
  const queue = await desk({ self: KETTLE });
  await queue.asks.rent(KETTLE, LIMIT);
  await queue.asks.rent(KETTLE, { do: 'size', most: 3 });
  await queue.later(10_000);
  was015(queue, { limits: { day: 1_000_000, month: 50_000_000 }, wanted: 1 });
  for (const _ of [1, 2]) {
    await queue.again();
    await queue.later(10_000);
    assert.deepEqual([await money(queue), (await queue.status(KETTLE)).rented?.wanted], [[true, 1, 40], 1]);
    assert.deepEqual((await wrongNow(queue)).map(([path, why, holds]) => [path, why, holds]), [['computers.Rented.rented.day', 'more-than-set', 1], ['computers.Rented.rented.month', 'less-than-set', 40], ['computers.Rented.rented.most', 'more-than-set', 1]]);
  }
  queue.place.sets((queue.place.lies('computers') ?? '').replace('"day": 6', '"day": 5'));
  await queue.asks.rent(KETTLE, { do: 'size', most: 2 });
  await queue.later(10_000);
  assert.deepEqual([await money(queue), (await wrongNow(queue)).map(([path, why]) => [path, why])], [[true, 5, 40], [['computers.Rented.rented.month', 'less-than-set']]], 'a person wrote the one and typed the other');
});
test('a higher number that was set without the file is named as long as the lower one of the file holds', async () => {
  const queue = await desk({ self: KETTLE });
  await queue.asks.rent(KETTLE, LIMIT);
  await queue.asks.rent(KETTLE, { do: 'size', most: 1 });
  await queue.later(10_000);
  was015(queue, { limits: { day: 10_000_000, month: 40_000_000 }, wanted: 2 });
  const names = async () => (await queue.status(KETTLE)).wrong_tuning.map(({ path, why, holds, set }) => [path.at(-1), why, holds, set]);
  for (const _ of [1, 2, 3]) {
    await queue.again();
    await queue.later(10_000);
    assert.deepEqual([await money(queue), (await queue.status(KETTLE)).rented?.wanted, (await names()).toSorted()], [[true, 6, 40], 1, [['day', 'less-than-set', 6, 10], ['most', 'less-than-set', 1, 2]]]);
  }
  await queue.asks.rent(KETTLE, { ...LIMIT, key: null });
  assert.deepEqual(await names(), [['most', 'less-than-set', 1, 2]], 'whoever types the lower one means it');
  queue.place.sets((queue.place.lies('computers') ?? '').replace('"most": 1', '"most": 2'));
  await queue.later(10_000);
  assert.deepEqual([(await queue.status(KETTLE)).rented?.wanted, await names()], [2, []]);
});
test('an order writes only its own number, and one that somebody has just written stays', async () => {
  const queue = await desk({ self: KETTLE });
  await queue.asks.rent(KETTLE, LIMIT);
  await queue.later(10_000);
  const lower = (queue.place.lies('computers') ?? '').replace('"day": 6', '"day": 2');
  queue.place.sets(lower);
  await queue.asks.rent(KETTLE, { do: 'on', until: null });
  assert.deepEqual([queue.place.lies('computers'), await money(queue)], [lower, [true, 2, 40]]);
  queue.place.sets(lower.replace('"day": 2', '"day": 1'));
  await queue.asks.rent(KETTLE, { do: 'size', most: 2 });
  assert.deepEqual([said(queue)?.computers, await money(queue)], [{ Rented: { rented: { service: 'boat', day: 1, month: 40, most: 2 } } }, [true, 1, 40]]);
});
test('a mistake in how many may be rented keeps the last number, also after a new start', async () => {
  const queue = await desk({ self: KETTLE });
  await queue.asks.rent(KETTLE, LIMIT);
  const text = (most: string) => `{"form":1,"computers":{"Rented":{"rented":{"service":"boat",${most},"day":6,"month":40}}}}`;
  queue.place.sets(text('"most":1'));
  await queue.later(10_000);
  for (const most of ['"most":"1"', '"mst":1', '"most":-1', '"mots":1', '"max":1']) for (const again of [false, true]) {
    queue.place.sets(text(most));
    if (again) await queue.again();
    await queue.later(10_000);
    assert.deepEqual([(await queue.status(KETTLE)).rented?.wanted, (await wrongNow(queue)).map(([, why, holds]) => [why, holds])], [1, [[most.startsWith('"most') ? 'wrong-value' : 'unknown-field', 1]]], most);
  }
  for (const its of ['5', 'null', '["boat"]', '"boat"']) for (const again of [false, true]) {
    queue.place.sets(`{"form":1,"computers":{"Rented":{"rented":${its}}}}`);
    if (again) await queue.again();
    await queue.later(10_000);
    assert.deepEqual([await money(queue), (await queue.status(KETTLE)).rented?.wanted, await wrongNow(queue)], [[true, 6, 40], 1, [['computers.Rented.rented', 'wrong-value', 1, 1]]], its);
  }
  queue.place.sets('{"form":1,"computers":{"Rented":{"rented":{"service":"boat","dya":6,"month":40}}}}');
  await queue.later(10_000);
  assert.equal((await queue.status(KETTLE)).rented?.wanted, 3, 'a slip in the name of another field leaves most unsaid, so the default holds');
});
test('a folder that takes no file is said, what was said before holds, and a start that was cut off in between still tells its lines', async () => {
  const queue = await desk({ self: KETTLE, tuning: '{"form":1}' });
  queue.place.removes('computers'); queue.place.removes('moved');
  const { state } = queue.place;
  const rows = new Map([...state.rows].filter(([one]) => one !== 'beside computers'));
  state.vanishes(); state.puts(rows);
  queue.place.locks();
  await queue.again();
  await queue.later(10_000);
  assert.deepEqual([queue.place.lies('computers'), await wrongNow(queue)], [undefined, [['computers.json', 'not-written', null, undefined]]]);
  queue.place.locks(false);
  await queue.again();
  await queue.later(10_000);
  const moved = queue.place.lies('moved');
  assert.ok(moved && queue.place.lies('computers') && (await wrongNow(queue)).length === 0);
  const cut = new Map([...state.rows].filter(([one]) => one !== 'beside computers'));
  queue.place.removes('computers');
  state.vanishes(); state.puts(cut);
  await queue.again();
  assert.deepEqual([JSON.parse(queue.place.lies('moved') ?? '{}').text, JSON.parse(moved).text], [queue.place.lies('computers'), queue.place.lies('computers')]);
});
