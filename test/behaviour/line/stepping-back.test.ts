// A computer steps back for another one only when that one really takes the job. The cases come from faults of an older queue, and the
// last test plays every pair of them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, facts, hand, setting } from '../../../sim/things/queued.ts';
import { DEFAULTS, type Facts, type Reason } from '../../../src/line/offers.ts';

type Said = Record<string, Partial<Facts>>;
type Asks = NonNullable<Parameters<ReturnType<typeof hand>['hands']>[1]>;
function queueOf(said: Said, settings = DEFAULTS) {
  const queue = hand(settings);
  queue.begins(...Object.keys(said));
  const speak = (...silent: readonly string[]) => { for (const [name, its] of Object.entries(said)) if (!silent.includes(name)) queue.says(name, its, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark)] : [])); };
  speak();
  return Object.assign(queue, {
    speak, said, passes(minutes: number, ...silent: readonly string[]) { for (let nth = 0; nth < minutes * 6; nth += 1) { queue.pass(10); speak(...silent); } },
    reasons(mark: string): readonly Reason[] { const tell = queue.stands(queue.job(mark).asks.typed_on).find((one) => one.tell === 'waits' && one.mark === mark); return tell?.tell === 'waits' ? tell.reasons : []; },
  });
}
type Queue = ReturnType<typeof queueOf>;
const whys = (queue: Queue, mark = 'a') => Object.fromEntries(queue.reasons(mark).map(({ on, why }) => [on, why]));
const waitsFor = (queue: Queue, mark = 'a') => { const { why, on } = queue.job(mark).waited.at(-1) ?? {}; return { why, on }; };
const out = (queue: Queue, of: string) => queue.move({ what: 'out', of: called(of), out: { until: null, as: null, because: null }, by: null });
const NEEDS = { programs: [], arm: false, memory: false, docker: false };
const swift = [{ name: called('swift'), least: null }];

test('when only the last one is on it takes the job of another computer', () => {
  const queue = queueOf({ Kettle: { cores: 2, last: true }, Heron: { system: 'macos' }, Anvil: {}, Gable: {} });
  queue.passes(3, 'Anvil', 'Gable');
  queue.hands('a', { typed_on: 'Heron', system: 'linux' });
  assert.equal(queue.on('a'), 'Kettle');
});

test('nobody steps back for one that will not take the job: it lost it twice, has no program or no Docker for it, or did not run the other half', () => {
  const lost = queueOf({ Kettle: { last: true }, Anvil: {} });
  lost.hands('a', { typed_on: 'Kettle' });
  for (const _ of [1, 2]) { assert.equal(lost.on('a'), 'Anvil'); lost.starts('a'); lost.ends('a', { how: 'lost' }); }
  assert.equal(lost.on('a'), 'Kettle');
  const program = queueOf({ Kettle: { last: true, programs: [{ name: called('swift'), version: called('6') }] }, Anvil: { programs: [{ name: called('swift'), version: null }] } });
  program.hands('a', { typed_on: 'Kettle', needs: { ...NEEDS, programs: swift } });
  assert.equal(program.on('a'), 'Kettle');
  const docker = queueOf({ Kettle: { last: true }, Anvil: { docker: false } });
  docker.hands('a', { typed_on: 'Kettle', needs: { ...NEEDS, docker: true } });
  assert.equal(docker.on('a'), 'Kettle');
  const pair = queueOf({ Kettle: { last: true }, Anvil: {} });
  out(pair, 'Anvil');
  pair.hands('a', { typed_on: 'Kettle', pair: 'tides' as never }); pair.starts('a'); pair.ends('a');
  pair.move({ what: 'in', of: called('Anvil'), as: null, by: null });
  pair.hands('b', { typed_on: 'Kettle', command: 'npm run waves', pair: 'tides' as never });
  assert.equal(pair.on('b'), 'Kettle', 'the first half ran there');
});

