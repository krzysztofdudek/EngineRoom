// Which computer gets a job, and what is said when none does.
import assert from 'node:assert/strict';
import test from 'node:test';
import { asked, called, hand, setting } from '../../../sim/things/queued.ts';
import { isOlder } from '../../../src/line/domain/bars.ts';
import { memoryFor, memoryKnown, usualSeconds, viewOf } from '../../../src/line/domain/view.ts';
import { DEFAULTS, newLine, type Facts, type Line, type Reason, type Whom } from '../../../src/line/offers.ts';

type Asks = Parameters<ReturnType<typeof hand>['hands']>[1];
type Said = Readonly<Record<string, Partial<Facts>>>;
/** A queue with these computers, all of them heard. */
function queueOf(said: Said, settings = DEFAULTS, start = newLine(null)) {
  const queue = hand(settings, start);
  queue.begins(...Object.keys(said));
  const all = () => { for (const [name, its] of Object.entries(said)) queue.says(name, its, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark)] : [])); };
  all();
  return Object.assign(queue, { all });
}
type Queue = ReturnType<typeof queueOf>;
const reasons = (queue: Queue, mark = 'a'): readonly Reason[] => { const said = queue.stands(queue.job(mark).asks.typed_on).find((tell) => tell.tell === 'waits' && tell.mark === mark); return said?.tell === 'waits' ? said.reasons : []; };
const whys = (queue: Queue, mark = 'a') => Object.fromEntries(reasons(queue, mark).map(({ on, why }) => [on, why]));
const seen = (line: Line) => viewOf(line, { now: 0, awake: line.awake, key: '' }, DEFAULTS);
const name = called;
const measured = (cores: number, memory_mb: number | null = null, seconds: number | null = null) => ({ measured: { cores, memory_mb, seconds } });
const needs = (some: object) => ({ needs: { programs: [], arm: false, memory: false, docker: false, ...some } });
const swift = (version: string | null) => ({ programs: [{ name: name('swift'), version: version === null ? null : name(version) }] });

test('each thing that keeps a job from a computer has a code, and without it the job runs there', () => {
  const cases: readonly (readonly [why: Reason['why'], its: Partial<Facts>, asks: Asks])[] = [
    ['system', { system: 'macos' }, { system: 'linux' }],
    ['chip', {}, needs({ arm: true })],
    ['looks-for-card', {}, { gpu: true }],
    ['docker', { docker: false }, needs({ docker: true })],
    ['may-not-go', {}, { may_go: ['Gable'] }],
    ['no-jobs', { cores: 0 }, {}],
    ['takes-no-others', { of_others: 0 }, {}],
    ['no-tools', { tools: false, cores: 0 }, {}],
    ['lacks', swift(null), needs({ programs: [{ name: 'swift', least: null }] })],
    ['lacks', swift('6.2'), needs({ programs: [{ name: 'swift', least: '6.10' }] })],
    ['looks-for-program', {}, needs({ programs: [{ name: 'swift', least: null }] })],
    ['old-version', { understands: false }, {}],
    ['on-battery', { battery: true }, {}],
    ['hot', { hot: true }, {}],
    ['short-disk', { disk_free_mb: 2 * 1024 - 1 }, {}],
    ['only-own-jobs', { disk_free_mb: 2 * 1024 }, {}],
    ['only-own-jobs', { disk_free_mb: 30 * 1024 - 1 }, {}],
    ['busy-beside', { processors: 8, outside_cores: 7 }, { measured: { cores: 6, memory_mb: null, seconds: null } }],
    ['silent', { asleep: true }, {}],
  ];
  for (const [why, its, asks] of cases) {
    const queue = queueOf({ Anvil: its, Heron: { cores: 0 } });
    queue.hands('a', asks);
    assert.equal(queue.on('a'), null, why);
    const { over } = queue.job('a');
    const said = over?.how === 'did-not-run' ? over.reasons : reasons(queue);
    assert.equal(said.find(({ on }) => on === 'Anvil')?.why, why);
  }
  const good = queueOf({ Anvil: { arm: true, gpu: true, areas: [name('Own work')], ...swift('10.1'), disk_free_mb: 31 * 1024, load_percent: 99 }, Heron: { cores: 0 } });
  good.hands('a', { area: name('Own work'), gpu: true, ...needs({ arm: true, docker: true, programs: [{ name: 'swift', least: '9.12' }] }) });
  assert.equal(good.on('a'), 'Anvil');
});

test('a job for the graphics card ends without a run only when all have said for three minutes that they have none', () => {
  const says = (queue: Queue, its: Partial<Facts>, minutes: number) => { for (let at = 0; at < minutes * 6; at += 1) { queue.pass(10); queue.says('Anvil', its); } };
  for (const missed of [{}, { gpu_unsure: true }] as const) {
    const queue = queueOf({ Anvil: { gpu: true } });
    queue.says('Anvil', missed);
    queue.hands('a', { gpu: true });
    assert.deepEqual([queue.on('a'), queue.job('a').over, whys(queue)], [null, null, { Anvil: 'looks-for-card' }]);
    says(queue, missed, 2.5);
    assert.equal(queue.job('a').over, null, 'one that was missed for a while may be there again');
    queue.says('Anvil', { gpu: true });
    assert.equal(queue.on('a'), 'Anvil');
  }
  const queue = queueOf({ Anvil: {} });
  says(queue, {}, 2);
  queue.says('Anvil', { gpu_unsure: true });
  says(queue, {}, 2);
  queue.hands('a', { gpu: true });
  assert.equal(queue.job('a').over, null, 'the three minutes begin again after each look without an answer');
  says(queue, { gpu_unsure: true }, 60);
  assert.equal(queue.job('a').over, null, 'who cannot say has not said no');
  says(queue, {}, 3.5);
  const { over } = queue.job('a');
  assert.deepEqual(over?.how === 'did-not-run' && [over.because, over.reasons], ['nobody-can', [{ on: 'Anvil', why: 'gpu' }]]);
  queue.hands('b', { gpu: true });
  assert.equal(queue.job('b').over?.how, 'did-not-run', 'and the next one hears it at once');
  queue.pass(120).move({ what: 'time' });
  queue.says('Anvil');
  queue.hands('c', { gpu: true });
  assert.equal(queue.job('c').over, null, 'after a silence it looks for a while again');
});
test('one job at a time has the graphics card of computers with one processor', () => {
  const group = { name: name('Desk'), cores: 16, alone: name('Heron') };
  const queue = queueOf({ Anvil: { gpu: true, group }, Heron: { gpu: true, group }, Gable: { gpu: true } });
  for (const mark of ['a', 'b', 'c']) queue.hands(mark, { gpu: true });
  const those = ['a', 'b', 'c'].map(queue.on);
  assert.deepEqual([those.filter((on) => on === 'Gable').length, those.filter((on) => on === null).length], [1, 1]);
  const waits = ['a', 'b', 'c'].find((mark) => queue.on(mark) === null) ?? '';
  assert.deepEqual(whys(queue, waits), { Anvil: 'gpu-busy', Heron: 'gpu-busy', Gable: 'gpu-busy' });
  queue.ends(['a', 'b', 'c'].find((mark) => queue.on(mark) !== null && queue.on(mark) !== 'Gable') ?? '');
  assert.notEqual(queue.on(waits), null);
  const mine = queueOf({ Anvil: { gpu: true, group }, Heron: { gpu: true, group } });
  mine.says('Anvil', { gpu: true, group }, [{ run: 'r7' as never, mark: 'own' as never, begun: true, cores: 0, alone: false, gpu: true, most_seconds: 900, core_seconds: null, memory_mb: null }]);
  mine.hands('a', { gpu: true });
  assert.deepEqual([mine.on('a'), whys(mine)], [null, { Anvil: 'gpu-busy', Heron: 'gpu-busy' }], 'nor beside one that this queue does not know');
});
test('a job that only a computer without its tools could run waits until somebody brings them', () => {
  const without = { system: 'macos', tools: false, cores: 0 } as const;
  const queue = queueOf({ Anvil: without, Heron: {} });
  queue.hands('a', { system: 'macos' });
  queue.hands('b', { system: 'macos', typed_on: 'Anvil', runs: 'card' });
  queue.hands('c', { system: 'macos', ...needs({ programs: [{ name: 'swift', least: null }] }) });
  queue.says('Anvil', { ...without, ...swift(null) });
  for (const mark of ['a', 'b', 'c']) assert.deepEqual([queue.job(mark).over, whys(queue, mark).Anvil], [null, 'no-tools'], mark);
  for (let at = 0; at < 20; at += 1) { queue.pass(10); queue.says('Anvil', without); }
  queue.hands('d', { system: 'macos', gpu: true });
  const { over } = queue.job('d');
  assert.ok(over?.how === 'did-not-run' && over.reasons.some(({ on, why }) => on === 'Anvil' && why === 'gpu'), 'the tools would not help it');
  queue.says('Anvil', { system: 'macos' });
  assert.equal(queue.on('a'), 'Anvil');
});

