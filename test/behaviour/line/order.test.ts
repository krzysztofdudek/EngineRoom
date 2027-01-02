// Who is next.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { DEFAULTS, type Facts, type Happened } from '../../../src/line/offers.ts';

type Asks = Parameters<ReturnType<typeof hand>['hands']>[1];
/** One computer whose cores are all taken by the job `now`, so that everybody else waits. */
function full(settings = DEFAULTS, cores = 2) {
  const queue = hand(settings);
  queue.begins();
  queue.says('Anvil', { cores });
  queue.hands('now', { project: 'brook/other', command: 'now', measured: { cores, memory_mb: null, seconds: 600 } });
  queue.starts('now');
  const said = (): void => { queue.says('Anvil', { cores }, queue.state.jobs.flatMap(({ asks, run }) => run?.heard && !run.gone ? [queue.there(asks.mark)] : [])); };
  return Object.assign(queue, {
    said,
    waits(minutes: number) { for (let nth = 0; nth < minutes * 2; nth += 1) { queue.pass(30); said(); } },
    /** The order in which they get their places, one after the other. */
    order() {
      const order: string[] = [];
      for (let now = queue.state.jobs.find(({ run, over }) => run && !over); now; now = queue.state.jobs.find(({ run, over }) => run && !over)) { order.push(now.asks.mark); if (!now.run?.begun) queue.starts(now.asks.mark); queue.pass(Math.min(50, now.asks.measured?.seconds ?? 50)); said(); queue.ends(now.asks.mark); }
      return order.slice(1).join(' ');
    },
  });
}
const takes = (seconds: number, more: Asks = {}): Asks => ({ measured: { cores: 2, memory_mb: null, seconds }, ...more });

test('a landing goes first, and inside a project the shorter job', () => {
  const queue = full();
  queue.hands('long', takes(500, { command: 'long' }));
  queue.hands('unknown', { command: 'unknown' });
  queue.hands('short', takes(60, { command: 'short' }));
  queue.hands('tiny', { command: 'tiny', short: true });
  queue.hands('landing', takes(900, { command: 'landing', landing: true }));
  const places = queue.stands('Heron').flatMap((tell) => tell.tell === 'waits' ? [[tell.mark, tell.place, tell.after]] : []);
  assert.deepEqual(places, [['long', 5, '3'], ['unknown', 4, '5'], ['short', 2, '6'], ['tiny', 3, '4'], ['landing', 1, null]]);
  assert.equal(queue.order(), 'landing short tiny unknown long');
});

test('projects take turns by what they have used in the last hour', () => {
  const queue = full();
  for (const mark of ['a1', 'a2', 'a3']) queue.hands(mark, takes(100, { project: 'brook/a' }));
  for (const mark of ['b1', 'b2']) queue.hands(mark, takes(100, { project: 'brook/b' }));
  assert.equal(queue.order(), 'a1 b1 a2 b2 a3');

  const heavy = full();
  heavy.hands('h', takes(300, { project: 'brook/a' }));
  heavy.ends('now'); heavy.starts('h'); heavy.pass(300); heavy.said();
  heavy.hands('a', takes(10, { project: 'brook/a' })); heavy.hands('b', takes(200, { project: 'brook/b' }));
  assert.equal(heavy.order(), 'b a', 'the one that has used nothing goes before a shorter job');
  heavy.waits(61);
  heavy.hands('n', takes(100, { project: 'brook/other' }));
  heavy.hands('a2', takes(10, { project: 'brook/a' })); heavy.hands('b2', takes(10, { project: 'brook/b' }));
  assert.equal(heavy.order(), 'a2 b2', 'after an hour nobody remembers');
});

/** From the computer that keeps the queue: `project` goes first, for two hours when no end is said. */
const leads = (queue: ReturnType<typeof hand>, project: string, more: Partial<Extract<Happened, { what: 'project-first' }>> = {}) =>
  queue.move({ what: 'project-first', project: called(project), until: null, ends: false, by: null, typed_on: called('Kettle'), lies_here: false, ...more });
