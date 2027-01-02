import assert from 'node:assert/strict';
import test from 'node:test';
import type { Facts } from '../../../src/line/offers.ts';
import type { Name } from '../../../src/shared/domain/texts.ts';
import { toReceiver, type RentOrder } from '../../../src/talk/offers.ts';
import type { RentForm } from '../../../src/telling/offers.ts';
import { invented, OFFER } from '../../../sim/ports/rent/renting.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { placeForQueue, plainComputer, SERVICE_KEY } from '../../../sim/things/queue.ts';
import { keyOf } from '../../../src/talk/domain/key.ts';
import { ANVIL, HERON, KETTLE, mark, name } from '../../../sim/worlds/two-computers.ts';
import { desk } from '../../driver/desk.ts';
import { OWN } from '../../driver/typing.ts';
import { begun, DOES, FACTS, job, LAPTOP, read } from '../../driver/way.ts';

const FIRST = name('Rented 1');
const LIMIT = { do: 'limit', day: 6_000_000, month: 40_000_000, key: SERVICE_KEY } as const;
const RENTED: Facts = { ...FACTS, cores: 4, processors: 4, areas: null, memory_mb: OFFER.sizes.default.memory_mb, memory_free_mb: 7_000 };
const may = { may_go: { computers: [ANVIL], rented: true }, rent: 'default' } as const;
/** The cards where the queue is kept say so too. */
const lets = ({ person }: Awaited<ReturnType<typeof begun>>['place']) => { person.files.set('/home/alice/cards/own.json', { text: JSON.stringify({ ...OWN, rented: true }) }); };
type Queue = Awaited<ReturnType<typeof desk>>;
const rents = async (queue: Queue, of: Name, order: RentOrder | null) => { const said = await queue.asks.rent(of, order); return 'refused' in said ? said : (JSON.parse(read(said.form)) as RentForm).rented; };

/** Anvil is taken out, so whatever may go to a rented computer has no other. The queue is kept on Kettle. */
async function full(more: Parameters<typeof desk>[0] = {}) {
  const queue = await desk({ self: KETTLE, ...more });
  await rents(queue, KETTLE, LIMIT);
  await queue.asks.order(KETTLE, { do: 'out', of: ANVIL, until: null, as: null, because: null });
  return queue;
}
/** One that was rented has come up and speaks from now on. */
async function comes(queue: Queue, one = FIRST) { queue.facts.set(one, RENTED); queue.there.set(one, []); await queue.later(10_000); }

test('nothing is rented before a person has set a limit, and the first limit asks for the key of the service', async () => {
  const queue = await desk({ self: KETTLE });
  await queue.types(HERON, job('j1', may));
  await queue.later(60_000);
  assert.deepEqual([queue.place.service.said, await rents(queue, KETTLE, null)], [[], null], 'nobody has spoken to the service');
  assert.deepEqual(await rents(queue, KETTLE, { do: 'on', until: null }), { refused: 'no-limit' });
  assert.deepEqual(await rents(queue, KETTLE, { ...LIMIT, key: null }), { refused: 'needs-key' });
  assert.equal(await rents(queue, KETTLE, null), null, 'and the limit was not kept');
  const now = await rents(queue, KETTLE, LIMIT);
  assert.ok(now && !('refused' in now));
  assert.deepEqual([now.on, now.limit_day, now.limit_month, now.spent_today, now.why_not, now.areas], [true, 6, 40, 0, null, ['Own work']]);
  assert.ok(!('refused' in (await rents(queue, KETTLE, { ...LIMIT, day: 7_000_000, key: null }) ?? {})), 'a later one needs none');
});

test('only where the queue is kept can somebody rent, and whoever may not see an area hears nothing of the money', async () => {
  const queue = await full({ computers: [[HERON, LAPTOP], [ANVIL, { ...FACTS, areas: [name('Osprey Ferries')] }]] });
  await queue.types(HERON, job('j1', may));
  for (const order of [LIMIT, { do: 'on', until: null }, { do: 'off', now: true }] as const) for (const who of [HERON, ANVIL]) assert.deepEqual(await rents(queue, who, order), { refused: 'may-not-steer' });
  const seen = await rents(queue, HERON, null);
  assert.ok(seen && 'limit_day' in seen && seen.limit_day === 6 && seen.on);
  assert.deepEqual(await rents(queue, ANVIL, null), { refused: 'may-not-steer' });
  assert.deepEqual([(await queue.status(HERON)).rented?.limit_day, (await queue.status(ANVIL)).rented], [6, null]);
});

