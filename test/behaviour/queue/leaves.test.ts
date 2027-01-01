// A computer that goes out of the queue for good, by itself or let go of by whoever sits where the queue is kept.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { ANVIL, HERON, KETTLE, mark, name } from '../../../sim/worlds/two-computers.ts';
import type { Name } from '../../../src/shared/domain/texts.ts';
import type { Order } from '../../../src/talk/offers.ts';
import { toOwnQueue } from '../../../src/talk/offers.ts';
import { desk } from '../../driver/desk.ts';
import { two } from '../../driver/two.ts';
import { FACTS, job, LAPTOP } from '../../driver/way.ts';

const MINUTE = 60_000;
const leave = (of: Name | null = null): Order => ({ do: 'leave', of });
type Queue = Awaited<ReturnType<typeof desk>>;
const shown = async (queue: Queue, reader = KETTLE) => (await queue.status(reader)).groups.flatMap(({ computers }) => computers.map((one) => one.name));
/** Heron and Anvil speak no more, for so long that the queue takes both for silent. */
async function falls(queue: Queue, ...those: readonly Name[]): Promise<void> { for (const one of those) queue.quiet.add(one); for (let at = 0; at < 5; at += 1) await queue.later(MINUTE); }

test('a computer leaves by itself once no job of it waits or runs, and stands in the status no more', async () => {
  const queue = await desk({ self: KETTLE });
  await queue.types(HERON, job('j1'));
  assert.deepEqual(await queue.asks.order(HERON, leave()), { refused: 'has-jobs', jobs: 1 }, 'it was typed there');
  const [runs] = await queue.begins(ANVIL);
  assert.ok(runs);
  await queue.types(HERON, job('j2', { same: mark('s2') }, { again: true }));
  assert.deepEqual([await queue.asks.order(HERON, leave()), await queue.asks.order(ANVIL, leave())], [{ refused: 'has-jobs', jobs: 2 }, { refused: 'has-jobs', jobs: 2 }], 'and here both run');
  await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j2') } });
  await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j1') } });
  assert.equal((await queue.asks.order(ANVIL, leave()) as { refused?: string }).refused, 'has-jobs', 'their programs are still there');
  queue.there.set(ANVIL, []);
  await queue.says(ANVIL);
  assert.equal(await queue.asks.order(ANVIL, leave(ANVIL)), 'done');
  assert.deepEqual(await shown(queue), [HERON].filter(() => LAPTOP.cores !== 0));
  const word = { project: name('brook/harbour'), lies_here: true, until: queue.clock.now() + MINUTE };
  for (const order of [{ do: 'project-first', ...word, ends: false }, { do: 'avoid', ...word, of: HERON, because: name('films'), anyway: true }] as const) assert.deepEqual(await queue.asks.order(ANVIL, order), { refused: 'may-not-steer' }, 'who has left gives no such order');
  assert.equal((await queue.status(KETTLE)).first, null);
  await queue.again();
  await queue.asks.order(HERON, leave());
  assert.deepEqual((await queue.status(KETTLE)).unusual, []);
});

test('at the queue somebody lets go of a silent computer, and never of one that still speaks', async () => {
  const queue = await desk({ self: KETTLE });
  assert.deepEqual(await queue.asks.order(KETTLE, leave(ANVIL)), { refused: 'still-there' });
  await falls(queue, ANVIL);
  const { groups, unusual } = await queue.status(KETTLE);
  assert.deepEqual([groups.flatMap(({ computers }) => computers).find((one) => one.name === ANVIL)?.state, unusual], ['silent', []]);
  assert.equal(await queue.asks.order(KETTLE, leave(ANVIL)), 'done');
  assert.deepEqual([await shown(queue), (await queue.status(KETTLE)).unusual], [[], []]);
});

