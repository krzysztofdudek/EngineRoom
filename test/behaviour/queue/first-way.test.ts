import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import type { Way } from '../../../sim/things/way.ts';
import { ANVIL, HERON, KETTLE, name } from '../../../sim/worlds/two-computers.ts';
import { desk } from '../../driver/desk.ts';
import { begun, FACTS, job, LAPTOP, read, REPORT, text } from '../../driver/way.ts';

const CODE = text('the code of the job '.repeat(200));

test('a job typed on one computer runs on another one, and its output, its files and its end come back', async () => {
  const { clock, heron, anvil, place } = await begun();
  const one = heron.types(job('j1'), CODE);
  assert.equal(await one.handed, '1');
  const { over } = await passing(clock, one.over);
  assert.ok(over.how === 'ran' && over.on === ANVIL && over.exit === 0);
  await passes(clock, 25_000);
  assert.equal(read(one.output.get(over.run)), 'one\ntwo\nthree\n');
  assert.deepEqual(one.ends.get(over.run), { what: 'end', printed: 14, files: { count: 1 } });
  assert.deepEqual(one.files.get(over.run)?.map(({ file, bytes }) => [file.name, read(bytes)]), [[REPORT[0], read(REPORT[1])]]);
  assert.deepEqual(one.tells.map(({ tell }) => tell).filter((tell, at, all) => tell !== all[at - 1]), ['code', 'waits', 'given', 'begun', 'over']);
  assert.deepEqual([anvil.there.size, heron.refusals, anvil.refusals], [0, [], []]);
  const [ended] = await place.record.since(0);
  assert.deepEqual([ended?.job, ended?.known?.exit, ended?.known?.runs.map(({ on }) => on)], [1, 0, [ANVIL]]);
});

test('whoever waits for output hears of it at once, not when his time is over', async () => {
  const { clock, heron } = await begun();
  const one = heron.types(job('j1'), CODE);
  const began = clock.now();
  const heard = () => read([...one.output.values()][0]) ?? '';
  while (!heard().includes('two') && clock.now() - began < 60_000) await passes(clock, 500);
  // It prints that after two seconds and then rests for thirty, and its end would wake whoever waits too.
  assert.ok(clock.now() - began < 5_000, `the second line came after ${clock.now() - began} ms`);
  await passing(clock, one.over);
  // The job rests for 32 seconds, and nothing else takes time here.
  assert.ok(clock.now() - began < 34_000, `${clock.now() - began} ms`);
});

test('whatever connection breaks, slows down or says things twice, the job runs once and nothing of its output is missing', async () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const dice = chanceOf(seed);
    const way = (): Way => {
      const kind = dice(8);
      if (kind === 0) return 'nobody';
      if (kind === 1) return { cut: 'up', after: dice(3_000) };
      if (kind === 2) return { cut: 'down', after: dice(600) };
      if (kind === 3) return { slow: 1 + dice(400) };
      if (kind === 4) return { again: dice(40_000) };
      return 'whole';
    };
    const { clock, heron, anvil } = await begun({ ways: { heron: way, anvil: way }, seed });
    const one = heron.types(job('j1'), CODE);
    const { over } = await passing(clock, one.over);
    assert.ok('run' in over && over.exit === 0, `seed ${seed}: ${JSON.stringify(over)}`);
    await passes(clock, 120_000);
    assert.equal(read(one.output.get(over.run)), 'one\ntwo\nthree\n', `seed ${seed}`);
    assert.equal(read(one.files.get(over.run)?.[0]?.bytes), read(REPORT[1]), `seed ${seed}`);
    assert.equal(anvil.there.size, 0, `seed ${seed}`);
  }
});

test('what a computer of a group was given starts as soon as the one that goes on alone knows of it, and that one hears at once', async () => {
  const group = { name: name('Slate'), cores: 8, alone: KETTLE };
  const queue = await desk({ computers: [[HERON, LAPTOP], [ANVIL, { ...FACTS, group }], [KETTLE, { ...FACTS, group, cores: 0 }]] });
  queue.stirred.length = 0;
  await queue.types(HERON, job('j1'));
  assert.ok(queue.stirred.some(([of, what]) => of === KETTLE && what === 'tells'));
  assert.deepEqual(await queue.tells(ANVIL), []);
  const knows = queue.asks.neighbours(KETTLE).map(({ run }) => run);
  await queue.says(KETTLE, { knows });
  assert.deepEqual((await queue.begins(ANVIL)).map(({ run }) => run), knows);
  assert.equal(knows.length, 1);
});
