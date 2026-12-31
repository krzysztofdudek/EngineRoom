// The life of a job in the queue of several computers, move by move.
import assert from 'node:assert/strict';
import test from 'node:test';
import { hand } from '../../../sim/things/queued.ts';
import { REFUSED } from '../../../src/line/offers.ts';

const codes = (tells: readonly { readonly tell: string; readonly to: string | null }[]) => tells.map(({ tell, to }) => `${tell} ${to}`);

test('one job goes from the computer where it was typed to another one and comes back with its result', () => {
  const queue = hand();
  queue.begins('Anvil', 'Heron');
  queue.says('Heron', { cores: 0 });
  assert.equal(queue.state.listens !== null, true, 'nothing is given before all have spoken');
  queue.hands('a', {}, false);
  assert.equal(queue.job('a').waited.at(-1)?.why, 'listens');
  queue.says('Anvil');
  assert.equal(queue.on('a'), null, 'its code is not there yet');
  assert.equal(queue.job('a').waited.at(-1)?.why, 'code-on-its-way');
  assert.deepEqual(codes(queue.stands('Heron')), ['code Heron', 'waits Heron']);

  const given = queue.move({ what: 'code-here', mark: queue.job('a').asks.mark });
  assert.equal(queue.on('a'), 'Anvil');
  assert.deepEqual(codes(given.tells).sort(), ['given Heron', 'start Anvil']);
  const [start] = queue.stands('Anvil');
  assert.deepEqual(start?.tell === 'start' && [start.number, start.cores, start.told, start.minutes, start.quiet_minutes], ['1', 2, 2, 30, 5]);
  assert.deepEqual(codes(queue.stands('Anvil')), ['start Anvil'], 'it is told until it was heard');

  assert.deepEqual(codes(queue.starts('a').tells), ['begun Heron']);
  assert.deepEqual(queue.stands('Anvil'), []);
  queue.pass(40);
  const { run } = queue.runOf('a');
  const over = queue.move({ what: 'over', computer: 'Anvil' as never, run, end: { how: 'ran', exit: 3 }, used: { core_seconds: 100, memory_mb: 500, still_seconds: null } });
  assert.deepEqual(codes(over.tells).filter((one) => one !== 'memory null').sort(), ['ended null', 'over Heron'], 'beside what the record notes once a minute');
  assert.deepEqual(queue.job('a').over, { how: 'ran', exit: 3, on: 'Anvil', run, of: null, from_memory: false, missing: null, had_company: null, still_seconds: null, in_order: true });
  const ended = over.tells.find(({ tell }) => tell === 'ended');
  assert.ok(ended?.tell === 'ended' && ended.job.run);
  assert.ok(ended.job.run.begun !== null && ended.job.run.ended !== null);
  assert.equal(ended.job.run.ended - ended.job.run.begun, 40_000);
  assert.deepEqual(queue.move({ what: 'over', computer: 'Anvil' as never, run, end: { how: 'ran', exit: 0 }, used: null }).tells, [], 'the second time changes nothing');
});

test('a result is told until its computer has it', () => {
  const queue = hand();
  queue.begins();
  queue.says('Anvil');
  queue.hands('a', { typed_on: 'Anvil' });
  queue.starts('a');
  queue.ends('a');
  assert.deepEqual(codes(queue.stands('Anvil')), ['over Anvil']);
  queue.says('Anvil', {}, [], { open: ['a'] });
  assert.deepEqual(codes(queue.stands('Anvil')), ['over Anvil']);
  queue.says('Anvil', {}, [], { open: [] });
  assert.deepEqual(codes(queue.stands('Anvil')), ['over Anvil'], 'that word can be older than the job');
  queue.says('Anvil', {}, [], { open: [] });
  assert.deepEqual(queue.stands('Anvil'), []);
});

test('a place comes back when nothing is left of the run, and not with its result', () => {
  const queue = hand();
  queue.begins();
  queue.says('Anvil', { cores: 2 });
  queue.hands('a', { typed_on: 'Anvil' });
  queue.hands('b', { typed_on: 'Anvil' });
  assert.deepEqual([queue.on('a'), queue.on('b')], ['Anvil', null]);
  const { run } = queue.runOf('a');
  queue.starts('a');
  queue.move({ what: 'over', computer: 'Anvil' as never, run, end: { how: 'ran', exit: 0 }, used: null });
  assert.equal(queue.on('b'), null);
  queue.move({ what: 'gone', computer: 'Anvil' as never, run });
  assert.equal(queue.on('b'), 'Anvil');
});