test('a computer that is to run no jobs is not waited for, whatever it lacks', () => {
  const queue = queueOf({ Anvil: { tools: false, cores: 0 }, Heron: { cores: 0 } }, setting({ computers: new Map([[name('Anvil'), { cores: 0 }]]) }));
  queue.hands('a');
  const { over } = queue.job('a');
  assert.ok(over?.how === 'did-not-run');
  assert.deepEqual(over.reasons.map(({ why }) => why), ['no-jobs', 'no-jobs']);
});

test('a computer that runs no jobs until an hour is waited for, unless it could not run this one afterwards either', () => {
  const until = 1_000_000_000 + 3_600_000;
  const settings = setting({ computers: new Map([[name('Anvil'), { cores: 0, noCoresUntil: until }]]) });
  const queue = queueOf({ Anvil: {}, Heron: { system: 'macos' } }, settings);
  queue.hands('a', { system: 'linux' });
  const [tell] = queue.stands('Heron');
  assert.deepEqual([queue.job('a').over, tell?.tell === 'waits' && tell.reasons.find(({ on }) => on === 'Anvil')], [null, { on: 'Anvil', why: 'no-jobs', tuned: { until } }]);
  const bare = queueOf({ Anvil: { tools: false, cores: 0 }, Heron: { system: 'macos' } }, settings);
  bare.hands('c', { system: 'linux' });
  const [waits] = bare.stands('Heron');
  assert.deepEqual([bare.job('c').over, waits?.tell === 'waits' && waits.reasons.find(({ on }) => on === 'Anvil')], [null, { on: 'Anvil', why: 'no-jobs', tuned: { until } }], 'without its tools it is waited for too');
  for (const [its, asks, why] of [[{ of_others: 0 }, {}, 'takes-no-others'], [{ arm: false }, needs({ arm: true }), 'chip'], [{ arm: false, tools: false }, needs({ arm: true }), 'chip']] as const) {
    const never = queueOf({ Anvil: its, Heron: { system: 'macos' } }, settings);
    never.hands('b', { system: 'linux', ...asks });
    const { over } = never.job('b');
    assert.ok(over?.how === 'did-not-run', why);
    assert.deepEqual(over.reasons.find(({ on }) => on === 'Anvil'), { on: 'Anvil', why });
  }
});

test('what a computer keeps from others does not hold for what was typed there', () => {
  const queue = queueOf({ Anvil: { of_others: 0, battery: true, hot: true, disk_free_mb: 3 * 1024, load_percent: 99, understands: false } });
  queue.hands('a', { typed_on: 'Anvil', may_go: 'home' });
  assert.equal(queue.on('a'), 'Anvil');
  const full = queueOf({ Anvil: { disk_free_mb: 1024 } });
  full.hands('a', { typed_on: 'Anvil' });
  assert.deepEqual(whys(full), { Anvil: 'short-disk' });
  const unknown = queueOf({ Anvil: { disk_free_mb: null, memory_free_mb: null, memory_mb: null, outside_cores: null, outside_memory_mb: null } });
  unknown.hands('a', measured(1, 4000)); unknown.hands('b', measured(1, 4000));
  assert.deepEqual([unknown.on('a'), unknown.on('b')], ['Anvil', 'Anvil'], 'what nobody has said is no shortage');
});

test('a computer computes for each area whose card names it, and for no other', () => {
  const both = [name('Osprey Ferries'), name('Own work')];
  const queue = queueOf({ Anvil: { areas: both }, Heron: { cores: 6 } });
  for (const [at, area] of both.entries()) { queue.hands(`a${at}`, { area, project: `brook/${at}`, may_go: ['anvil'] }); assert.equal(queue.on(`a${at}`), 'Anvil', 'however the card writes the name'); }
  queue.hands('b', { may_go: ['Gable'], project: 'brook/letters' });
  assert.deepEqual([queue.job('b').over?.how, queue.job('b').over], ['did-not-run', { how: 'did-not-run', because: 'nobody-can', reasons: [{ on: 'Anvil', why: 'may-not-go' }, { on: 'Heron', why: 'may-not-go' }], stays: null }], 'nor where it was typed');
  queue.hands('c', { may_go: [], project: 'brook/letters', command: 'other' });
  assert.equal(queue.on('c'), 'Heron', 'a card that names no computer leaves it there');
});

test('versions are compared number by number', () => {
  for (const [has, least, older] of [['6.2', '6.10', true], ['6.10', '6.2', false], ['7', '7.0', false], ['7.0.1', '7', false], ['v24.1', '24', false], ['3', '3.1', true]] as const) assert.equal(isOlder(has, least), older, `${has} ${least}`);
});

test('a job that no computer will ever take ends at once, and one that waits for somebody keeps its place', () => {
  const queue = queueOf({ Anvil: {}, Gable: { cores: 4 } });
  queue.hands('a', { system: 'macos' });
  const { over } = queue.job('a');
  assert.ok(over?.how === 'did-not-run' && over.because === 'nobody-can');
  assert.deepEqual(over.reasons, [{ on: 'Anvil', why: 'system', has: 'linux' }, { on: 'Gable', why: 'system', has: 'linux' }]);

  const other = queueOf({ Anvil: {}, Heron: { system: 'macos' } });
  other.move({ what: 'out', of: name('Heron'), out: { until: null, as: null, because: null }, by: null });
  other.hands('a', { system: 'macos' });
  assert.deepEqual([other.job('a').over, other.job('a').waited.at(-1)?.why, whys(other)], [null, 'nobody-can', { Anvil: 'system', Heron: 'out' }]);
  other.move({ what: 'in', of: name('Heron'), as: null, by: name('Heron') });
  assert.equal(other.on('a'), 'Heron');

  const early = hand();
  early.begins('Heron', 'Anvil');
  early.says('Anvil');
  early.hands('a', { system: 'macos' });
  early.pass(61); early.says('Anvil');
  assert.deepEqual([early.job('a').over, whys(early as Queue)], [null, { Anvil: 'system', Heron: 'silent' }], 'one that never spoke may be the one that can');
});

