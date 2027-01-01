// Taking computers that share a processor out of the queue and putting them back, through the receivers and the queue that ship.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { SEVERAL, types } from '../../../sim/things/typing.ts';
import { ANVIL, HERON, name } from '../../../sim/worlds/two-computers.ts';
import type { Name } from '../../../src/shared/domain/texts.ts';
import type { Order } from '../../../src/talk/offers.ts';
import { COMPUTES, two, typed } from '../../driver/two.ts';

const [MINUTE, NOTES, DESK] = [60_000, name('Notes'), name('Desk')];
type Out = Extract<Order, { do: 'out' }>;
const out = (more: Partial<Out> = {}): Out => ({ do: 'out', of: null, until: null, as: NOTES, because: name('a meeting'), ...more });
const back = (as: Name | null = NOTES, of: Name | null = null): Order => ({ do: 'in', of, as });

/** Heron and the virtual machine Anvil on one processor. Heron works while the queue is silent. */
async function shared({ called = DESK, own = {} }: { readonly called?: Name; readonly own?: Parameters<typeof two>[0] } = {}) {
  const group = { name: called, cores: 8, alone: HERON };
  const all = await two({ ...own, heron: { facts: { ...COMPUTES, cores: 1, group }, ...own?.heron }, anvil: { facts: { ...COMPUTES, group }, ...own?.anvil } });
  const { clock, place, heron, anvil } = all;
  await passes(clock, 5_000);
  let queue: typeof all.queue | null = all.queue;
  return {
    clock, heron, anvil,
    async falls() { await queue?.close(); queue = null; },
    async rises() { const next = await place.begin(); if (typeof next === 'string') throw new Error(next); queue = next; },
    /** Who is out as the queue has kept it, each with the names of the programs and the minutes that are left. */
    outs: () => Object.fromEntries([...place.state.rows].filter(([row]) => row.startsWith('computer ')).map(([, text]) => JSON.parse(text)).map((one) =>
      [one.name, one.outs.map(({ as, until }: { as: string | null; until: number | null }) => `${as} ${until === null ? 'for ever' : Math.round((until - clock.now()) / MINUTE)}`)])),
    orders: (from: typeof heron, order: Order) => passing(clock, from.command.order(order)),
    /** How many pauses this computer shows of itself. */
    async held(from: typeof heron) { const said = await passing(clock, from.command.status()); assert.ok(typeof said === 'object' && 'form' in said); return JSON.parse(new TextDecoder().decode(said.form)).groups[0].held.length; },
    /** For whom each pause holds, in the state of the queue as another program reads it. */
    async on() { const said = await passing(clock, heron.command.status()); assert.ok(typeof said === 'object' && 'form' in said); return JSON.parse(new TextDecoder().decode(said.form)).groups[0].held.map((one: { readonly on: unknown }) => one.on); },
    /** What the queue has kept becomes what 0.3.1 would have. It has to be down. */
    asOf031() { place.state.puts(new Map([...place.state.rows].map(([row, text]) => [row, JSON.stringify(JSON.parse(text, (key, value) => key === 'of_group' ? undefined : value))]))); },
    async begins() { const job = anvil.types(typed('a1')); await passes(clock, 20_000); return job.states().includes('begun'); },
  };
}

