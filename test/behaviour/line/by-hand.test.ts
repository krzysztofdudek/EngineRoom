// What a person says by hand for a while: a pause of all work, and how much of a processor jobs may use.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import type { Happened, Said, Step } from '../../../src/line/offers.ts';
import { DESK } from '../../driver/alice.ts';
import { standsOf } from '../../../src/telling/domain/line.ts';
import { statusFor } from '../../../src/telling/domain/status.ts';
import { statusForm } from '../../../src/telling/forms/status.ts';

const HOUR = 3_600;
type Queue = ReturnType<typeof hand>;
const nowOf = (queue: Queue) => 1_000_000_000 + queue.awake;
const pause = (queue: Queue, seconds: number | null = null, by: string | null = null) => queue.move({ what: 'pause', until: seconds === null ? null : nowOf(queue) + seconds * 1_000, because: called('lunch'), by: by === null ? null : called(by) });
const goOn = (queue: Queue, by: string | null = null) => queue.move({ what: 'go-on', by: by === null ? null : called(by) });
const mode = (queue: Queue, of: string, is: 'full' | 'shared' | null, seconds: number | null = null, by: string | null = null) =>
  queue.move({ what: 'mode', of: called(of), is, until: seconds === null ? null : nowOf(queue) + seconds * 1_000, by: by === null ? null : called(by) });
const saidIn = ({ tells }: Step): readonly Said[] => tells.flatMap((tell) => tell.tell === 'said' ? [tell.change] : []);
/** Anvil has eight cores for jobs, of twelve. */
function anvil(settings?: Parameters<typeof hand>[0], its: Parameters<Queue['says']>[1] = {}) {
  const queue = hand(settings);
  queue.begins('Anvil');
  const speaks = () => queue.says('Anvil', its, queue.state.jobs.flatMap(({ asks, run }) => run && !run.gone ? [queue.there(asks.mark)] : []));
  speaks();
  return Object.assign(queue, { speaks });
}
const FOUR = { measured: { cores: 4, memory_mb: 100, seconds: 900 } };
const waitsOf = (queue: Queue, mark: string) => queue.stands('Heron').find((tell) => tell.tell === 'waits' && tell.mark === mark);