test('cores are set aside as they were measured, and never more than there are', () => {
  const queue = queueOf({ Anvil: { cores: 8, processors: 12 } });
  const run = (mark: string, used: number, asks: Asks = {}) => {
    queue.hands(mark, asks);
    const { cores, told } = queue.runOf(mark);
    queue.starts(mark); queue.pass(100);
    queue.says('Anvil', { cores: 8, processors: 12 }, [queue.there(mark)]);
    queue.ends(mark, { how: 'ran', exit: 0 }, { core_seconds: used * 100, memory_mb: 100 });
    queue.all();
    return [cores, told];
  };
  assert.deepEqual([run('a', 3.1), run('b', 5.2), run('c', 1), run('d', 1), run('e', 1), run('f', 1)], [[2, 2], [4, 4], [8, 8], [6, 8], [6, 8], [1, 2]], 'it is told what it gets until it leaves some of it, and from then on always the same number, but at most twice its cores');
  assert.deepEqual(run('g', 40, { command: 'make wide' }), [2, 2]);
  assert.deepEqual(run('h', 40, { command: 'make wide' }), [8, 8]);
  assert.deepEqual(run('i', 1, { command: 'make known', ...measured(3) }), [3, 6], 'the computer where it was typed had measured it');
  const set = queueOf({ Anvil: {}, Gable: {} }, setting({ setAside: [{ project: name('brook/tidebook'), command: 'npm test' as never, cores: 5, on: [name('Anvil')] }], computers: new Map([[name('Gable'), { told: 3, cores: 6 }]]) }));
  set.hands('a'); set.hands('b', { command: 'npm run e2e', ...measured(4) });
  assert.deepEqual([set.on('a'), set.runOf('a').cores, set.runOf('a').told], ['Anvil', 5, 5]);
  assert.deepEqual([set.on('b'), set.runOf('b').told], ['Gable', 3]);
  const few = queueOf({ Gable: {} }, setting({ computers: new Map([[name('Gable'), { told: 1 }]]) }));
  few.hands('a');
  assert.deepEqual([few.runOf('a').cores, few.runOf('a').told], [2, 1], 'never more than the tuning says');
});

test('a command that still grows waits for no more cores than it had, and gets what is free up to twice as many', () => {
  const says = { cores: 6, processors: 6 };
  const queue = queueOf({ Anvil: says });
  const others = new Map<string, string>();
  const beside = (cores: number) => { const mark = `beside ${others.size}`; others.set(mark, mark); queue.hands(mark, { command: mark, ...measured(cores) }); queue.starts(mark); return mark; };
  const ends = (mark: string) => { queue.ends(mark, { how: 'ran', exit: 0 }, { core_seconds: 0, memory_mb: 100 }); queue.all(); };
  const run = (mark: string, used: number) => {
    const { cores, wants, told } = queue.runOf(mark);
    queue.starts(mark); queue.pass(100);
    queue.all();
    queue.ends(mark, { how: 'ran', exit: 0 }, { core_seconds: used * 100, memory_mb: 100 });
    queue.all();
    return [cores, wants, told];
  };
  queue.hands('a'); assert.deepEqual(run('a', 2), [2, 2, 2]);
  const three = beside(3);
  queue.hands('b'); assert.deepEqual(run('b', 3), [3, 3, 3], 'four would be the guess');
  const more = beside(1);
  queue.hands('c');
  assert.deepEqual(reasons(queue, 'c').map((one) => one.why === 'cores' && [one.free, one.needs]), [[2, 3]], 'it had three');
  ends(more); assert.equal(queue.on('c'), 'Anvil');
  assert.deepEqual(run('c', 3), [3, 3, 3]);
  ends(three); const one = beside(1);
  queue.hands('d'); assert.deepEqual(run('d', 3.8), [5, 5, 5]);
  ends(one); const two = beside(2);
  queue.hands('e');
  assert.deepEqual(reasons(queue, 'e').map((some) => some.why === 'cores' && [some.free, some.needs]), [[4, 5]], 'it had five, though it used fewer');
  ends(two); assert.deepEqual(run('e', 4.4), [6, 6, 6], 'it used up what was left to it, so it went on growing');
  const last = beside(2);
  queue.hands('f');
  assert.deepEqual(reasons(queue, 'f').map((some) => some.why === 'cores' && [some.free, some.needs]), [[4, 5]], 'what it takes is known now, and it waits for that');
  ends(last); assert.deepEqual(run('f', 4.9), [5, 5, 6]);

  const wide = queueOf({ Anvil: says });
  wide.hands('a'); wide.starts('a'); wide.pass(100); wide.all();
  wide.ends('a', { how: 'ran', exit: 0 }, { core_seconds: 500, memory_mb: 100 }); wide.all();
  const beginsBeside = (other: Queue) => {
    other.hands('beside', { command: 'make', ...measured(3) }); other.hands('b');
    return reasons(other, 'b').map((some) => some.why === 'cores' && [some.free, some.needs]);
  };
  const tuned = queueOf({ Anvil: says }, setting({ setAside: [{ project: name('brook/tidebook'), command: 'npm test' as never, cores: 4, on: null }] }), { ...newLine(null), known: queue.state.known.map((some) => ({ ...some, cores: [2], given: [2] })) });
  assert.deepEqual(beginsBeside(wide), [[3, 5]], 'where nothing holds a run to its cores it had more than it was given');
  assert.deepEqual(beginsBeside(tuned), [[3, 4]], 'a number of the tuning is no guess');
});

test('a number of cores for a command with a star holds for whatever follows, and the first that fits counts', () => {
  const setAside = ([['tools/check --only slow *', 1], ['tools/check *', 6], ['tools/check', 7], ['make waves', 3]] as const).map(([command, cores]) => ({ project: name('brook/tidebook'), command: command as never, cores, on: null }));
  const given = (command: string, more: Asks = {}) => { const queue = queueOf({ Anvil: {} }, setting({ setAside })); queue.hands('a', { command, ...more }); return queue.runOf('a').cores; };
  assert.deepEqual(['tools/check --only slow one two', './tools/check --only fast', 'tools/check', 'make waves', 'make waves high', 'tools/checks'].map((one) => given(one)), [1, 6, 6, 3, 2, 2]);
  assert.equal(given('make waves', { project: name('osprey/booking') }), 2, 'the same command of another project is another one');
});

const ENTRY = { entry: 'tools/check *' as never };
/** Other words each time, all under one entry. Each run works on so many cores, or on all that it is held to when those are fewer. */
function underEntry(settings = DEFAULTS) {
  const queue = queueOf({ Anvil: { cores: 16, processors: 16 } }, settings);
  let nth = 0;
  return Object.assign(queue, {
    run(takes: number, { memory_mb = 100, seconds = 100, ...asks }: Asks & { readonly memory_mb?: number; readonly seconds?: number } = {}) {
      const mark = `under ${nth += 1}`;
      queue.hands(mark, { command: `tools/check ${nth}`, ...ENTRY, ...asks });
      const { cores } = queue.runOf(mark);
      queue.starts(mark); queue.pass(seconds); queue.all();
      queue.ends(mark, { how: 'ran', exit: 0 }, { core_seconds: Math.min(takes, cores) * seconds, memory_mb }); queue.all();
      return cores;
    },
    known: (command: string) => queue.state.known.find((one) => one.command === command),
  });
}