test('the jobs of the project that goes first have their turn before those of all others, behind the landings and whoever has waited for half an hour', () => {
  const queue = full();
  queue.hands('old', takes(900, { project: 'brook/b' }));
  queue.waits(30);
  for (const mark of ['a1', 'a2']) queue.hands(mark, takes(500, { project: 'brook/a', command: mark }));
  queue.hands('a3', takes(50, { project: 'brook/a', command: 'a3' }));
  for (const mark of ['b1', 'b2']) queue.hands(mark, takes(10, { project: 'brook/b', command: mark }));
  queue.hands('landing', takes(900, { project: 'brook/other', command: 'landing', landing: true }));
  leads(queue, 'brook/a');
  assert.equal(queue.order(), 'landing old a3 a1 a2 b1 b2');
});
test('a job whose code stays at home goes first by the name that may be known of it', () => {
  const queue = full();
  queue.hands('b', takes(10, { project: 'brook/b' }));
  queue.hands('a', takes(500, { project: null, typed_on: 'Anvil', may_go: 'home', known_as: { project: called('brook/a'), command: null, area: null, seen_outside: 'nothing' } } as never), false);
  leads(queue, 'brook/a');
  assert.equal(queue.order(), 'a b');
});
test('a word about a project reaches a job of which others know the project alone', () => {
  const known_as = { project: called('brook/a'), area: called('Own work'), seen_outside: 'nothing' };
  const own = (mark: string, queue: ReturnType<typeof hand>) => queue.hands(mark, takes(500, { project: null, typed_on: 'Anvil', may_go: 'home', known_as } as never), false);
  const first = full();
  first.hands('b', takes(10, { project: 'brook/b' }));
  own('a', first);
  leads(first, 'brook/a');
  assert.equal(first.order(), 'a b');
  const off = hand();
  off.begins('Anvil', 'Heron'); off.says('Anvil'); off.says('Heron');
  const avoids = (what: 'avoid' | 'avoid-ends') => off.move({ what, of: called('Anvil'), project: called('brook/a'), until: 1_003_600_000, because: called('a demo'), anyway: true, by: null, typed_on: called('Kettle'), lies_here: false } as never);
  avoids('avoid');
  own('a', off);
  assert.equal(off.on('a'), null);
  avoids('avoid-ends');
  assert.equal(off.on('a'), 'Anvil');
});
test('what goes first ends nothing, and a job of another project begins on cores that are free', () => {
  const queue = full(DEFAULTS, 4);
  const free = (mark: string, cores: number, project: string) => queue.hands(mark, { project, command: mark, measured: { cores, memory_mb: null, seconds: 60 } });
  queue.ends('now');
  free('b1', 2, 'brook/b'); queue.starts('b1');
  leads(queue, 'brook/a');
  free('b2', 1, 'brook/b'); queue.said();
  assert.deepEqual([queue.runOf('b1').ends, queue.on('b2')], [null, 'Anvil']);
});

test('whoever has waited for half an hour goes before all but the landings', () => {
  const queue = full();
  queue.hands('old', takes(900));
  queue.waits(20);
  queue.hands('older', takes(900, { command: 'other' }));
  queue.waits(10);
  queue.hands('short', takes(5, { command: 'short' })); queue.hands('landing', takes(5, { command: 'landing', landing: true }));
  assert.equal(queue.order(), 'landing old short older');
});

