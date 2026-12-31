// A queue that falls silent, and one of its computers that goes on with a line of its own.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, facts, hand } from '../../../sim/things/queued.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
import { DEFAULTS, meanwhileOf, newLine, newQueue, openOf, rememberedOf, standing, step } from '../../../src/line/offers.ts';

const mac = { system: 'macos', arm: true } as const;
/** The queue, and the line of Heron that follows it. */
function two(group: Parameters<typeof hand>[0] | null = null, more: Parameters<typeof facts>[0] = {}) {
  const [queue, own] = [hand(group ?? DEFAULTS), hand(group ?? DEFAULTS, newLine(called('Heron'), newQueue))];
  queue.begins('Heron', 'Anvil');
  own.begins('Heron');
  const both = {
    queue, own,
    /** Heron says how it is to its own line and to the queue, and hears the answer. */
    talks(there = queue.state.jobs.flatMap(({ run, asks }) => run?.on === 'Heron' && run.heard && !run.gone && !run.end ? [queue.there(asks.mark)] : [])) {
      const [first] = own.state.jobs.filter(({ run }) => run && !run.gone).map(({ asks }) => own.there(asks.mark));
      own.says('Heron', { ...mac, ...more }, first ? [first] : there);
      queue.move({ what: 'meanwhile', computer: called('Heron'), jobs: meanwhileOf(own.state) });
      queue.says('Heron', { ...mac, ...more }, first ? [first] : there, { open: openOf(own.state), ...rememberedOf(own.state, () => []) });
      own.move({ what: 'told', changes: queue.state.changes, highest: queue.state.count, tells: queue.stands('Heron'), beside: queue.beside('Heron') });
    },
    hands(mark: string, some: Parameters<typeof own.hands>[1] = {}, reaches = true) {
      own.hands(mark, { ...some });
      if (reaches) queue.hands(mark, some);
    },
  };
  own.says('Heron', { ...mac, ...more });
  queue.says('Heron', { ...mac, ...more });
  queue.says('Anvil', { cores: 2 });
  return both;
}
const tells = (own: ReturnType<typeof hand>) => own.stands('Heron').map((tell) => tell.tell);

test('while the queue answers, its computer decides nothing and passes on what it hears', () => {
  const { queue, own, talks, hands } = two();
  hands('a', {}, false);
  assert.deepEqual([own.on('a'), tells(own)], [null, ['hand-in']], 'it has not reached the queue');
  queue.hands('a');
  assert.equal(queue.on('a'), 'Anvil');
  talks();
  assert.deepEqual([tells(own), own.job('a').number], [['given'], '1']);
  queue.starts('a');
  talks();
  assert.deepEqual(tells(own), ['begun']);
  queue.ends('a', { how: 'ran', exit: 4 });
  talks();
  assert.deepEqual([tells(own), own.job('a').over?.how], [['over'], 'ran']);
  talks(); talks();
  assert.equal(queue.stands('Heron').length, 0);
});

test('orders of the queue reach the computer through its own line', () => {
  const { queue, own, talks, hands } = two();
  hands('a', { system: 'macos' });
  talks();
  assert.deepEqual(tells(own), ['start', 'given']);
  queue.starts('a');
  queue.move({ what: 'cancel', mark: 'a' as never, by: null });
  talks([{ run: queue.runOf('a').run, mark: 'a' as never, begun: true, cores: 2, alone: false, gpu: false, most_seconds: 9, core_seconds: null, memory_mb: null }]);
  assert.deepEqual([tells(own).sort(), own.job('a').over], [['end', 'over'], { how: 'withdrawn' }]);
});

test('when the queue is silent its computer runs what was typed there, and that counts afterwards', () => {
  const { queue, own, talks, hands } = two();
  hands('a');
  queue.starts('a');
  hands('b'); hands('c', { system: 'linux' });
  talks();
  assert.deepEqual([queue.on('a'), queue.on('b'), queue.on('c')], ['Anvil', 'Heron', null]);
  queue.move({ what: 'cancel', mark: 'b' as never, by: null });
  talks();
  own.move({ what: 'silent' });
  own.hands('d', {}); own.hands('e', { system: 'linux' });
  assert.deepEqual([own.on('a'), own.on('c'), own.on('d'), own.on('e')], [null, null, 'Heron', null]);
  assert.deepEqual([own.job('d').number, own.job('c').number, own.job('c').over], ['Heron-1', '3', null], 'what cannot run here keeps its place');
  own.starts('d');
  own.pass(30);
  assert.deepEqual(own.stands('Heron').filter(({ tell }) => tell === 'begun').length, 1);

  // Meanwhile the queue is back with a state in which nothing of it is known.
  talks();
  assert.deepEqual([queue.job('d').number, queue.on('d'), queue.runOf('d').run], ['Heron-1', 'Heron', own.runOf('d').run]);
  talks();
  assert.deepEqual(meanwhileOf(own.state), [], 'and it is told once');
  assert.ok(tells(own).includes('hand-in'), 'the queue has never heard of e');
  const { run } = own.runOf('d');
  for (const line of [own, queue]) { line.move({ what: 'over', computer: called('Heron'), run, end: { how: 'ran', exit: 0 }, used: null }); line.move({ what: 'gone', computer: called('Heron'), run }); }
  assert.deepEqual([own.job('d').over?.how, queue.job('d').over?.how], ['ran', 'ran']);
});