test('a command whose words are new is reckoned by the last ten runs under its entry, and one that has run by its own', () => {
  const queue = underEntry(setting({ setAside: [{ project: name('brook/tidebook'), command: 'tools/check wide' as never, cores: 12, on: null }] }));
  // Two of ten took much more than the others, and one of the others came first.
  queue.run(8, { command: 'tools/check wide', memory_mb: 20_000, seconds: 900 });
  for (const seconds of [100, 110, 120, 130]) queue.run(1.2, { memory_mb: 1_000, seconds });
  queue.run(8, { command: 'tools/check wide', memory_mb: 20_000, seconds: 900 });
  for (const seconds of [140, 150, 160, 170]) queue.run(1.2, { memory_mb: 1_000, seconds });
  const { state } = queue;
  assert.deepEqual([queue.known('tools/check *')?.cores.length, queue.known('tools/check wide')?.cores], [10, [8, 8]]);
  const next = (asks: Asks) => {
    const other = queueOf({ Anvil: { cores: 16, processors: 16 } }, DEFAULTS, state);
    other.hands('a', asks); other.hands('b', { command: 'last', alone: true });
    return [other.runOf('a').cores, memoryKnown(seen(other.state), other.job('a').asks), usualSeconds(seen(other.state), other.job('a').asks)];
  };
  assert.deepEqual(next({ command: 'tools/check new', ...ENTRY }), [2, 1_000, 150]);
  assert.deepEqual(next({ command: 'tools/check wide', ...ENTRY }), [8, 20_000, 900], 'its own words count first');
  assert.deepEqual(next({ command: 'tools/check new' }), [2, null, null], 'the guess, when no entry named it');
  for (const other of [{ project: 'osprey/booking' }, needs({ arm: true })]) assert.equal(memoryKnown(seen(state), asked('a', { command: 'tools/check new', ...ENTRY, ...other })), null);
  assert.equal(memoryFor(seen(state), asked('a', { command: 'tools/check new', ...ENTRY, ...needs({ memory: true }) })), 7_168);
  assert.equal(usualSeconds(seen(state), asked('a', { command: 'tools/check new', ...ENTRY, short: true })), 60);
});

test('an entry gets more cores only when more than two of ten runs show that they use them', () => {
  const wide = underEntry();
  const climbs = Array.from({ length: 12 }, () => wide.run(7));
  assert.deepEqual([climbs.slice(0, 3), Math.max(...climbs)], [[2, 4, 8], 16], climbs.join(' '));
  const mixed = underEntry();
  for (let nth = 0; nth < 40; nth += 1) {
    const cores = mixed.run(nth % 10 === 9 ? 16 : 0.5);
    assert.ok(cores <= 2, `one greedy command among ten: ${cores} at ${nth}`);
  }
  const exact = underEntry();
  const given = Array.from({ length: 40 }, () => exact.run(2));
  assert.ok(given.every((cores) => cores <= 4) && given.slice(10).filter((cores) => cores === 4).length <= 10, given.join(' '));
});

test('no computer is out of the question because of memory that only the entry suggests, but one that has it comes first', () => {
  const queue = underEntry();
  queue.run(1, { memory_mb: 24_000 });
  const mac = { system: 'macos', memory_mb: 16_384, memory_free_mb: 14_000 } as const;
  const asks = { command: 'tools/check new', ...ENTRY, typed_on: 'Heron' };
  const only = queueOf({ Heron: mac, Anvil: {} }, DEFAULTS, queue.state);
  only.hands('a', { ...asks, system: 'macos' });
  assert.equal(only.on('a'), 'Heron');
  only.hands('b', { command: 'large', system: 'macos', ...measured(1, 24_000) });
  assert.equal(only.job('b').over?.how, 'did-not-run', 'what was measured still counts');
  const both = queueOf({ Heron: { ...mac, cores: 12 }, Anvil: { memory_free_mb: 30_000 } }, DEFAULTS, queue.state);
  both.hands('a', { ...asks, typed_on: 'Gable' });
  assert.equal(both.on('a'), 'Anvil');
});

test('what an entry has shown is forgotten after the same time as a command', () => {
  const queue = underEntry();
  queue.run(1);
  assert.equal(queue.state.known.length, 2);
  queue.pass(14 * 86_400 + 1); queue.all();
  assert.deepEqual(queue.state.known, []);
});

test('an unknown command is weighed while it runs, and only as far as there is room', () => {
  const queue = queueOf({ Anvil: { cores: 8 } });
  queue.hands('a', { command: 'one' }); queue.hands('b', { command: 'two', ...measured(3) });
  queue.starts('a'); queue.starts('b');
  queue.pass(50); queue.says('Anvil', {}, [queue.there('a', { core_seconds: 200 }), queue.there('b', { core_seconds: 500 })]);
  assert.equal(queue.runOf('a').cores, 2, 'not before a minute');
  queue.pass(50); queue.says('Anvil', {}, [queue.there('a', { core_seconds: 400 }), queue.there('b', { core_seconds: 900 })]);
  assert.deepEqual([queue.runOf('a').cores, queue.runOf('b').cores], [4, 3], 'what was measured before stays');
  queue.pass(10); queue.says('Anvil', {}, [queue.there('a', { core_seconds: 990 }), queue.there('b')]);
  assert.equal(queue.runOf('a').cores, 5);
});

test('a command whose own words nobody has measured is weighed, whatever its entry suggests', () => {
  const queue = underEntry();
  for (let nth = 0; nth < 5; nth += 1) queue.run(1);
  queue.hands('a', { command: 'tools/check large', ...ENTRY });
  queue.hands('home', { may_go: 'home', typed_on: 'Anvil', measured: { cores: 1, memory_mb: null, seconds: null, guess: true } });
  queue.starts('a'); queue.starts('home');
  const [first] = [queue.runOf('a').cores];
  assert.ok(first <= 2);
  queue.pass(100); queue.says('Anvil', { cores: 16, processors: 16 }, [queue.there('a', { core_seconds: 700 }), queue.there('home', { core_seconds: 500 })]);
  assert.deepEqual([queue.runOf('a').cores, queue.runOf('home').cores], [7, 5]);
});

test('a job that waits for cores hears how many it needs, and none are free where so many jobs run as may', () => {
  const queue = queueOf({ Anvil: { cores: 6 } });
  queue.hands('a', measured(5)); queue.hands('b', measured(4));
  assert.deepEqual(reasons(queue, 'b').map((one) => one.why === 'cores' && [one.free, one.needs]), [[1, 4]]);
  const one = queueOf({ Heron: {} }, setting({ computers: new Map([[name('Heron'), { jobs: 1 }]]) }));
  one.hands('a', measured(2)); one.hands('b', measured(2));
  assert.deepEqual(reasons(one, 'b').map((some) => some.why === 'cores' && [some.free, some.needs]), [[0, 2]]);
});

test('a command that uses up what it got gets more the next time, and what it does not use goes back', () => {
  // The computer holds each run to its cores, so nobody ever sees how many it would take.
  const queue = queueOf({ Anvil: { cores: 16, processors: 16 } });
  const given: number[] = [];
  const runs = (takes: number, times: number) => {
    for (let nth = 0; nth < times; nth += 1) {
      const mark = `r${given.length}`;
      queue.hands(mark); queue.starts(mark);
      const { cores } = queue.runOf(mark);
      given.push(cores);
      queue.pass(40); queue.says('Anvil', { cores: 16, processors: 16 }, [queue.there(mark)]); queue.ends(mark, undefined, { core_seconds: 40 * Math.min(takes, cores), memory_mb: 100 });
    }
    return given.slice(-times);
  };
  assert.deepEqual(runs(7, 6), [2, 4, 8, 16, 7, 7]);
  assert.deepEqual(runs(1, 5), [7, 7, 7, 1, 1]);
  assert.deepEqual(runs(3, 14), [1, 1, 1, 1, 1, 1, 1, 1, 2, 4, 8, 3, 3, 3], 'after ten runs it is tried again');
});

test('nothing starts without the memory that it needs, also where nothing runs, and at once when it is there again', () => {
  const queue = queueOf({ Anvil: { memory_free_mb: 3900 } });
  queue.hands('a', measured(1, 4000)); 
  assert.deepEqual(reasons(queue), [{ on: 'Anvil', why: 'short-memory', free_mb: 3900, needs_mb: 4000, kept_mb: null }]);
  queue.hands('b', measured(1, 900));
  assert.equal(queue.on('b'), 'Anvil');
  const guessed = queueOf({ Anvil: { memory_free_mb: 3900 } });
  guessed.hands('a', needs({ memory: true }));
  assert.deepEqual(reasons(guessed), [{ on: 'Anvil', why: 'short-memory', free_mb: 3900, needs_mb: null, kept_mb: null }], 'nobody has measured it');
  const spent = queueOf({ Anvil: { memory_short: true, memory_spent: true } });
  spent.hands('a'); spent.hands('b');
  assert.deepEqual([reasons(spent), whys(spent, 'b')], [[{ on: 'Anvil', why: 'short-memory', free_mb: 24_576, needs_mb: null, kept_mb: null }], { Anvil: 'short-memory' }], 'the computer itself says it, and not what the job needs');
  spent.says('Anvil'); assert.deepEqual([spent.on('a'), spent.on('b')], ['Anvil', 'Anvil']);
});