test('first counts among the jobs of its project, and not before those of others', () => {
  const queue = full();
  queue.hands('a1', takes(10, { project: 'brook/a' })); queue.hands('a2', takes(500, { project: 'brook/a' })); queue.hands('b1', takes(10, { project: 'brook/b' }));
  assert.equal(queue.move({ what: 'first', mark: 'a2' as never, by: called('Skiff') }).refused, 'may-not-steer');
  assert.equal(queue.move({ what: 'first', mark: 'now' as never, by: null }).refused, 'does-not-wait');
  queue.move({ what: 'first', mark: 'a2' as never, by: null });
  assert.equal(queue.order(), 'a2 b1 a1');

  const aged = full();
  aged.hands('b1', takes(10, { project: 'brook/b' })); aged.hands('a1', takes(10, { project: 'brook/a' }));
  aged.waits(31);
  aged.hands('a2', takes(900, { project: 'brook/a' }));
  aged.move({ what: 'first', mark: 'a2' as never, by: null });
  assert.equal(aged.order(), 'b1 a2 a1', 'it takes the turn that the older one of its project has');
});

test('the landings of one project go one after the other, and the parts of one go together', () => {
  const queue = hand();
  queue.begins();
  queue.says('Anvil', { cores: 20 });
  const land = (mark: string, tree: string, project = 'brook/a') => queue.hands(mark, { project, command: mark, landing: true, tree: tree.repeat(40) as never });
  land('a1', 'a'); land('a2', 'a'); land('b1', 'b'); land('c1', 'b', 'brook/c');
  assert.deepEqual(['a1', 'a2', 'b1', 'c1'].map(queue.on), ['Anvil', 'Anvil', null, 'Anvil']);
  assert.equal(queue.job('b1').waited.at(-1)?.why, 'after-other-work');
  queue.ends('a1');
  assert.equal(queue.on('b1'), null);
  queue.ends('a2');
  assert.equal(queue.on('b1'), 'Anvil');
});

for (const alone of [false, true]) test(`cores are gathered for a wide job that has waited too long${alone ? ' and wants quiet' : ''}, and shorter ones fill them meanwhile`, () => {
  const queue = full(DEFAULTS, 8);
  const cores = (count: number, seconds: number | null, more: Asks = {}): Asks => ({ command: `${count} ${seconds}`, measured: { cores: count, memory_mb: null, seconds }, ...more });
  queue.ends('now');
  // It leaves less than half of what the wide one takes, or that one would start on it.
  queue.hands('x', cores(alone ? 4 : 5, 7200)); queue.starts('x');
  queue.hands('wide', cores(8, 60, { alone }));
  queue.waits(29);
  queue.hands('one', cores(1, 5000)); queue.starts('one');
  assert.equal(queue.on('one'), 'Anvil', 'until then others may start beside');
  queue.waits(2);
  queue.hands('two', cores(1, 9000, { project: 'brook/b' }));
  queue.hands('three', cores(1, 100, { project: 'brook/b' }));
  queue.hands('four', { command: 'four', project: 'brook/c' });
  assert.deepEqual([queue.on('two'), queue.on('three'), queue.on('four')], [null, 'Anvil', alone ? 'Anvil' : null], 'only what is over before the cores come free, and before a quiet one also what its limit ends by then');
  if (alone) queue.ends('four');
  assert.equal(queue.job('two').waited.at(-1)?.why, 'after-other-work');
  assert.equal(queue.runOf('three').fills, true);
  queue.ends('x');
  if (!alone) return assert.deepEqual([queue.on('wide'), queue.runOf('wide').cores], ['Anvil', 6], 'more than half of its cores are free');
  queue.ends('one');
  queue.hands('five', cores(1, 10, { project: 'brook/d' }));
  assert.equal(queue.on('five'), null, 'only one that fills is left, so nobody fills any more');
  queue.ends('three');
  assert.equal(queue.on('wide'), 'Anvil');
});

/**
 * One long job with one core, one with `cores[0]` that is over sooner, and then short ones with `cores[1]` without an end. In seconds: how long a job with nine
 * cores waits from the moment on at which its place is kept. Of the one that is over sooner, and of each short one, `usual` is known, and
 * `really` is what it takes.
 */