test('a job that ended while the queue was silent has the same result there', () => {
  const { queue, own, talks, hands } = two();
  hands('a', { system: 'macos' });
  queue.says('Heron', { ...mac, asleep: true });
  assert.equal(queue.on('a'), null, 'the queue thinks that Heron is gone');
  own.move({ what: 'silent' });
  own.starts('a');
  own.ends('a', { how: 'ran', exit: 5 });
  talks();
  assert.deepEqual([queue.job('a').over, queue.job('a').before.map(({ gone }) => gone)], [own.job('a').over, [true]]);
  talks();
  assert.deepEqual(meanwhileOf(own.state), []);
});

test('the run on the computer of the command counts, and the one that the queue gave away is ended', () => {
  const { queue, own, talks, hands } = two();
  hands('a');
  own.move({ what: 'silent' });
  own.starts('a');
  assert.deepEqual([own.on('a'), queue.on('a')], ['Heron', 'Anvil']);
  queue.starts('a');
  const { run } = queue.runOf('a');
  talks();
  assert.equal(queue.on('a'), 'Heron');
  assert.deepEqual(queue.stands('Anvil').map((tell) => tell.tell === 'end' && [tell.run, tell.why]), [[run, 'not-counting']]);
  queue.move({ what: 'over', computer: called('Anvil'), run, end: { how: 'ran', exit: 9 }, used: null });
  assert.equal(queue.job('a').over, null);
});

test('the named one gives no second job the graphics card, and nothing starts beside a job that wants quiet on the other one', () => {
  const group = { group: { name: called('Desk'), cores: 8, alone: called('Heron') }, gpu: true, docker: true };
  for (const [first, second, why] of [[{ gpu: true }, { gpu: true }, 'gpu-busy'], [{ alone: true }, {}, 'needs-quiet'], [{ gpu: true }, {}, null], [{}, { gpu: true }, null]] as const) {
    const { queue, own, talks } = two(null, group);
    queue.says('Anvil', group);
    queue.hands('a', { typed_on: 'Anvil', system: 'linux', ...first, ...(!('gpu' in first) && { measured: { cores: 2, memory_mb: null, seconds: null } }) });
    talks();
    own.move({ what: 'silent' });
    own.hands('b', { ...second, ...(!('gpu' in second) && { measured: { cores: 1, memory_mb: null, seconds: null } }) });
    const [waits] = own.stands('Heron').filter(({ tell }) => tell === 'waits');
    assert.deepEqual([own.on('b'), waits?.tell === 'waits' ? waits.reasons.map((one) => one.why) : []], why === null ? ['Heron', []] : [null, [why]]);
    own.pass(4000); own.says('Heron', { ...mac, ...group });
    assert.equal(own.on('b'), 'Heron', 'by now that run is over, whoever sees it');
  }
});

test('a job that runs on another computer waits for nothing here while the queue is silent', () => {
  const group = { group: { name: called('Desk'), cores: 8, alone: called('Heron') }, gpu: true, docker: true };
  const { queue, own, talks, hands } = two(null, group);
  queue.says('Anvil', { ...group, cores: 10 });
  hands('a', { gpu: true, system: 'linux' });
  queue.starts('a');
  talks();
  own.move({ what: 'silent' });
  assert.deepEqual([queue.on('a'), own.on('a')], ['Anvil', null]);
  assert.deepEqual(own.stands('Heron').map((tell) => tell.tell === 'waits' && tell.reasons), [[]], 'its own run holds the card');
});

