// Whatever renting throws, the queue goes on, and renting too as soon as it can.
import assert from 'node:assert/strict';
import test from 'node:test';
import { desk } from '../../driver/renting.ts';

const WORDS = ['renting.rent', 'renting.list', 'renting.end', 'renting.spent'];
const PORTS = [
  ...WORDS, ...WORDS.map((word) => `rejects ${word}`), 'renting.offer', 'chance.key', 'clock.now', 'clock.awake', 'tuning', 'holding.keep', 'rejects holding.keep', 'holding.move', 'rejects holding.move', 'holding.state', 'holding.beside',
];

test('whatever one of its ports throws, at whatever moment, the queue goes on without it, and then renting goes on', async () => {
  for (const port of PORTS) for (const from of [0, 1, 2, 3]) {
    const queue = await desk();
    const what = `${port} from ${from} on`;
    const isAt = (at: number) => { if (from === at) queue.throws = port; };
    await queue.isFull();
    isAt(0);
    await queue.hands('a');
    await queue.goes(70, 'Anvil');
    isAt(1);
    if (queue.service.boxes.length) {
      await queue.goes(10, 'Anvil', 'Rented 1');
      if (queue.on('a')) await queue.starts('a');
      isAt(2);
      await queue.goes(20, 'Anvil', 'Rented 1');
      if (queue.on('a')) await queue.ends('a');
    }
    isAt(3);
    assert.ok(['kept', 'fault'].includes(await queue.rent.order({ do: 'on', until: null })), what);
    queue.rent.asks();
    await queue.rent.answers();
    assert.ok([undefined, 32].includes(queue.rent.keyOf('Rented 1')?.length), what);
    assert.ok(queue.rent.now(20) === null || queue.rent.now(20)?.limits, what);
    await queue.goes(30, 'Anvil');
    await queue.withdraws('a');
    await queue.ends('filler');
    await queue.hands('own', { rent: 'no', project: 'brook/letters', measured: { cores: 1, memory_mb: 100, seconds: 20 } });
    await queue.goes(20, 'Anvil');
    assert.equal(queue.on('own'), 'Anvil', what);
    await queue.starts('own');
    queue.throws = null;
    await queue.looks(30, 660, 'Anvil');
    const there = queue.service.boxes.filter((box) => queue.service.isThere(box)).length;
    await queue.hands('later', { project: 'brook/harbour' });
    await queue.looks(30, 300, 'Anvil');
    assert.ok(there <= 3 && queue.service.boxes.some(({ comes_as }) => comes_as.name.startsWith('Rented')), what);
  }
});

test('whoever waits for the answers of the service waits for all of them, also when one breaks', async () => {
  const queue = await desk();
  const goes = queue.holds();
  queue.throws = 'rejects renting.list';
  queue.rent.asks();
  let isOver = false;
  const all = queue.rent.answers().then(() => { isOver = true; });
  await queue.isFull();
  assert.equal(isOver, false);
  goes();
  await all;
  assert.equal(queue.state.billed?.spent, 0);
});

test('a fault leaves its moment behind, whatever threw, and the last one counts', async () => {
  const queue = await desk();
  await queue.isFull();
  assert.equal(queue.rent.fault_at, null);
  for (const port of ['renting.offer', 'rejects renting.list', 'rejects holding.keep']) {
    queue.throws = port;
    queue.rent.asks();
    await queue.goes(10, 'Anvil');
    await queue.rent.order({ do: 'off', now: false });
    queue.rent.now(20);
    assert.equal(queue.rent.fault_at, queue.now(), port);
    queue.throws = null;
    await queue.goes(10, 'Anvil');
    assert.notEqual(queue.rent.fault_at, queue.now());
  }
});
