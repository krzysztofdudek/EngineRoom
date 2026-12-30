// A computer that computes last. Each case is a fault that readers once found in a queue with this rule: a computer stepped back for one
// that only looked as if it could take the job.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { DEFAULTS, meanwhileOf, newLine, newQueue, type Facts } from '../../../src/line/offers.ts';

type Said = Record<string, Partial<Facts>>;
/** Kettle keeps the queue and computes last. */
function queueOf(said: Said, settings = DEFAULTS) {
  const queue = hand(settings);
  const all: Said = { Kettle: { cores: 2, last: true }, ...said };
  queue.begins(...Object.keys(all));
  const speak = (...silent: readonly string[]) => { for (const [name, its] of Object.entries(all)) if (!silent.includes(name)) queue.says(name, its, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark)] : [])); };
  speak();
  return Object.assign(queue, { speak, all, passes(minutes: number, ...silent: readonly string[]) { for (let nth = 0; nth < minutes * 6; nth += 1) { queue.pass(10); speak(...silent); } } });
}
const whys = (queue: ReturnType<typeof queueOf>, mark = 'a') => {
  const said = queue.stands(queue.job(mark).asks.typed_on).find((tell) => tell.tell === 'waits' && tell.mark === mark);
  return said?.tell === 'waits' ? Object.fromEntries(said.reasons.map(({ on, why }) => [on, why])) : {};
};
const out = (queue: ReturnType<typeof queueOf>, of: string, as: string | null = null) => queue.move({ what: 'out', of: called(of), out: { until: null, as: as === null ? null : called(as), because: null }, by: null });
const wide = { measured: { cores: 8, memory_mb: null, seconds: null } };

test('a busy computer is no missing one, and only a missing one lets the last one compute', () => {
  const queue = queueOf({ Anvil: { cores: 2 } });
  queue.hands('a', { typed_on: 'Kettle' }); queue.starts('a');
  queue.hands('b', { typed_on: 'Kettle' });
  assert.deepEqual([queue.on('a'), whys(queue, 'b')], ['Anvil', { Kettle: 'others-can', Anvil: 'cores' }]);
  queue.passes(120);
  assert.equal(queue.on('b'), null, 'however long it waits');
  queue.passes(2, 'Anvil');
  assert.deepEqual([queue.on('a'), whys(queue, 'b')], ['Kettle', { Kettle: 'cores', Anvil: 'silent' }]);
});

test('each thing that makes a computer a missing one lets the last one compute', () => {
  for (const its of [{ system: 'macos' }, { battery: true }, { hot: true }, { disk_free_mb: 1024 }, { asleep: true }, { of_others: 0 }, { cores: 0 }] as readonly Partial<Facts>[]) {
    const queue = queueOf({ Anvil: its });
    queue.hands('a', { typed_on: 'Kettle', system: 'linux' });
    assert.equal(queue.on('a'), 'Kettle', JSON.stringify(its));
  }
  const queue = queueOf({ Anvil: {} });
  queue.hands('a', { typed_on: 'Kettle', needs: { programs: [{ name: called('swift'), least: null }], arm: false, memory: false, docker: false } });
  assert.equal(queue.on('a'), null, 'nobody has looked yet');
  queue.all.Kettle = { ...queue.all.Kettle, programs: [{ name: called('swift'), version: called('6') }] };
  queue.all.Anvil = { programs: [{ name: called('swift'), version: null }] };
  queue.speak();
  assert.equal(queue.on('a'), 'Kettle');
});

test('code that does not arrive is waited for ten minutes, and each new job has its own ten', () => {
  const queue = queueOf({ Anvil: {} });
  queue.hands('a', { typed_on: 'Kettle', same: 's' as never }, false);
  queue.passes(9.5);
  assert.deepEqual(whys(queue), { Kettle: 'others-can', Anvil: 'code-on-its-way' });
  queue.hands('b', { typed_on: 'Kettle', same: 's' as never }, false);
  assert.equal(queue.job('b').since, queue.job('a').since, 'it takes over the place');
  queue.passes(1);
  assert.equal(queue.on('b'), null);
  queue.passes(9);
  assert.equal(queue.on('b'), 'Kettle');

  const only = queueOf({});
  only.hands('a', { typed_on: 'Kettle' }, false);
  assert.equal(only.on('a'), 'Kettle', 'nobody else is there, so the code lies where it has to');

  // The one where it was typed is short of room, and the other one can never get the code.
  const stuck = queueOf({ Kettle: { cores: 0 }, Heron: { system: 'macos', disk_free_mb: 1024 }, Skiff: { system: 'macos' } });
  stuck.hands('a', { system: 'macos' }, false);
  stuck.passes(9);
  assert.deepEqual(whys(stuck), { Kettle: 'system', Heron: 'short-disk', Skiff: 'code-on-its-way' }, 'and both say why');
  stuck.passes(2);
  assert.equal(stuck.on('a'), 'Heron', 'so it is tried where it lies');
});