test('of those that share a processor only the named one goes on, beside what the others run', () => {
  const group = { group: { name: called('Desk'), cores: 8, alone: called('Heron') } };
  const { queue, own, talks } = two(null, { ...group, cores: 6 });
  queue.says('Anvil', { cores: 4, ...group });
  queue.hands('a', { typed_on: 'Anvil', system: 'linux', measured: { cores: 4, memory_mb: null, seconds: null } });
  assert.deepEqual(queue.stands('Anvil').map(({ tell }) => tell), ['given'], 'nothing begins there before the named one knows of it');
  talks();
  assert.equal(own.state.queue?.beside.length, 1);
  queue.says('Heron', { ...mac, ...group, cores: 6 }, [], { knows: own.state.queue?.beside.map(({ run }) => run) ?? [] });
  assert.deepEqual(queue.stands('Anvil').map(({ tell }) => tell), ['start', 'given']);
  own.move({ what: 'silent' });
  own.hands('b', { measured: { cores: 5, memory_mb: null, seconds: null } });
  assert.equal(own.on('b'), null, 'four of eight cores are taken');
  own.pass(1861); own.says('Heron', { ...mac, ...group, cores: 6 });
  assert.equal(own.on('b'), 'Heron', 'by now that run is over, whoever sees it');

  const other = hand(DEFAULTS, newLine(called('Anvil'), newQueue));
  other.begins('Anvil'); other.says('Anvil', { cores: 4, ...group });
  other.move({ what: 'silent' });
  other.hands('c', { typed_on: 'Anvil' });
  const [waits] = other.stands('Anvil');
  assert.ok(waits?.tell === 'waits' && waits.reasons[0]?.why === 'group-waits');

  // The other way round: the named one is silent, so it may be working by itself.
  queue.pass(61); queue.says('Anvil', { cores: 4, ...group });
  assert.deepEqual(queue.stands('Anvil').flatMap((tell) => tell.tell === 'waits' ? tell.reasons.filter(({ on }) => on === 'Anvil') : []), [{ on: 'Anvil', why: 'group-waits', head: 'Heron' }]);
  assert.equal(queue.on('a'), null);
  queue.move({ what: 'out', of: called('Heron'), out: { until: null, as: null, because: null }, by: null });
  assert.equal(queue.on('a'), 'Anvil', 'somebody took it out, so it works on nothing');
});

test('what a computer has given itself and not begun yet is the queue\'s again when that is back', () => {
  const { own, talks, hands } = two();
  own.move({ what: 'silent' });
  hands('a', { system: 'macos' }, false);
  assert.equal(own.on('a'), 'Heron');
  assert.deepEqual(meanwhileOf(own.state), [], 'nothing runs, so there is nothing to tell');
  const { run } = own.runOf('a');
  own.move({ what: 'told', tells: [], beside: [], changes: null, highest: null });
  assert.deepEqual([own.on('a'), tells(own)], [null, ['hand-in']]);
  // The word that it was taken had crossed the answer.
  own.move({ what: 'heard', computer: called('Heron'), run });
  assert.equal(meanwhileOf(own.state)[0]?.run.run, run);
  own.starts('a');
  talks([]);
  assert.equal(own.on('a'), 'Heron');
});

test('a run in the own folder that is lost before it began counts once, however often its computer tells of it', () => {
  const { queue, own, talks, hands } = two();
  hands('a', { runs: 'asked', no_job: true, may_go: 'home' });
  talks();
  const lost = () => {
    const { run } = queue.runOf('a');
    own.move({ what: 'heard', computer: called('Heron'), run });
    queue.move({ what: 'heard', computer: called('Heron'), run });
    for (const what of [{ what: 'over', end: { how: 'lost' }, used: null }, { what: 'gone' }] as const) queue.move({ ...what, computer: called('Heron'), run });
    return run;
  };
  const first = lost();
  for (let nth = 0; nth < 3; nth += 1) {
    queue.move({ what: 'meanwhile', computer: called('Heron'), jobs: meanwhileOf(own.state) });
    own.move({ what: 'told', tells: queue.stands('Heron'), beside: [], changes: null, highest: null });
    assert.deepEqual([queue.job('a').before.length, queue.job('a').notes.length, queue.runOf('a').run === first], [1, 1, false], `told ${nth + 1} times`);
  }
  const second = lost();
  assert.equal(own.runOf('a').run, second, 'its computer knows which run counts now');
  assert.deepEqual(queue.job('a').over, { how: 'did-not-run', because: 'lost-twice', reasons: [{ on: 'Heron', why: 'lost-twice' }, { on: 'Anvil', why: 'may-not-go' }], stays: null });
});

