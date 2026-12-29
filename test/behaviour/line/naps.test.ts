// A laptop that sleeps, wakes for a moment and sleeps on. Its silence fails no job, and a computer that a job brings down is another thing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand } from '../../../sim/things/queued.ts';
import { DEFAULTS, newLine, newQueue, type Facts } from '../../../src/line/offers.ts';

const MAC = { system: 'macos', arm: true, cores: 8 } as const;
/** Heron is the Mac that naps, and those named beside it stay awake. */
function world(others: Record<string, Partial<Facts>> = { Anvil: {} }) {
  const queue = hand();
  const all: Record<string, Partial<Facts>> = { Heron: MAC, ...others };
  queue.begins(...Object.keys(all));
  const there = (name: string) => queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone && !run.end ? [queue.there(asks.mark)] : []);
  const speak = (isAwake: boolean, has = there, who = 'Heron') => { for (const [name, its] of Object.entries(all)) if (isAwake || name !== who) queue.says(name, its, has(name)); };
  const passes = (seconds: number, isAwake = true, who = 'Heron') => { for (let at = 0; at < seconds; at += 5) { queue.pass(5); speak(isAwake, there, who); } };
  speak(true);
  return Object.assign(queue, {
    all, speak, passes,
    naps: (awake: number, sleeps = 900) => { passes(sleeps, false); passes(awake); },
    whys(mark = 'a') { const said = queue.stands(queue.job(mark).asks.typed_on).find((tell) => tell.tell === 'waits' && tell.mark === mark); return said?.tell === 'waits' ? Object.fromEntries(said.reasons.map(({ on, why }) => [on, why])) : {}; },
    /** It gets the job and falls asleep before that begins, so many times. */
    sleepsOn(mark: string, times: number) {
      for (let nth = 0; nth < times; nth += 1) { assert.equal(queue.on(mark), 'Heron'); passes(70, false); assert.notEqual(queue.on(mark), 'Heron'); if (nth < times - 1) passes(130); }
    },
  });
}

test('a job that only a laptop can run waits through all its naps, and begins once that stays awake', () => {
  const queue = world();
  queue.hands('a', { system: 'macos', typed_on: 'Anvil' });
  queue.sleepsOn('a', 4);
  assert.deepEqual([queue.job('a').over, queue.job('a').before.map(({ end }) => end?.how), queue.whys()], [null, Array.from({ length: 4 }, () => 'silent'), { Heron: 'silent', Anvil: 'system' }]);
  for (const awake of [20, 45, 90]) { queue.naps(awake); assert.deepEqual([queue.on('a'), queue.whys().Heron], [null, 'just-back'], 'a short wake is over before anything begins'); }
  queue.passes(50, false);
  assert.equal(queue.on('a'), null, 'nor while it sleeps again and nobody has missed it yet');
  queue.naps(115);
  assert.equal(queue.on('a'), null);
  queue.passes(10);
  assert.equal(queue.on('a'), 'Heron');
  queue.starts('a'); queue.ends('a');
  assert.equal(queue.job('a').over?.how, 'ran');
});

test('what ran there when it fell asleep goes on as soon as it wakes', () => {
  const queue = world();
  queue.hands('a', { system: 'macos' }); queue.starts('a');
  const [has, { run }] = [[queue.there('a')], queue.runOf('a')];
  queue.passes(300, false);
  assert.equal(queue.on('a'), null);
  queue.speak(true, (name) => name === 'Heron' ? has : []);
  assert.deepEqual([queue.runOf('a').run, queue.job('a').before], [run, []]);
  queue.passes(30);
  assert.equal(queue.runOf('a').run, run);
});

test('whoever types on a laptop that has just woken does not wait, and what was typed there before does', () => {
  const queue = world();
  queue.passes(300, false);
  queue.hands('before', { system: 'macos' }); queue.hands('folder', { runs: 'asked', no_job: true, command: 'make' });
  queue.passes(5);
  queue.hands('after', { system: 'macos', command: 'other' }); queue.hands('elsewhere', { system: 'macos', typed_on: 'Anvil', command: 'more' });
  assert.deepEqual(['before', 'folder', 'after', 'elsewhere'].map((mark) => queue.on(mark)), [null, null, 'Heron', null]);
  queue.passes(120);
  assert.deepEqual(['before', 'folder', 'elsewhere'].map((mark) => queue.on(mark)), ['Heron', 'Heron', 'Heron']);
});