test('a job that says it needs much memory counts with 7 GB at least, whatever its runs held', () => {
  const queue = queueOf({ Anvil: { memory_free_mb: 6000 }, Kettle: { memory_mb: 4096 } });
  const much = (held: number) => ({ ...measured(1, held), ...needs({ memory: true }) });
  queue.hands('a', much(100));
  assert.deepEqual(reasons(queue), [{ on: 'Anvil', why: 'short-memory', free_mb: 6000, needs_mb: 7168, kept_mb: null }, { on: 'Kettle', why: 'memory' }]);
  queue.hands('b', much(9000));
  assert.deepEqual(reasons(queue, 'b')[0], { on: 'Anvil', why: 'short-memory', free_mb: 6000, needs_mb: 9000, kept_mb: null }, 'more when they held more');
  queue.hands('c', measured(1, 100));
  assert.equal(queue.on('c'), 'Anvil', 'without the word only what was measured counts');
});

/** Two jobs on a computer that says every ten seconds for these seconds whether its memory is short, from when the first one runs. */
function shortAt(isShort: (second: number) => boolean, seconds: number) {
  const said: Record<string, Partial<Facts>> = { Anvil: { memory_short: isShort(0) } };
  const queue = queueOf(said);
  queue.hands('a'); queue.starts('a'); queue.hands('b');
  const heard = [whys(queue, 'b').Anvil ?? 'begins'];
  for (let at = 10; at <= seconds && !queue.on('b'); at += 10) { queue.pass(10); said.Anvil = { memory_short: isShort(at) }; queue.all(); heard.push(whys(queue, 'b').Anvil ?? 'begins'); }
  return { first: queue.on('a'), heard };
}

test('while memory is short jobs begin one after the other, and at once again when it is not, however long that lasted', () => {
  assert.deepEqual(shortAt((at) => at < 30, 60), { first: 'Anvil', heard: ['short-memory', 'short-memory', 'short-memory', 'begins'] }, 'the first one begins, because nothing runs there');
  const long = shortAt((at) => at <= 60, 700);
  assert.deepEqual([long.first, long.heard], ['Anvil', [...Array.from({ length: 7 }, () => 'short-memory'), 'begins']]);
});

test('nobody knows how the memory was while a computer was silent', () => {
  const queue = queueOf({ Anvil: { memory_short: true } });
  queue.pass(300); queue.move({ what: 'time' }); queue.says('Anvil', { memory_short: true });
  queue.pass(10); queue.says('Anvil');
  // One that is back after a silence takes work of others only a while later.
  queue.hands('a', { typed_on: 'Anvil' }); queue.starts('a'); queue.hands('b', { typed_on: 'Anvil' });
  assert.deepEqual([queue.on('a'), queue.on('b')], ['Anvil', 'Anvil']);
});

test('a computer that is short of memory for a moment every minute still takes jobs beside others', () => {
  const said: Record<string, Partial<Facts>> = { Anvil: {} };
  const queue = queueOf(said);
  const began: (number | null)[] = [null, null, null];
  for (let at = 0; at < 300; at += 10) {
    if (at % 60 === 10 && at < 180) queue.hands(`j${Math.floor(at / 60)}`);
    said.Anvil = { memory_short: at % 60 < 20 };
    queue.pass(10); queue.all();
    began.forEach((when, nth) => { if (when === null && at >= nth * 60 + 10 && queue.on(`j${nth}`)) { began[nth] = at; queue.starts(`j${nth}`); } });
  }
  assert.deepEqual(began, [10, 80, 140], 'the first one at once, and each other one ten seconds after it came');
});

test('a computer without a number runs one job at a time, and the graphics card has a lane of its own where there is one', () => {
  const alone = queueOf({ Heron: { cores: null, processors: 10, gpu: true } });
  for (const mark of ['a', 'b', 'c']) alone.hands(mark, { gpu: mark === 'c' });
  assert.deepEqual([alone.on('a'), alone.runOf('a').told, whys(alone, 'b'), whys(alone, 'c')], ['Heron', 10, { Heron: 'one-at-a-time' }, { Heron: 'one-at-a-time' }]);
  const wide = queueOf({ Heron: { cores: 4, gpu: true } });
  wide.hands('a', measured(4)); wide.hands('b', { gpu: true }); wide.hands('c', { gpu: true }); wide.hands('d');
  assert.deepEqual([wide.on('a'), wide.on('b'), whys(wide, 'c'), whys(wide, 'd')], ['Heron', 'Heron', { Heron: 'gpu-busy' }, { Heron: 'cores' }]);
  assert.equal(wide.runOf('b').told, 4, 'nothing holds a job with the graphics card to a number of cores');
  const [first] = reasons(wide, 'd');
  assert.deepEqual(first?.why === 'cores' && [first.free, first.holds.map(({ number, cores }) => [number, cores])], [0, [['1', 4], ['2', 0]]]);
});

test('the numbers that hold a computer back hold', () => {
  const others = queueOf({ Anvil: { of_others: 1 }, Heron: { cores: 0 } });
  others.hands('a'); others.hands('b'); others.hands('c', { typed_on: 'Anvil' });
  assert.deepEqual([others.on('a'), whys(others, 'b'), others.on('c')], ['Anvil', { Anvil: 'enough-of-others', Heron: 'no-jobs' }, 'Anvil']);
  const copies = queueOf({ Anvil: { cores: 20, disk_free_mb: 25_000 } });
  for (const mark of ['a', 'b', 'c', 'd']) copies.hands(mark, { command: mark, typed_on: 'Anvil' });
  copies.hands('e', { project: 'brook/harbour', typed_on: 'Anvil' });
  assert.deepEqual([copies.on('c'), whys(copies, 'd'), copies.on('e')], ['Anvil', { Anvil: 'enough-copies' }, 'Anvil'], 'each copy takes room, and the disk has little');
  const jobs = queueOf({ Anvil: { cores: 20 } }, setting({ computers: new Map([[name('Anvil'), { jobs: 1 }]]) }));
  jobs.hands('a'); jobs.hands('b');
  assert.deepEqual(whys(jobs, 'b'), { Anvil: 'cores' });
  const own = queueOf({ Anvil: {}, Heron: { cores: 0 } }, setting({ computers: new Map([[name('Anvil'), { takes: 'own' }]]) }));
  own.hands('a'); own.hands('b', { typed_on: 'Anvil' });
  assert.deepEqual([own.job('a').over?.how, own.on('b')], ['did-not-run', 'Anvil']);
  const bound = queueOf({ Anvil: {}, Gable: { cores: 2 } }, setting({ computers: new Map([[name('Anvil'), { takes: 'bound' }]]) }));
  bound.hands('a'); bound.hands('b'); bound.hands('c', { may_go: ['Anvil'] }); bound.hands('d', { landing: true });
  assert.deepEqual([bound.on('a'), bound.on('b'), bound.on('c'), bound.on('d')], ['Gable', null, 'Anvil', 'Anvil']);
});