test('a late answer of the queue ends nothing that began in the own folder by itself, and begins nothing beside it', () => {
  const { queue, own, hands } = two();
  hands('a', { runs: 'asked', no_job: true, may_go: 'home' });
  const late = queue.stands('Heron');
  own.move({ what: 'silent' });
  own.move({ what: 'time' });
  const { run } = own.runOf('a');
  own.starts('a');
  own.move({ what: 'told', tells: late, beside: [], changes: null, highest: null });
  assert.deepEqual(own.stands('Heron').filter(({ tell }) => tell === 'start').map((tell) => 'run' in tell && tell.run).filter((one) => one !== run), []);
  own.move({ what: 'heard', computer: called('Heron'), run: queue.runOf('a').run });
  assert.equal(own.runOf('a').run, run);
  own.ends('a', { how: 'ran', exit: 0 });
  queue.move({ what: 'meanwhile', computer: called('Heron'), jobs: meanwhileOf(own.state) });
  assert.deepEqual([queue.job('a').over?.how, queue.runOf('a').run], ['ran', run]);
});

test('a result that comes after its run was taken for lost still counts', () => {
  const { queue, own, talks, hands } = two();
  hands('a', { runs: 'asked', no_job: true, may_go: 'home' });
  talks();
  const { run } = queue.runOf('a');
  for (const one of [own, queue]) one.move({ what: 'heard', computer: called('Heron'), run });
  queue.says('Heron', mac, []);
  assert.equal(queue.job('a').before[0]?.end?.how, 'lost');
  own.starts('a');
  own.ends('a', { how: 'ran', exit: 0 });
  queue.move({ what: 'meanwhile', computer: called('Heron'), jobs: meanwhileOf({ ...own.state, queue: own.state.queue && { ...own.state.queue, jobs: [] } }) });
  assert.deepEqual([queue.job('a').over?.how, queue.runOf('a').run], ['ran', run]);
});

test('a job that has to be alone stays alone, also beside a line that does not know it', () => {
  const { own } = two();
  const alone = { run: 'r9' as never, mark: 'x' as never, begun: true, cores: 1, alone: true, gpu: false, most_seconds: 900, core_seconds: null, memory_mb: null };
  own.move({ what: 'silent' });
  own.says('Heron', mac, [alone]);
  own.hands('a');
  const why = () => own.stands('Heron').flatMap((tell) => tell.tell === 'waits' ? tell.reasons.map((one) => one.why) : []);
  assert.deepEqual([own.on('a'), why()], [null, ['needs-quiet']]);
  own.says('Heron', { ...mac, gpu: true }, [{ ...alone, alone: false, gpu: true }]);
  assert.equal(own.on('a'), 'Heron');
  own.hands('b', { gpu: true, command: 'render' });
  assert.deepEqual([own.on('b'), why()], [null, ['gpu-busy']]);
});

test('a job that the queue has sent to another computer is not replaced by a newer one', () => {
  const { queue, own, talks, hands } = two();
  hands('a', { same: 's1' as never });
  queue.starts('a'); talks();
  assert.equal(queue.on('a'), 'Anvil');
  own.move({ what: 'silent' });
  own.hands('b', { same: 's1' as never });
  assert.deepEqual([own.job('a').over, own.job('b').notes.map(({ note }) => note)], [null, ['older-runs']]);
});

test('a queue that comes back finds its computers full, and takes back what nobody has begun', () => {
  const queue = hand();
  queue.begins('Anvil');
  queue.says('Anvil', { cores: 4 });
  queue.hands('a', { typed_on: 'Anvil' }); queue.hands('b', { typed_on: 'Anvil', command: 'other' });
  queue.starts('b');
  assert.deepEqual([queue.on('a'), queue.on('b')], ['Anvil', 'Anvil']);
  const old = queue.runOf('a').run;
  const own = [queue.there('b'), { run: 'r7' as never, mark: 'own' as never, begun: true, cores: 2, alone: false, gpu: false, most_seconds: 900, core_seconds: null, memory_mb: null }];
  queue.begins('Anvil');
  assert.deepEqual(queue.stands('Anvil').map(({ tell }) => tell), ['given', 'begun'], 'nothing begins before all have spoken');
  queue.says('Anvil', { cores: 4 }, own, { open: ['a', 'b'] });
  assert.deepEqual([queue.on('a'), queue.on('b'), queue.job('a').before.map(({ run, end }) => [run, end?.how])], [null, 'Anvil', [[old, 'not-taken']]]);
});