test('a job that no other computer takes goes to a rented one, which leaves a quarter of an hour after nobody needs it', async () => {
  const queue = await full();
  const { service } = queue.place;
  await queue.types(HERON, job('j1', may));
  await queue.later(5_000);
  assert.deepEqual(service.boxes.map(({ comes_as }) => comes_as.name), [FIRST]);
  assert.equal((await queue.tells(HERON)).find((tell) => tell.tell === 'waits')?.renting, 'comes');
  await comes(queue);
  const [run] = await queue.begins(FIRST);
  assert.equal(run?.mark, 'j1');
  assert.ok(!('refused' in await queue.asks.work(FIRST, mark('j1'))), 'it gets the code');
  const status = await queue.status(KETTLE);
  assert.deepEqual([status.groups.map((one) => one.name), status.rented?.works, status.rented?.runs.map(({ on }) => on)], [['Anvil'], 1, [FIRST]], 'and stands in no group');
  await queue.ends(FIRST, run as NonNullable<typeof run>);
  await queue.later(5_000); await queue.later(5_000);
  assert.ok(service.isThere(service.boxes[0] as never));
  for (let at = 0; at < 93; at += 1) { await queue.says(FIRST); await queue.later(10_000); }
  assert.ok(!service.isThere(service.boxes[0] as never));
  const now = await rents(queue, KETTLE, null);
  assert.ok(now && 'computers' in now && now.computers === 0 && now.spent_today > 0);
});

test('a rented computer lets no project go first or keep off a computer, ends no such word and hears of none', async () => {
  const queue = await full();
  const project = name('brook/harbour');
  await queue.types(HERON, job('j1', { ...may, project }));
  await queue.later(5_000);
  await comes(queue);
  const word = { project, lies_here: true }, until = queue.clock.now() + 3_600_000;
  const avoid = { do: 'avoid', ...word, until, because: name('films'), anyway: true } as const;
  await queue.asks.order(KETTLE, { do: 'project-first', ...word, until: null, ends: false });
  await queue.asks.order(KETTLE, { ...avoid, of: ANVIL });
  const words = async () => { const { first, avoids, pause, groups } = await queue.status(KETTLE); return { first, avoids, pause, modes: groups.map((one) => one.mode) }; };
  const before = await words();
  assert.deepEqual([before.first?.project, before.avoids?.length], [project, 1]);
  for (const order of [
    { do: 'project-first', ...word, project: name('brook/tidebook'), until, ends: false }, { do: 'project-first', ...word, until: null, ends: true },
    { ...avoid, of: ANVIL }, { ...avoid, of: FIRST }, { do: 'avoid-ends', ...word, of: ANVIL },
    { do: 'pause', until: null, because: null }, { do: 'go-on' }, { do: 'mode', of: FIRST, is: 'full', until: null },
  ] as const) assert.deepEqual(await queue.asks.order(FIRST, order), { refused: 'may-not-steer' }, order.do);
  assert.deepEqual(await words(), before);
});
test('a job whose project keeps off a rented computer says so of that one too', async () => {
  const queue = await full();
  const project = name('brook/harbour');
  await queue.types(HERON, job('j1', { ...may, project }));
  await queue.later(5_000);
  await comes(queue);
  assert.equal(await queue.asks.order(KETTLE, { do: 'avoid', of: FIRST, project, until: queue.clock.now() + 3_600_000, because: name('films'), anyway: true, lies_here: false }), 'done');
  assert.deepEqual((await queue.tells(HERON)).flatMap((tell) => tell.tell === 'waits' ? tell.reasons.flatMap(({ on, why }) => why === 'kept-off' ? [on] : []) : []), [FIRST]);
});

test('after off --now, and at the hour that was named, a job is back in the queue', async () => {
  for (const ends of ['off', 'hour'] as const) {
    const queue = await full();
    if (ends === 'hour') await rents(queue, KETTLE, { do: 'on', until: queue.clock.now() + 30 * 60_000 });
    await queue.types(HERON, job('j1', may));
    await queue.later(5_000);
    await comes(queue);
    assert.equal((await queue.begins(FIRST)).length, 1);
    if (ends === 'off') await rents(queue, KETTLE, { do: 'off', now: true }); else for (let at = 0; at < 200; at += 1) await queue.later(10_000);
    assert.ok(!queue.place.service.isThere(queue.place.service.boxes[0] as never), ends);
    assert.deepEqual((await queue.status(KETTLE)).rented?.on, false, ends);
    assert.ok(!(await queue.tells(HERON)).some((tell) => tell.tell === 'begun'), ends);
  }
});