test('a computer with room takes any job at once, however long it is', () => {
  const queue = queueOf({ Heron: { cores: 4 }, Skiff: { cores: 4 } });
  queue.hands('a', { typed_on: 'Heron', measured: { cores: 4, memory_mb: null, seconds: 1500 } });
  queue.hands('b', { typed_on: 'Heron', landing: true, project: 'brook/harbour', measured: { cores: 4, memory_mb: null, seconds: 1500 } });
  assert.deepEqual([queue.on('a'), queue.on('b')], ['Skiff', 'Heron']);
});

test('a computer that falls silent is still short of memory for the others with its processor', () => {
  const desk = { group: { name: called('Desk'), cores: 8, alone: called('Skiff') } };
  const queue = queueOf({ Heron: { system: 'macos', cores: 6, ...desk }, Anvil: { cores: 6, ...desk } }, setting({}, { calmMinutes: 60 }));
  const one = { command: 'other', system: 'linux', measured: { cores: 1, memory_mb: null, seconds: null } } as const;
  queue.hands('a', one); queue.starts('a');
  queue.all.Heron = { system: 'macos', cores: 6, memory_short: true, ...desk };
  queue.speak();
  queue.passes(1);
  queue.passes(1, 'Heron');
  queue.hands('b', one);
  assert.deepEqual([queue.on('a'), whys(queue, 'b').Anvil], ['Anvil', 'short-memory']);
  queue.passes(50, 'Heron');
  assert.equal(queue.on('b'), null);
  queue.passes(15, 'Heron');
  assert.equal(queue.on('b'), 'Anvil');

  // Nor does it help to go round by the other one: both count together, whoever has them.
  const both = queueOf({ Heron: { system: 'macos', gpu: true, cores: 6, memory_short: true, ...desk }, Anvil: { cores: 6, ...desk } }, setting({}, { calmMinutes: 60 }));
  both.hands('first', one); both.starts('first');
  both.hands('a', { system: 'linux' }); both.hands('b', { system: 'macos' }); both.hands('c', { gpu: true });
  assert.deepEqual([both.on('a'), both.on('b'), whys(both, 'c')], [null, null, { Kettle: 'looks-for-card', Heron: 'short-memory', Anvil: 'looks-for-card' }]);
});

test('cores that others of a group hold are held cores, and not work beside the queue', () => {
  const desk = { group: { name: called('Desk'), cores: 6, alone: called('Skiff') } };
  const queue = queueOf({ Kettle: { cores: 0 }, Heron: { system: 'macos', cores: 6, ...desk }, Anvil: { cores: 6, load_percent: 95, outside_cores: 0, ...desk } });
  queue.hands('a', { system: 'macos', measured: { cores: 6, memory_mb: null, seconds: null } });
  queue.hands('b', { system: 'linux', typed_on: 'Kettle' });
  assert.equal(whys(queue, 'b').Anvil, 'cores');
});

test('two that take only what has to be there do not step back for each other', () => {
  const bound = setting({ computers: new Map(['Anvil', 'Gable'].map((name) => [called(name), { takes: 'bound' }])) });
  const queue = queueOf({ Kettle: { cores: 0 }, Anvil: {}, Gable: {} }, bound);
  queue.hands('a', { typed_on: 'Kettle' });
  assert.equal(queue.on('a'), 'Anvil');
  const short = queueOf({ Anvil: { disk_free_mb: 1024 }, Gable: { disk_free_mb: 1024 } }, bound);
  short.hands('a', { typed_on: 'Kettle' });
  assert.equal(short.on('a'), 'Kettle');
  const lasting = queueOf({ Anvil: { last: true }, Gable: { last: true } });
  lasting.hands('a', wide);
  assert.notEqual(lasting.on('a'), null);
});