test('a job of an older copy of the state that its computer does not name any more is over at once', () => {
  const queue = hand();
  queue.begins('Anvil'); queue.says('Anvil');
  queue.hands('a', { typed_on: 'Anvil', runs: 'card' });
  queue.begins('Anvil');
  queue.says('Anvil', {}, [], { open: [] });
  assert.deepEqual([queue.job('a').over, queue.stands('Anvil')], [{ how: 'withdrawn' }, []]);
});

test('a list that was made before a job came does not take it back, however often it comes', () => {
  const queue = hand();
  queue.begins('Anvil'); queue.says('Anvil');
  queue.hands('a', { typed_on: 'Anvil' }); queue.hands('b', { typed_on: 'Anvil', command: 'other' });
  for (let nth = 0; nth < 3; nth += 1) queue.says('Anvil', {}, [], { open: ['a'], highest: 1, changes: 5 });
  assert.equal(queue.job('b').over, null, 'it has heard of no second job');
  for (let nth = 0; nth < 2; nth += 1) queue.says('Anvil', {}, [], { open: ['a'], highest: 2, changes: 6 });
  assert.deepEqual([queue.job('a').over, queue.job('b').over], [null, { how: 'withdrawn' }], 'it has heard of it, and does not name it');
});

test('the first list that a queue hears takes no job back that has come to this very queue', () => {
  const queue = hand();
  queue.begins('Anvil'); queue.says('Anvil');
  queue.hands('a', { typed_on: 'Anvil' });
  queue.begins('Anvil');
  queue.hands('b', { typed_on: 'Anvil', command: 'other' });
  // An older copy of the state was put back, so the computer has heard of more jobs than the queue knows.
  queue.says('Anvil', {}, [], { open: [], highest: 90, changes: 700 });
  assert.deepEqual([queue.job('a').over, queue.job('b').over], [{ how: 'withdrawn' }, null]);
  for (let nth = 0; nth < 2; nth += 1) queue.says('Anvil', {}, [], { open: [], highest: 90, changes: 700 });
  assert.deepEqual(queue.job('b').over, { how: 'withdrawn' }, 'and later ones do');
});

test('a computer that decides alone takes no job back that was typed while it made its first list', () => {
  for (const name of ['Heron', 'Heron-2']) {
    const own = hand(DEFAULTS, newLine(called(name), newQueue));
    own.begins(name); own.says(name); own.move({ what: 'silent' });
    own.hands('a', { typed_on: name });
    own.begins(name);
    own.hands('b', { typed_on: name, command: 'other' });
    own.says(name, {}, [], { open: [] });
    own.move({ what: 'silent' });
    assert.deepEqual([own.job('a').over, own.job('b').over], [{ how: 'withdrawn' }, null]);
    own.says(name, {}, [], { open: [] });
    own.says(name, {}, [], { open: [] });
    assert.deepEqual(own.job('b').over, { how: 'withdrawn' }, 'and later ones do');
  }
});

test('a queue that has forgotten a run in the folder of a person hears of it again, and nobody repeats it', () => {
  for (const isOver of [false, true]) {
    const { queue, own, talks } = two();
    const some = { runs: 'asked', no_job: true, may_go: 'home' } as const;
    own.hands('a', some); queue.hands('a', some);
    talks();
    const { run } = queue.runOf('a');
    for (const line of [own, queue]) line.move({ what: 'begun', computer: called('Heron'), run });
    talks();
    if (isOver) own.ends('a', { how: 'ran', exit: 3 });
    const other = hand();
    other.begins('Heron');
    const there = isOver ? [] : [own.there('a')];
    other.says('Heron', mac, there, { open: openOf(own.state) });
    assert.deepEqual(other.stands('Heron').filter(({ tell }) => tell === 'end'), [], 'nobody ends what somebody may still hand in');
    own.move({ what: 'told', tells: other.stands('Heron'), beside: [], changes: null, highest: null });
    other.move({ what: 'meanwhile', computer: called('Heron'), jobs: meanwhileOf(own.state) });
    if (isOver) assert.deepEqual([own.job('a').over?.how, tells(own)], ['ran', ['over']]);
    else assert.equal(other.runOf('a').run, run);
  }
});

test('nothing is told to begin that the disk does not know', () => {
  const queue = hand();
  queue.begins('Anvil'); queue.says('Anvil', { cores: 2 });
  queue.hands('a', { typed_on: 'Anvil' }); queue.starts('a');
  queue.hands('b', { typed_on: 'Anvil', command: 'other' });
  // Seen with other settings there is room for it, but nobody has given it a place.
  const wider = { ...queue.state, computers: queue.state.computers.map((one) => ({ ...one, facts: { ...one.facts, cores: 8 } })) };
  const seen = standing(wider, called('Anvil'), { now: 1_000_000_000, awake: queue.awake, key: '' }, DEFAULTS);
  assert.deepEqual(seen.map(({ tell }) => tell), ['begun', 'waits']);
});

