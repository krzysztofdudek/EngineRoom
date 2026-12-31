// What the rule by use would have done, written beside each job while the limits of the settings decide.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { readJob } from '../../../src/line/domain/reads.ts';
import type { Facts, Settings } from '../../../src/line/offers.ts';
import { endedOf } from '../../../src/telling/domain/line.ts';
import { endedForm, readEnded } from '../../../src/telling/forms/ended.ts';

const IDLE = { cores: 4, processors: 12, untouched_minutes: 60, outside_cores: 0, inside_cores: 0 };
const using = (cores: number) => ({ measured: { cores, memory_mb: 1000, seconds: 300 } });
/** One computer of twelve cores that gives four of them to jobs. */
function limited(its: Partial<Facts> = {}, settings: Settings = setting({})) {
  const queue = hand(settings);
  queue.begins('Anvil');
  const says = (...runs: readonly string[]) => queue.says('Anvil', { ...IDLE, ...its }, runs.map((mark) => queue.there(mark)));
  says();
  /** So many seconds in which the computer goes on speaking. */
  const pass = (seconds: number, ...runs: readonly string[]) => { for (let at = 0; at < seconds; at += 10) { queue.pass(10); says(...runs); } };
  const begins = (mark: string, cores: number) => { queue.hands(mark, { ...using(cores), area: called('brook') }); if (queue.on(mark)) queue.starts(mark); };
  return { queue, pass, begins, wouldBe: (mark: string) => queue.job(mark).by_use };
}

test('a job that waits for the limits has beside it when it would have begun by use, and that stays the first moment', () => {
  const { queue, pass, begins, wouldBe } = limited();
  begins('a', 4);
  assert.deepEqual([queue.on('a'), wouldBe('a')?.on, wouldBe('a')?.from], ['Anvil', 'Anvil', queue.awake], 'both rules begin it at once');
  begins('b', 4);
  pass(30, 'a');
  assert.equal(queue.on('b'), null, 'the limits still decide');
  const said = wouldBe('b');
  assert.deepEqual([said?.on, said?.cores], ['Anvil', 4]);
  assert.ok(said?.from !== null && said?.from_at !== null);
  pass(60, 'a');
  assert.deepEqual(wouldBe('b'), said);
  queue.ends('a');
  pass(10);
  assert.deepEqual([queue.on('b'), wouldBe('b')], ['Anvil', said]);
});
test('a job that the limits begin before the other rule would have has only nulls beside it', () => {
  const late = limited({ t3: [{ on: null, ms: null, late: true }] });
  late.begins('a', 2);
  assert.deepEqual([late.queue.on('a'), late.wouldBe('a')], ['Anvil', { from: null, from_at: null, on: null, cores: null }]);
});
test('one that neither rule lets begin has nothing beside it, and where the other rule decides nothing is compared', () => {
  const { begins, pass, wouldBe } = limited();
  begins('a', 4);
  begins('b', 12);
  begins('c', 12);
  pass(60, 'a');
  assert.deepEqual([wouldBe('c')], [undefined]);
  const decides = limited({}, setting({}, { room: 'by-use' }));
  decides.begins('a', 4);
  assert.equal(decides.wouldBe('a'), undefined);
});
test('it is kept with the job, stands in the record as by_use, and is read back from both', () => {
  const { queue, pass, begins } = limited();
  begins('a', 4);
  begins('b', 4);
  pass(30, 'a');
  queue.move({ what: 'cancel', mark: 'b' as never, by: null });
  const job = queue.job('b');
  assert.deepEqual(readJob(JSON.parse(JSON.stringify(job)))?.by_use, job.by_use);
  const ended = endedOf(job, { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' as never }, null);
  const form = JSON.parse(JSON.stringify(endedForm(ended)));
  assert.deepEqual([form.by_use.on, form.by_use.cores, typeof form.by_use.at], [called('Anvil'), 4, 'string']);
  assert.deepEqual(readEnded(form), ended);
  const { by_use: _, ...older } = form;
  assert.equal(readEnded(older)?.known?.byUse, undefined);
});