test('a computer with a full disk computes itself what nobody else gets the code of', () => {
  const queue = queueOf({ Heron: { disk_free_mb: 500 }, Anvil: {} });
  queue.hands('a', { typed_on: 'Heron' }, false);
  assert.deepEqual(whys(queue), { Heron: 'short-disk', Anvil: 'code-on-its-way' });
  queue.passes(11);
  assert.equal(queue.on('a'), 'Heron');
  const comes = queueOf({ Heron: { disk_free_mb: 500 }, Anvil: { cores: 0 }, Gable: {} });
  out(comes, 'Gable');
  comes.hands('a', { typed_on: 'Heron' });
  comes.passes(11);
  assert.equal(comes.on('a'), null, 'when the code is there the others can have it later');
});

test('a job that needs an ARM processor is another one than the same words without that', () => {
  const queue = queueOf({ Anvil: {}, Heron: { arm: true } });
  const same = { exactly: 'x1' as never };
  const arm = { ...same, needs: { ...NEEDS, arm: true } };
  out(queue, 'Heron');
  queue.hands('a', same); queue.starts('a'); queue.pass(40); queue.ends('a', undefined, { core_seconds: 200, memory_mb: 900 });
  queue.move({ what: 'in', of: called('Heron'), as: null, by: null });
  queue.hands('b', arm);
  assert.deepEqual([queue.job('b').over, queue.on('b'), queue.runOf('b').cores], [null, 'Heron', DEFAULTS.everywhere.guessCores], 'neither its result nor its cores');
  queue.starts('b'); queue.pass(20); queue.speak(); queue.ends('b', undefined, { core_seconds: 60, memory_mb: 900 });
  queue.hands('c', arm); queue.hands('d', same);
  const from = (mark: string) => { const { over } = queue.job(mark); return over && 'exit' in over ? [over.on, over.from_memory] : over; };
  assert.deepEqual([from('c'), from('d')], [['Heron', true], ['Anvil', true]]);
  assert.deepEqual(queue.state.known.map(({ arm: its, cores }) => [its, cores]), [[false, [5]], [true, [3]]]);
});

test('during an update a computer is there for each rule', () => {
  const queue = queueOf({ Kettle: { last: true }, Anvil: { understands: false } });
  queue.hands('a', { typed_on: 'Kettle' });
  assert.deepEqual(whys(queue), { Kettle: 'others-can', Anvil: 'old-version' });
  const bound = queueOf({ Heron: {}, Anvil: { understands: false } }, setting({ computers: new Map([[called('Heron'), { takes: 'bound' }]]) }));
  bound.hands('a', { typed_on: 'Heron' });
  assert.deepEqual(whys(bound), { Heron: 'only-landings', Anvil: 'old-version' });
  const pair = queueOf({ Heron: {}, Anvil: {} });
  out(pair, 'Heron');
  pair.hands('a', { typed_on: 'Heron', pair: 'tides' as never }); pair.starts('a'); pair.ends('a');
  pair.move({ what: 'in', of: called('Heron'), as: null, by: null });
  pair.said.Anvil = { understands: false }; pair.speak();
  pair.hands('b', { typed_on: 'Heron', command: 'npm run waves', pair: 'tides' as never });
  assert.deepEqual(whys(pair, 'b'), { Heron: 'with-its-pair', Anvil: 'old-version' });
  for (const one of [queue, bound, pair]) one.passes(11);
  assert.deepEqual([queue.on('a'), bound.on('a'), pair.on('b')], ['Kettle', 'Heron', 'Heron'], 'one that stays old is missing for all of them');
});