test('off --now answers when the service has ended them, and names those of which it has not said so', async () => {
  const queue = await full();
  await queue.types(HERON, job('j1', may));
  await queue.later(5_000);
  await comes(queue);
  queue.place.service.deaf = true;
  const deaf = await rents(queue, KETTLE, { do: 'off', now: true });
  assert.ok(deaf && 'there' in deaf);
  assert.deepEqual([deaf.on, deaf.there], [false, [FIRST]]);
  queue.place.service.deaf = false;
  await queue.later(30_000);
  const gone = await rents(queue, KETTLE, { do: 'off', now: true });
  assert.ok(gone && 'there' in gone);
  assert.deepEqual([gone.there, queue.place.service.boxes.filter((box) => queue.place.service.isThere(box))], [[], []]);
});

test('off --now does not answer before the service, so what it has ended at once is not named as left', async () => {
  const queue = await full();
  await queue.types(HERON, job('j1', may));
  await queue.later(5_000);
  await comes(queue);
  assert.equal(queue.place.service.boxes.length, 1);
  const gone = await rents(queue, KETTLE, { do: 'off', now: true });
  assert.deepEqual([gone && 'there' in gone && gone.there, queue.place.service.boxes.filter((box) => queue.place.service.isThere(box))], [[], []]);
});

test('the key of the service, the limits and the rented computers outlive the program of the queue, and tidying leaves them', async () => {
  const queue = await full();
  await queue.types(HERON, job('j1', may));
  await queue.later(5_000);
  await comes(queue);
  await queue.begins(FIRST);
  await queue.again();
  for (let at = 0; at < 70; at += 1) await queue.later(10_000);
  assert.equal(queue.place.service.boxes.length, 1);
  const now = await rents(queue, KETTLE, { ...LIMIT, day: 5_000_000, key: null });
  assert.ok(now && 'limit_day' in now && now.limit_day === 5 && now.computers === 1 && now.stopped === null);
  assert.deepEqual((await queue.status(KETTLE)).rented?.runs.map(({ number }) => number), [1]);
});

test('a key that the service refuses stops renting, and the next limit asks for another one', async () => {
  const queue = await desk({ self: KETTLE });
  const wrong = await rents(queue, KETTLE, { ...LIMIT, key: 'another-key-EXAMPLE' as typeof SERVICE_KEY });
  assert.ok(wrong && 'stopped' in wrong && wrong.stopped === 'refuses-key' && wrong.why_not === 'stopped');
  assert.deepEqual((await queue.status(KETTLE)).unusual.map(({ what, ends }) => [what, ends]), [['renting-stopped', 'needs-a-person']]);
  assert.deepEqual(await rents(queue, KETTLE, { ...LIMIT, key: null }), { refused: 'needs-key' });
  const right = await rents(queue, KETTLE, LIMIT);
  assert.ok(right && 'stopped' in right && right.stopped === null && right.why_not === null);
});

const OLD = 'beside rent service';
const OTHER = 'another-key-EXAMPLE';
const OWED = 'beside rent wipe';
/** The version before has left its key in the state, and the queue begins on that. */
async function older(queue: Queue, key: string = SERVICE_KEY) { const { state } = queue.place; state.puts(new Map([...state.rows, [OLD, key]])); await queue.again(); }
const stopped = async (queue: Queue) => { const now = await rents(queue, KETTLE, null); assert.ok(now && 'stopped' in now); return now.stopped; };

test('the key lies in its file alone, and nothing that the queue keeps, tells or answers holds it', async () => {
  const queue = await full();
  await queue.types(HERON, job('j1', may));
  await queue.later(60_000);
  const { state, service_key } = queue.place;
  assert.equal(service_key.text, `${SERVICE_KEY}\n`);
  const form = await queue.asks.rent(KETTLE, null);
  assert.ok('form' in form);
  const all = [...[...state.rows].flat(), read(form.form), JSON.stringify([await queue.status(KETTLE), await queue.report(KETTLE), queue.stirred])];
  assert.ok(all.every((one) => !one.includes(SERVICE_KEY)));
});