test('one that takes only what has to be there is no reason to wait', () => {
  const queue = queueOf({ Anvil: {} }, setting({ computers: new Map([[called('Anvil'), { takes: 'bound' }]]) }));
  queue.hands('a', { typed_on: 'Kettle' });
  assert.equal(queue.on('a'), 'Anvil', 'nobody else would, and it is not the last one');
  queue.hands('b', { typed_on: 'Kettle', ...wide }); 
  assert.equal(queue.on('b'), 'Kettle', 'it has no room, and Kettle does not wait for it');
});

test('a pause without an end makes a computer a missing one, and that of a program ends by itself', () => {
  const queue = queueOf({ Anvil: {} });
  out(queue, 'Anvil');
  queue.hands('a', { typed_on: 'Heron' }); queue.hands('b', { typed_on: 'Heron' });
  assert.deepEqual([queue.on('a'), whys(queue, 'b')], ['Kettle', { Kettle: 'cores', Anvil: 'out' }]);
  const program = queueOf({ Anvil: {} });
  out(program, 'Anvil', 'Recorder');
  program.hands('a', { typed_on: 'Heron' });
  assert.deepEqual([program.on('a'), whys(program)], [null, { Kettle: 'others-can', Anvil: 'out' }]);
  program.passes(181);
  assert.equal(program.on('a'), 'Anvil', 'after three hours at the latest');
});

test('during an update nobody is missing because of the version', () => {
  const queue = queueOf({ Anvil: { understands: false } });
  queue.hands('a', { typed_on: 'Kettle' });
  assert.deepEqual(whys(queue), { Kettle: 'others-can', Anvil: 'old-version' });
  const same = queueOf({ Anvil: { understands: false } });
  same.hands('a', { typed_on: 'Kettle' });
  queue.all.Anvil = {}; queue.speak();
  assert.equal(queue.on('a'), 'Anvil');
  same.passes(11);
  assert.equal(same.on('a'), 'Kettle', 'but one that stays old is');
});

test('it takes jobs of others only while nobody else can, and as many at once as it says', () => {
  const queue = queueOf({ Kettle: { cores: 4, last: true, of_others: 1 }, Anvil: {} });
  const one = { system: 'linux', measured: { cores: 1, memory_mb: null, seconds: null } } as const;
  queue.passes(2, 'Anvil');
  queue.hands('a', one); queue.starts('a'); queue.hands('b', one);
  assert.deepEqual([queue.on('a'), whys(queue, 'b')], ['Kettle', { Kettle: 'enough-of-others', Anvil: 'silent' }]);
  queue.speak();
  assert.deepEqual(whys(queue, 'b'), { Kettle: 'others-can', Anvil: 'just-back' });
  queue.passes(2);
  assert.deepEqual([queue.on('a'), queue.on('b')], ['Kettle', 'Anvil'], 'the next one goes to the computer that is back, and what runs stays');
  queue.ends('a');
  assert.equal(queue.job('a').over?.how, 'ran');
});

test('nor does it take what another one could take that is only short of memory for a while', () => {
  const queue = queueOf({ Anvil: {}, Gable: { system: 'macos' } });
  queue.hands('a', { typed_on: 'Anvil', system: 'linux', measured: { cores: 1, memory_mb: null, seconds: null } }); queue.starts('a');
  queue.all.Anvil = { memory_short: true };
  queue.speak();
  queue.hands('b', { typed_on: 'Kettle', command: 'other', system: 'linux' });
  assert.deepEqual(whys(queue, 'b'), { Kettle: 'others-can', Anvil: 'short-memory', Gable: 'system' });
});

const linux = { typed_on: 'Heron', system: 'linux' } as const;
/** Kettle is last, Heron can only type, and Anvil is what the case says. */
const three = (its: Partial<Facts> = {}, more: Said = {}) => queueOf({ Heron: { system: 'macos' }, Anvil: its, ...more });
const pause = (queue: ReturnType<typeof queueOf>, seconds: number | null) => queue.move({ what: 'out', of: called('Anvil'), out: { until: seconds === null ? null : 1_000_000_000 + queue.awake + seconds * 1000, as: null, because: null }, by: null });
const waitsAs = (queue: ReturnType<typeof queueOf>) => { const { why, on } = queue.job('a').waited.at(-1) ?? {}; return { why, on }; };