test('who waits for the other half of a pair names its computer, and goes on without it when that is off', () => {
  const queue = queueOf({ Heron: { cores: 2 }, Anvil: { cores: 2 } });
  const tides = { pair: 'tides' as never, typed_on: 'Heron' };
  queue.hands('a', tides); queue.starts('a');
  const first = queue.runOf('a').on;
  const other = first === 'Heron' ? 'Anvil' : 'Heron';
  queue.hands('b', { ...tides, command: 'npm run waves' });
  assert.deepEqual(queue.reasons('b').find(({ on }) => on === other), { on: other, why: 'with-its-pair', pair: first });
  queue.ends('a');
  const off = queueOf({ Heron: { cores: 2 }, Anvil: { cores: 2 } });
  out(off, 'Heron');
  off.hands('a', tides); off.starts('a'); off.ends('a');
  off.move({ what: 'in', of: called('Heron'), as: null, by: null });
  off.passes(3, 'Anvil');
  off.hands('b', { ...tides, command: 'npm run waves' });
  assert.deepEqual([off.on('b'), off.job('b').notes], ['Heron', [{ note: 'without-its-pair', number: '1', on: 'Anvil' }]]);
});

const STEPS_BACK = ['others-can', 'only-landings', 'with-its-pair'];
const PASSES = ['short-disk', 'only-own-jobs', 'on-battery', 'hot', 'just-back'];
const KINDS: Record<string, Partial<Facts> & { readonly bound?: true; readonly out?: true; readonly off?: true }> = {
  plain: {}, last: { last: true }, bound: { bound: true }, 'last and bound': { last: true, bound: true }, full: { disk_free_mb: 500 }, 'nearly full': { disk_free_mb: 20_000 }, 'full and bound': { disk_free_mb: 500, bound: true },
  'full and last': { disk_free_mb: 500, last: true }, old: { understands: false }, 'old and last': { understands: false, last: true }, short: { memory_short: true }, busy: { outside_cores: 7 }, 'busy and last': { outside_cores: 8, last: true }, out: { out: true }, off: { off: true },
  'no others': { of_others: 0 }, battery: { battery: true, last: true }, 'no Docker': { docker: false }, 'no Docker and bound': { docker: false, bound: true },
};
const ASKS: Record<string, Asks> = { plain: {}, Docker: { needs: { ...NEEDS, docker: true } }, pair: { pair: 'tides' as never }, alone: { alone: true }, memory: { measured: { cores: 6, memory_mb: 20_000, seconds: 60 } } };

test('one that lacks the memory is no missing one, however long that lasts: the last one leaves it the job, and so do one for landings and the other half of a pair', () => {
  const big = { typed_on: 'Anvil', measured: { cores: 1, memory_mb: 8_000, seconds: 60 } };
  const full = { memory_mb: 16_000, outside_memory_mb: 12_000 };
  for (const [its, settings, why] of [[{ last: true }, DEFAULTS, 'others-can'], [{}, setting({ computers: new Map([[called('Kettle'), { takes: 'bound' }]]) }), 'only-landings']] as const) {
    const queue = queueOf({ Kettle: its, Anvil: full }, settings);
    queue.hands('a', big); queue.passes(180);
    assert.deepEqual(queue.reasons('a'), [{ on: 'Kettle', why }, { on: 'Anvil', why: 'short-memory', free_mb: 16_000 - 12_000 - 1024, needs_mb: 8_000, kept_mb: null }]);
    assert.deepEqual(waitsFor(queue), { why: 'no-free-memory', on: 'Anvil' }, 'the one that steps back waits for that memory too');
    queue.said.Anvil = {};
    queue.passes(20);
    assert.equal(queue.on('a'), 'Anvil');
  }
  const pair = queueOf({ Anvil: {}, Gable: {} });
  out(pair, 'Gable');
  pair.hands('one', { ...big, pair: 'tides' as never }); pair.starts('one'); pair.ends('one');
  pair.move({ what: 'in', of: called('Gable'), as: null, by: null });
  pair.said.Anvil = full;
  pair.passes(20);
  pair.hands('a', { ...big, command: 'npm run waves', pair: 'tides' as never }); pair.passes(180);
  assert.deepEqual(whys(pair), { Anvil: 'short-memory', Gable: 'with-its-pair' });
});