test('a place that nobody has taken is not lost for ever when its computer was silent', () => {
  const queue = hand();
  queue.begins('Heron', 'Anvil'); queue.says('Heron', { cores: 0 }); queue.says('Anvil', { cores: 2 });
  queue.hands('a');
  assert.equal(queue.on('a'), 'Anvil');
  queue.move({ what: 'cancel', mark: 'a' as never, by: null });
  for (let nth = 0; nth < 12; nth += 1) { queue.pass(10); queue.says('Heron', { cores: 0 }); }
  assert.equal(queue.job('a').run?.end?.how, 'silent');
  for (let nth = 0; nth < 13; nth += 1) { queue.says('Anvil', { cores: 2 }); queue.pass(10); }
  queue.hands('b', { command: 'other' });
  assert.equal(queue.on('b'), 'Anvil');
});

test('what was withdrawn while the queue could not hear it does not begin', () => {
  const { queue, own, talks, hands } = two();
  hands('a', { system: 'macos' });
  talks([]);
  assert.deepEqual(tells(own), ['start', 'given']);
  own.move({ what: 'cancel', mark: 'a' as never, by: null });
  own.move({ what: 'told', tells: queue.stands('Heron'), beside: [], changes: null, highest: null });
  assert.deepEqual(tells(own), ['over']);
  talks([]); talks([]); talks([]);
  assert.deepEqual([queue.job('a').over?.how, queue.stands('Heron').map(({ tell }) => tell)], ['withdrawn', ['end']], 'the queue has heard of it');
});

test('a place that nobody has taken yet goes to what its computer has begun by itself', () => {
  const { queue, own } = two(null, { cores: 2 });
  own.move({ what: 'silent' });
  own.hands('b', { system: 'macos', command: 'other' }); own.starts('b');
  queue.hands('a', { system: 'macos', typed_on: 'Anvil' });
  assert.equal(queue.on('a'), 'Heron');
  queue.move({ what: 'meanwhile', computer: called('Heron'), jobs: meanwhileOf(own.state) });
  assert.deepEqual([queue.on('a'), queue.on('b'), queue.job('a').before[0]?.end?.how], [null, 'Heron', 'not-taken']);
});

test('nothing is given before all have spoken, also not to the first who does', () => {
  const queue = hand();
  queue.begins('Heron', 'Anvil');
  queue.says('Anvil');
  queue.hands('a', { typed_on: 'Anvil' });
  assert.deepEqual([queue.on('a'), queue.job('a').waited.at(-1)?.why], [null, 'listens']);
  queue.pass(61); queue.says('Anvil');
  assert.equal(queue.on('a'), 'Anvil', 'who says nothing for a minute is not waited for');
});

test('a computer that has said nothing to its own line hears at once what the queue orders', () => {
  const [name, run] = [called('Heron'), 'r1' as Mark];
  const own = newLine(name, newQueue);
  const now = { now: 0, awake: 0, key: '' } as const;
  const order = { tell: 'end', to: name, run, why: 'withdrawn' } as const;
  assert.deepEqual(step(own, { what: 'told', tells: [order], beside: [], changes: null, highest: null }, now, DEFAULTS).tells, [order]);
});

test('a run that an older copy of the state still has is asked for once more, and nobody repeats it', () => {
  for (const answers of [true, false]) {
    const queue = hand();
    queue.begins('Anvil', 'Heron'); queue.says('Anvil'); queue.says('Heron', { ...mac, cores: 0 });
    queue.hands('a', { typed_on: 'Heron' }); queue.starts('a');
    const { run } = queue.runOf('a');
    // Heron sleeps, so nobody says whether the job is over.
    queue.begins();
    queue.pass(20); queue.says('Anvil');
    assert.deepEqual([queue.runOf('a').run, queue.stands('Anvil').map(({ tell }) => tell)], [run, []], 'while the queue listens nothing is told');
    queue.pass(50); queue.says('Anvil');
    assert.deepEqual(queue.stands('Anvil').flatMap((tell) => tell.tell === 'start' ? [tell.run] : []), [run]);
    if (answers) {
      queue.pass(25); queue.says('Anvil');
      queue.ends('a', { how: 'ran', exit: 3 });
      const { over } = queue.job('a');
      assert.deepEqual([over && 'run' in over && over.run, queue.job('a').before], [run, []]);
    } else {
      for (let nth = 0; nth < 7; nth += 1) { queue.pass(10); queue.says('Anvil'); }
      assert.deepEqual([queue.runOf('a').run === run, queue.job('a').before.map(({ end }) => end?.how)], [false, ['not-taken']], 'one that does not answer is not waited for');
    }
  }
});