test('a computer that falls silent loses its jobs to others', () => {
  const queue = hand();
  queue.begins('Anvil', 'Heron');
  queue.says('Anvil'); queue.says('Heron', { last: true });
  queue.hands('a');
  assert.equal(queue.on('a'), 'Anvil');
  queue.starts('a');
  const first = queue.runOf('a').run;
  queue.pass(61); queue.says('Heron', { last: true });
  assert.equal(queue.on('a'), 'Heron');
  assert.deepEqual(queue.job('a').notes, [{ note: 'back', on: 'Anvil', run: first, end: { how: 'silent' }, there_is: null }]);
  assert.notEqual(queue.runOf('a').run, first, 'each try has a name of its own');

  // It comes back with the run that does not count any more.
  queue.says('Anvil', {}, [{ run: first, mark: 'a' as never, begun: true, cores: 2, alone: false, gpu: false, most_seconds: 100, core_seconds: null, memory_mb: null }]);
  assert.deepEqual(queue.stands('Anvil').map((tell) => tell.tell === 'end' && [tell.run, tell.why]), [[first, 'not-counting']]);
  queue.move({ what: 'over', computer: 'Anvil' as never, run: first, end: { how: 'ran', exit: 0 }, used: null });
  assert.equal(queue.job('a').over, null, 'its late result is dropped');
  queue.says('Anvil');
  assert.deepEqual(queue.stands('Anvil'), []);

  queue.pass(61); queue.says('Anvil');
  assert.equal(queue.on('a'), null, 'now the other one is silent, and this one has only just come back');
  for (let at = 0; at < 12; at += 1) { queue.pass(10); queue.says('Anvil'); }
  assert.equal(queue.on('a'), 'Anvil');
});

test('a silent computer that comes back in time goes on with the run that nobody else has', () => {
  const queue = hand();
  queue.begins();
  queue.says('Anvil');
  queue.hands('a', { typed_on: 'Anvil' });
  queue.starts('a');
  const there = [queue.there('a')];
  const { run } = queue.runOf('a');
  queue.pass(70); queue.move({ what: 'time' });
  assert.deepEqual([queue.on('a'), queue.job('a').waited.at(-1)?.why], [null, 'nobody-can']);
  queue.says('Anvil', {}, there);
  assert.deepEqual([queue.runOf('a').run, queue.job('a').before], [run, []]);
});

test('a run that nobody took goes elsewhere', () => {
  const queue = hand();
  queue.begins('Anvil', 'Heron');
  queue.says('Anvil'); queue.says('Heron');
  queue.hands('a');
  assert.equal(queue.on('a'), 'Anvil');
  for (let at = 0; at < 7; at += 1) { queue.pass(10); queue.says('Heron'); queue.says('Anvil'); }
  assert.deepEqual(queue.job('a').before.map(({ on, end, gone }) => [on, end, gone]), [['Anvil', { how: 'not-taken' }, true]]);
});

test('whoever withdraws a job ends it, and its place comes back when its programs are gone', () => {
  const queue = hand();
  queue.begins();
  queue.says('Anvil', { cores: 2 });
  queue.hands('a', { typed_on: 'Anvil' }); queue.hands('b', { typed_on: 'Anvil' });
  queue.starts('a');
  assert.equal(queue.move({ what: 'cancel', mark: 'a' as never, by: 'Heron' as never }).refused, 'may-not-steer');
  assert.equal(queue.move({ what: 'cancel', mark: 'c' as never, by: null }).refused, 'unknown-job');
  const { run } = queue.runOf('a');
  assert.deepEqual(codes(queue.move({ what: 'cancel', mark: 'a' as never, by: 'Anvil' as never }).tells).sort(), ['end Anvil', 'over Anvil']);
  assert.equal(queue.on('b'), null);
  assert.equal(queue.move({ what: 'cancel', mark: 'a' as never, by: null }).refused, 'has-ended');
  const gone = queue.move({ what: 'gone', computer: 'Anvil' as never, run });
  assert.equal(queue.on('b'), 'Anvil');
  assert.ok(codes(gone.tells).includes('ended null'), 'the record gets it when all of it is known');
  assert.deepEqual(queue.job('a').over, { how: 'withdrawn' });
});