test('a key that is written into the file counts without an order: at the first limit, and after the service has refused another one', async () => {
  const queue = await desk({ self: KETTLE });
  const { service_key } = queue.place;
  service_key.puts(`  ${SERVICE_KEY}\n\n`);
  const first = await rents(queue, KETTLE, { ...LIMIT, key: null });
  assert.ok(first && 'stopped' in first && first.stopped === null);
  service_key.puts(OTHER);
  await queue.later(600_000);
  assert.equal(await stopped(queue), 'refuses-key');
  service_key.puts(SERVICE_KEY);
  await queue.later(60_000);
  assert.equal(await stopped(queue), null);
});

test('without a file that holds a key and is closed to others nothing is rented, and the queue says that the key is refused', async () => {
  for (const spoils of [(at: Queue['place']['service_key']) => at.puts(null), (at) => at.puts(''), (at) => at.puts('two words'), (at) => at.puts(SERVICE_KEY, true), (at) => at.fails('could not ask')] satisfies ((at: Queue['place']['service_key']) => void)[]) {
    const queue = await full();
    spoils(queue.place.service_key);
    await queue.later(600_000);
    await queue.types(HERON, job('j1', may));
    await queue.later(60_000);
    assert.deepEqual([await stopped(queue), queue.place.service.boxes.length], ['refuses-key', 0]);
    assert.deepEqual(await rents(queue, KETTLE, { ...LIMIT, key: null }), { refused: 'needs-key' });
  }
});

test('a key that cannot be written changes no limit', async () => {
  for (const [how, refused] of [['no-room', 'not-kept'], ['could not ask', 'rent-fault']] as const) {
    const queue = await desk({ self: KETTLE });
    queue.place.service_key.fails(how);
    assert.deepEqual(await rents(queue, KETTLE, LIMIT), { refused });
    assert.deepEqual([await rents(queue, KETTLE, null), queue.place.service_key.text], [null, null]);
  }
});

test('a key that an older version has left in the state takes the place of whatever the file holds, and goes from the state only then', async () => {
  const queue = await full();
  const { state, service_key } = queue.place;
  for (const [text, open] of [[null, false], ['', false], ['two words', false], [OTHER, false], [SERVICE_KEY, true]] as const) {
    service_key.puts(text, open);
    await older(queue);
    assert.deepEqual([state.rows.has(OLD), service_key.text, 'key' in Object(await service_key.file.read())], [false, `${SERVICE_KEY}\n`, true], `${text}`);
  }
  service_key.puts(OTHER);
  await older(queue, 'two words');
  assert.deepEqual([state.rows.has(OLD), service_key.text], [false, OTHER], 'what is no key only goes');
});

test('while the key cannot move into its file the one in the state is used, and a new one takes the place of both', async () => {
  for (const how of ['no-room', 'could not ask'] as const) {
    const queue = await full();
    const { state, service_key } = queue.place;
    service_key.puts(null);
    service_key.fails(how);
    await older(queue);
    await queue.later(600_000);
    assert.deepEqual([state.rows.get(OLD), service_key.text, await stopped(queue)], [SERVICE_KEY, null, null], how);
    service_key.fails(null);
    await queue.later(10_000);
    assert.deepEqual([state.rows.has(OLD), service_key.text], [false, `${SERVICE_KEY}\n`]);
    service_key.fails(how);
    await older(queue, OTHER);
    service_key.fails(null);
    await rents(queue, KETTLE, LIMIT);
    await queue.later(10_000);
    assert.deepEqual([state.rows.has(OLD), service_key.text], [false, `${SERVICE_KEY}\n`], 'the older one does not come back');
  }
});

test('a file that cannot be written anew without the key is tried again each hour and at each start', async () => {
  const queue = await full();
  const { state } = queue.place;
  state.cannotWipe(true);
  await older(queue);
  const tried = state.wipes;
  assert.deepEqual([state.rows.has(OLD), state.rows.get(OWED), tried], [false, '', 1]);
  await queue.later(10_000); await queue.later(10_000);
  assert.equal(state.wipes, tried, 'not with every look at the clock');
  await queue.again();
  assert.equal(state.wipes, tried + 1);
  state.cannotWipe(false);
  await queue.later(3_600_000);
  assert.deepEqual([state.wipes, state.rows.has(OWED)], [tried + 2, false]);
  await queue.later(3_600_000);
  assert.equal(state.wipes, tried + 2, 'and it is done');
});