test('a job that began in a silent time leaves the line a day after the queue has told its end', () => {
  const { queue, own, talks, hands } = two();
  hands('a', { system: 'macos' }, false);
  own.says('Heron', { ...mac });
  own.move({ what: 'silent' });
  const { run } = own.runOf('a');
  own.move({ what: 'begun', computer: called('Heron'), run });
  talks(); talks();
  queue.move({ what: 'over', computer: called('Heron'), run, end: { how: 'ran', exit: 0 }, used: null });
  queue.move({ what: 'gone', computer: called('Heron'), run });
  const answers = () => own.move({ what: 'told', tells: queue.stands('Heron'), beside: [], changes: null, highest: null });
  answers();
  assert.equal(own.job('a').over?.how, 'ran');
  for (let hour = 0; hour < 50; hour += 1) { own.pass(3_600); queue.pass(3_600); own.move({ what: 'time' }); }
  assert.deepEqual(own.state.jobs.map(({ asks, run: one }) => [asks.mark, one?.end, one?.gone]), []);
});
/** Hours in which nothing happens but that both look at the time. */
function hours(count: number, ...lines: readonly ReturnType<typeof hand>[]) { for (let hour = 0; hour < count; hour += 1) for (const line of lines) { line.pass(3_600); line.move({ what: 'time' }); } }
const marks = (line: ReturnType<typeof hand>) => line.state.jobs.map(({ asks }) => asks.mark);

test('the end of a job stays in the line until the queue has heard it, but not for ever, and one that the queue never had goes after a day', () => {
  const { queue, own, hands } = two();
  hands('a', { system: 'macos' });
  queue.says('Heron', { ...mac, asleep: true });
  own.move({ what: 'silent' });
  own.hands('b', { system: 'macos', command: 'other' });
  for (const mark of ['a', 'b']) { own.starts(mark); own.ends(mark, { how: 'ran', exit: 5 }); }
  hours(23, own);
  assert.deepEqual(marks(own), ['a', 'b']);
  hours(2, own);
  assert.deepEqual([marks(own), queue.on('a')], [['a'], null]);
  hours(88 * 24, own);
  assert.deepEqual(marks(own), ['a']);
  const kept = own.state;
  hours(48, own);
  assert.deepEqual(marks(own), [], 'a queue that never comes back keeps nothing here for longer than the short line');
  const again = hand(DEFAULTS, kept);
  queue.pass(89 * 24 * 3_600);
  queue.move({ what: 'meanwhile', computer: called('Heron'), jobs: meanwhileOf(again.state) });
  const { over, let_go } = queue.job('a');
  assert.deepEqual([over?.how, over && 'exit' in over && over.exit, let_go, marks(queue)], ['ran', 5, true, ['a']], 'it counts, and is given to nobody else');
  again.move({ what: 'told', tells: queue.stands('Heron'), beside: [], changes: null, highest: null });
  again.move({ what: 'time' });
  assert.deepEqual(marks(again), [], 'the queue has heard it');
});
test('a job that a queue may have though its answer never came is told of however late', () => {
  const { queue, own } = two();
  own.hands('a', { system: 'macos' });
  queue.hands('a', { system: 'macos' });
  queue.says('Heron', { ...mac, asleep: true });
  own.move({ what: 'silent' });
  own.starts('a'); own.ends('a');
  hours(60, own);
  assert.deepEqual(meanwhileOf(own.state).map(({ asks }) => asks.mark), ['a']);
});
test('what was withdrawn more than a day before the queue is back does not begin, and leaves the line once the queue has heard so', () => {
  const { queue, own, talks, hands } = two();
  hands('a', { system: 'macos' });
  own.move({ what: 'silent' });
  own.move({ what: 'cancel', mark: 'a' as Mark, by: null });
  hours(30, own, queue);
  for (let nth = 0; nth < 13; nth += 1) { queue.says('Heron', { ...mac }); queue.pass(10); }
  assert.equal(queue.on('a'), 'Heron');
  own.move({ what: 'told', tells: queue.stands('Heron'), beside: [], changes: null, highest: null });
  assert.deepEqual([tells(own).includes('start'), marks(own)], [false, ['a']]);
  for (let nth = 0; nth < 4; nth += 1) { talks([]); own.move({ what: 'time' }); }
  assert.deepEqual([queue.job('a').over?.how, marks(own)], ['withdrawn', []]);
});
test('a result that is heard days after it came says how long the command took, and when it ended', () => {
  const { queue, own, hands } = two();
  hands('a', { system: 'macos' });
  queue.says('Heron', { ...mac, asleep: true });
  own.move({ what: 'silent' });
  own.starts('a'); own.pass(300); own.ends('a');
  const { ended_at } = own.runOf('a');
  hours(72, own, queue);
  queue.move({ what: 'meanwhile', computer: called('Heron'), jobs: meanwhileOf(own.state) });
  assert.deepEqual([queue.state.known.map(({ seconds }) => seconds), queue.runOf('a').ended_at], [[[300]], ended_at]);
});
test('nobody learns how long a command takes from an end that its computer tells after a silence', () => {
  for (const silence of [0, 3 * 24]) {
    const queue = hand();
    queue.begins('Heron');
    queue.says('Heron');
    queue.hands('a'); queue.starts('a');
    const { run } = queue.runOf('a');
    queue.pass(300);
    queue.says('Heron', {}, [queue.there('a')]);
    hours(silence, queue);
    queue.move({ what: 'over', computer: called('Heron'), run, end: { how: 'ran', exit: 0 }, used: null });
    assert.deepEqual([queue.job('a').over?.how, queue.state.known.map(({ seconds }) => seconds)], ['ran', silence === 0 ? [[300]] : []]);
  }
});