test('one project may fill a computer that nobody else wants, and leaves the next free place to another one that comes', () => {
  const queue = queueOf({ Anvil: { cores: 6 } });
  const [ours, theirs] = [measured(1, null, 60), { ...measured(1, null, 60), project: 'brook/harbour' }];
  for (let nth = 0; nth < 9; nth += 1) { queue.hands(`a${nth}`, { ...ours, command: `a${nth}` }); if (queue.on(`a${nth}`)) queue.starts(`a${nth}`); }
  assert.deepEqual([queue.on('a5'), whys(queue, 'a6')], ['Anvil', { Anvil: 'cores' }]);
  // They have waited for so long that they would go before a new one.
  queue.pass(31 * 60); queue.says('Anvil', { cores: 6 }, queue.state.jobs.flatMap(({ asks, run }) => run ? [queue.there(asks.mark)] : []));
  queue.hands('b', theirs);
  assert.deepEqual([queue.on('b'), whys(queue, 'a6')], [null, { Anvil: 'enough-copies' }]);
  queue.ends('a0');
  assert.deepEqual([queue.on('b'), queue.on('a6')], ['Anvil', null], 'it waited for one run');
  queue.ends('a1');
  assert.equal(queue.on('a6'), 'Anvil', 'and then the place is free for everybody again');
});
test('beyond its three a project begins only what is known to be over within ten minutes', () => {
  const [short, long] = [{ measured: { cores: 1, memory_mb: null, seconds: 600 } }, { measured: { cores: 1, memory_mb: null, seconds: 601 } }];
  for (const [what, asks, on] of [
    ['ten minutes', short, 'Anvil'], ['longer', long, null], ['nobody knows it', { measured: null }, null], ['only its entry says it', { measured: { ...short.measured, guess: true } }, null],
    ['nobody measured what a person calls short', { measured: null, short: true }, null],
  ] as const) {
    const queue = queueOf({ Anvil: { cores: 6 } });
    for (const mark of ['a', 'b', 'c']) queue.hands(mark, { ...long, command: mark });
    queue.hands('d', { ...asks, command: 'd' });
    assert.deepEqual([queue.on('c'), queue.on('d')], ['Anvil', on], what);
    if (!on) assert.deepEqual(whys(queue, 'd'), { Anvil: 'enough-copies' }, what);
  }
});
test('beyond its three a project begins a job for the graphics card however long it takes, because it holds no cores', () => {
  const GB = 1024;
  const long = { measured: { cores: 1, memory_mb: null, seconds: 3000 } };
  const begun = (facts: Parameters<typeof queueOf>[0][string], asks: object, others = 0) => {
    const queue = queueOf({ Anvil: { cores: 6, gpu: true, ...facts } });
    for (const mark of ['a', 'b', 'c']) queue.hands(mark, { ...long, command: mark });
    for (let nth = 0; nth < others; nth += 1) queue.hands(`o${nth}`, { ...long, command: `o${nth}`, project: 'brook/harbour' });
    queue.hands('d', { ...asks, command: 'd' });
    return queue.on('d') ?? whys(queue, 'd');
  };
  const waits = { Anvil: 'enough-copies' };
  assert.deepEqual([begun({}, { ...long, gpu: true }), begun({}, { measured: null, gpu: true }), begun({}, long)], ['Anvil', 'Anvil', waits]);
  assert.deepEqual(begun({ disk_free_mb: 31 * GB }, { ...long, gpu: true }), waits, 'its copy needs room as any other');
  assert.deepEqual(begun({ cores: 4 }, { ...long, gpu: true }, 2), waits, 'another project waits that could run there');
});
test('beyond its three a project begins a job only while the disk has room for each copy that may still grow', () => {
  const GB = 1024;
  const queue = queueOf({ Anvil: { cores: 12, disk_free_mb: 52 * GB } });
  const says = (free: number) => { queue.says('Anvil', { cores: 12, disk_free_mb: free * GB }, queue.state.jobs.flatMap(({ asks, run }) => run ? [queue.there(asks.mark)] : [])); };
  for (let nth = 0; nth < 6; nth += 1) { queue.hands(`a${nth}`, { ...measured(1, null, 60), command: `a${nth}` }); if (queue.on(`a${nth}`)) queue.starts(`a${nth}`); }
  assert.deepEqual([queue.on('a3'), whys(queue, 'a4')], ['Anvil', { Anvil: 'enough-copies' }], '4 copies of 5 GB leave 32, and a fifth one would leave 27');
  queue.pass(290); says(36);
  assert.equal(queue.on('a4'), null, 'they may still grow');
  queue.pass(15); says(36);
  assert.deepEqual([queue.on('a4'), queue.on('a5')], ['Anvil', null], 'the copies are whole, and one more leaves 31');
});
test('a landing that waits for the first one of its project holds no other project back', () => {
  const queue = queueOf({ Anvil: { cores: 6 }, Heron: { cores: 6 } });
  const landing = { ...measured(1, null, 60), project: 'brook/harbour', landing: true };
  queue.hands('first', { ...landing, command: 'first', may_go: ['Heron'] });
  queue.hands('second', { ...landing, command: 'second' });
  for (let nth = 0; nth < 5; nth += 1) queue.hands(`a${nth}`, { ...measured(1, null, 60), command: `a${nth}`, may_go: ['Anvil'] });
  assert.deepEqual([queue.on('first'), queue.on('second'), queue.on('a4')], ['Heron', null, 'Anvil']);
});
test('a job of another project that could not start there anyway holds nobody back', () => {
  const other = { project: 'brook/harbour', command: 'b' };
  for (const [what, asks] of Object.entries({
    'another system': { ...other, system: 'macos' }, 'another computer': { ...other, may_go: ['Heron'] }, 'more memory than your own work leaves': { ...other, measured: { cores: 1, memory_mb: 20_000, seconds: 60 } },
    'quiet, for which it lets others go first': { ...other, alone: true },
  } as const)) {
    const queue = queueOf({ Anvil: { cores: 6, outside_memory_mb: 16_384 } });
    queue.hands('a0', { ...measured(1, null, 60), command: 'a0' });
    queue.hands('b', asks);
    for (let nth = 1; nth < 6; nth += 1) queue.hands(`a${nth}`, { ...measured(1, null, 60), command: `a${nth}` });
    assert.deepEqual([queue.on('b'), queue.on('a5')], [null, 'Anvil'], what);
  }
});
test('two projects that both have many jobs on a computer do not keep its other cores empty for each other', () => {
  const queue = queueOf({ Anvil: { cores: 8 } });
  for (let nth = 0; nth < 5; nth += 1) for (const project of ['brook/tidebook', 'brook/harbour']) queue.hands(`${project} ${nth}`, { ...measured(1, null, 60), project, command: `${nth}` });
  assert.equal(queue.state.jobs.filter(({ run }) => run).length, 8);
});

test('members of a group share its cores, its battery, its memory and its disk', () => {
  const group = (cores: number) => ({ group: { name: name('Desk'), cores, alone: name('Heron') } });
  const queue = queueOf({ Heron: { cores: 6, system: 'macos', ...group(10) }, Anvil: { cores: 6, ...group(8) } });
  queue.hands('a', { ...measured(5), system: 'macos' }); queue.hands('b', { ...measured(5), system: 'linux' }); queue.hands('c', { ...measured(3), system: 'linux' });
  assert.deepEqual([queue.on('a'), whys(queue, 'b').Anvil, queue.on('c')], ['Heron', 'cores', 'Anvil'], 'the smaller number of the two holds');
  for (const [its, why] of [[{ battery: true }, 'on-battery'], [{ hot: true }, 'hot'], [{ disk_free_mb: 1024 }, 'short-disk']] as const) {
    const other = queueOf({ Heron: { cores: 6, system: 'macos', ...group(8), ...its }, Anvil: { cores: 6, ...group(8) }, Gable: { cores: 0 } });
    other.hands('a', { system: 'linux', typed_on: 'Gable' });
    assert.equal(whys(other).Anvil, why);
    // What it said last holds for a while after it fell silent, and somebody has taken it out, so nobody waits for it.
    other.move({ what: 'out', of: name('Heron'), out: { until: null, as: null, because: null }, by: null });
    other.pass(110); other.says('Anvil', { cores: 6, ...group(8) }); other.says('Gable', { cores: 0 });
    assert.equal(other.on('a'), null);
    other.pass(20); other.says('Anvil', { cores: 6, ...group(8) });
    assert.equal(other.on('a'), 'Anvil');
  }
});