test('what began in the folder of a person never begins a second time', () => {
  for (const [begins, over] of [[true, 'did-not-run'], [false, undefined]] as const) {
    const queue = hand();
    queue.begins();
    queue.says('Anvil');
    queue.hands('a', { typed_on: 'Anvil', runs: 'asked', no_job: true });
    const { run } = queue.runOf('a');
    queue.move({ what: begins ? 'begun' : 'heard', computer: 'Anvil' as never, run });
    queue.move({ what: 'gone', computer: 'Anvil' as never, run });
    assert.equal(queue.job('a').over?.how, over);
    assert.equal(queue.on('a'), begins ? null : 'Anvil');
    assert.deepEqual(queue.job('a').notes.map(({ note }) => note), begins ? [] : ['back'], 'nobody hears that it starts again when it does not');
  }
});

test('a missing program sends the job elsewhere, and its red result counts when nobody has it', () => {
  const queue = hand();
  queue.begins('Anvil', 'Heron');
  queue.says('Anvil'); queue.says('Heron');
  queue.hands('a');
  queue.starts('a');
  queue.ends('a', { how: 'lacks', program: 'pandoc' as never, exit: 127 });
  assert.equal(queue.on('a'), null);
  assert.deepEqual(queue.stands('Heron')[0], { tell: 'look-for', to: 'Heron', programs: ['pandoc'] });
  const has = (version: string | null) => ({ programs: [{ name: 'pandoc', version }] }) as never;
  queue.says('Anvil', has(null));
  const other = hand(undefined, queue.state);
  queue.says('Heron', has('3.1'));
  assert.equal(queue.on('a'), 'Heron');
  other.says('Heron', has(null));
  assert.deepEqual(other.job('a').over, { how: 'ran', exit: 127, on: 'Anvil', run: other.job('a').before[0]?.run, of: null, from_memory: false, missing: 'pandoc', had_company: null, still_seconds: null });
});

test('a computer is asked only for the programs of jobs that it may run, and so hears no name of another area', () => {
  const queue = hand();
  // Kettle is the computer of a client, and shares its processor with Heron.
  const group = { name: 'Desk', cores: 8, alone: 'Heron' } as never;
  const all = { Anvil: {}, Heron: { group }, Kettle: { group } } as const;
  queue.begins(...Object.keys(all));
  for (const [computer, its] of Object.entries(all)) queue.says(computer, its);
  const needs = (...programs: readonly string[]) => ({ needs: { programs: programs.map((name) => ({ name, least: null })), arm: false, memory: false, docker: false } }) as never as object;
  const asked = () => Object.fromEntries(Object.keys(all).map((computer) => [computer, queue.stands(computer).flatMap((one) => one.tell === 'look-for' ? one.programs : [])]));
  queue.hands('own', { typed_on: 'Heron', may_go: ['Anvil', 'Heron'], ...needs('tides') });
  queue.hands('client', { typed_on: 'Kettle', may_go: ['Kettle'], ...needs('ferries') });
  queue.hands('home', { typed_on: 'Anvil', may_go: 'home', ...needs('harbour') });
  queue.hands('folder', { typed_on: 'Heron', may_go: ['Anvil', 'Heron', 'Kettle'], runs: 'asked', no_job: true, ...needs('gulls') });
  assert.deepEqual(asked(), { Anvil: ['tides', 'harbour'], Heron: ['tides', 'gulls'], Kettle: ['ferries'] });
  for (const [mark, on] of [['ours', 'Heron'], ['theirs', 'Kettle']] as const) {
    queue.hands(mark, { typed_on: on, may_go: on === 'Kettle' ? [on] : ['Anvil', 'Heron'] });
    assert.equal(queue.on(mark) === 'Kettle', on === 'Kettle');
    queue.starts(mark);
    queue.ends(mark, { how: 'lacks', program: `${mark}-tool` as never, exit: 127 });
  }
  assert.deepEqual(asked(), { Anvil: ['tides', 'harbour', 'ours-tool'], Heron: ['tides', 'gulls', 'ours-tool'], Kettle: ['ferries', 'theirs-tool'] }, 'also for one that a job turned out to lack');
});

