// The worker that ships, in a group that the kernel really holds still, and the watch that ships. Only its clock runs faster.
import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { newDisk } from '../../../sim/things/line.ts';
import { storeOf } from '../../../sim/things/disk.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { startsOn } from '../../../src/run/adapters/starts/linux.ts';
import { startsOnMac } from '../../../src/run/adapters/starts/macos.ts';
import { newRun, watch } from '../../../src/run/offers.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { isCommandWord, isWholePath } from '../../../src/shared/domain/texts.ts';
import type { Clock } from '../../../src/shared/ports/clock.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { startsHere, until } from '../../driver/starts.ts';
import { IS_MAC, NOT_ALONE } from '../../driver/system.ts';

/** While the run is held still nothing happens but that its limit passes. */
const [FASTER, FASTER_STILL] = [10, 50];
/** This process stands still itself for a moment when the computer is full, and that is not what is tried here. So no more than this passes until the next ring, however late that is. */
const AT_ONCE = 2_000;
let [looked, passed, may, faster] = [realClock.awake(), 0, AT_ONCE, FASTER];
const awake = () => { const at = realClock.awake(); const more = Math.min((at - looked) * faster, may); passed += more; may -= more; looked = at; return passed; };
const fast: Clock = { now: awake, awake, ring: (after, what) => realClock.ring(after / faster, () => { awake(); may = AT_ONCE; what(); }) };
const goes = (times: number) => { awake(); faster = times; };
/** It waits until this test opens the way on, and says something each second meanwhile, so that nobody takes it for silent on a clock that runs so fast. The bash of a Mac knows no part of a second. */
const JOB = 'mkfifo "$1"; exec 3<>"$1"; echo began; until read -r -t 1 _ <&3; do echo goes on; done; echo ended; exit 5';

test('real way: a run that the kernel holds still for longer than its limit goes on afterwards, and ends as it should', { skip: NOT_REAL || NOT_ALONE }, async (t) => {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'still-')));
  t.after(() => rm(home, { recursive: true, force: true }));
  const { again, freezes } = await startsHere(t, IS_MAC ? startsOnMac : startsOn, [process.execPath, resolve('src/programs/worker.ts'), `${home}/jobs`]);
  const starts = again();
  const [run] = newDisk().runs as [ReturnType<typeof newDisk>['runs'][number]];
  const [store, notes, said]: [ReturnType<typeof storeOf>, string[], () => string] = [storeOf(run), [], () => run.output.map(({ bytes }) => new TextDecoder().decode(bytes)).join('')];
  const seconds = 60;
  const over = watch({
    run: run.name, leaves_nothing: false, copy: null, code: null, packages: null, prepare: null, keep: [], folder: given(isWholePath, home), variables: [], docker: false, bring: [], seconds,
    command: ['bash', '-c', JOB, 'bash', `${home}/go`].map((word) => given(isCommandWord, word)),
  }, newRun(fast.now()), {
    output: async (printed) => store.output(printed), cut: async (at) => store.cut(at), keep: async () => 'kept', container: async () => 'kept', file: async () => 'kept',
    fetched: async () => assert.fail('it has no code'), place: async () => ({ do: 'begin', processes: 1 }), wish: () => null, notes: (what) => { notes.push(what); },
  }, { open: () => starts.open(run.name, null), runs: () => starts.runs(run.name), end: () => starts.end(run.name) }, fast);
  await until(async () => said().includes('goes on'));
  await freezes(run.name, true);
  goes(FASTER_STILL);
  const from = fast.awake();
  await until(async () => fast.awake() - from > (seconds + 15) * 1_000);
  assert.equal(await starts.runs(run.name), 'frozen');
  goes(FASTER);
  await freezes(run.name, false);
  await writeFile(`${home}/go`, 'on\n');
  assert.deepEqual(await over, { how: 'whole', cut: null, exit: 5, files: 0 }, notes.join(', '));
  assert.deepEqual([said().match(/began/g)?.length, said().endsWith('ended\n')], [1, true]);
  assert.deepEqual(notes.filter((what) => what !== 'over'), []);
});