test('a pause ends nothing that runs and begins nothing new, and what waits keeps its place until work goes on', () => {
  const queue = anvil();
  queue.hands('a', FOUR); queue.starts('a');
  pause(queue);
  queue.hands('b', FOUR); queue.hands('c', FOUR); queue.speaks();
  assert.deepEqual([queue.on('a'), queue.runOf('a').ends, queue.on('b'), queue.on('c')], ['Anvil', null, null, null]);
  const waits = waitsOf(queue, 'b');
  assert.ok(waits?.tell === 'waits');
  assert.deepEqual([waits.paused?.until, waits.reasons.map(({ on, why }) => [on, why]), waits.why], [null, [['Anvil', 'out']], 'nobody-can'], 'an older command reads that it is out');
  queue.ends('a'); queue.speaks();
  assert.equal(queue.on('b'), null);
  goOn(queue); queue.speaks();
  assert.deepEqual([queue.on('b'), queue.on('c')], ['Anvil', 'Anvil']);
});
test('a job that waits hears that a pause got another end', () => {
  const queue = anvil();
  pause(queue, HOUR); queue.hands('a', FOUR);
  const told = (done: Step) => done.tells.flatMap((tell) => tell.tell === 'waits' ? [tell.paused?.until] : []);
  assert.deepEqual([told(pause(queue, 2 * HOUR)), told(pause(queue))], [[nowOf(queue) + 2 * HOUR * 1_000], []]);
});
test('a pause ends at its hour by itself, also when the computer slept meanwhile or the queue began anew', () => {
  for (const sleeps of [false, true]) {
    let queue = anvil();
    pause(queue, HOUR);
    queue.hands('a', FOUR);
    if (sleeps) { queue = Object.assign(hand(undefined, queue.state), { speaks: () => queue.says('Anvil') }) as typeof queue; queue.begins('Anvil'); }
    queue.pass(HOUR - 1); queue.speaks();
    assert.equal(queue.on('a'), null);
    queue.pass(1);
    const said = saidIn(queue.speaks());
    assert.equal(queue.on('a'), 'Anvil');
    assert.deepEqual(said.map(({ what, to, by }) => [what, to, by]), [['pause', 'works', 'program']]);
  }
});
test('a job that only a computer which is out can run waits for its hour, and begins then by itself', () => {
  const queue = anvil();
  queue.move({ what: 'out', of: called('Anvil'), by: null, out: { until: nowOf(queue) + HOUR * 1_000, because: null, as: null } });
  queue.hands('a', FOUR);
  queue.pass(HOUR - 1); queue.speaks();
  assert.deepEqual([queue.on('a'), queue.job('a').over], [null, null]);
  queue.pass(1); queue.speaks();
  assert.equal(queue.on('a'), 'Anvil');
});
test('of the pauses that are over the last two hundred stay', () => {
  const queue = anvil();
  for (let nth = 0; nth < 203; nth += 1) { pause(queue); queue.pass(1); goOn(queue); }
  const { pauses } = queue.state;
  assert.deepEqual([pauses.length, pauses.at(-1)?.to], [200, nowOf(queue)]);
});
test('whoever pauses once more says another end of the same pause, and going on ends only that pause', () => {
  const queue = anvil();
  queue.move({ what: 'out', of: called('Anvil'), by: null, out: { until: null, because: null, as: null } });
  pause(queue);
  const since = queue.state.pause?.since;
  queue.pass(60);
  assert.deepEqual(saidIn(pause(queue, HOUR)).map(({ from, to, by }) => [from, to, by]), [['paused', 'paused', 'person']]);
  assert.equal(queue.state.pause?.since, since);
  goOn(queue);
  queue.hands('a', FOUR); queue.speaks();
  assert.deepEqual([queue.state.pause, queue.on('a')], [null, null], 'Anvil was out before, and stays out');
});
test('a pause that is said once more without an end keeps the end and the reason that were said', () => {
  const queue = anvil();
  const again = (until: number | null, because: string | null) => saidIn(queue.move({ what: 'pause', until, because: because === null ? null : called(because), by: null }));
  pause(queue, HOUR);
  const { state: { pause: first } } = queue;
  queue.pass(60);
  assert.deepEqual([again(null, null), queue.state.pause], [[], first], 'nothing is different, so the record gets no line');
  again(null, 'tea');
  assert.deepEqual(queue.state.pause, { ...first, because: 'tea' });
  again(nowOf(queue) + 7_200_000, null);
  assert.deepEqual([queue.state.pause?.until, queue.state.pause?.because], [nowOf(queue) + 7_200_000, 'tea'], 'an end that is said holds');
  goOn(queue); again(null, null); queue.pass(60); again(null, null);
  assert.deepEqual([queue.state.pause?.until, queue.state.pause?.because], [null, null], 'one without an end stays so');
  goOn(queue); pause(queue, 60); queue.pass(61); again(null, null);
  assert.deepEqual([queue.state.pause?.until, queue.state.pause?.since], [null, nowOf(queue)], 'one that is over is not gone on with');
});
test('the same mode once more keeps an end that was said, and the usual one begins anew', () => {
  const queue = anvil();
  const until = () => queue.state.modes[0]?.until;
  for (const is of ['full', 'shared'] as const) {
    mode(queue, 'Anvil', is, HOUR);
    const end = until();
    queue.pass(60);
    assert.deepEqual([saidIn(mode(queue, 'Anvil', is)), until()], [[], end], is);
  }
  mode(queue, 'Anvil', 'full');
  assert.equal(until(), nowOf(queue) + 12 * HOUR * 1_000, 'another mode is another word');
  queue.pass(60); mode(queue, 'Anvil', 'full');
  assert.equal(until(), nowOf(queue) + 12 * HOUR * 1_000);
  mode(queue, 'Anvil', 'full', 60); queue.pass(61); mode(queue, 'Anvil', 'full');
  assert.equal(until(), nowOf(queue) + 12 * HOUR * 1_000, 'one that is over is not gone on with');
});
test('only who may steer says any of it', () => {
  const queue = anvil();
  for (const done of [pause(queue, null, 'Anvil'), goOn(queue, 'Anvil'), mode(queue, 'Anvil', 'full', null, 'Heron')]) assert.equal(done.refused, 'may-not-steer');
  assert.deepEqual([queue.state.pause, queue.state.modes], [null, []]);
  assert.equal(mode(queue, 'Anvil', 'full', null, 'Anvil').refused, null, 'a computer decides about itself, as with out');
  assert.equal(mode(queue, 'Gable', 'full').refused, 'unknown-computer');
});
test('a full computer gives all its cores but the spare until its hour, and a shared one what the settings say', () => {
  const queue = anvil();
  const all = ['a', 'b', 'c'];
  for (const one of all) queue.hands(one, { ...FOUR, project: `brook/${one}` });
  const on = () => { queue.speaks(); return all.filter((one) => queue.on(one)).length; };
  assert.equal(on(), 2, 'eight cores for two jobs of four');
  mode(queue, 'Anvil', 'full', HOUR);
  const given = () => queue.state.jobs.reduce((sum, { run }) => sum + (run?.cores ?? 0), 0);
  on();
  assert.ok(given() > 8 && given() < 12, `${given()}`);
  const before = given();
  mode(queue, 'Anvil', 'shared', HOUR);
  on();
  assert.equal(given(), before, 'nothing that runs is ended');
  assert.deepEqual(queue.state.modes.map(({ of, is }) => [of, is]), [['Anvil', 'shared']]);
  queue.pass(HOUR);
  assert.deepEqual(saidIn(queue.speaks()).map(({ what, from, to, by }) => [what, from, to, by]), [['mode', 'shared', null, 'program']]);
  assert.deepEqual(queue.state.modes, []);
});
test('without an end a mode holds for twelve hours, and never for more than fourteen days', () => {
  const queue = anvil();
  const lasts = () => ((queue.state.modes[0]?.until ?? 0) - nowOf(queue)) / 1_000 / HOUR;
  mode(queue, 'Anvil', 'full');
  assert.equal(lasts(), 12);
  mode(queue, 'Anvil', 'full', 30 * 24 * HOUR);
  assert.equal(lasts(), 14 * 24);
  mode(queue, 'Anvil', null);
  assert.deepEqual(queue.state.modes, []);
});
test('a mode holds for the whole processor, and one that gives no cores has nothing to raise', () => {
  const queue = hand();
  const group = { name: called('Desk'), cores: 6, alone: called('Heron') };
  queue.begins('Heron', 'Skiff', 'Gable');
  for (const name of ['Heron', 'Skiff']) queue.says(name, { group, cores: 6 });
  queue.says('Gable', { cores: 0 });
  mode(queue, 'Skiff', 'full');
  assert.deepEqual(queue.state.modes.map(({ of }) => of), ['Desk']);
  assert.equal(mode(queue, 'Skiff', 'shared', null, 'Skiff').refused, 'may-not-steer', 'one of several does not decide for all');
  assert.equal(mode(queue, 'Gable', 'full').refused, 'gives-no-cores');
});
test('a limit of jobs holds on a full computer too', () => {
  const queue = anvil(setting({ computers: new Map([[called('Anvil'), { jobs: 1 }]]) } as never));
  mode(queue, 'Anvil', 'full');
  for (const one of ['a', 'b']) queue.hands(one, { ...FOUR, project: `brook/${one}` });
  queue.speaks();
  assert.deepEqual([queue.on('a'), queue.on('b')], ['Anvil', null]);
});
type Leads = Extract<Happened, { what: 'project-first' }>;
const first = (queue: Queue, project: string, seconds: number | null = null, more: Partial<Leads> = {}) =>
  queue.move({ what: 'project-first', project: called(project), until: seconds === null ? null : nowOf(queue) + seconds * 1_000, ends: false, by: null, typed_on: called('Kettle'), lies_here: false, ...more });