/** Anvil has run a job and lacked `pandoc`. Heron is `its`, and Kettle sleeps, so that the job can still wait for one when `kettle` is there. */
function lacked(its: Parameters<ReturnType<typeof hand>['says']>[1], asks: Parameters<ReturnType<typeof hand>['hands']>[1] = {}, kettle = false) {
  const queue = hand();
  queue.begins('Anvil', 'Heron', ...kettle ? ['Kettle'] : []);
  queue.says('Anvil', { cores: 9 });
  queue.says('Heron', its);
  if (kettle) queue.says('Kettle', { asleep: true });
  queue.hands('a', asks);
  assert.equal(queue.on('a'), 'Anvil');
  queue.ends('a', { how: 'lacks', program: 'pandoc' as never, exit: 127 });
  /** What its command has heard: who has the program, or that the job has ended and what nobody has. */
  const heard = () => { const { notes, over } = queue.job('a'); return [...notes.map((note) => note.note === 'back' ? note.there_is : note), ...over ? [over.how, 'missing' in over && over.missing] : []]; };
  return { queue, heard };
}
const pandoc = (version: string | null) => ({ programs: [{ name: 'pandoc', version }] }) as never as { readonly programs: [] };

test('whoever loses a run for a missing program hears which computer has it, as soon as that one has looked', () => {
  assert.deepEqual(lacked(pandoc('3.1')).heard(), ['Heron'], 'it knew');
  const { queue, heard } = lacked({});
  assert.deepEqual([heard(), queue.on('a'), queue.stands('Heron').map(({ tell }) => tell)], [[], null, ['look-for', 'waits']]);
  const { tells } = queue.says('Heron', pandoc('3.1'));
  assert.deepEqual([heard(), queue.on('a'), tells.flatMap(({ tell }) => tell === 'note' || tell === 'given' ? [tell] : [])], [['Heron'], 'Heron', ['note', 'given']]);
  queue.says('Heron', pandoc('3.1'));
  assert.deepEqual(heard(), ['Heron'], 'it is said once');
});
test('when no computer has the program its command hears only that, and never that the job goes on', () => {
  for (const its of [{}, { cores: 0 }]) {
    const { queue, heard } = lacked(its);
    assert.deepEqual(heard(), [], 'Heron still looks');
    queue.says('Heron', { ...its, ...pandoc(null) });
    assert.deepEqual(heard(), ['ran', 'pandoc']);
  }
  const { queue, heard } = lacked({ cores: 0 });
  queue.says('Heron', { cores: 0, ...pandoc('3.1') });
  assert.deepEqual(heard(), ['ran', null], 'Heron runs no jobs, but has it');
});
test('nobody waits for ever for a computer that does not say whether it has the program', () => {
  const [waits, ends] = [lacked({}), lacked({ cores: 0 })];
  for (const { queue } of [waits, ends]) { queue.pass(9); queue.move({ what: 'time' }); }
  assert.deepEqual([waits.heard(), ends.heard()], [[], []]);
  for (const { queue } of [waits, ends]) { queue.pass(2); queue.move({ what: 'time' }); }
  assert.deepEqual([waits.heard(), ends.heard()], [[null], ['ran', 'pandoc']]);
});
test('a computer is named for its program only when the job may go there and can run there, and one that is away is not waited for', () => {
  assert.deepEqual(lacked({}, {}, true).heard(), [], 'Heron looks, and Kettle is not asked');
  assert.deepEqual(lacked(pandoc(null), {}, true).heard(), [null], 'Heron has none, and the job waits for Kettle');
  assert.deepEqual(lacked(pandoc('3.1'), { may_go: ['Anvil', 'Kettle'] }, true).heard(), [null]);
  assert.deepEqual(lacked({ ...pandoc('3.1'), system: 'macos' }, { system: 'linux' }, true).heard(), [null]);
});