test('a job waits for memory when nothing else is missing, and for cores when one computer has only too few of them', () => {
  const big = { typed_on: 'Anvil', measured: { cores: 4, memory_mb: 8_000, seconds: 60 } };
  const full = { memory_mb: 16_000, outside_memory_mb: 12_000 };
  const both = queueOf({ Anvil: full, Gable: full, Heron: { system: 'macos' } });
  both.hands('a', { ...big, system: 'linux' });
  assert.deepEqual(waitsFor(both), { why: 'no-free-memory', on: null }, 'what it can never run on does not count');
  both.hands('quiet', { ...big, system: 'linux', command: 'npm run waves', alone: true });
  assert.equal(waitsFor(both, 'quiet').why, 'no-free-memory');
  const mac = queueOf({ Anvil: {}, Heron: { system: 'macos', ...full } });
  mac.hands('a', { ...big, system: 'macos' });
  assert.deepEqual(waitsFor(mac), { why: 'no-free-memory', on: 'Heron' });
  const busy = queueOf({ Anvil: full, Gable: { cores: 4 } });
  busy.hands('first', { typed_on: 'Anvil', command: 'npm run tides', measured: { cores: 4, memory_mb: 100, seconds: 60 }, may_go: ['Gable'] }); busy.starts('first');
  busy.hands('a', big);
  assert.deepEqual([whys(busy), waitsFor(busy)], [{ Anvil: 'short-memory', Gable: 'cores' }, { why: 'no-free-cores', on: null }]);
});

test('two computers never ask each other in a circle, whatever keeps each of them back', () => {
  for (const [one, a] of Object.entries(KINDS)) for (const [two, b] of Object.entries(KINDS)) for (const [what, asks] of Object.entries(ASKS)) for (const code_here of [true, false]) {
    const both = { Anvil: a, Gable: b };
    const queue = hand(setting({ computers: new Map(Object.entries(both).flatMap(([name, its]) => its.bound ? [[called(name), { takes: 'bound' as const }] as const] : [])) }));
    queue.begins('Anvil', 'Gable');
    const speak = (rests = true) => {
      for (const [name, { bound: _bound, out: _out, off, ...its }] of Object.entries(both)) if (!off || !rests) queue.move({ what: 'said', computer: called(name), facts: facts(rests ? its : {}), there: queue.state.jobs.flatMap(({ asks: { mark }, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(mark)] : []), open: null, highest: 0, knows: [], changes: null, had: null });
    };
    speak(false);
    if (what === 'pair') { queue.hands('first', { ...asks, typed_on: 'Gable' }); queue.starts('first'); queue.ends('first'); }
    for (const [name, its] of Object.entries(both)) if (its.out) queue.move({ what: 'out', of: called(name), out: { until: null, as: null, because: null }, by: null });
    speak();
    queue.hands('a', { typed_on: 'Anvil', command: 'npm run waves', ...asks }, code_here);
    const isPlaced = () => { const { run, over } = queue.job('a'); return run !== null || over !== null; };
    // Whoever has a place runs, and nobody asks anybody any more.
    for (let at = 0; at < 41 && !isPlaced(); at += 1) { queue.pass(60); speak(); }
    const { run } = queue.job('a');
    const reasons = queue.stands('Anvil').flatMap((tell) => tell.tell === 'waits' ? tell.reasons : []);
    const names = `${what} on ${one} and ${two}, its code ${code_here ? 'there' : 'missing'}: ${reasons.map(({ on, why }) => `${on} ${why}`).join(', ')}`;
    // Whoever only lacks the memory is waited for, and its reason says so. The last one also waits for what passes by itself on one that is not last.
    const passes = reasons.some(({ on, why }) => PASSES.includes(why) && !both[on as keyof typeof both].last) && reasons.some(({ on, why }) => why === 'others-can' && both[on as keyof typeof both].last);
    assert.ok(run || queue.job('a').over || !reasons.some(({ why }) => STEPS_BACK.includes(why)) || reasons.some(({ why }) => why === 'short-memory') || passes, names);
  }
});
