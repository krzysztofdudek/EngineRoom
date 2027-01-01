// A computer to whose jobs the tuning gives no cores stays in every form of the status, with its graphics card.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand } from '../../../sim/things/queued.ts';
import { onDay, types } from '../../../sim/things/typing.ts';
import { readReason, readTuning, settingsAt, UNTUNED, type Facts, type Reason } from '../../../src/line/offers.ts';
import { standsOf } from '../../../src/telling/domain/line.ts';
import { statusFor } from '../../../src/telling/domain/status.ts';
import { statusForm } from '../../../src/telling/forms/status.ts';
import { readReason as readTold } from '../../../src/talk/domain/told.ts';
import { DESK } from '../../driver/alice.ts';

const ANVIL = called('Anvil');
const GROUP = { name: ANVIL, cores: 9, alone: ANVIL };
const GB = 1024;
const areas = [called('Own work')];
/** Anvil has a graphics card and a virtual machine, Skiff, which goes away. Wall time of the queue begins at ten in the morning. */
function queueWith(cores: unknown, its: { readonly anvil?: Partial<Facts>; readonly skiff?: boolean } = {}) {
  const begins = onDay('10:00');
  const tuned = readTuning({ form: 1, computers: { Anvil: { cores } } }, UNTUNED);
  assert.ok(tuned);
  const settings = settingsAt(tuned, begins);
  const queue = hand(settings);
  const speaks = (skiff: boolean) => {
    queue.says('Anvil', { areas, gpu: true, group: GROUP, cores: 9, memory_mb: 64 * GB, memory_free_mb: 60 * GB, inside_cores: 0, inside_memory_mb: 0, used_cores: 1, outside_cores: 1, ...its.anvil });
    if (skiff) queue.says('Skiff', { areas, group: GROUP, memory_mb: 16 * GB, used_cores: 0, outside_cores: 0 });
  };
  speaks(true);
  for (let at = 0; at < 60; at += 1) { queue.pass(10); speaks(its.skiff ?? false); }
  const form = () => {
    const now = { now: begins, awake: queue.awake, key: '0'.repeat(40) as never };
    return statusForm(statusFor({ ...DESK, areas, steers: true }, standsOf(queue.state, queue.stands('Heron'), now, settings)));
  };
  const shows = async (...flags: string[]) => (await types(['status', ...flags], { form: JSON.stringify(form()), time: '10:00' })).screen.out.split('\n').filter((line) => line.includes('Anvil'));
  return Object.assign(queue, { form, shows });
}
const UNTIL = { value: 0, until: new Date(onDay('12:00')).toISOString(), then: null };

const lineOf = (hour = '') => `Anvil takes no processor jobs${hour}, by computers.json`;