test('a project goes first for two hours when no end is said, never for more than seven days, and once more keeps an end that was said', () => {
  const queue = anvil();
  const lasts = () => ((queue.state.first?.until ?? 0) - nowOf(queue)) / 1_000 / HOUR;
  first(queue, 'brook/a');
  assert.equal(lasts(), 2);
  queue.pass(60); first(queue, 'brook/a');
  assert.equal(lasts(), 2, 'the usual end begins anew');
  first(queue, 'brook/a', 30 * 24 * HOUR);
  assert.equal(lasts(), 7 * 24);
  first(queue, 'brook/a', 5 * HOUR);
  assert.deepEqual([saidIn(first(queue, 'brook/a')), lasts()], [[], 5]);
});
test('a second project takes the place of the first one, and the record says both', () => {
  const queue = anvil();
  const told = (done: Step) => saidIn(done).map((one) => [one.what, one.of, one.from, one.to, one.by, one.what === 'first' && one.typed_on, one.until === null ? null : (one.until - nowOf(queue)) / 1_000]);
  assert.deepEqual(told(first(queue, 'brook/a')), [['first', 'brook/a', null, 'first', 'person', 'Kettle', 2 * HOUR]]);
  assert.deepEqual(told(first(queue, 'brook/b', HOUR)), [['first', 'brook/a', 'first', null, 'person', null, null], ['first', 'brook/b', null, 'first', 'person', 'Kettle', HOUR]]);
  assert.deepEqual(told(first(queue, 'brook/a', null, { ends: true })), [], 'it went first no more, so nothing ends');
  assert.equal(queue.state.first?.project, 'brook/b');
  assert.deepEqual(told(first(queue, 'brook/b', null, { ends: true })), [['first', 'brook/b', 'first', null, 'person', null, null]]);
  assert.equal(queue.state.first, null);
});
test('a project goes first until its hour and no longer, also when the computer slept or the queue began anew', () => {
  for (const anew of [false, true]) {
    let queue: Queue = anvil();
    first(queue, 'brook/a', HOUR);
    if (anew) { queue = hand(undefined, queue.state); queue.begins('Anvil'); }
    queue.pass(HOUR - 1); queue.says('Anvil');
    assert.equal(queue.state.first?.project, 'brook/a');
    queue.pass(1);
    assert.deepEqual(saidIn(queue.says('Anvil')).map(({ what, to, by }) => [what, to, by]), [['first', null, 'program']]);
    assert.equal(queue.state.first, null);
  }
});
test('a computer says it only for a project whose code lies on it, or of which it typed a job', () => {
  const queue = anvil();
  const heron = { by: called('Heron'), typed_on: called('Heron') };
  assert.equal(first(queue, 'brook/a', null, heron).refused, 'may-not-steer');
  assert.equal(queue.state.first, null);
  assert.equal(first(queue, 'brook/a', null, { ...heron, lies_here: true }).refused, null);
  queue.hands('b', { ...FOUR, project: 'brook/b' });
  assert.equal(first(queue, 'brook/b', null, heron).refused, null);
  assert.equal(first(queue, 'brook/b', null, { by: called('Anvil'), typed_on: called('Anvil'), ends: true }).refused, 'may-not-steer', 'another computer does not end it');
});
/** Three computers, and nothing that runs on them but what a test lets begin. */
function three(facts: Readonly<Record<string, Parameters<Queue['says']>[1]>> = {}) {
  const queue = hand();
  const names = ['Anvil', 'Heron', 'Gable'];
  queue.begins(...names);
  const speaks = () => names.map((name) => queue.says(name, facts[name] ?? {}, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && !run.gone ? [queue.there(asks.mark)] : []))).flatMap(saidIn);
  speaks();
  return Object.assign(queue, { speaks });
}
const avoid = (queue: Queue, of: string, project: string, more: Partial<Extract<Happened, { what: 'avoid' }>> = {}) =>
  queue.move({ what: 'avoid', of: called(of), project: called(project), until: nowOf(queue) + HOUR * 1_000, because: called('harbour release'), anyway: false, by: null, typed_on: called('Kettle'), lies_here: false, ...more });
