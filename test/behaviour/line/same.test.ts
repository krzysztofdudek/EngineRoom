// The same command handed in more than once.
import assert from 'node:assert/strict';
import test from 'node:test';
import { hand } from '../../../sim/things/queued.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';

type Asks = Parameters<ReturnType<typeof hand>['hands']>[1];
const same = (exactly: string, more: Asks = {}): Asks => ({ exactly: exactly as Mark, ...more });
function queueOf(cores = 2) {
  const queue = hand();
  queue.begins();
  const said = () => queue.says('Anvil', { cores }, queue.state.jobs.flatMap(({ asks, run }) => run?.heard && !run.gone ? [queue.there(asks.mark)] : []));
  said();
  return Object.assign(queue, { said, passes(hours: number) { for (let nth = 0; nth < hours * 80; nth += 1) { queue.pass(45); said(); } } });
}

test('a green result is given again for a day, and only for the same command on the same code', () => {
  const queue = queueOf(8);
  queue.hands('a', same('x', { title: 'Tides page' as never }));
  queue.starts('a'); queue.ends('a');
  queue.hands('b', same('x'));
  assert.deepEqual(queue.job('b').over, { how: 'ran', exit: 0, on: 'Anvil', run: queue.job('a').run?.run, of: '1', from_memory: true, missing: null, had_company: null, still_seconds: null });
  for (const [mark, asks] of Object.entries<Asks>({ again: same('x', { again: true }), alone: same('x', { alone: true }), other: same('y'), system: same('x', { system: 'linux' }), gpu: same('x', { gpu: true }), folder: same('x', { runs: 'asked' }), none: {} })) {
    queue.hands(mark, asks);
    assert.equal(queue.job(mark).over?.how === 'ran', false, mark);
    queue.move({ what: 'cancel', mark: mark as Mark, by: null }); 
    if (queue.job(mark).run) queue.ends(mark, { how: 'withdrawn' });
  }
  queue.passes(23.9);
  queue.hands('c', same('x'));
  const { over } = queue.job('c');
  assert.ok(over?.how === 'ran' && over.of === '1', 'the one that ran is named, and not the one that got its result');
  queue.passes(0.3);
  queue.hands('d', same('x'));
  assert.deepEqual([queue.job('d').over, queue.on('d')], [null, 'Anvil']);
});

test('a red result is never given again, but it is named', () => {
  const queue = queueOf();
  queue.hands('a', same('x', { gap: 3 })); queue.ends('a', { how: 'ran', exit: 1 });
  queue.hands('b', same('x', { gap: 3 }));
  const [note] = queue.job('b').notes;
  assert.ok(queue.on('b') === 'Anvil' && note?.note === 'red-before' && note.number === '1' && note.exit === 1);
  queue.ends('b', { how: 'ran', exit: 3 });
  queue.hands('c', same('x', { gap: 3 }));
  assert.deepEqual([queue.on('c'), queue.job('c').notes], ['Anvil', []], 'one that has found something is neither green nor red');
  queue.ends('c', { how: 'hung', exit: 124 });
  queue.hands('d', same('x'));
  assert.deepEqual([queue.on('d'), queue.job('d').notes], ['Anvil', []]);
});