test('a computer to which the tuning gives no cores stays in all three forms, with its card and with the hour', async () => {
  const queue = queueWith(UNTIL);
  const [group, ...others] = queue.form().groups;
  assert.deepEqual([others.length, group?.name, group?.cores, group?.ceiling, group?.mode?.cores], [0, 'Anvil', 0, 0, { full: 0, shared: 0 }]);
  const its = group?.computers.find(({ name }) => name === 'Anvil');
  assert.deepEqual([its?.gpu, its?.state, its?.no_cores], ['free', 'free', { until: `${UNTIL.until.slice(0, 19)}Z` }]);
  const all = await queue.shows('--all');
  assert.deepEqual(all.slice(-2), [lineOf(' until 12:00'), 'Anvil gpu: free']);
  assert.ok(!all.some((line) => line.startsWith('Anvil cpu: free')), 'nobody reads that it is free for jobs');
  assert.deepEqual(await queue.shows(), [lineOf(' until 12:00')]);
  queue.hands('g', { gpu: true, typed_on: 'Anvil', runs: 'asked', no_job: true });
  assert.deepEqual([queue.on('g'), queue.form().groups[0]?.computers.find(({ name }) => name === 'Anvil')?.gpu], ['Anvil', 'works'], 'its card takes jobs meanwhile');
  assert.deepEqual((await queue.shows('--all')).filter((line) => line.startsWith('Anvil gpu: ')).length, 1);
});
test('without an end nobody says one, and a computer without a card and without a machine stays too', async () => {
  const queue = queueWith(0, { anvil: { gpu: false } });
  assert.deepEqual([await queue.shows(), queue.form().groups[0]?.computers[0]?.no_cores], [[lineOf()], { until: null }]);
  assert.deepEqual((await queueWith({ ...UNTIL, then: 0 }).shows()), [lineOf()], 'what holds after that hour is the same');
});
test('while its machine is there and takes jobs the same line stands beside it', async () => {
  const queue = queueWith(0, { skiff: true });
  assert.deepEqual([queue.form().groups[0]?.cores, await queue.shows('--all')], [8, ['Anvil cpu: free', lineOf(), 'Anvil gpu: free']]);
});
test('a computer that gives no cores by itself is no matter of the tuning, and is shown only for its card', async () => {
  const away = queueWith(0, { anvil: { cores: 0, gpu: false } });
  assert.deepEqual(away.form().groups, []);
  const card = queueWith(8, { anvil: { cores: 0 } });
  assert.deepEqual([await card.shows(), (await card.shows('--all')).at(-1), 'no_cores' in (card.form().groups[0]?.computers[0] ?? {})], [[], 'Anvil gpu: free', false]);
});
test('a computer that names no cores of its own still takes one job at a time, so nobody says that it takes none', async () => {
  for (const cores of [0, UNTIL]) {
    const queue = queueWith(cores, { anvil: { cores: null, group: null } });
    queue.hands('a', { typed_on: 'Anvil' });
    assert.equal(queue.on('a'), 'Anvil');
    assert.ok(!(await queue.shows('--all')).some((line) => line.includes('takes no processor jobs')));
    assert.ok(queue.form().groups.every(({ computers }) => computers.every((one) => !('no_cores' in one))));
  }
});
test('a computer without its tools, which says no cores then, stays too, with the hour', async () => {
  const without = { anvil: { cores: 0, tools: false, gpu: false } };
  assert.deepEqual(await queueWith(UNTIL, without).shows(), [lineOf(' until 12:00')]);
  assert.deepEqual(queueWith(8, without).form().groups, [], 'when the tuning gives cores, it is no matter of the tuning');
});
test('a job that waits for such a computer says so, until when, and that it passes by itself', async () => {
  const [ends, stays] = [queueWith(UNTIL), queueWith(0)];
  for (const queue of [ends, stays]) queue.hands('a', { typed_on: 'Heron', area: areas[0] ?? null });
  const [form, other] = [ends.form(), stays.form()];
  const its = form.waiting[0]?.reasons.find(({ on }) => on === 'Anvil');
  assert.deepEqual([its?.why, its?.tuned, its?.until], ['no-jobs', { jobs: null, cores: 0 }, `${UNTIL.until.slice(0, 19)}Z`]);
  assert.deepEqual([form, other].map(({ standing }) => standing?.map(({ why, on, ends_by }) => [why, on, ends_by])), [[['no-jobs', 'Anvil', 'by-itself']], [['no-jobs', 'Anvil', 'person']]]);
  assert.match((await ends.shows('--all'))[0] ?? '', /\(Anvil gives no cores to jobs until 12:00, by computers\.json/);
  const own = { form: JSON.stringify(form), time: '10:00', typedHere: [{ number: called('1'), state: 'waits', whole: null, folder: '/home/alice/tidebook' as never, run: null, session: null, title: null }] } as const;
  assert.match((await types(['status'], own)).screen.out, /^yours: 1 waits: Anvil gives no cores to jobs until 12:00, by computers\.json/m);
  assert.match((await stays.shows('--all'))[0] ?? '', /\(Anvil gives no cores to jobs, by computers\.json/);
});
test('the reason goes with its hour to the command and through a restart, and an older one has none', () => {
  for (const one of [{ on: ANVIL, why: 'no-jobs', tuned: { until: 5 } }, { on: ANVIL, why: 'no-jobs', tuned: { until: null } }, { on: ANVIL, why: 'no-jobs' }] satisfies readonly Reason[]) assert.deepEqual([readReason(one), readTold(one)], [one, one]);
});
