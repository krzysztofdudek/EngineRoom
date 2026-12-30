// Computers that are rented and never run anything. Nobody goes on paying for them.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Facts } from '../../../src/line/offers.ts';
import { AFTERNOON, desk } from '../../driver/renting.ts';

const MUCH = { day: 60_000_000, month: 900_000_000 };
const NEEDS = { docker: false, arm: false, memory: false, programs: [] };
const HELD = { cores: 4, memory_mb: 100, seconds: 300 };
/** What a computer of 7 GB says of its memory when nothing runs there. */
const EMPTY = { outside_memory_mb: 400, memory_free_mb: 6700 };
type Hands = Parameters<Awaited<ReturnType<typeof desk>>['hands']>[1];

test('for a job that no rented computer can take two are rented, and no third one', async () => {
  const cases: readonly (readonly [string, Hands, Partial<Facts>])[] = [
    ['a program that is too old there', { needs: { ...NEEDS, programs: [{ name: 'pandoc' as never, least: '3' as never }] } }, { programs: [{ name: 'pandoc' as never, version: '2.9' as never }] }],
    ['Docker, and it cannot be used there', { needs: { ...NEEDS, docker: true } }, { docker: false }],
    ['the disk there is short', {}, { disk_free_mb: 1000 }],
    ['the release there is too old', {}, { understands: false }],
    ['its memory is held by something else', {}, { outside_memory_mb: 7000, memory_free_mb: 100 }],
  ];
  for (const [what, some, its] of cases) {
    const queue = await desk({ limits: MUCH });
    await queue.isFull();
    await queue.hands('a', some);
    await queue.lives(6 * 3600, its);
    assert.deepEqual([queue.service.boxes.length, queue.state.failed, queue.on('a')], [2, 2, null], what);
  }
});

test('memory is compared with what a job gets there: the system holds some, and some stays free', async () => {
  const cases = [['over 7 GB', { measured: null, needs: { ...NEEDS, memory: true } }, null], ['6.5 GB', { measured: { ...HELD, memory_mb: 6500 } }, null], ['5.5 GB', { measured: { ...HELD, memory_mb: 5500 } }, 'Rented 1'], ['over 7 GB on a large one', { rent: 'large', measured: null, needs: { ...NEEDS, memory: true } }, 'Rented 1']] as const;
  for (const [what, some, on] of cases) {
    const queue = await desk({ limits: MUCH });
    await queue.isFull();
    await queue.hands('a', some);
    await queue.lives(300, some.measured === null && on ? {} : EMPTY);
    assert.deepEqual([queue.service.boxes.length, queue.on('a')], [on ? 1 : 0, on], what);
  }
});

test('one that says a word and runs nothing has failed like one that never came, and only a run that begins there ends that', async () => {
  const queue = await desk({ limits: MUCH });
  await queue.isFull();
  for (const mark of ['a', 'b', 'c']) await queue.hands(mark, { project: `brook/${mark}`, needs: { ...NEEDS, docker: true } });
  await queue.lives(3 * 3600, { docker: false });
  assert.deepEqual([queue.state.stopped?.why, queue.service.boxes.length <= 6], ['does-not-start', true], `${queue.service.boxes.length}`);
  await queue.hands('d', { project: 'brook/d' });
  await queue.lives(3000);
  assert.equal(queue.on('d')?.startsWith('Rented'), true);
  assert.equal(queue.state.stopped?.why, 'does-not-start', 'it has its place, and has not begun');
  await queue.starts('d');
  await queue.lives(10);
  assert.deepEqual([queue.state.stopped, queue.state.failed], [null, 0]);
});

test('a computer that ran something came in vain all the same for the job that it could not take', async () => {
  const queue = await desk({ limits: MUCH, tuning: { most: 1 } });
  await queue.isFull();
  await queue.hands('a');
  await queue.hands('docker', { needs: { ...NEEDS, docker: true } });
  await queue.lives(200, { docker: false });
  await queue.starts('a');
  await queue.ends('a');
  await queue.lives(6 * 3600, { docker: false });
  assert.deepEqual([queue.service.boxes.length, queue.on('docker')], [2, null]);
});

test('nothing has failed when the job was withdrawn before its computer came, and an order lets it be tried again', async () => {
  const queue = await desk({ limits: MUCH });
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.withdraws('a');
  await queue.lives(300);
  assert.deepEqual([queue.service.boxes.length, queue.state.failed, queue.state.pause], [1, 0, null]);
  await queue.clears();
  await queue.hands('b', { needs: { ...NEEDS, docker: true } });
  await queue.lives(3 * 3600, { docker: false });
  assert.equal(queue.service.boxes.length, 3);
  await queue.restarts();
  await queue.isFull();
  await queue.lives(3600, { docker: false });
  assert.equal(queue.service.boxes.length, 3, 'it is kept');
  await queue.rent.order({ do: 'on', until: null });
  await queue.lives(300);
  assert.deepEqual([queue.service.boxes.length, queue.on('b')], [4, 'Rented 1']);
});

