// Whole days of a queue with five computers, judged by what they really ran. The world: sim/worlds/queue-days.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, setting } from '../../../sim/things/queued.ts';
import { days, type Mishaps } from '../../../sim/worlds/queue-days.ts';

const NO = {};

test('three hundred jobs of three mornings all end, each counts once, and no computer runs more than it may', async () => {
  for (const seed of [1, 2, 3]) {
    const day = await days({ seed, jobs: 100, hours: 10 / 3, mishaps: NO });
    assert.deepEqual([day.wrong, day.typed, day.ended.never ?? 0, day.lost], [[], 100, 0, 0], `seed ${seed}`);
    assert.ok((day.ended.ran ?? 0) > 67 && day.began > 50, `seed ${seed}: most of them really ran`);
    assert.ok((day.most.Anvil ?? 0) <= 8 && (day.most.Desk ?? 0) <= 9, `seed ${seed}`);
    assert.ok((day.most.Anvil ?? 0) >= 6, `seed ${seed}: and there was enough to do`);
  }
});

test('jobs that fill the memory of two laptops all end, and none waits while a laptop with room for it stands empty', async () => {
  const its = { cores: 8, memory_mb: 10_240 };
  for (const seed of [1, 2]) {
    const day = await days({ seed, jobs: 100, hours: 3, mishaps: NO, memory: true, computers: { Anvil: its, Gable: its } });
    assert.deepEqual([day.wrong, day.ended.never ?? 0], [[], 0], `seed ${seed}`);
  }
});

test('two computers that share their memory and say different numbers of it never want more than there is', async () => {
  const desk = { name: called('Desk'), cores: 9, alone: called('Heron') };
  const computers = { Heron: { cores: 6, system: 'macos', arm: true, memory_mb: 14_336, group: desk }, Skiff: { cores: 6, memory_mb: 14_336, group: desk } } as const;
  // On this day no command that never ran holds more than fits, so each lack would be a fault of the queue.
  const day = await days({ seed: 12, jobs: 20, hours: 0.5, mishaps: NO, memory: true, computers });
  assert.deepEqual([day.wrong, day.ended.never ?? 0, day.over_mb], [[], 0, 0]);
});

test('while the disk, the battery or the heat of the only other computer keeps jobs away the last one takes none of them, and all end when that has passed', async () => {
  const computers = { Anvil: { cores: 8 }, Heron: { cores: 6, system: 'macos' }, Kettle: { cores: 2, last: true } } as const;
  const says = [{ disk_free_mb: 21 * 1024 }, { disk_free_mb: 1024 }, { battery: true }, { hot: true }];
  for (const seed of [1, 2]) {
    const day = await days({ seed, jobs: 60, hours: 2, mishaps: NO, computers, passing: says.map((its, nth) => ({ on: 'Anvil', from: 600 + nth * 1500, to: 1800 + nth * 1500, says: its })) });
    assert.deepEqual([day.wrong, day.ended.never ?? 0], [[], 0], `seed ${seed}`);
  }
});

test('a job that only the last computer can ever run never waits while that one stands empty', async () => {
  for (const seed of [1, 2]) {
    const day = await days({ seed, jobs: 40, hours: 2, mishaps: NO, computers: { Heron: { cores: 6, system: 'macos' }, Kettle: { cores: 2, last: true } }, passing: [{ on: 'Heron', from: 600, to: 3600, says: { disk_free_mb: 21 * 1024 } }] });
    assert.deepEqual([day.wrong, day.ended.never ?? 0, (day.most.Kettle ?? 0) > 0], [[], 0, true], `seed ${seed}`);
  }
});

test('while somebody works beside the queue no computer stands empty for a job that wants quiet and has too few cores there', async () => {
  for (const seed of [1, 2]) {
    const day = await days({ seed, jobs: 100, hours: 4, mishaps: NO, quiet: 4, computers: { Anvil: { cores: 8, processors: 8 } }, beside: [{ on: 'Anvil', from: 4_500, to: 40_000, cores: 5, memory_mb: 0 }] });
    assert.deepEqual([day.wrong, day.ended.never ?? 0], [[], 0], `seed ${seed}`);
  }
});