function gathers(its: Readonly<Record<string, Partial<Facts>>>, system: 'any' | 'macos', [usual, really]: readonly [number | null, number], short: readonly [number, number], cores: readonly [number, number]) {
  const queue = hand();
  queue.begins(...Object.keys(its));
  const known = (count: number, seconds: number | null, more: Asks = {}): Asks => ({ command: `${count} ${seconds}`, measured: { cores: count, memory_mb: null, seconds }, system: 'linux', ...more });
  const says = () => { for (const [name, one] of Object.entries(its)) queue.says(name, one, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && !run.gone ? [queue.there(asks.mark)] : [])); };
  const ends = new Map<string, number>();
  const goes = (mark: string, seconds: number) => { if (queue.on(mark) && !ends.has(mark)) { queue.starts(mark); ends.set(mark, queue.awake + seconds * 1000); } };
  says();
  queue.hands('long', known(1, 36_000)); goes('long', 36_000);
  queue.hands('soon', known(cores[0], usual, { system, project: 'brook/soon' })); goes('soon', really);
  queue.hands('wide', known(9, 60, { system, project: 'brook/wide' }));
  assert.deepEqual([...ends.keys(), queue.on('wide')], ['long', 'soon', null]);
  const shorts: string[] = [];
  for (let second = 0; second < 5 * 3600; second += 50) {
    for (const [mark, at] of ends) if (at <= queue.awake && !queue.job(mark).over) queue.ends(mark);
    queue.hands(`short ${second}`, known(cores[1], short[0], { project: `brook/${second}` })); shorts.push(`short ${second}`);
    for (const mark of shorts) goes(mark, short[1]);
    if (queue.on('wide')) return second - DEFAULTS.agedMinutes * 60;
    queue.pass(50); says();
  }
  return Infinity;
}
const DESK = { name: called('Desk'), cores: 10, alone: called('Heron') };
for (const [where, its, system] of [
  ['on one computer', { Anvil: { cores: 10 } }, 'any'],
  ['in a group', { Anvil: { cores: 8, group: DESK }, Heron: { cores: 9, system: 'macos', group: DESK } }, 'macos'],
] as const) test(`a long job that is not in the way lets no short ones in for ever before a wide one that has waited, ${where}`, () => {
  for (const soon of [[2_400, 2_400], [600, 3_600], [null, 3_600]] as const) for (const [short, cores] of [[[300, 300], [6, 2]], [[100, 250], [6, 2]], [[100, 250], [5, 3]]] as const) {
    const waited = gathers(its, system, soon, short, cores);
    assert.ok(waited <= soon[1] - 1_800 + short[1], `${soon.join(', really ')}, short ones ${short.join(', really ')}, with ${cores.join(' and ')} cores: ${waited} s`);
  }
});

/** Two computers that say what their jobs hold, and a job that is known by its cores, its seconds and its memory. */
function pair() {
  const queue = hand();
  const its = ['Anvil', 'Gable'].map((name) => ({ name, here: () => queue.state.jobs.filter(({ run }) => run?.on === name && !run.gone).map(({ asks }) => ({ mark: asks.mark, memory_mb: asks.measured?.memory_mb ?? 0 })) }));
  const says = () => { for (const { name, here } of its) queue.says(name, { cores: 8, memory_mb: 36_000, memory_free_mb: 34_600 - here().reduce((sum, { memory_mb }) => sum + memory_mb, 0) }, here().map(({ mark, memory_mb }) => queue.there(mark, { memory_mb }))); };
  queue.begins('Anvil', 'Gable');
  says();
  return Object.assign(queue, {
    types(mark: string, on: readonly string[], cores: number, seconds: number, memory_mb = 1_000) {
      queue.hands(mark, { command: mark, project: `brook/${mark}`, measured: { cores, memory_mb, seconds }, may_go: on });
      if (queue.on(mark)) queue.starts(mark);
      return queue.on(mark);
    },
    waits(minutes: number) { for (let nth = 0; nth < minutes * 2; nth += 1) { queue.pass(30); says(); } },
  });
}