test('a program that a computer has is not told as found nowhere, although the job may not go there', () => {
  const queue = hand();
  queue.begins('Anvil', 'Heron');
  const has = (version: string | null) => ({ programs: [{ name: 'pandoc', version }] }) as never;
  queue.says('Anvil'); queue.says('Heron', has('3.1'));
  queue.hands('a', { typed_on: 'Anvil', may_go: ['Anvil'] });
  queue.ends('a', { how: 'lacks', program: 'pandoc' as never, exit: 127 });
  queue.says('Anvil', has(null));
  const { over } = queue.job('a');
  assert.ok(over?.how === 'ran' && over.exit === 127);
  assert.equal(over.missing, null);
});

test('a copy that cannot be prepared on two computers is not tried on a third', () => {
  const queue = hand();
  queue.begins('Anvil', 'Heron', 'Gable');
  for (const name of ['Anvil', 'Heron', 'Gable']) queue.says(name);
  queue.hands('a');
  queue.ends('a', { how: 'not-prepared', exit: 1 });
  assert.equal(queue.job('a').over, null);
  queue.ends('a', { how: 'not-prepared', exit: 1 });
  const { over } = queue.job('a');
  assert.ok(over?.how === 'did-not-run' && over.because === 'not-prepared');
});

test('what a person who does not wait hands in runs at once or not at all', () => {
  const queue = hand();
  queue.begins();
  queue.says('Anvil', { cores: 2 });
  queue.hands('a', { typed_on: 'Anvil', now: true });
  queue.hands('b', { typed_on: 'Anvil', now: true });
  assert.deepEqual([queue.on('a'), queue.job('b').over], ['Anvil', { how: 'not-now' }]);
});

test('a queue that has lost its state finds what still runs, and goes on above the highest number', () => {
  const old = hand();
  old.begins();
  old.says('Anvil');
  old.hands('a', { typed_on: 'Anvil' });
  old.starts('a');
  const there = [old.there('a')];
  const queue = hand();
  queue.begins('Anvil', 'Heron');
  queue.says('Anvil', {}, there, { highest: 7 });
  queue.hands('a', { typed_on: 'Anvil' });
  assert.deepEqual([queue.runOf('a').run, queue.job('a').number], [there[0]?.run, '8']);
  queue.says('Heron');
  assert.equal(queue.job('a').before.length, 0);
  assert.deepEqual(codes(queue.stands('Anvil')), ['begun Anvil']);
});

const REFUSALS = REFUSED;
/** What a version reads that knows only these two. */
const before = (because: typeof REFUSALS[number]) => because === 'looks-like-password' ? because : 'stays-home';
/** Heron, where the job was typed, and Anvil, which would take it. */
const refusing = (heron: Parameters<ReturnType<typeof hand>['says']>[1] = {}) => {
  const queue = hand();
  queue.begins();
  queue.says('Heron', heron);
  queue.says('Anvil');
  return { queue, refuse: (called: string, because: typeof REFUSALS[number] = 'stays-home') => queue.move({ what: 'code-refused', mark: queue.job(called).asks.mark, because }) };
};

test('a job whose code is refused keeps its place for the computer where it was typed, and no other one gets it', () => {
  for (const because of REFUSALS) {
    const { queue, refuse } = refusing({ cores: 2 });
    queue.hands('first', { may_go: ['Heron'] });
    queue.starts('first');
    queue.hands('a', { exactly: 'x' as never }, false);
    queue.hands('b', { exactly: 'x' as never }, false);
    assert.equal(queue.job('b').with, 'a');
    const { since } = queue.job('a');
    queue.pass(5);
    refuse('a', because);
    refuse('a', because);
    assert.deepEqual([queue.on('a'), queue.job('a').over, queue.job('a').since, queue.job('b').with], [null, null, since, 'a']);
    assert.deepEqual(codes(queue.stands('Anvil')), [], 'although all its cores are free');
    assert.deepEqual(queue.stands('Heron').flatMap((tell) => tell.tell === 'waits' && tell.mark === 'a' ? [tell.stays] : []), [because], 'who typed it hears why');
    queue.ends('first');
    assert.equal(queue.on('a'), 'Heron');
  }
});

