// A job waits for a system of which no computer is on, and one of the other system is free: when the queue says so, and that nothing else follows from it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { DEFAULTS, type Facts } from '../../../src/line/offers.ts';

const LINUX: Partial<Facts> = { system: 'linux' }, MAC: Partial<Facts> = { system: 'macos' };
type Queue = ReturnType<typeof hand>;
type Asks = NonNullable<Parameters<Queue['hands']>[1]>;
const SMALL = { measured: { cores: 2, memory_mb: 100, seconds: 300 } } as const;
const said = (queue: Queue, mark = 'waits') => {
  const tell = queue.stands('Heron').find((one) => one.tell === 'waits' && one.mark === mark);
  return tell?.tell === 'waits' ? tell.other_system ?? null : undefined;
};
/** Anvil runs Linux and was heard long ago, Heron and Kettle run macOS. */
function morning(asks: Asks = {}, mac: Partial<Facts> = {}, settings = DEFAULTS) {
  const queue = hand(settings);
  queue.begins('Heron', 'Anvil');
  const speaks = () => { queue.says('Heron', { ...MAC, ...mac }, queue.state.jobs.flatMap(({ asks: { mark }, run }) => run?.on === 'Heron' && !run.gone ? [queue.there(mark)] : [])); };
  queue.says('Anvil', LINUX);
  for (let at = 0; at < 20; at += 1) { queue.pass(20); speaks(); }
  queue.hands('waits', { system: 'linux', ...SMALL, ...asks });
  return { queue, speaks };
}
const FREE = { has: 'macos', free: ['Heron'] };

test('a job that only its system keeps from a free computer hears of it, and keeps its system and its place', () => {
  const { queue, speaks } = morning();
  assert.deepEqual(said(queue), FREE);
  for (let at = 0; at < 30; at += 1) { queue.pass(20); speaks(); }
  assert.deepEqual([queue.job('waits').asks.system, queue.on('waits')], ['linux', null]);
  queue.says('Anvil', LINUX);
  assert.equal(said(queue), null, 'one is on again');
});
test('the same the other way round, for one that somebody has taken out, and for one that never spoke', () => {
  const queue = hand();
  queue.begins('Heron', 'Anvil');
  queue.says('Anvil', LINUX); queue.says('Heron', MAC);
  queue.move({ what: 'out', of: called('Heron'), out: { as: null, because: null, until: null }, by: null });
  queue.hands('waits', { system: 'macos', ...SMALL });
  assert.deepEqual(said(queue), { has: 'linux', free: ['Anvil'] });
  const unheard = hand();
  unheard.begins('Heron', 'Anvil');
  unheard.says('Heron', MAC);
  unheard.hands('waits', { system: 'linux', ...SMALL });
  assert.equal(said(unheard), null, 'the queue has just begun and listens');
  for (let at = 0; at < 10; at += 1) { unheard.pass(20); unheard.says('Heron', MAC); }
  assert.deepEqual(said(unheard), FREE, 'nobody has ever heard the other one');
});
test('nothing is said when the free computer lacks something else, or is not free for this job', () => {
  const cases: readonly (readonly [string, Asks, Partial<Facts>?, ReturnType<typeof setting>?])[] = [
    ['it runs everywhere', { system: 'any' }],
    ['arm', { needs: { programs: [], arm: true, memory: false, docker: false } }, { arm: false }],
    ['Docker', { needs: { programs: [], arm: false, memory: false, docker: true } }, { docker: false }],
    ['a program', { needs: { programs: [{ name: called('pandoc'), least: null }], arm: false, memory: false, docker: false } }, { programs: [{ name: called('pandoc'), version: null }] }],
    ['a graphics card', { gpu: true }, { gpu: false }],
    ['memory', { measured: { cores: 2, memory_mb: 30_000, seconds: 300 } }, { memory_free_mb: 2_000 }],
    ['cores for jobs', {}, { cores: 0 }],
    ['others', {}, { of_others: 0 }],
    ['the code may not go there', { may_go: ['Anvil'], typed_on: 'Anvil' }],
    ['--here', { runs: 'asked', may_go: 'home' }],
  ];
  for (const [what, asks, mac, settings] of cases) {
    const { queue } = morning({ ...what === 'others' ? { typed_on: 'Anvil' } : {}, ...asks }, mac, settings);
    const tells = ['Heron', 'Anvil'].flatMap((name) => queue.stands(name)).filter((one) => one.tell === 'waits');
    assert.ok(tells.every((one) => one.tell === 'waits' && !one.other_system), what);
  }
});
test('nothing is said of one that is full, out, or kept for another job, nor while all work is paused', () => {
  const { queue } = morning();
  queue.move({ what: 'pause', until: null, because: null, by: null });
  assert.equal(said(queue), null);
  queue.move({ what: 'go-on', by: null });
  assert.deepEqual(said(queue), FREE);
  queue.move({ what: 'out', of: called('Heron'), out: { as: null, because: null, until: null }, by: null });
  assert.equal(said(queue), null);
  queue.move({ what: 'in', of: called('Heron'), as: null, by: null });
  assert.deepEqual(said(queue), FREE);
  queue.hands('full', { system: 'any', measured: { cores: 8, memory_mb: 100, seconds: 900 } });
  queue.starts('full');
  assert.equal(said(queue), null);
});
test('a computer with the right system that only keeps the queue does not count', () => {
  const { queue } = morning();
  queue.says('Kettle', { ...LINUX, cores: 0 });
  assert.deepEqual(said(queue), FREE);
  queue.says('Kettle', { ...LINUX, cores: 4, docker: false });
  assert.equal(said(queue), undefined, 'this one takes it');
});