test('of two computers that one is kept where the job that has waited can start first, and not the one with more free cores', () => {
  const queue = pair();
  assert.deepEqual([queue.types('hours', ['Anvil'], 5, 9_000), queue.types('soon', ['Gable'], 6, 2_400), queue.types('wide', ['Anvil', 'Gable'], 8, 60)], ['Anvil', 'Gable', null]);
  queue.waits(31);
  assert.deepEqual([queue.types('one', ['Gable'], 1, 3_000), queue.types('two', ['Anvil'], 1, 3_000)], [null, 'Anvil']);
});

test('while a job waits for memory, a short one is over before those that hold it are', () => {
  const queue = pair();
  const [hours, small, holds] = [queue.types('hours', ['Anvil'], 1, 36_000), queue.types('small', ['Anvil'], 1, 2_000, 8_000), queue.types('holds', ['Anvil'], 1, 3_000, 19_000)];
  assert.deepEqual([hours, small, holds, queue.types('large', ['Anvil'], 1, 60, 25_000)], ['Anvil', 'Anvil', 'Anvil', null]);
  queue.waits(31);
  assert.deepEqual([queue.types('one', ['Anvil'], 1, 4_000), queue.types('two', ['Anvil'], 1, 1_000)], [null, 'Anvil']);
});

test('short jobs fill the cores of a wide one that waits, but never the last place that its project or a guest may have there', () => {
  for (const [what, its, others, mine] of [
    ['copies', { cores: 10 }, {}, { project: 'brook/wide' }],
    ['guests', { cores: 10, of_others: 3 }, { typed_on: 'Anvil' }, { typed_on: 'Heron' }],
  ] as const) {
    const queue = hand();
    const says = () => { queue.says('Anvil', its, queue.state.jobs.flatMap(({ asks, run }) => run && !run.gone ? [queue.there(asks.mark)] : [])); };
    const types = (mark: string, cores: number, seconds: number, more: Asks) => {
      queue.hands(mark, { command: mark, project: `brook/${mark}`, may_go: ['Anvil'], measured: { cores, memory_mb: null, seconds }, ...more });
      if (queue.on(mark)) queue.starts(mark);
      return queue.on(mark);
    };
    queue.begins('Anvil'); says();
    types('long', 7, 36_000, others);
    assert.equal(types('wide', 8, 600, mine), null);
    for (let nth = 0; nth < 62; nth += 1) { queue.pass(30); says(); }
    assert.deepEqual([types('one', 1, 90, mine), types('two', 1, 90, mine), types('three', 1, 90, mine), types('other', 1, 90, others)], ['Anvil', 'Anvil', null, 'Anvil'], what);
    queue.ends('one');
    assert.equal(queue.on('three'), 'Anvil', 'as soon as another one is over it may');
    queue.ends('long'); queue.ends('two');
    assert.equal(queue.on('wide'), 'Anvil');
  }
});

test('whoever has waited for half an hour begins beside others on half of the cores that a person has set for it, and after an hour on whatever is free', () => {
  for (const [held, after, cores] of [[4, 30, 6], [5, 30, 5], [6, 30, null], [6, 60, 4], [9, 60, 1]] as const) {
    const queue = full(setting({ setAside: [{ project: called('brook/tidebook'), command: 'wide' as never, cores: 10, on: null }] }), 10);
    queue.hands('long', takes(36_000, { command: 'long', measured: { cores: held, memory_mb: null, seconds: 36_000 } }));
    queue.ends('now'); queue.starts('long');
    queue.hands('wide', takes(600, { command: 'wide', measured: { cores: 10, memory_mb: null, seconds: 600 } }));
    queue.waits(after - 1);
    assert.equal(queue.on('wide'), null, `${after} min are not over`);
    queue.waits(1);
    const { run } = queue.job('wide');
    assert.deepEqual(run && [run.cores, run.wants], cores && [cores, 10], `${held} held, ${after} min`);
  }
});