test('a computer goes out and comes back, and a program ends only its own pause', () => {
  const queue = queueOf({ Anvil: {}, Heron: { cores: 0 } });
  queue.hands('a'); queue.starts('a');
  const out = (as: string | null, by: string | null, until: number | null = null) => queue.move({ what: 'out', of: name('Anvil'), out: { until, as: as === null ? null : name(as), because: null }, by: by === null ? null : name(by) }).refused;
  const back = (as: string | null) => queue.move({ what: 'in', of: name('Anvil'), as: as === null ? null : name(as), by: null });
  assert.equal(out(null, 'Heron'), 'may-not-steer');
  assert.equal(queue.move({ what: 'in', of: name('Nobody'), as: null, by: null }).refused, 'unknown-computer');
  out('Recorder', 'Anvil'); out('Backup', 'Anvil');
  assert.equal(queue.on('a'), 'Anvil', 'what runs goes on');
  queue.hands('b');
  back('Recorder');
  assert.deepEqual([queue.on('b'), whys(queue, 'b').Anvil], [null, 'out']);
  back('Backup');
  assert.equal(queue.on('b'), 'Anvil');
  out(null, null); out('Recorder', null); back('Recorder');
  queue.hands('c');
  assert.equal(queue.on('c'), null, 'the pause of the person goes on');
  back(null);
  assert.equal(queue.on('c'), 'Anvil');
  queue.ends('a'); queue.ends('b'); queue.ends('c');
  out('Recorder', null);
  queue.hands('d');
  for (let nth = 0; nth < 1080; nth += 1) { queue.pass(9.9); queue.all(); }
  assert.equal(queue.on('d'), null);
  for (let nth = 0; nth < 20; nth += 1) { queue.pass(9.9); queue.all(); }
  assert.equal(queue.on('d'), 'Anvil', 'after three hours the pause of a program is over by itself');
});

test('the end of a pause that comes before its beginning ends that one, and no other', () => {
  const group = { name: name('Desk'), cores: 8, alone: name('Heron') };
  const queue = queueOf({ Anvil: { group }, Heron: { group } });
  const its = (of: string) => queue.state.computers.find((one) => one.name === of);
  const isOut = (of = 'Anvil') => its(of)?.outs.map(({ as }) => as);
  const out = (as: string | null, of = 'Anvil') => { queue.move({ what: 'out', of: name(of), out: { until: null, as: as === null ? null : name(as), because: null }, by: null }); return isOut(); };
  const back = (as: string | null, of = 'Anvil') => { queue.move({ what: 'in', of: name(of), as: as === null ? null : name(as), by: null }); return isOut(); };
  back('Recorder');
  assert.deepEqual(out('Backup'), ['Backup'], 'any other begins');
  assert.deepEqual(out('Recorder'), ['Backup'], 'its end came before it');
  assert.deepEqual(out('Recorder'), ['Backup', 'Recorder'], 'the next one of that name begins');
  assert.deepEqual([back('Recorder'), out('Recorder')], [['Backup'], ['Backup', 'Recorder']], 'an end that has ended something is not remembered');
  back('Recorder'); back('Backup');
  assert.deepEqual([out(null), back(null), out(null), back(null)], [[null], [], [null], []], 'a person has no name, and can always go again');
  back('Recorder');
  assert.deepEqual([out('Recorder', 'Desk'), isOut('Heron')], [['Recorder'], ['Recorder']], 'one computer ends no pause of its group, also none that is still to come');
  back('Recorder', 'Desk'); back('Recorder', 'Desk');
  assert.deepEqual([out('Recorder', 'Desk'), isOut('Heron')], [[], []], 'whoever ends it for the group ends it for all');
  assert.deepEqual([out('Recorder', 'Desk'), isOut('Heron')], [['Recorder'], ['Recorder']], 'and only that one');
  back('Recorder', 'Desk'); out('Recorder');
  back('Recorder');
  for (let nth = 0; nth < 60; nth += 1) { queue.pass(9.9); queue.all(); }
  assert.deepEqual(out('Recorder'), []);
  back('Recorder');
  for (let nth = 0; nth < 62; nth += 1) { queue.pass(9.9); queue.all(); }
  assert.deepEqual(out('Recorder'), ['Recorder'], 'nothing is on its way for longer than ten minutes');
  back('Camera');
  assert.deepEqual(its('Anvil')?.ended.map(({ as }) => as), ['Camera'], 'what is that old is not kept for ever');
});

test('a pause of the whole group ends only for the whole group', () => {
  const group = { name: name('Desk'), cores: 8, alone: name('Heron') };
  const [HERON, ANVIL] = [name('Heron'), name('Anvil')];
  const DESK = [name('Desk'), { itself: HERON }];
  for (const begun of DESK) for (const as of [null, name('Recorder')]) {
    const queue = queueOf({ Anvil: { group }, Heron: { group } });
    const outs = () => [HERON, ANVIL].map((of) => queue.state.computers.find((one) => one.name === of)?.outs.length);
    const out = (of: Whom) => { queue.move({ what: 'out', of, out: { until: null, as, because: null }, by: null }); return outs(); };
    const back = (of: Whom, by: typeof as = null, who = as) => { queue.move({ what: 'in', of, as: who, by }); return outs(); };
    assert.deepEqual(out(begun), [1, 1]);
    assert.deepEqual(out({ itself: ANVIL }), [1, 2], 'its own begins beside it');
    assert.deepEqual([out(begun), out(ANVIL)], [[1, 2], [1, 2]], 'the same one again takes the place of the old one');
    assert.deepEqual(back({ itself: ANVIL }, ANVIL), [1, 1], 'and ends alone');
    out(ANVIL);
    for (const all of DESK) { assert.deepEqual(back(all, null, null), [0, 0], 'all of it ends for everyone'); out(begun); out(ANVIL); }
    back(ANVIL);
    for (const [of, by] of [[ANVIL, null], [ANVIL, HERON], [{ itself: ANVIL }, ANVIL], [HERON, null]] as const) for (const who of [null, as]) assert.deepEqual(back(of, by, who), [1, 1], `${JSON.stringify(of)} by ${by} as ${who}`);
    queue.says('Anvil', { group: null });
    assert.deepEqual(back({ itself: ANVIL }, ANVIL, null), [1, 0], 'whoever is in the group no more ends it for itself');
  }
});