test('a computer that goes down with a job twice does not get it again, whoever has the job when it is back', () => {
  for (const isTaken of [false, true]) {
    const queue = world({ Anvil: { cores: 0 } });
    queue.hands('a', { typed_on: 'Anvil' });
    for (let nth = 0; nth < 2; nth += 1) {
      assert.equal(queue.on('a'), 'Heron');
      queue.starts('a');
      const { run } = queue.runOf('a');
      if (isTaken) queue.all.Anvil = {};
      queue.passes(70, false);
      assert.equal(queue.on('a'), isTaken ? 'Anvil' : null);
      // Its new receiver finds on the disk that it had the run, and in the system nothing of it. It says so until somebody has heard it.
      for (let said = 0; said < 2; said += 1) queue.move({ what: 'over', computer: called('Heron'), run, end: { how: 'lost' }, used: null });
      queue.all.Anvil = { cores: 0 };
      queue.passes(5);
      if (isTaken) { queue.ends('a', { how: 'no-code' }); queue.move({ what: 'code-here', mark: queue.job('a').asks.mark }); }
      queue.passes(125);
    }
    assert.deepEqual(queue.job('a').before.filter(({ on }) => on === 'Heron').map(({ end }) => end?.how), ['lost', 'lost']);
    const { over } = queue.job('a');
    assert.ok(over?.how === 'did-not-run' && over.because === 'lost-twice', JSON.stringify(over));
  }
});

test('after one silence a free computer comes before the laptop, and after two the job waits for a busy one, but no longer than half an hour', () => {
  const wide = { measured: { cores: 2, memory_mb: null, seconds: null }, system: 'linux', typed_on: 'Anvil' } as const;
  const after = (silences: number) => {
    const queue = world({ Anvil: { cores: 2, disk_free_mb: 1 } });
    queue.hands('a', { typed_on: 'Anvil' });
    queue.sleepsOn('a', silences);
    queue.all.Anvil = { cores: 2 };
    return queue;
  };
  const free = world({ Anvil: { cores: 2, disk_free_mb: 1 }, Kettle: { cores: 2, disk_free_mb: 1 } });
  free.hands('a', { typed_on: 'Anvil', landing: true, may_go: ['Heron', 'Anvil'] });
  free.sleepsOn('a', 1);
  // Another landing goes first, and when it is over both computers are free.
  free.all.Kettle = { cores: 2 };
  free.hands('first', { typed_on: 'Kettle', system: 'linux', landing: true, may_go: ['Kettle'] });
  free.speak(false); free.starts('first');
  free.all.Anvil = { cores: 2 }; free.passes(130);
  assert.deepEqual([free.on('first'), free.on('a')], ['Kettle', null]);
  free.ends('first');
  assert.equal(free.on('a'), 'Anvil', 'though more is free on the laptop');
  for (const [silences, on, why] of [[1, 'Heron', undefined], [2, null, 'went-silent']] as const) {
    const queue = after(silences);
    queue.hands('busy', { ...wide, landing: true });
    queue.speak(false);
    assert.equal(queue.on('busy'), 'Anvil');
    queue.starts('busy');
    queue.passes(130);
    assert.deepEqual([queue.on('a'), queue.whys().Heron], [on, why]);
    if (on) continue;
    queue.passes(1_300);
    assert.equal(queue.on('a'), null);
    queue.passes(120);
    assert.equal(queue.on('a'), 'Heron', 'it has waited for so long that it takes what it can get');
  }
});

test('computers that have all been silent with a job do not step back for each other', () => {
  const queue = world({ Anvil: MAC, Kettle: { ...MAC, last: true } });
  queue.hands('a', { system: 'macos', typed_on: 'Heron' });
  const order: (string | null)[] = [];
  for (let nth = 0; nth < 7; nth += 1) {
    const on = queue.on('a');
    order.push(on);
    if (on === null) break;
    queue.passes(70, false, on);
    queue.passes(130);
  }
  assert.ok(order.every((on) => on !== null) && new Set(order).size === 3, JSON.stringify(order));
});

test('a computer that goes on by itself after hours without its queue takes its own job at once', () => {
  const own = hand(DEFAULTS, newLine(called('Heron'), newQueue));
  own.begins('Heron'); own.says('Heron', MAC);
  own.pass(7_200); own.move({ what: 'time' }); own.move({ what: 'silent' });
  own.hands('a', { system: 'macos' });
  own.pass(1);
  own.says('Heron', MAC);
  assert.equal(own.on('a'), 'Heron');
});
