// The worker that ships, when its receiver, its disk or it itself goes away.
import assert from 'node:assert/strict';
import test from 'node:test';
import { liveAtWork, type AskAtWork, type AtWork } from '../../../sim/at-work.ts';
import { emptyShelf } from '../../../sim/things/shelf.ts';
import { JOB, PLAIN, type Script } from '../../../sim/worlds/one-job.ts';
import type { End } from '../../../src/passage/offers.ts';
import { clean, endedAt, twiceAtWork, whole } from '../../driver/at-work.ts';

const MINUTE = 60_000;
const timeOf = (line: string | undefined) => Number(line?.split(' ')[0]);

test('a receiver that vanishes at any step is followed by one that gets the whole result', async () => {
  const steps = (await liveAtWork({})).steps.receivers[0] as number;
  for (let at = 1; at <= steps; at += 1) {
    const told = await liveAtWork({ trouble: { receivers: [at] } });
    whole(told, PLAIN, `vanished at ${at}`);
    assert.ok(told.runs.every(({ really }) => really.began <= 1), `vanished at ${at}`);
  }
  await twiceAtWork(() => ({ trouble: { receivers: [24] } }));
});

test('a receiver that vanishes twice in a row, or five times, loses nothing', async () => {
  const steps = (await liveAtWork({})).steps.receivers[0] as number;
  for (let at = 1; at <= steps; at += 6) for (const next of [[1], [2], [5], [18], [2, 4, 3, 5]]) {
    whole(await liveAtWork({ trouble: { receivers: [at, ...next] } }), PLAIN, `vanished at ${at} and ${next}`);
  }
});

test('of several who come to its door a worker keeps only the last, and lets the others go', async () => {
  for (const at of [13, 24, 38]) whole(await liveAtWork({ trouble: { receivers: [at] }, crowded: true }), PLAIN, `vanished at ${at}`);
});

test('a worker whose receiver never comes back ends its job and itself', async () => {
  const script: Script = { ...PLAIN, steps: [...PLAIN.steps, { rest: Infinity }], leaves: [{ called: 'server', does: { stays: true }, letsGo: true }] };
  for (const at of [13, 24, 38]) {
    const told = await twiceAtWork(() => ({ script, trouble: { receivers: [at], receiversAtMost: 1 } }));
    clean(told, `alone from ${at}`);
    assert.ok(told.steps.workers.length === 1);
    const [gone, over] = ['receiver 1 is gone', 'worker 1 is gone'].map((what) => timeOf(told.journal.find((line) => line.endsWith(what))));
    const alone = (over as number) - (gone as number);
    assert.ok(alone >= JOB.seconds * 1_000 + 10 * MINUTE && alone < JOB.seconds * 1_000 + 11 * MINUTE, `it was alone for ${alone}`);
  }
});

test('a worker that vanishes at any step is followed by one that does the whole job', async () => {
  const steps = (await liveAtWork({})).steps.workers[0] as number;
  let twice = 0;
  for (let at = 1; at <= steps; at += 1) {
    const told = await liveAtWork({ trouble: { workers: [at] }, shared: at % 2 === 0 });
    whole({ ...told, shelf: emptyShelf() }, PLAIN, `vanished at ${at}`);
    if (told.runs.length > 1) twice += 1;
  }
  assert.ok(twice > 50, `${twice}`);
});

test('a disk that is full at any one write of the worker costs the job nothing but time, or says so', async () => {
  let writes = 0;
  await liveAtWork({ noRoom: () => { writes += 1; return false; } });
  assert.ok(writes >= 8, `${writes}`);
  const ends = new Set<string>();
  const judged = async (ask: AskAtWork, where: string) => {
    const told = await liveAtWork(ask);
    clean(told, where);
    if (told.result === 'whole') { if (typeof told.run.progress?.ended?.files === 'number') whole(told, PLAIN, where); ends.add(`whole, ${told.run.progress?.ended?.files}`); return; }
    assert.deepEqual([told.result, told.run.progress?.notReady], ['not-ready', { why: 'no-room' }], where);
    ends.add('no-room');
  };
  for (let at = 1; at <= writes; at += 1) { await judged({ noRoom: (write) => write === at }, `write ${at}`); await judged({ noRoom: (write) => write >= at }, `from write ${at} on`); }
  assert.deepEqual([...ends].sort(), ['no-room', 'whole, 2', 'whole, no-room']);
});

/** The run was ended for good a minute after the limit, whatever its worker did, or ten when the worker had said that its command was over. */
function endedByLimit(told: AtWork, seconds: number, what: string) {
  const allowed = told.run.progress?.by ? 10 * MINUTE + 10_000 : MINUTE;
  assert.ok(told.result === 'worker-gone' || told.result === 'broken', `${what}: ${told.result}`);
  assert.ok(endedAt(told) <= seconds * 1_000 + allowed + 5_000, `${what}: ended after ${endedAt(told)}`);
  assert.equal(told.runs.length, 1, what);
  clean(told, what, true);
}

test('a worker that hangs is ended at the limit of its job, whatever holds it', async () => {
  const seconds = 60;
  const script: Script = { ...PLAIN, job: { ...JOB, seconds }, steps: [...PLAIN.steps, { rest: Infinity }] };
  for (const hangs of ['clear', 'pack', 'programs'] as const) endedByLimit(await twiceAtWork(() => ({ script, hangs })), seconds, hangs);
});

test('a worker whose end lies is ended at the limit of its job', async () => {
  const seconds = 60;
  const script: Script = { ...PLAIN, job: { ...JOB, seconds }, steps: [...PLAIN.steps, { rest: Infinity }] };
  const never = new Promise<never>(() => {});
  /** Lets so many calls pass, and then does something else with each. */
  const from = (count: number, otherwise: (end: End) => Partial<End>) => (end: End): End => {
    let calls = 0;
    const other = otherwise(end);
    return { ...end, line: (most) => (calls >= count && other.line ? other.line(most) : end.line(most)), some: (most) => (calls >= count && other.some ? other.some(most) : end.some(most)), write(bytes) { calls += 1; return calls >= count && other.write ? other.write(bytes) : end.write(bytes); } };
  };
  const liars: Readonly<Record<string, AskAtWork['between']>> = {
    'never sends its next word': from(9, () => ({ write: () => never })),
    'never reads what it has fetched': from(2, () => ({ some: () => never })),
    'never reads an answer': from(8, () => ({ line: () => never })),
    'sends half a call, and stays': from(9, (end) => ({ async write(bytes) { await end.write(bytes.subarray(0, 5)); return never; } })),
    'says something else': from(9, (end) => ({ write: (bytes) => end.write(new Uint8Array(bytes.length).fill(120)) })),
  };
  for (const [what, between] of Object.entries(liars)) {
    const told = await twiceAtWork(() => ({ script, between }));
    if (told.runs.length > 1) { assert.ok(endedAt(told) <= 2 * (seconds * 1_000 + MINUTE), `${what}: ${endedAt(told)}`); clean(told, what, true); } else endedByLimit(told, seconds, what);
  }
});