test('a computer that leaves takes the pause of its group with it, and leaves alone what others began', () => {
  const group = { name: name('Desk'), cores: 8, alone: name('Heron') };
  const [HERON, ANVIL, DESK] = [name('Heron'), name('Anvil'), name('Desk')];
  for (const asked of ['there', null] as const) for (const [of, by, left] of [[{ itself: HERON }, HERON, 0], [{ itself: HERON }, null, 0], [DESK, HERON, 0], [DESK, null, 1], [{ itself: ANVIL }, ANVIL, 1]] as const) {
    const queue = queueOf({ Anvil: { group }, Heron: { group } });
    queue.move({ what: 'out', of, out: { until: null, as: null, because: null }, by });
    queue.move({ what: 'leaves', computer: HERON, asked });
    assert.deepEqual(queue.state.computers.map((one) => [one.name, one.outs.length]), [['Anvil', left]], JSON.stringify([of, by]));
  }
});
test('whoever ends the pause of one computer that is out only with its group hears that nothing has ended', () => {
  const group = { name: name('Desk'), cores: 8, alone: name('Heron') };
  const [HERON, ANVIL] = [name('Heron'), name('Anvil')];
  const queue = queueOf({ Anvil: { group }, Heron: { group } });
  const move = (what: 'in' | 'out', of: Whom, as: ReturnType<typeof name> | null = null, by: typeof as = null) => queue.move(what === 'in' ? { what, of, as, by } : { what, of, out: { until: null, as, because: null }, by }).refused;
  move('out', name('Desk'));
  for (const by of [null, HERON]) assert.equal(move('in', ANVIL, null, by), 'of-group');
  assert.equal(move('in', ANVIL, name('Recorder')), null, 'nobody named that program');
  for (const one of [ANVIL, { itself: ANVIL }]) assert.equal(move('in', one, null, ANVIL), null, 'on its own computer it hears who else holds it');
  move('out', ANVIL);
  assert.deepEqual([move('in', ANVIL), move('in', ANVIL)], [null, 'of-group'], 'its own ends, and there is only one');
  assert.equal(move('in', name('Desk')), null);
  assert.equal(move('in', ANVIL), null, 'one that is not out may be called back all the same');
});
test('a pause of the whole group that is over before it begins holds nobody, also not whoever came into the group since', () => {
  const group = { name: name('Desk'), cores: 8, alone: name('Heron') };
  const queue = queueOf({ Heron: { group } });
  const out = () => { queue.move({ what: 'out', of: name('Desk'), out: { until: null, as: name('Recorder'), because: null }, by: null }); return queue.state.computers.map(({ outs }) => outs.length); };
  queue.move({ what: 'in', of: name('Desk'), as: name('Recorder'), by: null });
  queue.says('Anvil', { group });
  assert.deepEqual([out(), out()], [[0, 0], [1, 1]]);
});

test('a job for which there is no room for a second copy waits for the one that has the first, however often, and others pass it meanwhile', () => {
  const queue = queueOf({ Anvil: {}, Heron: { cores: 0 } });
  const back = (...behind: readonly string[]) => { queue.ends('b', { how: 'no-room', behind: behind.map((mark) => queue.runOf(mark).run) }); };
  queue.hands('a0', { command: 'a0' }); queue.starts('a0');
  queue.hands('b');
  assert.equal(queue.on('b'), 'Anvil');
  for (let nth = 0; nth < 3; nth += 1) {
    const [has, next] = [`a${nth}`, `a${nth + 1}`];
    queue.hands(next, { command: next }); queue.starts(next);
    back(has);
    for (let minutes = 0; minutes < 3; minutes += 1) { queue.pass(60); queue.all(); }
    assert.deepEqual([queue.on('b'), whys(queue, 'b'), queue.on(next)], [null, { Anvil: 'copy-in-use', Heron: 'no-jobs' }, 'Anvil'], has);
    queue.ends(has);
    assert.equal(queue.on('b'), 'Anvil', `${has} is over`);
  }
  queue.ends('b');
  assert.deepEqual([queue.job('b').over?.how, queue.job('b').before.length], ['ran', 3]);
});
test('it waits for all that had a copy, and ten seconds when nobody has one any more', () => {
  const queue = queueOf({ Anvil: {}, Heron: { cores: 0 } });
  for (const mark of ['a', 'c', 'b']) { queue.hands(mark, { command: mark }); queue.starts(mark); }
  queue.ends('b', { how: 'no-room', behind: ['a', 'c'].map((mark) => queue.runOf(mark).run) });
  queue.pass(30); queue.all();
  queue.ends('a');
  assert.deepEqual(whys(queue, 'b').Anvil, 'copy-in-use');
  queue.ends('c');
  assert.equal(queue.on('b'), 'Anvil');
  for (let nth = 0; nth < 3; nth += 1) {
    queue.ends('b', { how: 'no-room', behind: [] });
    queue.pass(9); queue.all();
    assert.equal(queue.on('b'), null, 'its worker still tidies up');
    queue.pass(1); queue.all();
    assert.equal(queue.on('b'), 'Anvil');
  }
});
test('it goes to another computer at once, and a disk that is full counts as before', () => {
  const queue = queueOf({ Anvil: {}, Gable: {} });
  queue.hands('a', { command: 'a' }); queue.hands('b');
  const [first, other] = queue.on('b') === 'Anvil' ? ['Anvil', 'Gable'] : ['Gable', 'Anvil'];
  queue.ends('b', { how: 'no-room', behind: [queue.runOf('a').run] });
  assert.equal(queue.on('b'), other, `not again to ${first}`);
  const full = queueOf({ Anvil: {}, Heron: { cores: 0 } });
  full.hands('b');
  full.ends('b', { how: 'no-room' }); full.all(); full.ends('b', { how: 'no-room' });
  const { over } = full.job('b');
  assert.equal(over?.how === 'did-not-run' && over.because, 'lost-twice');
});

test('a measurement runs alone, on a computer that nobody else wants, and its pair on the same one', () => {
  const queue = queueOf({ Anvil: {}, Gable: { cores: 4 } });
  queue.hands('a', { system: 'linux', ...measured(1) });
  assert.equal(queue.on('a'), 'Anvil');
  queue.hands('b', { alone: true, pair: name('pace'), typed_on: 'Gable' });
  assert.equal(queue.on('b'), 'Gable');
  queue.hands('c', { command: 'wide', ...measured(8) }); queue.hands('d', measured(1));
  assert.deepEqual([queue.on('d'), whys(queue, 'c').Gable], ['Anvil', 'needs-quiet'], 'nothing starts beside it');
  queue.ends('b');
  queue.all();
  assert.equal(queue.on('c'), 'Gable');
  queue.hands('e', { alone: true, pair: name('pace') });
  queue.ends('a'); queue.ends('d'); queue.all();
  assert.deepEqual([queue.on('e'), whys(queue, 'e')], [null, { Anvil: 'with-its-pair', Gable: 'needs-quiet' }]);
  assert.equal(queue.job('e').waited.at(-1)?.why, 'needs-quiet');
  queue.move({ what: 'out', of: name('Gable'), out: { until: null, as: null, because: null }, by: null });
  assert.deepEqual([queue.on('e'), queue.job('e').notes.at(-1)], ['Anvil', { note: 'without-its-pair', number: '2', on: 'Gable' }]);
});

test('whoever waits because of a measurement hears which one it is and since when it runs, and the measurement itself hears of no other', () => {
  const queue = queueOf({ Anvil: {} });
  const alone = (mark: string) => { const [one] = reasons(queue, mark); return one && 'alone' in one ? [one.why, one.alone] : one?.why; };
  queue.hands('a'); queue.hands('m', { alone: true });
  assert.deepEqual(alone('m'), ['needs-quiet', null], 'only an ordinary job is in its way');
  for (let nth = 0; nth < 70; nth += 1) { queue.pass(30); queue.all(); }
  queue.hands('b', { command: 'other' });
  const { number } = queue.job('m');
  assert.deepEqual(alone('b'), ['kept-for-another', { on: 'Anvil', number, project: 'brook/tidebook', since: null }]);
  queue.ends('a'); queue.all();
  assert.equal(queue.on('m'), 'Anvil');
  queue.starts('m'); queue.all();
  assert.deepEqual(alone('b'), ['needs-quiet', { on: 'Anvil', number, project: 'brook/tidebook', since: queue.runOf('m').begun_at }]);
});

test('a measurement waits while others want the computer, but not for ever', () => {
  const queue = queueOf({ Anvil: { cores: 2 } });
  queue.hands('a'); queue.hands('m', { alone: true });
  let count = 0;
  for (; queue.on('m') === null && count < 100; count += 1) {
    const [now] = queue.state.jobs.filter(({ run, over }) => run && !over);
    queue.hands(`n${count}`, { command: 'other' });
    queue.pass(50); queue.all(); if (now) queue.ends(now.asks.mark);
  }
  assert.ok(count > 20 && count < 60, `${count}`);
});
