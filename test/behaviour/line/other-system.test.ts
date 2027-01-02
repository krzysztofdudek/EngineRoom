// A job waits for a system of which no computer is on, and one of the other system is free: when the queue says so, and that nothing else follows from it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { DEFAULTS, newLine, newQueue, type Facts, type Rented, type Rents } from '../../../src/line/offers.ts';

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
test('nothing is said of one that is full or out, nor while all work is paused', () => {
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
test('one whose cores jobs get back at an hour counts as on, and one that never gives any does not', () => {
  for (const [cores, wanted] of [[{ cores: 0 }, FREE], [{ cores: 0, noCoresUntil: 2_000_000_000 }, null]] as const) for (const room of ['by-limits', 'by-use'] as const) for (const tools of [true, false]) {
    const { queue } = morning({}, {}, setting({ computers: new Map([[called('Kettle'), cores]]) }, { room }));
    queue.says('Kettle', { ...LINUX, tools, ...!tools && { cores: 0 } });
    assert.deepEqual(said(queue), wanted, JSON.stringify([cores, room, tools]));
  }
});
test('nothing is said of one that is kept for another job', () => {
  for (const landing of [true, false]) {
    const { queue, speaks } = morning({ measured: { cores: 2, memory_mb: 100, seconds: 36_000 } });
    queue.hands('long', { system: 'any', project: 'brook/long', measured: { cores: 6, memory_mb: 100, seconds: 36_000 } });
    queue.starts('long');
    assert.deepEqual(said(queue), FREE);
    queue.hands('wide', { system: 'macos', project: 'brook/wide', landing, measured: { cores: 8, memory_mb: 100, seconds: 600 } });
    queue.pass(20); speaks();
    assert.equal(queue.on('wide'), null);
    assert.deepEqual(said(queue), landing ? null : FREE);
  }
});
test('nothing is said of a landing while another landing of its project runs', () => {
  for (const landing of [true, false]) {
    const { queue } = morning();
    queue.hands('first', { system: 'any', project: 'brook/harbour', command: 'first', landing: true, ...SMALL });
    queue.starts('first');
    queue.hands('second', { system: 'linux', project: 'brook/harbour', command: 'second', landing, ...SMALL });
    assert.deepEqual(said(queue, 'second'), landing ? null : FREE);
  }
});
test('a computer that becomes free only later is news for the computer where the job was typed', () => {
  const { queue, speaks } = morning();
  queue.hands('full', { system: 'any', measured: { cores: 8, memory_mb: 100, seconds: 900 } });
  queue.starts('full');
  const own = hand(DEFAULTS, newLine(called('Heron'), newQueue));
  own.begins();
  own.hands('waits', { system: 'linux', ...SMALL });
  const hears = () => own.move({ what: 'told', tells: queue.stands('Heron'), beside: [], changes: queue.state.changes, highest: queue.state.count }).tells
    .flatMap((one) => one.tell === 'waits' && one.mark === 'waits' ? [one.other_system ?? null] : []);
  assert.deepEqual(hears(), [null]);
  assert.deepEqual(hears(), [], 'nothing is new');
  queue.ends('full');
  queue.pass(20); speaks();
  assert.deepEqual(hears(), [FREE]);
  assert.deepEqual(hears(), []);
});

const enough = (minutes: number) => ({ default: minutes, large: minutes });
const PAYS: Rents['pays'] = { now: enough(60), day: enough(60), month: enough(60), ever: enough(60) };
const RENTS: Rents = { sizes: { default: { cores: 4, memory_mb: 7168 }, large: { cores: 8, memory_mb: 16_384 } }, lets: { has: () => true }, there: new Map(), came: [], comes: [], pays: PAYS, halts: null, until: null, too_large: [], no_large: false, lacks: new Set(), in_vain: new Map(), aside: new Map() };
const SHORT = { measured: { cores: 2, memory_mb: 100, seconds: 20 } } as const;
const renting = (queue: Queue) => { const tell = queue.stands('Heron').find((one) => one.tell === 'waits'); return tell?.tell === 'waits' ? tell.renting : undefined; };

test('nothing is said when a rented computer comes or may come, also while a short job has not waited long enough for one', () => {
  const project = called('brook/tidebook');
  const long = morning({}, {}, setting({ rents: RENTS })).queue;
  assert.deepEqual([renting(long), said(long)], ['soon', null]);
  const comes = morning(SHORT, {}, setting({ rents: { ...RENTS, comes: [{ project, size: 'default' }] } })).queue;
  assert.deepEqual([renting(comes), said(comes)], ['comes', null]);
  const { queue, speaks } = morning(SHORT, {}, setting({ rents: RENTS }));
  const heard = new Set<string>();
  for (let at = 0; at < 12; at += 1) { heard.add(JSON.stringify([renting(queue), said(queue)])); queue.pass(20); speaks(); }
  assert.deepEqual([...heard], ['[null,null]', '["soon",null]']);
  const never: readonly (readonly [string, Asks, Partial<Rents>])[] = [['its project keeps it at home', { rent: 'no', to_rented: 'no' }, {}], ['the money is used up', {}, { pays: { ...PAYS, now: enough(0), day: enough(0) } }], ['nobody rents', {}, { pays: null }], ['too many came today', {}, { halts: 'starts-of-the-day' }]];
  for (const [what, asks, rents] of never) assert.deepEqual(said(morning({ ...SHORT, ...asks }, {}, setting({ rents: { ...RENTS, ...rents } })).queue), FREE, what);
});
test('a rented computer that can never take the job does not count as on', () => {
  const NOW = 1_000_000_000;
  const cases: readonly (readonly [string, Partial<Rented>, object | null])[] = [
    ['it is there for this project', {}, null], ['for another project', { project: called('brook/harbour') }, FREE], ['it is about to go', { takes: false }, FREE], ['it goes before the job could be over', { goes_at: NOW + 900_000 }, FREE],
  ];
  for (const [what, some, wanted] of cases) {
    const its: Rented = { project: called('brook/tidebook'), size: 'default', takes: true, goes_at: NOW + 7_200_000, prepares: 0, ...some };
    const { queue, speaks } = morning({}, {}, setting({ rents: { ...RENTS, pays: null, there: new Map([[called('Rented 1'), its]]) } }));
    queue.hands('full', { system: 'macos', project: 'brook/full', measured: { cores: 1, memory_mb: 100, seconds: 900 } });
    queue.says('Rented 1', { ...LINUX, cores: 4, processors: 4, memory_mb: 7_168, memory_free_mb: 10 });
    speaks();
    assert.equal(queue.on('waits'), null, what);
    assert.deepEqual(said(queue), wanted, what);
  }
});