test('a computer that something keeps back which passes by itself is no missing one: the job waits for it and says why', () => {
  for (const [its, why] of [[{ disk_free_mb: 21 * 1024 }, 'only-own-jobs'], [{ disk_free_mb: 1024 }, 'short-disk'], [{ battery: true }, 'on-battery'], [{ hot: true }, 'hot']] as const) {
    const queue = three(its);
    queue.hands('a', linux);
    queue.passes(120);
    assert.deepEqual([queue.on('a'), whys(queue)], [null, { Kettle: 'others-can', Heron: 'system', Anvil: why }], why);
    assert.deepEqual(waitsAs(queue), { why: 'nobody-can', on: null }, 'it does not wait for the last one');
    queue.all.Anvil = {}; queue.speak();
    assert.equal(queue.on('a'), 'Anvil', why);
  }
  const back = three();
  back.passes(2, 'Anvil'); back.speak();
  back.hands('a', linux);
  assert.deepEqual(whys(back), { Kettle: 'others-can', Heron: 'system', Anvil: 'just-back' });
  back.passes(2.5);
  assert.equal(back.on('a'), 'Anvil');
});

test('a pause with an end is waited for, and one without an end is not', () => {
  const queue = three();
  pause(queue, 1800);
  queue.hands('a', linux);
  assert.deepEqual(whys(queue), { Kettle: 'others-can', Heron: 'system', Anvil: 'out' });
  queue.passes(31);
  assert.equal(queue.on('a'), 'Anvil');
  const open = three();
  pause(open, null);
  open.hands('a', linux);
  assert.equal(open.on('a'), 'Kettle');
  const both = three();
  pause(both, 1800);
  both.hands('a', linux);
  pause(both, null);
  assert.equal(both.on('a'), 'Kettle', 'nobody knows any more when it ends');
});

test('what passes hides nothing that does not: then the last one computes', () => {
  const short = { disk_free_mb: 21 * 1024 };
  for (const its of [{ ...short, docker: false }, { ...short, system: 'macos' }, { ...short, of_others: 0 }, { ...short, cores: 0 }, { ...short, tools: false }] as readonly Partial<Facts>[]) {
    const queue = three(its);
    queue.hands('a', { ...linux, needs: { programs: [], arm: false, memory: false, docker: true } });
    assert.equal(queue.on('a'), 'Kettle', JSON.stringify(its));
  }
  const silent = three(short);
  silent.hands('a', linux);
  silent.passes(2, 'Anvil');
  assert.equal(silent.on('a'), 'Kettle', 'a silent one');
  const paused = three();
  pause(paused, 7200);
  paused.hands('a', linux);
  paused.passes(2, 'Anvil');
  assert.equal(paused.on('a'), 'Kettle', 'one that is out for a while and silent');
  const left = three(short);
  left.hands('a', linux);
  left.move({ what: 'leaves', computer: called('Anvil'), asked: null });
  assert.equal(left.on('a'), 'Kettle', 'one that has left');
  const card = three(short);
  card.hands('a', { ...linux, may_go: ['Heron', 'Kettle'] });
  assert.equal(card.on('a'), 'Kettle', 'one that may not get the code');
  const lost = three();
  lost.hands('a', linux);
  for (const _ of [1, 2]) { lost.starts('a'); lost.ends('a', { how: 'lost' }); }
  lost.all.Anvil = short; lost.speak();
  assert.equal(lost.on('a'), 'Kettle', 'one that has lost it twice');
  const code = three(short);
  code.hands('a', linux, false);
  code.passes(9);
  assert.equal(whys(code).Kettle, 'others-can');
  code.passes(2);
  assert.equal(whys(code).Kettle, 'code-on-its-way', 'one that never gets the code');
});