test('in its first minute the queue lets go of nobody that it has not heard, because it cannot know who is silent', async () => {
  const queue = await desk({ self: KETTLE });
  queue.quiet.add(ANVIL);
  await queue.again();
  for (let at = 0; at < 60; at += 5) {
    assert.deepEqual(await queue.asks.order(KETTLE, leave(ANVIL)), { refused: 'not-heard-yet' }, `after ${at} seconds`);
    await queue.later(5_000);
  }
  assert.equal(await queue.asks.order(KETTLE, leave(ANVIL)), 'done');
});
test('whoever leaves, or is let go of, ends the pause of its group, and the answer names all whose pause that was', async () => {
  const group = { name: name('Desk'), cores: 8, alone: HERON };
  const out = (of: Name | null = null): Order => ({ do: 'out', of, until: null, as: null, because: null });
  const world = async () => {
    const queue = await desk({ self: KETTLE, computers: [[HERON, { ...LAPTOP, group }], [ANVIL, { ...FACTS, group }], [KETTLE, { ...FACTS, cores: 0 }]] });
    return { ...queue, held: async () => (await queue.status(KETTLE)).groups.flatMap(({ held }) => held ?? []).length };
  };
  const goes = await world();
  await goes.asks.order(HERON, out());
  assert.deepEqual([await goes.asks.order(HERON, leave()), await goes.held()], [{ whom: [HERON, ANVIL] }, 0]);
  const sleeps = await world();
  await sleeps.asks.order(HERON, out());
  await sleeps.asks.order(ANVIL, out());
  sleeps.quiet.add(HERON);
  for (let at = 0; at < 5; at += 1) await sleeps.later(MINUTE);
  assert.deepEqual([await sleeps.asks.order(KETTLE, leave(HERON)), await sleeps.held()], [{ whom: [HERON] }, 1], 'Anvil has one of its own');
  const other = await world();
  await other.asks.order(KETTLE, out(name('Desk')));
  assert.deepEqual([await other.asks.order(HERON, leave()), await other.held()], [{ whom: [HERON] }, 1], 'who sits at the queue began that one, and ends it there');
});
test('a job that was typed on a silent computer, or can run only there, keeps it until somebody ends that job', async () => {
  const queue = await desk({ self: KETTLE });
  await queue.types(HERON, job('j1'));
  await queue.begins(ANVIL);
  await queue.types(ANVIL, job('j2', { same: mark('s2') }));
  await falls(queue, ANVIL);
  assert.deepEqual(await queue.asks.order(KETTLE, leave(ANVIL)), { refused: 'has-jobs', jobs: 1 }, 'the run of the other one is given up, and that job waits for any computer');
  assert.equal(await queue.asks.order(KETTLE, { do: 'cancel', which: { mark: mark('j2') } }), 'done');
  assert.equal(await queue.asks.order(KETTLE, leave(ANVIL)), 'done');
  assert.deepEqual((await queue.tells(HERON)).flatMap((tell) => tell.tell === 'over' && tell.over.how === 'did-not-run' ? [tell.over.because] : []), ['nobody-can'], 'nobody waits for a computer that will not come');
});

test('nobody lets go of another computer from anywhere else, nor of the one that keeps the queue', async () => {
  const queue = await desk({ self: KETTLE, computers: [[HERON, LAPTOP], [ANVIL, FACTS], [KETTLE, { ...FACTS, cores: 0 }]] });
  await falls(queue, ANVIL);
  assert.deepEqual(await queue.asks.order(HERON, leave(ANVIL)), { refused: 'may-not-steer' });
  assert.deepEqual(await queue.asks.order(HERON, leave(name('Mill'))), { refused: 'unknown-computer' });
  assert.deepEqual([await queue.asks.order(KETTLE, leave()), await queue.asks.order(KETTLE, leave(KETTLE))], [{ refused: 'keeps-queue' }, { refused: 'keeps-queue' }]);
  assert.deepEqual(await queue.asks.order(HERON, leave(KETTLE)), { refused: 'may-not-steer' });
  assert.deepEqual(await queue.asks.order(KETTLE, leave(name('Rented 1'))), { refused: 'unknown-computer' });
});

test('with its place a computer loses its key, so it does not come back with its next look', async () => {
  const { clock, place, anvil } = await two();
  await passes(clock, 5_000);
  // The door of whoever sits at the queue, on a computer whose own file names none.
  const kettle = toOwnQueue(place.here, place.port);
  const names = () => [...place.state.rows.keys()].filter((row) => row.startsWith('computer '));
  assert.deepEqual([names(), place.keyed()], [['computer Heron', 'computer Anvil'], [HERON, ANVIL]]);
  assert.equal(await passing(clock, anvil.command.order(leave())), 'done');
  await passes(clock, 10 * MINUTE);
  assert.deepEqual([names(), place.keyed()], [['computer Heron'], [HERON]], 'its receiver has gone on asking all the time');
  place.lists(name('Mill'));
  await passes(clock, 5_000);
  assert.deepEqual([await passing(clock, kettle.order(leave(name('Mill')))), place.keyed()], ['done', [HERON]], 'one that has a key and was never there');
  assert.deepEqual(await passing(clock, kettle.order(leave(name('Mill')))), { refused: 'unknown-computer' });
  assert.deepEqual(await passing(clock, kettle.order({ do: 'out', of: HERON, until: null, as: null, because: null })), { refused: 'may-not-steer' }, 'that door opens for nothing else');
});

test('a key that cannot be deleted is no success', async () => {
  const { clock, place, anvil } = await two();
  await passes(clock, 5_000);
  const out = { do: 'out', of: null, until: null, as: null, because: null } as const;
  assert.equal(await passing(clock, anvil.command.order(out)), 'done');
  place.fixes();
  assert.deepEqual(await passing(clock, anvil.command.order(leave())), { refused: 'not-kept' });
  await passes(clock, 30_000);
  const [row, ...others] = [...place.state.rows].flatMap(([one, text]) => one === 'computer Anvil' ? [JSON.parse(text)] : []);
  assert.deepEqual([row?.outs.length, others, anvil.stopped], [1, [], []], 'it still has its key, so it is still there, and out as before');
});