test('two who ask for the same get one run, and when the first gives up the second has it', () => {
  const queue = queueOf(8);
  queue.hands('a', same('x', { title: 'Tides page' as never })); queue.hands('b', same('x', { typed_on: 'Anvil' })); queue.hands('c', same('x'));
  assert.deepEqual([queue.on('a'), queue.on('b'), queue.job('b').with, queue.job('c').with], ['Anvil', null, 'a', 'a']);
  assert.deepEqual(queue.job('b').notes, [{ note: 'joins', number: '1', title: 'Tides page', typed_on: 'Heron', runs: true }]);
  const [, waits] = queue.stands('Anvil').filter(({ tell }) => tell !== 'start');
  assert.ok(waits?.tell === 'waits' && waits.with === '1' && waits.why === 'after-other-work');
  queue.starts('a');
  const { run } = queue.runOf('a');
  const { tells } = queue.move({ what: 'cancel', mark: 'a' as Mark, by: null });
  assert.deepEqual([queue.job('a').over?.how, queue.runOf('c').run, queue.job('b').with], ['withdrawn', run, 'c'], 'one of another computer than that of the run, so that all still get the output');
  assert.ok(!tells.some(({ tell }) => tell === 'end'), 'the run goes on');
  assert.ok(tells.some((one) => one.tell === 'begun' && one.mark === 'c' && one.run === run), 'and whoever has it now hears so at once');
  queue.ends('c', { how: 'ran', exit: 7 });
  const { over } = queue.job('b');
  assert.ok(over?.how === 'ran' && over.exit === 7 && over.of === '3' && !over.from_memory);

  queue.hands('d', same('z', { short: true })); queue.hands('e', same('z')); queue.hands('f', same('z', { again: true }));
  assert.deepEqual(['d', 'e', 'f'].map((mark) => queue.job(mark).with), [null, null, null], 'a shorter limit is not the same, and whoever wants a run of their own gets one');
});

test('when what two wait for falls away with its computer, both keep their place', () => {
  const queue = queueOf();
  queue.hands('a', same('x')); queue.hands('b', same('x'));
  queue.starts('a');
  queue.ends('a', { how: 'lost' });
  assert.deepEqual([queue.on('a'), queue.job('b').with, queue.job('b').over], ['Anvil', 'a', null]);
  queue.ends('a', { how: 'not-believed' });
  assert.deepEqual([queue.job('a').over?.how, queue.job('b').over?.how], ['did-not-run', 'did-not-run']);
});

test('a newer job of a folder takes the place of the older one that waits, and leaves the one that runs', () => {
  const queue = queueOf();
  const folder = { same: 's' as Mark };
  queue.hands('a', folder); queue.starts('a');
  queue.pass(10); queue.said();
  queue.hands('b', folder);
  assert.deepEqual(queue.job('b').notes, [{ note: 'older-runs', number: '1' }]);
  queue.move({ what: 'first', mark: 'b' as Mark, by: null });
  queue.pass(10); queue.said();
  queue.hands('c', folder); queue.hands('d', { ...folder, typed_on: 'Anvil' });
  assert.deepEqual([queue.job('b').over, queue.job('c').since, queue.job('c').first !== null, queue.job('c').over], [{ how: 'replaced', by: '3' }, queue.job('b').since, true, null]);
  assert.equal(queue.job('d').over, null, 'another computer has another folder');
});

test('the same job handed in twice is one job', () => {
  const queue = queueOf();
  queue.hands('a', {}, false);
  const { state } = queue;
  queue.hands('a', {}, false);
  assert.deepEqual([queue.state.jobs.length, queue.state.count], [1, state.count]);
  queue.hands('a', {}, true);
  assert.equal(queue.on('a'), 'Anvil', 'and the second time its code is there');
});

test('nobody waits for the turn of a job that may go to fewer computers', () => {
  const queue = hand();
  queue.begins('Heron', 'Anvil'); queue.says('Heron', { asleep: true }); queue.says('Anvil');
  const same = { exactly: 'x' as never };
  queue.hands('a', { ...same, may_go: 'home' });
  queue.hands('b', same);
  assert.deepEqual([queue.job('b').with, queue.on('b')], [null, 'Anvil']);
});

test('a result is too old after a day, also when nothing has happened since', () => {
  const queue = queueOf();
  queue.hands('a', same('x')); queue.starts('a'); queue.ends('a');
  queue.pass(86_399); queue.hands('b', same('x'));
  assert.equal(queue.job('b').over?.how, 'ran');
  queue.pass(2); queue.hands('c', same('x'));
  assert.equal(queue.job('c').over, null);
});