test('whoever orders waits ten seconds at the most for a service that does not answer', async () => {
  let isSlow = true;
  const queue = await desk({ self: KETTLE, service: (now) => invented({ now, waits: () => isSlow ? new Promise(() => {}) : Promise.resolve() }) });
  const before = queue.clock.now();
  const now = await passing(queue.clock, rents(queue, KETTLE, LIMIT));
  assert.equal(queue.clock.now() - before, 10_000);
  assert.ok(now && 'why_not' in now && now.why_not === 'unknown-money');
  isSlow = false;
});

test('a rented computer hands in no job, tells of none that it began, and shares no processor', async () => {
  const queue = await full();
  await queue.types(HERON, job('j1', may));
  await queue.later(5_000);
  await comes(queue);
  assert.deepEqual(await queue.types(FIRST, job('evil', { may_go: { computers: [ANVIL], rented: false } })), { refused: 'may-not-steer' });
  queue.facts.set(FIRST, { ...RENTED, group: { name: ANVIL, cores: 1, alone: FIRST }, last: true, areas: [name('Own work')] });
  await queue.says(FIRST);
  const [anvil] = (await queue.status(KETTLE)).groups;
  assert.deepEqual([anvil?.cores, anvil?.computers.map((one) => one.name)], [FACTS.cores, [ANVIL]]);
  for (const said of [await queue.asks.status(FIRST), await queue.asks.report(FIRST, 0)]) assert.deepEqual(said, { refused: 'may-not-steer' }, 'and reads nothing of anybody, whatever a card shows to others');
  assert.deepEqual(await queue.asks.order(FIRST, { do: 'out', of: ANVIL, until: null, as: null, because: null }), { refused: 'unknown-computer' });
});

test('what the file of before said of renting counts, and a mistake in it is named as left out', async () => {
  const queue = await full({ tuning: JSON.stringify({ form: 1, rent: { most: 1, waitSeconds: 'soon' } }) });
  await queue.types(HERON, job('j1', { ...may, project: name('brook/one'), same: mark('s1') }));
  await queue.types(HERON, job('j2', { ...may, project: name('brook/two'), same: mark('s2') }));
  await queue.later(5_000); await queue.later(5_000);
  assert.equal(queue.place.service.boxes.length, 1);
  assert.deepEqual((await queue.status(KETTLE)).wrong_tuning, [], 'the mistake did not come along');
  assert.deepEqual(JSON.parse(queue.place.lies('moved') ?? '').dropped, [{ path: ['rent', 'waitSeconds'], why: 'wrong' }]);
  const waits = (await queue.tells(HERON)).flatMap((tell) => tell.tell === 'waits' ? [tell.renting] : []);
  assert.deepEqual(waits, ['comes', 'most-at-once']);
});

test('a rented computer comes in with the key it was given, and nobody does with another one', async () => {
  const { clock, place, heron, anvil } = await begun({ self: HERON });
  lets(place);
  assert.ok('form' in (await passing(clock, heron.queue.rent(LIMIT)) as object));
  await passing(clock, heron.queue.order({ do: 'out', of: ANVIL, until: null, as: null, because: null }));
  const typed = heron.types(job('j1', may), new Uint8Array([1, 2, 3]));
  await passes(clock, 30_000);
  const [box] = place.service.boxes;
  assert.ok(box);
  const as = (key: Uint8Array) => ({ ...place, net: { ...place.net, from: (of: Name) => place.net.from(of, undefined, { key: keyOf(key) as NonNullable<ReturnType<typeof keyOf>> }) } });
  const stranger = plainComputer(as(new Uint8Array(32).fill(9)), clock, FIRST, { facts: RENTED, does: DOES });
  await passes(clock, 30_000);
  assert.deepEqual([stranger.there.size, stranger.queue.trouble()], [0, 'key-refused']);
  stranger.falls();
  const rented = plainComputer(as(box.comes_as.key()), clock, FIRST, { facts: RENTED, does: DOES });
  const { over } = await passing(clock, typed.over);
  assert.deepEqual([over.how, 'on' in over && over.on], ['ran', FIRST]);
  assert.equal(read([...typed.output.values()].at(-1)), 'one\ntwo\nthree\n');
  await passing(clock, heron.queue.rent({ do: 'size', most: 0 }));
  await passes(clock, 60_000);
  assert.deepEqual([place.service.isThere(box), rented.queue.trouble()], [false, 'key-refused'], 'and its key goes with it');
  for (const one of [rented, heron, anvil]) one.falls();
});