test('on days with more work than cores, where many run on fewer than they use, a job that wants quiet comes to its turn', async () => {
  for (const seed of [1, 2]) {
    const day = await days({ seed, jobs: 90, hours: 2, mishaps: NO, quiet: 12, longer: 3, computers: { Anvil: { cores: 7, processors: 12 } } });
    const quiet = day.waits.filter(({ alone }) => alone).map(({ seconds }) => seconds / 60);
    assert.deepEqual([day.wrong, day.ended.never ?? 0], [[], 0], `seed ${seed}`);
    assert.ok(quiet.length > 0 && Math.max(...quiet) <= 80, `seed ${seed}: ${quiet.join(', ')} minutes`);
  }
});

test('by what is really used all jobs end too, no computer is asked for a core that has to stay free, and none stands empty for a job', async () => {
  const settings = setting({}, { room: 'by-use' });
  const nobody = { from: 600, to: 2400, says: { untouched_minutes: 60 } };
  const beside = [{ on: 'Anvil', from: 0, to: 40_000, cores: 5, memory_mb: 0 }];
  for (const [seed, mishaps] of [[1, NO], [2, { queueVanishes: 200, cuts: 400 }]] as const) {
    const day = await days({ seed, jobs: 60, hours: 1, settings, mishaps, beside, passing: ['Heron', 'Gable'].map((on) => ({ on, ...nobody })) });
    assert.deepEqual([day.wrong, day.ended.never ?? 0], [[], 0], `seed ${seed}`);
  }
});

test('the same day comes out the same', async () => {
  const mishaps = { queueVanishes: 133, vanishes: 600, cuts: 400 };
  const [one, other] = [await days({ seed: 3, jobs: 40, hours: 1, mishaps }), await days({ seed: 3, jobs: 40, hours: 1, mishaps })];
  assert.deepEqual(one, other);
});

const WORLDS: readonly (readonly [what: string, mishaps: Mishaps, seen: RegExp, seeds?: readonly number[]])[] = [
  ['the queue vanishes again and again', { queueVanishes: 40 }, /the queue vanishes/],
  ['computers sleep for an hour and come back', { sleeps: 467, queueVanishes: 600 }, /sleeps/],
  ['computers lose their network, and go on by themselves', { cuts: 133, vanishes: 1000 }, /goes on by itself/],
  ['the disk of the queue is full, and an older copy of its state is put back', { queueVanishes: 200, fills: 67, turnsBack: 2 }, /disk of the queue is full[^]*older copy|older copy[^]*disk of the queue is full/, [1, 2, 4]],
];
for (const [what, mishaps, seen, seeds = [1, 2]] of WORLDS) test(`no job is lost and none counts twice when ${what}`, async () => {
  for (const seed of seeds) {
    const day = await days({ seed, jobs: 60, hours: 2, mishaps });
    assert.deepEqual([day.wrong, day.ended.never ?? 0], [[], 0], `seed ${seed}`);
    assert.match(day.journal.join('\n'), seen);
  }
});

test('the queue or a computer may vanish between any two moves', async () => {
  // Its jobs are short, so little of it is only waiting. One is withdrawn, and one does not run at all.
  const small = { seed: 245, jobs: 6, hours: 0.1, computers: ['Anvil', 'Gable'] };
  const calm = await days({ ...small, mishaps: NO });
  assert.deepEqual(calm.wrong, []);
  // Most moves only say that all is as it was, so every third of the queue's is enough. Of a computer each word counts.
  for (let move = 1; move < calm.moves; move += 3) assert.deepEqual((await days({ ...small, mishaps: { once: { of: 'queue', move } } })).wrong, [], `the queue after move ${move}`);
  for (const [of, words] of Object.entries(calm.own)) for (let move = 1; move <= words; move += 1) {
    const day = await days({ ...small, mishaps: { once: { of, move } } });
    assert.deepEqual(day.wrong, [], `${of} after word ${move}`);
    assert.match(day.journal.join('\n'), /vanishes/);
  }
});
