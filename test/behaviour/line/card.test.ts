// Memory for a job on the graphics card: what has to be free before it starts, what is set aside while it runs, and what is learned of it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { newLine, readOver, readReason, type Facts, type Line, type Reason, type Settings, type There } from '../../../src/line/offers.ts';
import { cardFor, measuredFrom, viewOf } from '../../../src/line/domain/view.ts';
import type { Fresh } from '../../../src/shared/domain/texts.ts';

const GB = 1_024;
const CARD = { gpu: true, typed_on: 'Heron', may_go: ['Heron'], command: 'draw waves' } as const;
/** As a job that stays at home tells the queue of itself: a number and no name. */
const NAMELESS = { ...CARD, runs: 'asked', no_job: true, project: null, may_go: 'home' } as const;
const mac = (total: number, free: number): Partial<Facts> => ({ system: 'macos', cores: 6, gpu: true, memory_mb: total * GB, memory_free_mb: free * GB });
/** Each run holds the gigabytes in `holds`, and the computer has so much less free. */
function heron(total: number, free: number, settings: Settings = setting({}), start: Partial<Line> = {}) {
  const queue = hand(settings, { ...newLine(null), ...start });
  const holds: Record<string, number> = {};
  let left = free;
  const say = () => {
    const there = queue.state.jobs.flatMap(({ asks, run }): There[] => run && run.heard && !run.gone ? [queue.there(asks.mark, { memory_mb: (holds[asks.mark] ?? 0) * GB })] : []);
    queue.says('Heron', mac(total, left - there.reduce((sum, { memory_mb }) => sum + (memory_mb ?? 0) / GB, 0)), there);
  };
  queue.begins('Heron');
  say();
  return Object.assign(queue, {
    holds,
    goes(minutes: number, next = left) { left = next; for (let at = 0; at < minutes * 6; at += 1) { queue.pass(10); say(); } },
    why(mark: string): Reason | undefined { const said = queue.stands('Heron').find((tell) => tell.tell === 'waits' && tell.mark === mark); return said?.tell === 'waits' ? said.reasons[0] : undefined; },
  });
}
const knows = (memory_mb: number, command = 'draw waves') => ({ project: called('brook/tidebook'), command: command as never, arm: false, at: 1_000_000_000, seconds: [900], red_seconds: [], cores: [0], given: [0], memory_mb: [memory_mb] });