test('a card that has just changed gives a rented computer nothing of a job that already has its place there', async () => {
  const { clock, place, heron, anvil } = await begun({ self: HERON });
  lets(place);
  await passing(clock, heron.queue.rent(LIMIT));
  await passing(clock, heron.queue.order({ do: 'out', of: ANVIL, until: null, as: null, because: null }));
  const typed = heron.types(job('j1', may), new Uint8Array([1, 2, 3]));
  await passes(clock, 20_000);
  const [box] = place.service.boxes;
  assert.ok(box);
  place.person.files.set('/home/alice/cards/own.json', { text: JSON.stringify(OWN) });
  const rented = plainComputer({ ...place, net: { ...place.net, from: (of: Name) => place.net.from(of, undefined, { key: keyOf(box.comes_as.key()) as NonNullable<ReturnType<typeof keyOf>> }) } }, clock, FIRST, { facts: RENTED, does: DOES });
  await passes(clock, 20_000);
  const begins = () => typed.tells.some(({ tell }) => tell === 'begun');
  assert.deepEqual([rented.there.size, begins()], [1, false], 'it has the job, and gets neither the work nor the code');
  lets(place);
  await passes(clock, 20_000);
  assert.ok(begins(), 'a card that allows it again holds at once too');
  for (const one of [rented, heron, anvil]) one.falls();
});

/** A job of Heron's that runs on a rented computer, to which the queue holds the way. */
async function overTheWay() {
  const { clock, place, heron, anvil } = await begun({ self: HERON });
  lets(place);
  await passing(clock, heron.queue.rent(LIMIT));
  await passing(clock, heron.queue.order({ do: 'out', of: ANVIL, until: null, as: null, because: null }));
  const typed = heron.types(job('j1', may), new Uint8Array([1, 2, 3]));
  await passes(clock, 30_000);
  const [box] = place.service.boxes;
  assert.ok(box);
  let isBroken = false;
  const key = keyOf(box.comes_as.key()) as NonNullable<ReturnType<typeof keyOf>>;
  // Each connection breaks after a while, and while the way is broken there is no other one.
  const its = { ...place, net: { ...place.net, from: (of: Name) => place.net.from(of, () => isBroken ? 'nobody' : { cut: 'down', after: 1_500 }, { key }) } };
  const rented = plainComputer(its, clock, FIRST, { facts: RENTED, does: DOES });
  return { clock, place, box, typed, breaks(how: boolean) { isBroken = how; }, async falls() { for (const one of [rented, heron, anvil]) one.falls(); await passes(clock, 1_000); } };
}
test('a way that breaks is a silent queue for the rented computer, and its job goes on over the next one', async () => {
  const { clock, place, typed, breaks, falls } = await overTheWay();
  while (!typed.tells.some(({ tell }) => tell === 'begun')) await passes(clock, 100);
  breaks(true);
  await passes(clock, 20_000);
  breaks(false);
  const { over } = await passing(clock, typed.over);
  assert.deepEqual([over.how, 'on' in over && over.on, typed.tells.filter(({ tell }) => tell === 'begun').length, place.service.boxes.length], ['ran', FIRST, 1, 1]);
  assert.equal(read([...typed.output.values()].at(-1)), 'one\ntwo\nthree\n');
  await falls();
});
test('a way that nobody can open again costs no more than was set aside, and the job gets another computer', async () => {
  const { clock, place, box, typed, breaks, falls } = await overTheWay();
  while (!typed.tells.some(({ tell }) => tell === 'begun')) await passes(clock, 100);
  breaks(true);
  const paid_until = box.goes_at;
  while (place.service.isThere(box)) await passes(clock, 5_000);
  assert.ok(clock.now() <= paid_until);
  await passes(clock, 60_000);
  assert.deepEqual([typed.tells.at(-1)?.tell, place.service.boxes.length], ['waits', 2]);
  await falls();
});