/** Anvil has 6 cores, and jobs of 1 core hold 3 of them, each for so many seconds more, as far as anybody knows. */
function beside(seconds: readonly (number | null)[], wide: Asks, settings = DEFAULTS) {
  const queue = full(settings, 6);
  queue.ends('now');
  for (const [nth, one] of seconds.entries()) { queue.hands(`n${nth}`, { command: `n${nth}`, project: 'brook/other', measured: { cores: 1, memory_mb: null, seconds: one } }); queue.starts(`n${nth}`); }
  queue.hands('wide', { command: 'wide', measured: { cores: 5, memory_mb: null, seconds: 90 }, ...wide });
  return queue;
}
const given = (queue: ReturnType<typeof full>) => queue.on('wide') && queue.runOf('wide').cores;
test('a job begins on the cores that are free, at least half of its own, when it is over sooner so than on all of them later', () => {
  // On 3 cores it takes 150 seconds in place of 90.
  assert.equal(given(beside([300, 300, 300], {})), 3);
  assert.equal(given(beside([40, 40, 300], {})), null, 'it has its 5 cores in 40 seconds, and is over in 130');
  assert.equal(given(beside([80, 80, 300], {})), 3);
  assert.equal(given(beside([300, 300, 300, 300], {})), null, 'two are less than half');
});
test('when nobody knows how long it would wait or run it begins so after five minutes', () => {
  for (const queue of [beside([null, null, null], {}), beside([400, 400, 400], { measured: { cores: 5, memory_mb: null, seconds: null } })]) {
    queue.waits(4.5);
    assert.equal(given(queue), null);
    queue.waits(0.5);
    assert.equal(given(queue), 3);
  }
});
test('a job that wants quiet, one whose cores a person has set and one that nobody has measured wait for all of theirs', () => {
  const setAside = [{ project: called('brook/tidebook'), command: 'wide' as never, cores: 5, on: null }];
  for (const queue of [beside([900, 900, 900], { alone: true }), beside([900, 900, 900], {}, setting({ setAside })), beside([900, 900, 900], { measured: null }, setting({}, { guessCores: 5 }))]) {
    queue.waits(10);
    assert.equal(given(queue), null);
  }
});
test('a run that is late counts as over soon, and only one that was never measured as one of which nobody knows the end', () => {
  // On 3 cores it takes 1000 seconds in place of 600.
  const queue = beside([40, 40, 900], { measured: { cores: 5, memory_mb: null, seconds: 600 } });
  queue.waits(6);
  assert.equal(given(queue), null, 'both that are late are taken to end within two minutes');
  const short = beside([40, 40, 900], {});
  short.waits(1);
  assert.equal(given(short), null, 'they are 20 seconds late: in 20 more it has all 5, and is over in 110 and not in 150');
  short.waits(1);
  assert.equal(given(short), 3, 'nobody waits for ever for one that is late');
});
test('what only its entry says of a command is no reason to begin it on fewer cores', () => {
  const queue = beside([900, 900, 900], { measured: { cores: 5, memory_mb: null, seconds: 90, guess: true } });
  queue.waits(10);
  assert.equal(given(queue), null);
});
test('a job begins on fewer cores only where no other computer lets it end sooner', () => {
  const runs = (other: Partial<Facts>, there: readonly (readonly [number, number])[], seconds = 90, may_go = ['Anvil', 'Gable']) => {
    const queue = hand(setting({}, { copies: 100 }));
    const its: Readonly<Record<string, Partial<Facts>>> = { Anvil: { cores: 6 }, Gable: { cores: 6, ...other } };
    queue.begins('Anvil', 'Gable');
    const says = () => { for (const [one, facts] of Object.entries(its)) queue.says(one, facts, queue.state.jobs.flatMap(({ asks, run }) => run?.on === one && !run.gone ? [queue.there(asks.mark)] : [])); };
    says();
    const types = (mark: string, on: readonly string[], cores: number, time: number, more: Asks = {}) => { queue.hands(mark, { command: mark, project: `brook/${mark}`, may_go: on, measured: { cores, memory_mb: null, seconds: time }, ...more }); if (queue.on(mark)) queue.starts(mark); };
    types('here', ['Anvil'], 3, 3_000);
    for (const [nth, [cores, time]] of there.entries()) types(`there${nth}`, ['Gable'], cores, time);
    types('wide', may_go, 5, seconds, { typed_on: 'Anvil' });
    return queue.on('wide') && [queue.on('wide'), queue.runOf('wide').cores];
  };
  assert.deepEqual(runs({}, []), ['Gable', 5]);
  assert.equal(runs({}, [[6, 50]]), null, 'the other one is free in 50 seconds, and then it is over in 140 and not in 150');
  assert.deepEqual(runs({}, [[6, 70]]), ['Anvil', 3]);
  assert.deepEqual(runs({}, [[2, 3_000]]), ['Gable', 4], 'it goes where it gets more');
  assert.deepEqual(runs({ last: true }, []), ['Anvil', 3], 'one that computes last takes nothing that another one can');
  assert.deepEqual(runs({ memory_short: true }, [[1, 3_000]]), ['Anvil', 3], 'free cores do not help where the memory is short');
  assert.deepEqual(runs({}, [], 90, ['Anvil']), ['Anvil', 3], 'it may not go there');
});
test('nobody learns the cores of a command from a run that had fewer', () => {
  const queue = beside([300, 300, 300], {});
  queue.starts('wide'); queue.pass(150); queue.said();
  queue.ends('wide', undefined, { core_seconds: 450, memory_mb: 500 });
  assert.deepEqual(queue.state.known.filter(({ command }) => command === 'wide').map(({ cores, given, seconds }) => [cores, given, seconds]), [[[], [], []]], 'only what it held');
});