test('the one that its group names as `alone` takes all of it out, by no name and by that of the group, and it ends by itself', async () => {
  for (const [called, of] of [[DESK, null], [DESK, DESK], [HERON, null], [HERON, HERON], [ANVIL, null], [ANVIL, ANVIL]] as const) {
    const said = `the group ${called}, typed with ${of}`;
    const desk = await shared({ called });
    assert.deepEqual(await desk.orders(desk.heron, out({ of, until: desk.clock.now() + 20 * MINUTE })), { whom: [HERON, ANVIL] }, said);
    assert.deepEqual(desk.outs(), { Heron: ['Notes 20'], Anvil: ['Notes 20'] }, said);
    assert.equal(await desk.begins(), false, `${said}: nothing new starts on its processor`);
    await passes(desk.clock, 20 * MINUTE);
    assert.deepEqual([desk.outs(), desk.anvil.really.size + desk.heron.really.size], [{ Heron: [], Anvil: [] }, 1], said);
  }
});
test('what a program has begun for a group it ends for all of it, and nothing that somebody else has begun', async () => {
  const desk = await shared();
  await desk.orders(desk.heron, out());
  await desk.orders(desk.anvil, out({ as: null }));
  assert.deepEqual(desk.outs(), { Heron: ['Notes 180'], Anvil: ['Notes 180', 'null for ever'] }, 'also a program that names no time');
  assert.deepEqual(await desk.orders(desk.heron, back()), { whom: [HERON, ANVIL] });
  assert.deepEqual(desk.outs(), { Heron: [], Anvil: ['null for ever'] });
  assert.deepEqual(await desk.orders(desk.heron, back(null, DESK)), { whom: [HERON, ANVIL] });
  assert.deepEqual(desk.outs(), { Heron: [], Anvil: [] }, 'a person ends all');
});
test('the others of a group steer only themselves, whatever the group is called', async () => {
  for (const called of [DESK, HERON, ANVIL]) {
    const desk = await shared({ called });
    for (const silent of [false, true]) {
      if (silent) { await desk.falls(); await passes(desk.clock, 2 * MINUTE); }
      const refused = await desk.orders(desk.anvil, out({ of: called }));
      assert.deepEqual(refused, { refused: 'may-not-steer' }, `${called}, silent ${silent}`);
    }
    await desk.rises();
    await passes(desk.clock, 10_000);
    assert.deepEqual(desk.outs(), { Heron: [], Anvil: [] }, called);
    assert.equal(await desk.orders(desk.anvil, out()), 'done');
    assert.deepEqual(desk.outs(), { Heron: [], Anvil: ['Notes 180'] }, called);
  }
});
test('an order holds there at once when the queue is silent, from its first second on, and the queue hears it for the whole group when it is back', async () => {
  for (const silentFor of [0, 10_000, 40_000, 5 * MINUTE]) {
    const [desk, said] = [await shared(), `silent for ${silentFor}`];
    await desk.falls();
    await passes(desk.clock, silentFor);
    const typedAt = desk.clock.now();
    assert.equal(await desk.orders(desk.heron, out({ until: typedAt + 20 * MINUTE })), 'later', said);
    assert.ok(desk.clock.now() - typedAt < 5_000, `${said}: its command waits no longer`);
    await passes(desk.clock, 4 * MINUTE);
    assert.equal(await desk.held(desk.heron), 1, `${said}: it holds there`);
    const waits = desk.anvil.types(typed('a1'));
    await desk.rises();
    await passes(desk.clock, 10_000);
    assert.deepEqual([desk.outs(), waits.states().includes('begun')], [{ Heron: ['Notes 16'], Anvil: ['Notes 16'] }, false], said);
    await passes(desk.clock, 20 * MINUTE);
    assert.deepEqual([desk.outs(), waits.states().includes('begun')], [{ Heron: [], Anvil: [] }, true], said);
  }
});
test('a pause that is over before the queue is back holds nobody there', async () => {
  const desk = await shared();
  await desk.falls();
  await desk.orders(desk.heron, out({ until: desk.clock.now() + 2 * MINUTE }));
  await passes(desk.clock, 5 * MINUTE);
  await desk.rises();
  await passes(desk.clock, 10_000);
  assert.deepEqual(desk.outs(), { Heron: [], Anvil: [] });
  assert.equal(await desk.begins(), true);
});
test('whoever comes back while the queue is silent is back there too, and orders count as they were typed', async () => {
  for (const [typedThen, holds] of [[[back()], []], [[back(null)], []], [[back(), out()], ['Notes 180']], [[back(), out(), back()], []], [[back(), out(), back(), out()], ['Notes 180']], [[out({ as: null }), back()], ['null for ever']], [[out(), back()], []]] as const) {
    const desk = await shared();
    await desk.orders(desk.heron, out({ until: desk.clock.now() + 60 * MINUTE }));
    await desk.falls();
    const answers = await Promise.all(typedThen.map((order) => desk.orders(desk.heron, order)));
    assert.deepEqual(answers, typedThen.map(() => 'later'));
    await desk.rises();
    await passes(desk.clock, 30_000);
    assert.deepEqual(desk.outs(), { Heron: holds, Anvil: holds }, JSON.stringify(typedThen));
  }
});
test('an end that is typed a moment before its beginning is the end, for the whole group, also in a silence', async () => {
  for (const isSilent of [false, true]) {
    const desk = await shared();
    if (isSilent) await desk.falls();
    const answers = await Promise.all([desk.orders(desk.heron, back()), desk.orders(desk.heron, out())]);
    assert.deepEqual(answers, [isSilent ? 'later' : { whom: [HERON, ANVIL] }, { refused: 'is-back' }], `silent ${isSilent}`);
    if (isSilent) { await desk.rises(); await passes(desk.clock, 30_000); }
    assert.deepEqual(desk.outs(), { Heron: [], Anvil: [] });
    assert.equal(await desk.begins(), true);
    assert.deepEqual(await desk.orders(desk.heron, out()), { whom: [HERON, ANVIL] }, 'it counts once, there and here');
    await desk.orders(desk.heron, back());
    await desk.falls();
    assert.equal(await desk.orders(desk.heron, out()), 'later');
    await desk.rises();
    await passes(desk.clock, 30_000);
    assert.deepEqual(desk.outs(), { Heron: ['Notes 180'], Anvil: ['Notes 180'] });
  }
});
test('a program that begins and ends its pause in a silence can begin again as soon as the queue is back', async () => {
  const desk = await shared();
  await desk.falls();
  for (const order of [out(), back()]) assert.equal(await desk.orders(desk.heron, order), 'later');
  await desk.rises();
  await passes(desk.clock, 30_000);
  assert.deepEqual(desk.outs(), { Heron: [], Anvil: [] });
  assert.deepEqual(await desk.orders(desk.heron, out()), { whom: [HERON, ANVIL] });
});
test('an end that another computer typed for this one counts here too, and holds nobody when the queue falls silent', async () => {
  const desk = await shared();
  for (const order of [out({ as: DESK }), back(DESK)]) await desk.orders(desk.anvil, order);
  await desk.orders(desk.heron, back(NOTES, ANVIL));
  assert.deepEqual(await desk.orders(desk.anvil, out()), { refused: 'is-back' });
  await desk.falls();
  await passes(desk.clock, 2 * MINUTE);
  assert.equal(await desk.held(desk.anvil), 0);
});
test('a pause of the whole group goes on when one of the others comes back, and that one hears so', async () => {
  const desk = await shared();
  /** What the command prints there, with the answer and the state that the queue really gives. */
  async function comesBack(from: typeof desk.anvil, called: Name, ...as: readonly string[]) {
    const order = await desk.orders(from, { do: 'in', of: null, as: as.length ? NOTES : null });
    const now = await passing(desk.clock, from.command.status());
    assert.ok(typeof order === 'string' ? order === 'done' || order === 'later' : 'whom' in order, JSON.stringify(order));
    assert.ok(typeof now === 'object' && 'form' in now);
    return (await types(['in', ...as], { mine: { ...SEVERAL, name: called }, order, form: new TextDecoder().decode(now.form) })).screen.shown;
  }
  assert.equal(await comesBack(desk.anvil, ANVIL, '--as', 'Notes'), 'Anvil is in the queue again\n', 'it ends nothing of the group before that has begun');
  assert.deepEqual(await desk.orders(desk.heron, out()), { whom: [HERON, ANVIL] });
  await desk.orders(desk.anvil, out({ as: null }));
  for (const as of [[], ['--as', 'Notes']]) assert.equal(await comesBack(desk.anvil, ANVIL, ...as), 'Anvil is still out of the queue: somebody else holds it\n');
  assert.deepEqual(desk.outs(), { Heron: ['Notes 180'], Anvil: ['Notes 180'] }, 'its own has ended');
  assert.equal(await desk.begins(), false, 'nothing new starts on that processor');
  assert.equal(await comesBack(desk.heron, HERON), 'Heron and Anvil are in the queue again\n');
  await passes(desk.clock, 10_000);
  assert.deepEqual([desk.outs(), desk.anvil.really.size + desk.heron.really.size], [{ Heron: [], Anvil: [] }, 1]);
});
test('another program reads who of a group is out, and nobody by name only when one pause holds all of it', async () => {
  const desk = await shared();
  assert.deepEqual(await desk.on(), []);
  await desk.orders(desk.anvil, out({ as: null, because: null }));
  assert.deepEqual(await desk.on(), [[ANVIL]]);
  await desk.orders(desk.anvil, back(null));
  await desk.orders(desk.heron, out());
  assert.deepEqual(await desk.on(), [null]);
  await desk.orders(desk.anvil, back());
  assert.deepEqual(await desk.on(), [null], 'one of the others ends nothing of it');
});
test('an update in the middle of a pause of the group: what 0.3.1 has left of it is told as it is, and ends for all', async () => {
  const desk = await shared();
  await desk.orders(desk.heron, out());
  await desk.falls();
  desk.asOf031();
  await desk.rises();
  await passes(desk.clock, 10_000);
  assert.deepEqual(await desk.on(), [null]);
  await desk.orders(desk.anvil, back());
  assert.deepEqual([await desk.on(), desk.outs()], [[[HERON]], { Heron: ['Notes 180'], Anvil: [] }], 'it does not say for whom it was begun, so Anvil has ended its part');
  await desk.falls();
  desk.asOf031();
  await desk.rises();
  await passes(desk.clock, 10_000);
  assert.deepEqual(await desk.on(), [[HERON]], 'also when 0.3.1 had let it');
  await desk.orders(desk.heron, out());
  assert.deepEqual(await desk.on(), [null], 'the next one holds both');
  await desk.orders(desk.heron, back());
  assert.deepEqual([await desk.on(), desk.outs()], [[], { Heron: [], Anvil: [] }]);
});
test('a pause of the whole group that did not begin says so, also while one of the others is out for the same program', async () => {
  const desk = await shared();
  await desk.orders(desk.heron, back());
  assert.equal(await desk.orders(desk.anvil, out()), 'done');
  assert.deepEqual(await desk.orders(desk.heron, out()), { refused: 'is-back' });
  assert.deepEqual(desk.outs(), { Heron: [], Anvil: ['Notes 180'] });
});
test('a program that names no time has its three hours from when it typed it, also in a silence', async () => {
  const desk = await shared();
  await desk.falls();
  assert.equal(await desk.orders(desk.heron, out()), 'later');
  await passes(desk.clock, 30 * MINUTE);
  await desk.rises();
  await passes(desk.clock, 10_000);
  assert.deepEqual(desk.outs(), { Heron: ['Notes 150'], Anvil: ['Notes 150'] });
});
test('a receiver that ends in the silence has forgotten no order, and says each of them once', async () => {
  const steps = [0];
  for (const step of steps) {
    const desk = await shared({ own: { heron: { vanishes: step ? [step] : [] } } });
    await desk.falls();
    const answer = await desk.orders(desk.heron, out({ until: desk.clock.now() + 60 * MINUTE }));
    await passes(desk.clock, MINUTE);
    await desk.rises();
    await passes(desk.clock, 15_000);
    if (!step) steps.push(...(desk.heron.receivers[0]?.moments() ?? []).filter((one) => one <= 60));
    const isDone = answer === 'later' || answer === 'done' || (typeof answer === 'object' && 'whom' in answer);
    const holds = desk.outs();
    if (isDone) assert.deepEqual(holds, { Heron: ['Notes 59'], Anvil: ['Notes 59'] }, `vanishes at ${step}: ${JSON.stringify(answer)}`);
    assert.equal(holds.Heron?.length, holds.Anvil?.length, `vanishes at ${step}`);
  }
  assert.ok(steps.length > 20, `only ${steps.length} steps`);
});

test('while the queue is silent nobody pauses all work, says a mode or lets a project go first, and no such word is kept for later', async () => {
  const desk = await shared();
  await desk.falls();
  await passes(desk.clock, 40_000);
  for (const order of [{ do: 'pause', until: null, because: null }, { do: 'go-on' }, { do: 'mode', of: HERON, is: 'full', until: null }, { do: 'project-first', project: name('brook/harbour'), until: null, ends: false, lies_here: true }, { do: 'avoid', of: HERON, project: name('brook/harbour'), until: 1, because: name('films'), anyway: true, lies_here: true }] as const) assert.deepEqual(await desk.orders(desk.heron, order), { refused: 'connection-ended' }, order.do);
  await desk.rises();
  await passes(desk.clock, 60_000);
  assert.equal(await desk.begins(), true);
});