test('a job whose code is refused ends when the computer where it was typed can never run it, and says what stands in its way there', () => {
  for (const because of REFUSALS) {
    const { queue, refuse } = refusing({ system: 'macos' });
    queue.hands('a', { system: 'linux', exactly: 'x' as never }, false);
    queue.hands('b', { system: 'linux', exactly: 'x' as never }, false);
    refuse('a', because);
    const over = { how: 'did-not-run', because: before(because), reasons: [{ on: 'Heron', why: 'system', has: 'macos' }], stays: because };
    assert.deepEqual([queue.job('a').over, queue.job('b').over], [over, over]);
    assert.ok(queue.stands('Heron').some((tell) => tell.tell === 'over' && tell.mark === 'a'), 'who typed it hears of it');
    assert.equal(refuse('a', because).refused, null, 'and twice is as once');
  }
});

test('a job whose code is refused ends too when its card keeps it from the computer where it was typed', () => {
  const { queue, refuse } = refusing();
  queue.hands('a', { may_go: ['Anvil'] }, false);
  refuse('a');
  assert.deepEqual(queue.job('a').over, { how: 'did-not-run', because: 'stays-home', reasons: [{ on: 'Heron', why: 'may-not-go' }], stays: 'stays-home' });
});

test('a job whose code is refused takes over the run of another one, and when that is lost those of other computers stand for themselves', () => {
  const { queue, refuse } = refusing({ system: 'macos' });
  const same = { system: 'linux', exactly: 'x' as never } as const;
  queue.hands('first', { ...same, typed_on: 'Kettle' });
  queue.starts('first');
  queue.hands('a', same, false);
  queue.hands('b', { ...same, typed_on: 'Anvil' });
  refuse('a');
  queue.move({ what: 'cancel', mark: queue.job('first').asks.mark, by: null });
  assert.deepEqual([queue.on('a'), queue.job('b').with], ['Anvil', 'a']);
  queue.ends('a', { how: 'lost' });
  assert.deepEqual([queue.job('a').over?.how, queue.job('b').over, queue.on('b')], ['did-not-run', null, 'Anvil']);
});

test('those of another computer that wait with a job stand for themselves when its code is refused', () => {
  const { queue, refuse } = refusing({ cores: 2 });
  queue.says('Anvil', { cores: 2 });
  for (const [called, on] of [['first', 'Heron'], ['second', 'Anvil']] as const) queue.hands(called, { typed_on: on, may_go: [on] });
  for (const called of ['first', 'second']) queue.starts(called);
  queue.hands('a', { exactly: 'x' as never }, false);
  queue.hands('b', { exactly: 'x' as never, typed_on: 'Anvil' });
  assert.equal(queue.job('b').with, 'a');
  refuse('a');
  assert.deepEqual([queue.job('a').with, queue.job('b').with], [null, null]);
  queue.ends('second');
  assert.deepEqual([queue.on('a'), queue.on('b')], [null, 'Anvil']);
});

test('a job that runs where it was typed runs on when its code is refused, and after a lost run waits for that computer alone', () => {
  const queue = hand();
  queue.begins();
  queue.says('Anvil');
  queue.hands('a', { typed_on: 'Anvil', may_go: ['Anvil', 'Heron'] }, false);
  queue.starts('a');
  queue.says('Heron');
  queue.move({ what: 'code-refused', mark: queue.job('a').asks.mark, because: 'stays-home' });
  assert.deepEqual([queue.on('a'), queue.job('a').over], ['Anvil', null]);
  queue.move({ what: 'out', of: queue.runOf('a').on, out: { until: null, as: null, because: null }, by: null });
  queue.ends('a', { how: 'lost' });
  assert.deepEqual([queue.on('a'), queue.job('a').over], [null, null], 'Heron is free and does not get it');
  queue.move({ what: 'in', of: 'Anvil' as never, as: null, by: null });
  assert.equal(queue.on('a'), 'Anvil');
  assert.equal(queue.move({ what: 'code-refused', mark: 'nobody' as never, because: 'stays-home' }).refused, 'unknown-job');
});

test('a command that does not want to wait ends when its code is refused and its own computer has no place', () => {
  const { queue, refuse } = refusing({ cores: 2 });
  queue.hands('first', { may_go: ['Heron'] });
  queue.starts('first');
  queue.hands('a', { now: true }, false);
  assert.equal(queue.job('a').over, null, 'its code is on its way');
  refuse('a');
  assert.deepEqual(queue.job('a').over, { how: 'not-now' });
});