test('while a limit is reached anyway, a short job of others still fills the cores of the one that waits', () => {
  const queue = full(DEFAULTS, 10);
  const tide = (mark: string, seconds: number, more: Asks = {}) => { queue.hands(mark, { command: mark, project: 'brook/tide', measured: { cores: 1, memory_mb: null, seconds }, ...more }); if (queue.on(mark)) queue.starts(mark); return queue.on(mark); };
  queue.ends('now');
  for (const mark of ['a', 'b', 'c']) assert.equal(tide(mark, 36_000), 'Anvil');
  tide('quiet', 600, { alone: true });
  queue.waits(31);
  assert.deepEqual([tide('own', 90), tide('other', 90, { project: 'brook/other' })], ['Anvil', 'Anvil'], 'nobody else waits, so the limit of a project holds back none of its own either');
});

test('what waited for its turn in the own folder of a computer that runs no jobs has all of its cores', () => {
  const queue = hand();
  const own: Asks = { typed_on: 'Anvil', runs: 'asked', may_go: 'home', no_job: true, measured: { cores: 4, memory_mb: null, seconds: 600 } };
  const says = () => { queue.says('Anvil', { cores: 0 }, queue.state.jobs.flatMap(({ asks, run }) => run?.heard && !run.gone ? [queue.there(asks.mark)] : [])); };
  queue.begins('Anvil'); says();
  queue.hands('a', { ...own, command: 'a' }); queue.starts('a');
  queue.hands('b', { ...own, command: 'b' });
  for (let nth = 0; nth < 100; nth += 1) { queue.pass(30); says(); }
  assert.equal(queue.on('b'), null);
  queue.ends('a');
  assert.deepEqual([queue.runOf('b').cores, queue.runOf('b').wants], [4, 4]);
});