/** Two computers. What is typed on one of them runs there when the other one gives no cores. */
function twoOf(cores: { readonly Anvil: number; readonly Heron: number }) {
  const queue = hand();
  queue.begins('Anvil', 'Heron');
  const says = (its = cores) => { for (const [name, one] of Object.entries(its)) queue.says(name, { cores: one }, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark)] : [])); };
  says();
  return Object.assign(queue, { says });
}
const over = (queue: ReturnType<typeof hand>, mark: string) => { const its = queue.job(mark).over; return its && 'of' in its ? [its.on, its.of] : its; };

test('a run on the computer where its job was typed has its result only there', () => {
  const queue = twoOf({ Anvil: 8, Heron: 0 });
  queue.hands('a', same('x', { typed_on: 'Anvil' })); queue.starts('a');
  queue.hands('b', same('x', { typed_on: 'Heron' })); queue.hands('c', same('x', { typed_on: 'Anvil' }));
  assert.deepEqual([queue.job('b').with, queue.job('c').with, queue.on('b')], [null, 'a', 'Anvil'], 'whoever cannot see the output does not share the run');
  queue.ends('a');
  queue.hands('d', same('x', { typed_on: 'Heron' })); queue.hands('e', same('x', { typed_on: 'Anvil' }));
  assert.deepEqual([over(queue, 'c'), queue.job('d').over, over(queue, 'e')], [['Anvil', '1'], null, ['Anvil', '1']]);
  assert.equal(queue.job('d').with, 'b', 'but one that runs for another computer can be shared');
  queue.starts('b'); queue.ends('b');
  queue.hands('f', same('x', { typed_on: 'Heron' })); queue.hands('g', same('x', { typed_on: 'Anvil' }));
  assert.deepEqual([over(queue, 'f'), over(queue, 'g')], [['Anvil', '2'], ['Anvil', '2']], 'that output lies where everybody gets it');
});

test('those that wait with a job stand in the line for themselves when it gets a run that they could not see', () => {
  const queue = twoOf({ Anvil: 2, Heron: 0 });
  queue.hands('full', { typed_on: 'Anvil', command: 'npm run docs' }); queue.starts('full');
  queue.hands('a', same('x', { typed_on: 'Anvil' }));
  queue.pass(5);
  queue.hands('b', same('x', { typed_on: 'Heron' })); queue.hands('c', same('x', { typed_on: 'Heron' })); queue.hands('d', same('x', { typed_on: 'Anvil' }));
  const since = queue.job('b').since;
  assert.deepEqual(['b', 'c', 'd'].map((mark) => queue.job(mark).with), ['a', 'a', 'a']);
  queue.ends('full');
  assert.deepEqual([queue.on('a'), ...['b', 'c', 'd'].map((mark) => queue.job(mark).with)], ['Anvil', null, 'b', 'a']);
  assert.equal(queue.job('b').since, since, 'in its old place');
  queue.starts('a'); queue.ends('a');
  assert.deepEqual([over(queue, 'd'), queue.job('b').over, queue.on('b')], [['Anvil', '2'], null, 'Anvil']);
  queue.starts('b'); queue.ends('b');
  assert.deepEqual(over(queue, 'c'), ['Anvil', '3']);
});

test('a result whose output is not kept any more is given to nobody', () => {
  const queue = queueOf(8);
  queue.hands('a', same('x')); queue.starts('a');
  const { run } = queue.runOf('a');
  queue.move({ what: 'let-go', run: 'nothing' as Mark });
  queue.ends('a');
  queue.hands('b', same('x'));
  assert.deepEqual(over(queue, 'b'), ['Anvil', '1']);
  queue.move({ what: 'let-go', run });
  queue.hands('c', same('x'));
  assert.deepEqual([queue.job('c').over, queue.on('c')], [null, 'Anvil']);
});