test('the door for whoever sits at the queue opens for renting and for how all stands, and one that cannot be hung keeps no queue from its work', async () => {
  const clock = inventedClock();
  const place = placeForQueue(clock);
  const queue = await place.begin();
  assert.ok(typeof queue !== 'string');
  const asks = toReceiver(place.here, place.port);
  const status = await asks.status();
  assert.ok(typeof status === 'object' && 'form' in status && JSON.parse(read(status.form)).may_steer, 'there lease check finds a fault of the queue');
  assert.deepEqual(await asks.report(0), { refused: 'may-not-steer' });
  const stands = await asks.rent(null);
  assert.ok(typeof stands === 'object' && 'form' in stands);
  await queue.close();
  const full = await place.begin({ here: { ...place.here, hang: () => Promise.reject(new Error('ENOSPC')) } });
  assert.ok(typeof full !== 'string');
  await full.close();
});

const limitOf = async (said: Promise<unknown>) => (await said as { readonly limit_day?: number } | null)?.limit_day;
test('when nobody can read any more what was rented, off --now says so until the service has named none', async () => {
  let isHeard = false;
  const queue = await full({ service: (now) => invented({ now, fate: (word) => word === 'end' && !isHeard ? 'unheard' : 'done' }) });
  await queue.types(HERON, job('j1', may));
  await queue.later(5_000);
  await comes(queue);
  const { service, state } = queue.place;
  const there = () => service.boxes.filter((box) => service.isThere(box)).length;
  service.deaf = true;
  const rows = new Map([...state.rows, ['beside rent', '{"form":99}'] as const]);
  state.vanishes();
  state.puts(rows);
  await queue.again();
  await queue.later(10_000);
  const unknown = { refused: 'rent-unknown' };
  assert.deepEqual([await rents(queue, KETTLE, { do: 'off', now: true }), await rents(queue, KETTLE, { do: 'off', now: false }), await rents(queue, KETTLE, null), there()], [unknown, unknown, unknown, 1]);
  assert.equal((await rents(queue, HERON, null)), null, 'whoever may not see the money hears nothing of it');
  await queue.again();
  await queue.later(10_000);
  assert.deepEqual(await rents(queue, KETTLE, { do: 'off', now: true }), unknown, 'nor does the next program of the queue know it');
  service.deaf = false;
  await queue.later(60_000);
  assert.deepEqual([await rents(queue, KETTLE, { do: 'off', now: true }), there()], [unknown, 1], 'the service names one');
  isHeard = true;
  for (let at = 0; at < 10; at += 1) await queue.later(10_000);
  assert.deepEqual([await limitOf(rents(queue, KETTLE, { do: 'off', now: true })), there()], [6, 0], 'and the limits stand in the file');
});

test('one list without a computer settles nothing: it can be old, and a request can still be under way', async () => {
  let old = 60_000;
  const queue = await full({ service: (now) => invented({ now, old: () => old }) });
  await queue.types(HERON, job('j1', may));
  await queue.later(5_000);
  await comes(queue);
  const { service, state } = queue.place;
  const rows = new Map([...state.rows, ['beside rent', '{"form":99}'] as const]);
  state.vanishes();
  state.puts(rows);
  await queue.again();
  const off = () => rents(queue, KETTLE, { do: 'off', now: true });
  for (let at = 0; at < 3; at += 1) { assert.deepEqual(await off(), { refused: 'rent-unknown' }); await queue.later(10_000); }
  service.has('late', queue.clock.now() + 3_600_000, 'Rented 2');
  for (let at = 0; at < 30; at += 1) await queue.later(10_000);
  assert.deepEqual([await limitOf(off()), service.boxes.filter((box) => service.isThere(box))], [6, []]);
  old = 0;
});

test('a full disk of the queue refuses an order about renting as one that was not kept', async () => {
  const queue = await full();
  queue.place.state.isFull(true);
  for (const order of [{ do: 'off', now: true }, { ...LIMIT, day: 7_000_000, key: null }, { ...LIMIT, key: 'another-key-EXAMPLE' as typeof SERVICE_KEY }] as const) assert.deepEqual(await rents(queue, KETTLE, order), { refused: 'not-kept' });
});

