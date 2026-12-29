import assert from 'node:assert/strict';
import test from 'node:test';
import { chanceOf } from '../../../sim/things/chance.ts';
import { flat, live, type Lived, type Trouble } from '../../../sim/world.ts';
import { given, PLAIN, type Script } from '../../../sim/worlds/one-job.ts';
import { isCommandWord, isWholePath } from '../../../src/shared/domain/texts.ts';
import { twice } from '../../driver/twice.ts';
import { starts, whole } from '../../driver/whole.ts';

/** What came of a run whose worker is gone stays as it was, and is no result. */
function lost(run: Lived | undefined, where: string) {
  assert.equal(run?.progress?.over, 'worker-gone', where);
  assert.ok(run.really.began <= 1, where);
  const [kept, truth] = [flat(run.printed).bytes, flat(run.really.printed).bytes];
  assert.deepEqual(kept, truth.subarray(0, kept.length), where);
  assert.equal(kept.length, run.progress.at, `${where}: what lies there is what was counted`);
}
/** One in ten is played twice. */
let played = 0;
const vanishing = async (trouble: Trouble, script = PLAIN) => ({ told: await ((played += 1) % 10 ? live : twice)({ script, trouble }), where: JSON.stringify(trouble) });

test('a worker that vanishes before any of its steps ends its run, and the job starts again as another one', async () => {
  const steps = (await twice({})).steps.workers[0] as number;
  assert.ok(steps > 60);
  const seen = new Set<string>();
  for (let at = 1; at <= steps; at += 1) {
    const { told, where } = await vanishing({ workers: [at] });
    whole(told, PLAIN, where);
    const [first, second, third] = told.runs;
    seen.add(!second ? 'whole' : first?.progress?.begun === null ? 'before begin' : 'after begin');
    if (!second) continue;
    lost(first, where);
    assert.equal(third, undefined, where);
    assert.notEqual(second.name, first?.name, where);
    assert.equal(second.really.began, 1, where);
  }
  assert.deepEqual([...seen].sort(), ['after begin', 'before begin', 'whole']);
});

test('a job whose worker is gone twice does not start a third time', async () => {
  for (let at = 1; at <= 60; at += 1) {
    const { told, where } = await vanishing({ workers: [at, 61 - at] });
    assert.deepEqual([told.result, told.runs.length, told.left], ['worker-gone', 2, false], where);
    for (const run of told.runs) lost(run, where);
  }
});

test('a job in the own folder of a person does not start again once it has begun', async () => {
  const { copy, code, prepare, folder, ...rest } = PLAIN.job;
  const script: Script = { ...PLAIN, prepares: { prints: '', exit: 0, rest: 0 }, job: { ...rest, copy: null, code: null, prepare: null, folder: given(isWholePath, '/srv/work'), command: [given(isCommandWord, 'true')] } };
  const steps = (await twice({ script })).steps.workers[0] as number;
  const seen = new Set<string>();
  for (let at = 1; at <= steps; at += 1) {
    const { told, where } = await vanishing({ workers: [at] }, script);
    const [first] = told.runs;
    const begun = first?.progress?.begun !== null && first?.progress?.over !== 'whole';
    seen.add(`${begun} ${told.result}`);
    assert.deepEqual([told.result, told.runs.length], begun ? ['worker-gone', 1] : ['whole', first?.progress?.over === 'whole' ? 1 : 2], where);
    assert.ok(starts(told) <= 1, where);
  }
  assert.deepEqual([...seen].sort(), ['false whole', 'true worker-gone']);
});

test('a receiver that vanishes too does not give one run out twice', async () => {
  const chance = chanceOf(11);
  const ends = new Set<string>();
  for (let round = 0; round < 150; round += 1) {
    const { told, where } = await vanishing({ workers: [1 + chance(60)], receivers: [1 + chance(80), 1 + chance(40)] });
    ends.add(`${told.result} ${told.runs.length}`);
    if (told.result === 'whole') whole(told, PLAIN, where);
    for (const run of told.result === 'whole' ? told.runs.slice(0, -1) : told.runs) lost(run, where);
    assert.ok(told.runs.length <= 2 && !told.left, where);
  }
  assert.ok(ends.has('whole 1') && ends.has('whole 2'), [...ends].join(', '));
});

test('a result that is whole stays so when both vanish before the worker has heard it', async () => {
  const { steps } = await twice({});
  const [receivers, workers] = [steps.receivers[0] as number, steps.workers[0] as number];
  let unheard = 0;
  for (let one = receivers - 5; one <= receivers; one += 1) for (let other = workers - 2; other <= workers + 6; other += 1) {
    const { told, where } = await vanishing({ receivers: [one], workers: [other] });
    const kept = told.journal.findIndex((line) => / keeps [0-9]+ bytes, 3 files, whole$/.test(line));
    whole(told, PLAIN, where);
    if (told.runs.length === 1 && told.journal.slice(kept).some((line) => line.endsWith('gone, whole'))) unheard += 1;
    if (told.runs.length > 1) assert.notEqual(told.runs[0]?.progress?.over, 'whole', where);
  }
  assert.ok(unheard > 0, 'in some of them nobody heard it');
});

test('a disk that is full just before the worker vanishes leaves no output that nobody counted', async () => {
  // Each of these writes would have counted the piece of output just written.
  const writes = (await live({})).journal.filter((line) => / (writes|keeps|notes) /.test(line));
  const counting = writes.flatMap((line, at) => / writes /.test(line) ? [at + 2] : []);
  assert.equal(counting.length, 4);
  let cut = 0;
  for (const write of counting) for (let at = 1; at <= 68; at += 1) {
    const { told, where } = await vanishing({ workers: [at], full: [write] });
    if (told.result === 'whole') whole(told, PLAIN, where);
    for (const run of told.result === 'whole' ? told.runs.slice(0, -1) : told.runs) lost(run, where);
    // The next connection cuts it too, so only those count where no door was opened after the write.
    const [cuts, wrote] = [told.journal.findIndex((line) => / cuts [0-9]+ bytes$/.test(line)), (line: string) => / writes /.test(line)];
    const before = told.journal.slice(0, Math.max(cuts, 0));
    if (cuts > 0 && !before.slice(before.findLastIndex(wrote)).some((line) => line.endsWith(' opens the door'))) cut += 1;
  }
  assert.ok(cut >= counting.length, `${cut} were cut`);
});

test('a worker that only passes on may vanish too', async () => {
  for (let at = 1; at <= 27; at += 1) whole(await live({ trouble: { receivers: [25], workers: [Infinity, at] } }), PLAIN, `vanished at ${at}`);
});

test('a worker that nobody asks any more ends the job and itself, ten minutes after its time', async () => {
  const told = await twice({ trouble: { receivers: [25], receiversAtMost: 1 } });
  assert.equal(told.left, false);
  assert.equal(told.result, null);
  assert.ok(told.took >= (PLAIN.job.seconds + 600) * 1_000);
});