test('from a run that the queue gave to a job without names its computer learns once, and not when it got fewer cores than it takes', () => {
  const measured = { cores: 4, memory_mb: null, seconds: null };
  const used = { core_seconds: 300, memory_mb: 100, still_seconds: null };
  const learns = (own: ReturnType<typeof two>['own'], run: Mark, some = {}) => own.move({ what: 'measured', mark: 'a' as never, run, exit: 0, cores: 4, told: 4, seconds: 100, used, ...some });
  const knows = (own: ReturnType<typeof two>['own']) => own.state.known.map(({ seconds, cores, given }) => [seconds, cores, given]);
  const begun = (some: Parameters<ReturnType<typeof two>['hands']>[1], more: Parameters<typeof two>[1] = {}) => {
    const both = two(null, more);
    both.hands('a', { may_go: 'home', measured, ...some });
    both.queue.starts('a');
    both.talks();
    return { ...both, run: both.queue.runOf('a').run };
  };
  const plain = begun({});
  learns(plain.own, plain.run);
  assert.deepEqual(knows(plain.own), [[[100], [3], [4]]]);
  const few = begun({}, { processors: 8, outside_cores: 4 });
  assert.equal(few.queue.runOf('a').cores, 3);
  learns(few.own, few.run, { cores: 3 });
  assert.deepEqual([knows(few.own), few.own.state.known[0]?.by_cores], [[[[], [], []]], [{ cores: 3, memory_mb: 100, on: 'Heron' }]], 'only what it held');
  const lost = begun({});
  learns(lost.own, lost.run, { told: 0 });
  assert.deepEqual(knows(lost.own), [], 'nobody knows what a run was given that was found again');
  // In the own folder this line has the run itself, and hears of its end once more when the queue is silent by then.
  const folder = two();
  folder.hands('a', { may_go: 'home', measured, runs: 'asked', no_job: true });
  folder.talks();
  const { run } = folder.queue.runOf('a');
  folder.own.move({ what: 'begun', computer: called('Heron'), run });
  folder.queue.starts('a');
  folder.talks();
  learns(folder.own, run);
  folder.own.says('Heron', mac, [folder.own.there('a')]);
  folder.own.move({ what: 'silent' });
  folder.own.ends('a', { how: 'ran', exit: 0 }, used);
  assert.deepEqual([knows(folder.own), folder.own.job('a').over?.how], [[[[100], [3], [4]]], 'ran']);
  const alone = two();
  alone.own.move({ what: 'silent' });
  alone.hands('a', { may_go: 'home' }, false);
  alone.own.starts('a');
  alone.own.pass(100); alone.own.says('Heron', mac, [alone.own.there('a')]);
  learns(alone.own, alone.own.runOf('a').run);
  assert.deepEqual(knows(alone.own), []);
  alone.own.ends('a', { how: 'ran', exit: 0 }, used);
  assert.deepEqual(knows(alone.own), [[[100], [3], [2]]]);
});