test('a fault of renting leaves the moment behind, and an order that met one says so', async () => {
  const wrong = { now: false };
  const queue = await full({ service: (now) => { const service = invented({ now }); const { list } = service.renting; Object.assign(service.renting, { list: async () => { if (wrong.now) throw new Error('a broken list'); return await list(); } }); return service; } });
  const told = async () => { const said = await queue.asks.rent(KETTLE, null); return 'refused' in said ? said : (JSON.parse(read(said.form)) as RentForm).fault_at; };
  assert.equal(await told(), null);
  wrong.now = true;
  const at = queue.clock.now();
  await rents(queue, KETTLE, { do: 'on', until: null });
  assert.equal(await told(), new Date(Math.floor(at / 1000) * 1000).toISOString().replace('.000Z', 'Z'));
});

test('the number that a person says holds in place of the tuning, and a lower one cuts no job off', async () => {
  const queue = await full();
  const size = (most: number) => rents(queue, KETTLE, { do: 'size', most });
  const there = () => queue.place.service.boxes.filter((box) => queue.place.service.isThere(box)).length;
  await queue.types(HERON, job('j1', { ...may, project: name('brook/one'), same: mark('s1') }));
  await queue.types(HERON, job('j2', { ...may, project: name('brook/two'), same: mark('s2') }));
  await queue.later(5_000); await queue.later(5_000);
  await comes(queue); await comes(queue, name('Rented 2'));
  const [run] = await queue.begins(FIRST);
  await queue.begins(name('Rented 2'));
  assert.deepEqual(await rents(queue, HERON, { do: 'size', most: 1 }), { refused: 'may-not-steer' });
  const none = await size(0);
  assert.ok(none && 'each' in none && none.wanted === 0 && none.on);
  assert.deepEqual(none.each?.map(({ state, leaves }) => [state, leaves]), [['runs', true], ['runs', true]]);
  await queue.again();
  await queue.later(10_000); await queue.later(10_000);
  assert.equal(there(), 2, 'both still run their jobs');
  await queue.ends(FIRST, run as NonNullable<typeof run>);
  await queue.later(10_000); await queue.later(10_000);
  assert.equal(there(), 1);
  await queue.types(HERON, job('j3', { ...may, project: name('brook/three'), same: mark('s3') }));
  await queue.later(30_000);
  assert.equal(queue.place.service.boxes.length, 2, 'and nothing new is rented');
  const status = (await queue.status(KETTLE)).rented;
  assert.deepEqual([status?.wanted, status?.computers, status?.on], [0, 1, true]);
  assert.ok((status?.hours_month ?? 0) > 0);
  await size(5);
  await queue.later(5_000);
  assert.equal(queue.place.service.boxes.length, 3, 'a higher one brings one for the job that waits');
});

test('of the computers above the number the empty one goes first, and before any limit there is no number to say', async () => {
  assert.deepEqual(await rents(await desk({ self: KETTLE }), KETTLE, { do: 'size', most: 2 }), { refused: 'no-limit' });
  const queue = await full();
  await queue.types(HERON, job('j1', { ...may, project: name('brook/one'), same: mark('s1') }));
  await queue.types(HERON, job('j2', { ...may, project: name('brook/two'), same: mark('s2') }));
  await queue.later(5_000); await queue.later(5_000);
  await comes(queue); await comes(queue, name('Rented 2'));
  await queue.begins(name('Rented 2'));
  const now = await rents(queue, KETTLE, { do: 'size', most: 1 });
  assert.ok(now && 'each' in now);
  assert.deepEqual(now.each?.map(({ name: its, leaves }) => [its, leaves]), [[FIRST, true], ['Rented 2', false]]);
});

test('with none wanted nobody is told of money that ends or of a next try, and the queue takes no number above 100', async () => {
  const queue = await full({ service: (now) => invented({ now, fate: (word) => word === 'rent' ? 'no-room' : 'done' }) });
  await queue.types(HERON, job('j1', may));
  await queue.later(5_000); await queue.later(5_000);
  const paused = await rents(queue, KETTLE, null);
  assert.ok(paused && 'why_not' in paused && paused.why_not === 'pause');
  const none = await rents(queue, KETTLE, { do: 'size', most: 0 });
  assert.ok(none && 'why_not' in none);
  assert.deepEqual([none.why_not, none.goes_on_at, none.money_ends], ['most-at-once', null, null]);
  assert.deepEqual((await queue.status(KETTLE)).unusual, []);
});
