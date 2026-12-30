import assert from 'node:assert/strict';
import test from 'node:test';
import { flat, live } from '../../../sim/world.ts';
import { given, PLAIN } from '../../../sim/worlds/one-job.ts';
import { isFileName } from '../../../src/shared/domain/texts.ts';
import { twice } from '../../driver/twice.ts';
import { starts, whole } from '../../driver/whole.ts';

const CONTAINERS = PLAIN.steps.flatMap((step) => 'container' in step ? [step.container] : []);

test('a job without trouble brings its whole result', async () => {
  const told = await twice({});
  whole(told, PLAIN, 'no trouble');
  assert.deepEqual([...told.run.containers], CONTAINERS);
  assert.equal(starts(told), 1);
  assert.equal(new TextDecoder().decode(flat(told.run.printed).bytes), 'added 12 packages\nfirst\na warning \u{1f41f}\nlease: job 7 passed\n');
});

test('a receiver that vanishes before any of its steps comes back to the same job', async () => {
  const steps = (await twice({})).steps.receivers[0] as number;
  assert.ok(steps > 60);
  let [cut, anew] = [0, 0];
  for (let at = 1; at <= steps; at += 1) {
    const told = await live({ trouble: { receivers: [at] } });
    if (told.journal.some((line) => / receiver 2 cuts [0-9]+ bytes$/.test(line))) cut += 1;
    if (told.runs.length > 1) anew += 1;
    whole(told, PLAIN, `vanished at ${at}`);
    assert.equal(starts(told), 1, `vanished at ${at}: the command ran once`);
    assert.deepEqual([...told.run.containers], CONTAINERS);
  }
  assert.equal(cut, PLAIN.steps.filter((step) => 'print' in step).length + 1, 'each piece was once written and not yet counted');
  assert.equal(anew, 1, 'only between keeping that the run goes out and saying so is it lost');
});

test('a worker of before brings its files one by one, also when its receiver vanishes meanwhile', async () => {
  const script = { ...PLAIN, speaks: 1 };
  const [before, now] = [await twice({ script }), await twice({})];
  const calls = ({ journal }: typeof now) => journal.filter((line) => / hears files /.test(line)).length;
  assert.deepEqual([calls(before), calls(now)], [PLAIN.made.length, 1]);
  const steps = before.steps.receivers[0] as number;
  for (let at = steps - 20; at <= steps; at += 1) whole(await live({ script, trouble: { receivers: [at] } }), script, `vanished at ${at}`);
});

test('two files of one name, one of the copy and one of TMPDIR, both come', async () => {
  const names = ['out/a.txt', '$TMPDIR/out/a.txt'];
  const script = { ...PLAIN, job: { ...PLAIN.job, bring: ['out/*', '$TMPDIR/out/*'].map((name) => given(isFileName, name)) }, made: names.map((name, at) => ({ name, packed: 10 + at, length: 20 + at, runs: false, meant: true })) };
  const steps = (await twice({ script })).steps.receivers[0] as number;
  for (let at = 39; at <= steps; at += 1) whole(await live({ script, trouble: { receivers: [at] } }), script, `vanished at ${at}`);
});

test('a disk that is full for one write costs nothing', async () => {
  for (let write = 1; write <= 16; write += 1) {
    const told = await live({ trouble: { full: [write, write + 2] } });
    whole(told, PLAIN, `full at ${write}`);
    assert.equal(starts(told), 1);
  }
});

test('a receiver that vanishes after it has told the worker to end still takes the end, also before the command began', async () => {
  const script = { ...PLAIN, withdrawnAt: 6_000 };
  const steps = (await twice({ script })).steps.receivers[0] as number;
  for (let at = 1; at <= steps; at += 1) {
    const told = await live({ script, trouble: { receivers: [at] } });
    whole(told, script, `vanished at ${at}`);
    assert.equal(starts(told), 0, `vanished at ${at}`);
  }
});