test('a job for the card that nobody has measured waits until 24 GB are free and a tenth of the memory beside them, also in the own folder and without a name', () => {
  for (const asks of [CARD, { ...CARD, runs: 'asked', no_job: true }, NAMELESS] as const) {
    const queue = heron(96, 33);
    queue.hands('a', asks);
    assert.deepEqual([queue.on('a'), queue.why('a')], [null, { on: 'Heron', why: 'short-memory', free_mb: 33 * GB, needs_mb: 24 * GB, kept_mb: null, card: { spare_mb: 9_830, has_mb: null, guess: true } }]);
    queue.goes(90);
    assert.equal(queue.on('a'), null, 'however long it waits');
    queue.goes(1, 34);
    assert.equal(queue.on('a'), 'Heron');
  }
});
test('what its own words held counts, then its entry, then what the computer says where it was typed', () => {
  const entry = { ...CARD, command: 'draw tides', entry: 'draw *' as never };
  for (const [what, asks, known, needs, guess] of [
    ['own words', CARD, [knows(5 * GB), knows(30 * GB, 'draw *')], 5, false], ['its entry', entry, [knows(12 * GB, 'draw *')], 12, true], ['a quarter of the memory, for more under its entry', entry, [knows(38 * GB, 'draw *')], 16, true],
    ['said', { ...NAMELESS, measured: { cores: 0, memory_mb: 7 * GB, seconds: 60 } }, [], 7, false], ['said of an entry', { ...NAMELESS, measured: { cores: 0, memory_mb: 7 * GB, seconds: 60, guess: true } }, [], 7, true],
  ] as const) {
    const queue = heron(64, needs + 6, setting({}), { known });
    queue.hands('a', asks);
    const why = queue.why('a');
    assert.deepEqual(why?.why === 'short-memory' && [why.needs_mb, why.card?.guess], [needs * GB, guess], what);
    queue.goes(60);
    assert.equal(queue.on('a'), null, what);
    queue.goes(1, needs + 6.5);
    assert.equal(queue.on('a'), 'Heron', what);
  }
});
test('the guess is never more than a quarter of the memory, and the room beside it is a tenth', () => {
  for (const [total, takes, spare] of [[96, 24, 9.61], [64, 16, 6.41], [48, 12, 4.81], [24, 6, 2.41], [12, 3, 1.21]] as const) {
    const queue = heron(total, takes + spare);
    queue.hands('a', CARD);
    assert.equal(queue.on('a'), 'Heron', `${total}`);
    const short = heron(total, takes + spare - 0.1);
    short.hands('a', CARD);
    assert.equal(short.on('a'), null, `${total}`);
  }
});
test('one that held more than the computer ever leaves free does not start, and says the whole number', () => {
  const queue = heron(64, 58, setting({}), { known: [knows(52 * GB)] });
  queue.hands('a', CARD);
  queue.goes(120);
  const why = queue.why('a');
  assert.deepEqual([queue.on('a'), why?.why === 'short-memory' && [why.needs_mb, why.free_mb]], [null, [52 * GB, 58 * GB]]);
  // Where it was typed nothing is taken off that number either.
  const { state } = heron(64, 50, setting({}), { known: [knows(52 * GB)] });
  const [its] = state.computers;
  assert.ok(its);
  const view = viewOf(state, { now: 1_000_000_000, awake: 0, key: '' as Fresh | '' }, setting({}));
  queue.hands('b', { ...CARD, runs: 'asked', no_job: true });
  assert.equal(measuredFrom(view, queue.job('b').asks, { ...its, outside: { cores: 1, memory_mb: 30 * GB } })?.memory_mb, 52 * GB);
  assert.equal(cardFor(view, queue.job('b').asks, its)?.takes_mb, 52 * GB);
});
test('--now says no with the reason', () => {
  const queue = heron(96, 20);
  queue.hands('a', { ...CARD, runs: 'asked', no_job: true, now: true });
  const reasons = [{ on: 'Heron', why: 'short-memory', free_mb: 20 * GB, needs_mb: 24 * GB, kept_mb: null, card: { spare_mb: 9_830, has_mb: null, guess: true } }];
  assert.deepEqual(queue.job('a').over, { how: 'not-now', reasons });
  assert.deepEqual([readOver(queue.job('a').over), readReason(reasons[0])], [queue.job('a').over, reasons[0]], 'it is read as it was written');
});
test('what one is expected to take and does not hold yet is not free for others', () => {
  const small = { typed_on: 'Heron', may_go: ['Heron'], command: 'npm test', measured: { cores: 1, memory_mb: 9 * GB, seconds: 60 } };
  const queue = heron(96, 46);
  queue.hands('a', CARD); queue.starts('a');
  queue.holds.a = 2;
  queue.goes(4);
  queue.hands('b', { ...small, measured: { ...small.measured, memory_mb: 14 * GB } });
  assert.deepEqual([queue.on('b'), queue.why('b')], [null, { on: 'Heron', why: 'short-memory', free_mb: 12_698, needs_mb: 14 * GB, kept_mb: null }]);
  queue.hands('c', small);
  assert.equal(queue.on('c'), 'Heron', 'what fits beside it starts');
  queue.hands('n', { ...small, command: 'now', now: true, measured: { ...small.measured, memory_mb: 14 * GB } });
  assert.equal(queue.job('n').over?.how, 'not-now', 'nor for one with --now');
  queue.goes(2);
  assert.equal(queue.on('b'), 'Heron', 'after five minutes it has shown what it holds');
});
test('a second job for the card waits for the card, and not for memory, also when there is too little of it', () => {
  const queue = heron(96, 40);
  queue.hands('a', CARD); queue.starts('a'); queue.hands('b', { ...CARD, command: 'draw tides' });
  assert.deepEqual(queue.why('b'), { on: 'Heron', why: 'gpu-busy', by: '1' });
});
test('what a run held is learned also when nobody knows its processor time, and not from one that was ended or failed at once', () => {
  const held = (gigabytes: number, minutes: number, end: Parameters<ReturnType<typeof heron>['ends']>[1], cancels = false, isUsed = false) => {
    const queue = heron(64, 60, setting({}), { known: [knows(3 * GB)] });
    queue.hands('a', CARD); queue.starts('a');
    queue.holds.a = gigabytes;
    queue.goes(minutes);
    if (cancels) queue.move({ what: 'cancel', mark: 'a' as never, by: null });
    queue.ends('a', end, isUsed ? { core_seconds: 5, memory_mb: gigabytes * GB } : null);
    return queue.state.known.find(({ command }) => command === 'draw waves')?.memory_mb.map((mb) => mb / GB);
  };
  assert.deepEqual([held(40, 3, { how: 'withdrawn' }, true, true), held(40, 3, { how: 'too-long', exit: 137 }, false, true)], [[3], [3]]);
  assert.deepEqual([held(40, 3, { how: 'ran', exit: 0 }), held(40, 3, { how: 'ran', exit: 1 })], [[3, 40], [3, 40]]);
  assert.deepEqual([held(1, 0.5, { how: 'ran', exit: 1 }, false, true), held(1, 3, { how: 'ran', exit: 1 }, false, true)], [[3], [3, 1]], 'one that failed at once may not have loaded anything');
});
test('a computer learns the memory of a job without a name too', () => {
  const own = hand(setting({}), { ...newLine(called('Heron')), queue: { silent: false, beside: [], orders: [], jobs: [], changes: null, highest: 0 } });
  own.begins(); own.says('Heron', mac(64, 40));
  own.hands('a', { ...NAMELESS, project: 'brook/tidebook' });
  const measured = { what: 'measured', mark: 'a' as never, run: 'r1' as never, cores: 0, told: 6, seconds: 300, used: null } as const;
  own.move({ ...measured, exit: 0, held_mb: 9 * GB }); own.move({ ...measured, exit: 1, held_mb: 41 * GB });
  assert.deepEqual(own.state.known.map(({ memory_mb }) => memory_mb), [[9 * GB, 41 * GB]]);
});
test('one that has waited for long keeps the computer until it fits, though its number is a guess', () => {
  const queue = heron(96, 60);
  const other = { typed_on: 'Heron', may_go: ['Heron'] };
  queue.hands('x', { ...other, command: 'long', measured: { cores: 1, memory_mb: 30 * GB, seconds: 7_000 } }); queue.starts('x');
  queue.holds.x = 30;
  queue.hands('a', CARD);
  queue.goes(31);
  queue.hands('y', { ...other, command: 'next', measured: { cores: 1, memory_mb: 5 * GB, seconds: 9_000 } });
  assert.deepEqual([queue.on('a'), queue.on('y'), queue.why('y')?.why], [null, null, 'kept-for-another']);
  queue.ends('x');
  queue.goes(1);
  assert.deepEqual([queue.on('a'), queue.on('y')], ['Heron', 'Heron']);
});
test('one high run that was withdrawn keeps no other command under its entry from starting', () => {
  const of = (nth: number) => ({ ...CARD, command: `draw ${nth}`, entry: 'draw *' as never });
  const queue = heron(48, 26, setting({}), { known: [{ ...knows(5 * GB, 'draw *'), memory_mb: [5 * GB, 5 * GB, 5 * GB] }] });
  queue.hands('a', of(1)); queue.starts('a');
  queue.holds.a = 38;
  queue.goes(3);
  queue.move({ what: 'cancel', mark: 'a' as never, by: null }); queue.ends('a', { how: 'withdrawn' }, { core_seconds: 5, memory_mb: 38 * GB });
  queue.hands('b', of(2));
  // It had taken all of the memory, so the brake holds for a minute more.
  queue.goes(1.5);
  assert.equal(queue.on('b'), 'Heron');
});
test('a job that has waited for long comes to its turn behind small ones that go on coming, there and in a machine of its group', () => {
  for (const where of ['Heron', 'Mill']) {
    const queue = hand(setting({}));
    const group = { name: called('Desk'), cores: 6, alone: called('Heron') };
    let begun = 0;
    const small = () => queue.state.jobs.filter(({ asks, run }) => asks.command === 'small' && run && !run.end && !run.gone);
    const say = () => {
      const there = (name: string) => queue.state.jobs.flatMap(({ asks, run }): There[] => run?.on === name && run.heard && !run.end ? [queue.there(asks.mark, { memory_mb: 6 * GB })] : []);
      queue.says('Heron', { ...mac(48, 24 - 6 * small().length), group }, there('Heron'));
      queue.says('Mill', { system: 'linux', cores: 6, memory_mb: 24 * GB, memory_free_mb: (20 - 6 * there('Mill').length) * GB, group }, there('Mill'));
    };
    queue.begins('Heron', 'Mill'); say();
    const typed = () => { queue.hands(`s${begun += 1}`, { typed_on: where, may_go: [where], command: 'small', measured: { cores: 1, memory_mb: 6 * GB, seconds: 290 } }); };
    typed(); typed();
    queue.hands('card', CARD);
    for (let at = 0; at < 3 * 360 && !queue.on('card'); at += 1) {
      queue.pass(10);
      // The end of a run is told before what is free since then.
      for (const { asks, run } of small()) if (!run?.heard) queue.starts(asks.mark); else if (queue.awake - (run.begun ?? 0) >= 290_000) { queue.ends(asks.mark); typed(); }
      say();
    }
    assert.equal(queue.on('card'), 'Heron', where);
  }
});
test('one that needs more than ever comes free beside everything else hears that it can never start, and new words start', () => {
  const has = (known: number) => {
    const queue = heron(48, 30, setting({}), { known: [knows(known * GB)] });
    queue.hands('a', CARD);
    const why = queue.why('a');
    queue.hands('b', { ...CARD, command: 'draw small waves' });
    return [why?.why === 'short-memory' && why.card?.has_mb, queue.on('b')];
  };
  // A tenth stays free beside whatever else runs there.
  assert.deepEqual([has(43.5), has(43)], [[48 * GB, 'Heron'], [null, 'Heron']]);
});
test('that it can never start is said only when its last three runs are too large as well', () => {
  const says = (last: number, once: number) => {
    const by_cores = [once, last, last, last].map((gb) => ({ cores: 0, memory_mb: gb * GB, on: called('Heron') }));
    const queue = heron(48, 40, setting({}), { known: [{ ...knows(last * GB), memory_mb: [last * GB, last * GB, last * GB], by_cores }] });
    queue.hands('small', { typed_on: 'Heron', may_go: ['Heron'], command: 'small', measured: { cores: 1, memory_mb: 0, seconds: 9_000 } }); queue.starts('small');
    queue.goes(1);
    queue.hands('a', CARD);
    const why = queue.why('a');
    const never = why?.why === 'short-memory' ? why.card?.has_mb : undefined;
    queue.goes(31);
    return [never, queue.on('a')];
  };
  assert.deepEqual([says(8, 45), says(45, 45)], [[null, 'Heron'], [48 * GB, null]]);
});
test('what an entry suggests for the card is the middle of what its runs held, and the lower one of two', () => {
  const of = (...held: number[]) => {
    const queue = heron(96, 9, setting({}), { known: [{ ...knows(0, 'draw *'), memory_mb: held.map((one) => one * GB) }] });
    queue.hands('a', { ...CARD, command: 'draw 5', entry: 'draw *' as never });
    const why = queue.why('a');
    return why?.why === 'short-memory' && why.needs_mb !== null && why.needs_mb / GB;
  };
  assert.deepEqual([of(5, 5, 5, 20), of(20, 5), of(20, 5, 7), of(6)], [5, 5, 7, 6]);
});