const ends = (queue: Queue, of: string, project: string, by: string | null = null) => queue.move({ what: 'avoid-ends', of: called(of), project: called(project), by: by === null ? null : called(by), lies_here: false });
test('no job of a project begins on a computer that it keeps off, until its hour and no longer, and those of others do', () => {
  for (const how of ['sleeps', 'begins anew', 'is ended'] as const) {
    let queue = three();
    const only = { ...FOUR, may_go: ['Anvil'] };
    queue.hands('runs', { ...only, project: 'brook/a' }); queue.starts('runs');
    avoid(queue, 'Anvil', 'brook/a', { anyway: true });
    queue.hands('a', { ...only, project: 'brook/a' }); queue.hands('here', { ...FOUR, project: 'brook/a', typed_on: 'Anvil', runs: 'asked', may_go: 'home' }); queue.hands('b', { ...only, project: 'brook/b' });
    queue.speaks();
    assert.deepEqual([queue.runOf('runs').ends, queue.on('a'), queue.on('here'), queue.on('b')], [null, null, null, 'Anvil']);
    assert.deepEqual(queue.stands('Heron').flatMap((tell) => tell.tell === 'waits' && tell.mark === 'a' ? tell.reasons.filter(({ on }) => on === 'Anvil') : []), [{ on: 'Anvil', why: 'kept-off', project: 'brook/a', until: nowOf(queue) + HOUR * 1_000, because: 'harbour release' }]);
    queue.ends('runs'); queue.starts('b'); queue.ends('b');
    if (how === 'begins anew') { const next = hand(undefined, queue.state); next.begins('Anvil'); queue = Object.assign(next, { speaks: () => [...saidIn(next.says('Anvil'))] }); }
    queue.pass(HOUR - 1); queue.speaks();
    assert.deepEqual([queue.on('a'), queue.job('a').over], [null, null], how);
    if (how === 'is ended') assert.deepEqual(saidIn(ends(queue, 'Anvil', 'brook/a')).map(({ what, to, by }) => [what, to, by]), [['avoid', null, 'person']]);
    else { queue.pass(1); assert.deepEqual(queue.speaks().map(({ what, to, by }) => [what, to, by]), [['avoid', null, 'program']]); }
    queue.speaks();
    assert.deepEqual([queue.on('a'), queue.state.avoids], ['Anvil', []], how);
  }
});
test('a project keeps off a computer for seven days at most, and the same word once more gives it another end and reason', () => {
  const queue = three();
  avoid(queue, 'Anvil', 'brook/a', { until: nowOf(queue) + 30 * 24 * HOUR * 1_000 });
  const [was] = queue.state.avoids;
  assert.equal((was?.until ?? 0) - nowOf(queue), 7 * 24 * HOUR * 1_000);
  queue.pass(60);
  assert.deepEqual(saidIn(avoid(queue, 'Anvil', 'brook/a', { because: called('films') })).map((one) => [one.what, one.of, one.what === 'avoid' && one.project, one.from, one.to]), [['avoid', 'Anvil', 'brook/a', 'avoids', 'avoids']]);
  assert.deepEqual(queue.state.avoids.map(({ since, until, because }) => [since, until - nowOf(queue), because]), [[was?.since, HOUR * 1_000, 'films']]);
  avoid(queue, 'Heron', 'brook/a'); avoid(queue, 'Anvil', 'brook/b');
  assert.deepEqual(queue.state.avoids.map(({ of, project }) => [of, project]), [['Anvil', 'brook/a'], ['Heron', 'brook/a'], ['Anvil', 'brook/b']]);
});
test('a virtual machine is meant alone, and the name of its group means all of it', () => {
  const group = { name: called('Desk'), cores: 9, alone: called('Heron') };
  const queue = three({ Anvil: { group }, Heron: { group } });
  avoid(queue, 'Anvil', 'brook/a');
  assert.deepEqual(queue.state.avoids.map(({ of }) => of), ['Anvil']);
  avoid(queue, 'Desk', 'brook/a');
  assert.deepEqual(queue.state.avoids.map(({ of }) => of), ['Anvil', 'Heron']);
  ends(queue, 'Anvil', 'brook/a');
  assert.deepEqual(queue.state.avoids.map(({ of }) => of), ['Heron']);
  assert.equal(avoid(queue, 'Skiff', 'brook/a').refused, 'unknown-computer');
  queue.move({ what: 'leaves', computer: called('Heron'), asked: null });
  assert.deepEqual(queue.state.avoids, [], 'who has left is kept from nobody');
});
test('a word that leaves a job without any computer is not kept until whoever says it says so', () => {
  const none = 'no-other-computer';
  const busy = three({ Heron: { system: 'macos' } });
  busy.hands('mac', { project: 'brook/a', system: 'macos' }); busy.starts('mac');
  assert.deepEqual([avoid(busy, 'Heron', 'brook/a').refused, busy.state.avoids], [none, []]);
  assert.equal(avoid(busy, 'Anvil', 'brook/a').refused, null, 'its job never ran there');
  assert.equal(avoid(busy, 'Heron', 'brook/a', { anyway: true }).refused, null);
  busy.ends('mac'); ends(busy, 'Heron', 'brook/a');
  assert.equal(avoid(busy, 'Heron', 'brook/a').refused, none, 'a job of the last day tells what the next one needs');
  const plain = three();
  plain.hands('a', { project: 'brook/a' });
  for (const name of ['Anvil', 'Heron']) assert.equal(avoid(plain, name, 'brook/a').refused, null);
  assert.equal(avoid(plain, 'Gable', 'brook/a').refused, none);
  plain.move({ what: 'out', of: called('Gable'), by: null, out: { until: null, because: null, as: null } });
  ends(plain, 'Heron', 'brook/a');
  assert.equal(avoid(plain, 'Heron', 'brook/a').refused, none, 'one that is out helps nobody');
  const own = three();
  own.hands('here', { project: 'brook/a', typed_on: 'Anvil', runs: 'asked', may_go: 'home' });
  assert.equal(avoid(own, 'Anvil', 'brook/a').refused, null, 'what runs in its own folder could never go elsewhere');
  for (const name of ['Anvil', 'Heron']) assert.equal(avoid(own, name, 'brook/b').refused, null);
  assert.equal(avoid(own, 'Gable', 'brook/b').refused, none, 'of a project without jobs the computers alone are counted');
});
test('the computer that is to be kept off counts as one that could run the jobs, also while it is out or silent', () => {
  for (const how of ['out', 'silent'] as const) {
    const queue = three({ Heron: { system: 'macos' } });
    queue.hands('mac', { project: 'brook/a', system: 'macos', typed_on: 'Anvil' });
    if (how === 'out') queue.move({ what: 'out', of: called('Heron'), by: null, out: { until: nowOf(queue) + 600_000, because: null, as: null } });
    else { queue.pass(HOUR / 2); queue.says('Anvil'); queue.says('Gable'); }
    assert.equal(avoid(queue, 'Heron', 'brook/a').refused, 'no-other-computer', how);
    assert.equal(avoid(queue, 'Anvil', 'brook/a').refused, null, `${how}: its job never ran there`);
  }
});
test('a job that has its place and has not begun goes back into the line, and one that has begun goes on', () => {
  for (const isHeard of [false, true]) {
    const queue = three();
    for (const mark of ['begun', 'placed', 'other']) queue.hands(mark, { ...FOUR, may_go: ['Anvil', 'Gable'], project: mark === 'other' ? 'brook/b' : 'brook/a' });
    const on = queue.runOf('placed').on, { run } = queue.runOf('placed');
    const begins = queue.runOf('begun');
    queue.starts('begun');
    if (isHeard) queue.move({ what: 'heard', computer: on, run });
    const its = queue.on('other');
    avoid(queue, on, 'brook/a', { anyway: true });
    assert.equal(queue.runOf('begun').run, begins.run, 'nothing that runs is ended');
    assert.equal(queue.on('other'), its);
    assert.notEqual(queue.on('placed'), on);
    assert.ok(queue.stands(on).some((tell) => tell.tell === 'end' && tell.run === run), 'its computer hears so');
    queue.move({ what: 'heard', computer: on, run });
    assert.notEqual(queue.on('placed'), on, 'and that it has heard of it changes nothing');
    queue.move({ what: 'over', computer: on, run, end: { how: 'withdrawn' }, used: null }); queue.move({ what: 'gone', computer: on, run });
    queue.ends('other'); if (queue.runOf('begun').on !== on) queue.ends('begun');
    queue.speaks();
    assert.equal(queue.on('placed'), on === 'Anvil' ? 'Gable' : 'Anvil');
  }
});
test('a job in the folder of the person that has its place keeps it, and begins', () => {
  for (const runs of ['asked', 'card'] as const) {
    const queue = three();
    queue.hands('here', { project: 'brook/a', typed_on: 'Anvil', runs, no_job: true, may_go: 'home' });
    const { run } = queue.runOf('here');
    avoid(queue, 'Anvil', 'brook/a');
    assert.equal(queue.runOf('here').run, run, runs);
    assert.ok(!queue.stands('Anvil').some((tell) => tell.tell === 'end'));
    queue.starts('here');
    assert.notEqual(queue.runOf('here').begun, null);
  }
});
test('a computer keeps only those projects off whose code lies on it, and ends only such a word', () => {
  const queue = three();
  const heron = { by: called('Heron'), typed_on: called('Heron') };
  assert.equal(avoid(queue, 'Anvil', 'brook/a', heron).refused, 'may-not-steer');
  assert.equal(avoid(queue, 'Anvil', 'brook/a', { ...heron, lies_here: true }).refused, null);
  assert.equal(ends(queue, 'Anvil', 'brook/a', 'Heron').refused, 'may-not-steer');
  queue.hands('a', { project: 'brook/a' });
  assert.equal(ends(queue, 'Anvil', 'brook/a', 'Heron').refused, null);
});
test('while a project keeps off a computer, one that is last takes its jobs', () => {
  const queue = three({ Gable: { last: true }, Heron: { system: 'macos' } });
  avoid(queue, 'Anvil', 'brook/a');
  queue.hands('a', { ...FOUR, project: 'brook/a', system: 'linux' }); queue.speaks();
  assert.equal(queue.on('a'), 'Gable');
});
test('while nobody says anything the line writes nothing about it', () => {
  const queue = anvil();
  const moves: readonly Happened[] = [{ what: 'go-on', by: null }, { what: 'mode', of: called('Anvil'), is: null, until: null, by: null }];
  assert.deepEqual(moves.flatMap((one) => saidIn(queue.move(one))), []);
});
/** The same computer as its settings have it, and full, with eleven cores for jobs. */
function both(does: (queue: ReturnType<typeof anvil>, says: (facts?: Parameters<Queue['says']>[1]) => Step, how: string) => void, settings?: Parameters<typeof hand>[0]) {
  for (const how of ['shared', 'full'] as const) {
    const queue = anvil(settings);
    mode(queue, 'Anvil', how);
    does(queue, (facts = {}) => queue.says('Anvil', facts, queue.state.jobs.flatMap(({ asks, run }) => run && !run.gone ? [queue.there(asks.mark)] : [])), how);
  }
}
const whyNot = (queue: Queue, mark: string) => { const waits = waitsOf(queue, mark); return waits?.tell === 'waits' ? waits.reasons.map(({ why }) => why) : []; };
const GB = 1_024;
test('the brake for memory holds a full computer as any other, and lets go of it', () => {
  both((queue, says, how) => {
    const memory_mb = 64 * GB;
    queue.pass(20); says({ memory_mb, memory_free_mb: 4 * GB });
    queue.hands('a', FOUR);
    queue.pass(20); says({ memory_mb, memory_free_mb: 4 * GB });
    assert.deepEqual([queue.on('a'), whyNot(queue, 'a')], [null, ['short-memory']], how);
    for (let at = 0; at < 120; at += 20) { queue.pass(20); says({ memory_mb, memory_free_mb: 40 * GB }); }
    assert.equal(queue.on('a'), 'Anvil', how);
  });
});
test('a job waits for the memory that it needs on a full computer too, however many cores are free', () => {
  both((queue, says, how) => {
    const large = { measured: { cores: 1, memory_mb: 10 * GB, seconds: 900 } };
    says({ memory_mb: 32 * GB, memory_free_mb: 15 * GB });
    queue.hands('a', { ...large, project: 'brook/a' }); queue.hands('b', { ...large, project: 'brook/b' });
    says({ memory_mb: 32 * GB, memory_free_mb: 15 * GB });
    assert.deepEqual([queue.on('a'), queue.on('b'), whyNot(queue, 'b')], ['Anvil', null, ['short-memory']], how);
  });
});
test('a disk with little room keeps jobs from a full computer as from any other', () => {
  for (const [free, why] of [[1, 'short-disk'], [21, 'only-own-jobs']] as const) both((queue, says, how) => {
    says({ disk_free_mb: free * GB });
    queue.hands('a', FOUR);
    says({ disk_free_mb: free * GB });
    assert.deepEqual([queue.on('a'), whyNot(queue, 'a')], [null, [why]], `${how}, ${free} GB`);
  });
});
/** What `lease status --json` says of this line, for whoever may steer and for a computer that may not. */
function statusOf(queue: Queue, sees = DESK) {
  const told = ['Heron', 'Anvil'].flatMap((name) => queue.stands(name));
  return statusForm(statusFor(sees, standsOf(queue.state, told, { now: nowOf(queue), awake: queue.awake, key: '0' as never }, setting({}))));
}
const LOOKS = { ...DESK, steers: false, self: called('Heron') };
test('a full computer never gives fewer cores than its settings do', () => {
  for (const [cores, processors] of [[12, 12], [4, 4], [2, 2], [1, 1], [16, 12], [3, 4]] as const) {
    const queue = hand();
    queue.begins('Anvil'); queue.says('Anvil', { cores, processors });
    const before = statusOf(queue).groups[0]?.ceiling ?? 0;
    mode(queue, 'Anvil', 'full');
    const [group] = statusOf(queue).groups;
    assert.deepEqual([(group?.ceiling ?? 0) >= before, group?.mode?.cores.full, group?.mode?.cores.shared], [true, group?.ceiling, before], `${cores} of ${processors}`);
    queue.hands('a', { measured: { cores: 1, memory_mb: 100, seconds: 900 } }); queue.says('Anvil', { cores, processors });
    assert.equal(queue.on('a'), 'Anvil', `${cores} of ${processors}`);
  }
});
test('a word that takes a computer out again writes what it changes, and nothing when it changes nothing', () => {
  const queue = anvil();
  const out = (as: string | null, minutes: number | null) => saidIn(queue.move({ what: 'out', of: called('Anvil'), by: null, out: { until: minutes === null ? null : nowOf(queue) + minutes * 60_000, because: null, as: as === null ? null : called(as) } })).map(({ from, to, by, until }) => [from, to, by, until === null ? null : (until - nowOf(queue)) / 60_000]);
  const back = (as: string | null) => saidIn(queue.move({ what: 'in', of: called('Anvil'), by: null, as: as === null ? null : called(as) })).map(({ from, to, by, until }) => [from, to, by, until === null ? null : (until - nowOf(queue)) / 60_000]);
  assert.deepEqual(out('Notes', 30), [['in', 'out', 'program', 30]]);
  assert.deepEqual(out('Notes', 30), [], 'the same once more');
  assert.deepEqual(out('Notes', 60), [['out', 'out', 'program', 60]]);
  assert.deepEqual(out('Clock', 10), [], 'it is out for longer already');
  assert.deepEqual(out(null, null), [['out', 'out', 'person', null]]);
  assert.deepEqual(back('Notes'), [], 'the person holds it');
  assert.deepEqual(back(null), [['out', 'in', 'person', null]]);
});
test('in any two states at once, state, standing, mode and pause say the same', () => {
  const gives: Readonly<Record<string, (queue: ReturnType<typeof anvil>) => unknown>> = {
    nothing: () => undefined, pause: (queue) => pause(queue, HOUR), 'pause without an end': (queue) => pause(queue), 'pause that is over': (queue) => { pause(queue); queue.pass(HOUR); goOn(queue); },
    full: (queue) => mode(queue, 'Anvil', 'full', HOUR), shared: (queue) => mode(queue, 'Anvil', 'shared'), out: (queue) => queue.move({ what: 'out', of: called('Anvil'), by: null, out: { until: null, because: null, as: null } }),
    busy: (queue) => { for (const one of ['x', 'y']) queue.hands(one, { ...FOUR, area: called('Own work'), typed_at: nowOf(queue) }); queue.speaks(); }, long: (queue) => { queue.pass(HOUR); queue.speaks(); },
  };
  for (const [one, first] of Object.entries(gives)) for (const [other, second] of Object.entries(gives)) for (const sees of [DESK, LOOKS]) {
    const queue = anvil(undefined, { areas: [called('Own work')] });
    const typed = { ...FOUR, area: called('Own work'), typed_at: nowOf(queue) } as const;
    queue.hands('a', typed); queue.hands('b', { ...typed, project: 'brook/b' }); queue.hands('c', { ...typed, project: 'brook/c' });
    first(queue); second(queue); queue.speaks();
    const { state, standing = [], pause: now, groups: [group], waiting } = statusOf(queue, sees);
    const said = `${one}, then ${other}, ${sees.steers ? 'steers' : 'looks'}: ${JSON.stringify({ state, standing, now, mode: group?.mode })}`;
    const isPaused = queue.state.pause !== null;
    assert.deepEqual([state?.is === 'paused', state?.paused != null, sees.steers ? now?.on : isPaused, standing.every(({ why }) => (why === 'paused') === isPaused)], [isPaused, isPaused, isPaused, true], said);
    assert.equal(standing.reduce((sum, { count }) => sum + count, 0), waiting.length, said);
    if (state?.is === 'slow') assert.ok(standing.some(({ why, ends_by }) => why === state.why && ends_by === state.ends_by), said);
    assert.equal(state?.is === 'well', state?.why === null, said);
    assert.equal(group?.ceiling, group?.mode?.cores[group.mode.is], said);
    assert.equal(group?.mode?.by === 'seen', group?.mode?.until === null, said);
    assert.ok((group?.mode?.cores.full ?? 0) >= (group?.mode?.cores.shared ?? 0), said);
  }
});