test('a job that only a rented computer can run ends when two came in vain, and says so', async () => {
  const queue = await desk({ limits: MUCH });
  await queue.says('Anvil', { system: 'macos' });
  await queue.hands('a', { system: 'linux', needs: { ...NEEDS, docker: true } });
  for (let at = 0; at < 3600 && !queue.over('a'); at += 10) {
    for (const box of queue.service.boxes) if (queue.service.isThere(box) && queue.now() - box.from >= 90_000) await queue.says(box.comes_as.name, { docker: false });
    await queue.says('Anvil', { system: 'macos' });
    await queue.goes(10);
  }
  const over = queue.over('a');
  assert.ok(over?.how === 'did-not-run' && over.because === 'nobody-can', JSON.stringify(over));
  assert.deepEqual([queue.service.boxes.length, over.reasons.map(({ on, why }) => [on, why])], [2, [['Anvil', 'system'], ['Rented 1', 'rented-in-vain']]]);
  assert.ok(queue.now() > AFTERNOON);
});

test('a computer whose Docker comes up after its first word waits two minutes for it, and none is rented beside it', async () => {
  for (const [late, on, computers] of [[10, 'Rented 1', 1], [60, 'Rented 1', 1], [110, 'Rented 1', 1], [Infinity, null, 2]] as const) {
    const queue = await desk({ limits: MUCH });
    await queue.isFull();
    await queue.hands('a', { needs: { ...NEEDS, docker: true } });
    await queue.lives(late === Infinity ? 3600 : 290, (spoken) => ({ docker: spoken >= late }));
    assert.deepEqual([queue.on('a'), queue.service.boxes.length], [on, computers], `${late} seconds`);
    const [first] = queue.service.boxes;
    if (late === Infinity) assert.ok(first?.ended && first.ended - first.from <= 230_000, 'and no longer');
  }
});

test('one that has run something, or that lacks more than Docker, does not stand there for that', async () => {
  const cases = [[{ needs: { ...NEEDS, docker: true, programs: [{ name: 'pandoc' as never, least: '3' as never }] } }, false], [{ needs: { ...NEEDS, docker: true } }, true]] as const;
  for (const [some, ran] of cases) {
    const queue = await desk({ limits: MUCH });
    await queue.isFull();
    if (ran) await queue.hands('first');
    await queue.hands('a', some);
    const its = { docker: false, programs: [{ name: 'pandoc' as never, version: '2.9' as never }] };
    await queue.lives(180, its);
    if (ran) { await queue.starts('first'); await queue.lives(10, its); await queue.ends('first'); }
    const from = queue.now();
    await queue.lives(60, its);
    const [first] = queue.service.boxes;
    assert.ok(first?.ended && first.ended - Math.max(from, first.from + 90_000) <= 30_000, `${ran}`);
  }
});

test('a job that was withdrawn while its copy was prepared, or whose preparing failed, is no fault of the computer', async () => {
  for (const how of ['withdrawn', 'not-prepared', 'lost'] as const) {
    const queue = await desk({ limits: MUCH });
    await queue.isFull();
    for (let nth = 0; nth < 5; nth += 1) {
      const mark = `a${nth}`;
      await queue.hands(mark);
      for (let at = 0; at < 3600 && !queue.on(mark); at += 10) await queue.lives(10);
      if (how === 'withdrawn') await queue.withdraws(mark);
      await queue.ends(mark, how === 'not-prepared' ? { how, exit: 1 } : { how });
      if (how === 'lost') { await queue.lives(10); await queue.ends(mark, { how }); }
      await queue.lives(60);
      await queue.withdraws(mark);
    }
    assert.deepEqual([queue.state.failed, queue.state.stopped?.why], how === 'lost' ? [5, 'does-not-start'] : [0, undefined], how);
    if (how === 'lost') continue;
    await queue.clears();
    await queue.hands('docker', { needs: { ...NEEDS, docker: true } });
    await queue.lives(400, { docker: false });
    assert.ok(queue.state.failed > 0, 'and it excuses no other one of the same name');
  }
});

const DOCKER: Hands = { needs: { ...NEEDS, docker: true } };
test('a rented computer whose Docker fails when the job begins says nothing of the job: three different ones are tried, and no fourth', async () => {
  const queue = await desk({ limits: MUCH });
  await queue.isFull();
  await queue.hands('a', DOCKER);
  const tried: number[] = [];
  for (let at = 0; at < 6 * 3600; at += 10) {
    await queue.lives(10, () => ({ docker: tried.at(-1) !== queue.service.boxes.length }));
    if (queue.on('a')) { tried.push(queue.service.boxes.length); await queue.ends('a', { how: 'no-docker' }); }
  }
  assert.deepEqual([tried, queue.service.boxes.length], [[1, 2, 3], 3]);
  assert.equal(queue.never('a'), 'no-docker-there');
});
test('a job goes back to the same rented computer once Docker works there', async () => {
  const queue = await desk({ limits: MUCH });
  await queue.isFull();
  await queue.hands('a', DOCKER);
  for (let at = 0; at < 300 && !queue.on('a'); at += 10) await queue.lives(10);
  await queue.ends('a', { how: 'no-docker' });
  await queue.lives(30, { docker: false });
  assert.equal(queue.on('a'), null);
  await queue.lives(20);
  assert.deepEqual([queue.on('a'), queue.service.boxes.length], ['Rented 1', 1]);
});