test('only the last one waits like this, never for another last one, and not with what was typed on it', () => {
  const short = { disk_free_mb: 21 * 1024 };
  const typed = three(short);
  typed.hands('a', { typed_on: 'Kettle', system: 'linux' });
  assert.equal(typed.on('a'), 'Kettle');
  const two = three({ ...short, last: true });
  two.hands('a', linux);
  assert.equal(two.on('a'), 'Kettle');
  const bound = queueOf({ Heron: { system: 'macos' }, Anvil: short, Gable: {} }, setting({ computers: new Map([[called('Gable'), { takes: 'bound' }]]) }));
  bound.hands('a', linux);
  assert.equal(bound.on('a'), 'Gable', 'one that takes only landings takes it as before');
});

test('a measurement gets the last one while another job only waits for a computer that is short of disk', () => {
  const queue = three({ disk_free_mb: 21 * 1024 });
  queue.hands('a', linux);
  queue.hands('b', { typed_on: 'Kettle', command: 'npm run waves', system: 'linux', alone: true });
  assert.deepEqual([queue.on('a'), queue.on('b')], [null, 'Kettle']);
});

const takes = (queue: ReturnType<typeof queueOf>, name: string, isOut: boolean) => queue.move(isOut ? { what: 'out', of: called(name), out: { until: null, as: null, because: null }, by: null } : { what: 'in', of: called(name), as: null, by: null });
test('the last one takes a job when another one stands open and would only step back for it, whoever else is held up for a while', () => {
  const queue = three({}, { Gable: { disk_free_mb: 21 * 1024 } });
  takes(queue, 'Kettle', true);
  queue.hands('a', linux);
  for (const nth of [1, 2]) { assert.equal(queue.on('a'), 'Anvil'); queue.passes(1.5, 'Anvil'); assert.equal(queue.on('a'), null); if (nth === 1) queue.passes(2.5); }
  takes(queue, 'Kettle', false);
  assert.deepEqual([queue.on('a'), whys(queue).Gable], [null, 'only-own-jobs'], 'Anvil is silent, and Gable is waited for');
  queue.passes(2.5);
  assert.equal(queue.on('a'), 'Kettle', 'Anvil is open, and went silent twice with it');
});

test('a place that nobody has taken yet is taken back too when the job that took all cores holds memory that nobody knows', () => {
  for (const memory_mb of [2_500, 32_768]) {
    const queue = hand();
    const says = () => queue.says('Kettle', { cores: 2, memory_mb, memory_free_mb: memory_mb - 500 });
    queue.begins('Kettle'); says();
    queue.hands('a', { typed_on: 'Heron', may_go: ['Kettle'], command: 'new' });
    const own = hand(DEFAULTS, newLine(called('Kettle'), newQueue));
    own.begins('Kettle'); own.says('Kettle', { cores: 2 }); own.move({ what: 'silent' });
    own.hands('b', { typed_on: 'Kettle', command: 'npm run waves' }); own.starts('b');
    queue.move({ what: 'meanwhile', computer: called('Kettle'), jobs: meanwhileOf(own.state) });
    assert.deepEqual([queue.on('b'), queue.on('a'), queue.job('a').before.map(({ end }) => end?.how)], ['Kettle', null, ['not-taken']], `${memory_mb}`);
  }
});

test('a place that nobody has taken yet goes to what the last one has begun by itself, also when another one could take that job by now', () => {
  for (const its of [{}, { disk_free_mb: 21 * 1024 }] as readonly Partial<Facts>[]) {
    const queue = three(its);
    takes(queue, 'Anvil', true);
    queue.hands('a', { ...linux, measured: { cores: 2, memory_mb: null, seconds: null } });
    assert.equal(queue.on('a'), 'Kettle');
    const own = hand(DEFAULTS, newLine(called('Kettle'), newQueue));
    own.begins('Kettle'); own.says('Kettle', { cores: 2, last: true }); own.move({ what: 'silent' });
    own.hands('b', { typed_on: 'Kettle', command: 'npm run waves', measured: { cores: 2, memory_mb: null, seconds: null } }); own.starts('b');
    takes(queue, 'Anvil', false);
    queue.move({ what: 'meanwhile', computer: called('Kettle'), jobs: meanwhileOf(own.state) });
    assert.deepEqual([queue.on('b'), queue.job('a').before.map(({ on, end }) => [on, end?.how])], ['Kettle', [['Kettle', 'not-taken']]], JSON.stringify(its));
    assert.notEqual(queue.on('a'), 'Kettle');
  }
});
