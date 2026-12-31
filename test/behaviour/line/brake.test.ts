// The brake on trial: when it would hold a computer back, when it would let go, and that it changes nothing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, facts, hand, setting } from '../../../sim/things/queued.ts';
import { readFacts, type Facts, type Settings } from '../../../src/line/offers.ts';

type Its = Readonly<Record<string, Partial<Facts>>>;
/** Computers that speak every ten seconds. `goes` gives back what the brake would have done meanwhile. */
function place(first: Its, settings?: Settings) {
  const queue = hand(settings);
  let its = first;
  queue.begins(...Object.keys(first));
  const say = () => Object.entries(its).flatMap(([name, one]) => queue.says(name, one, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark)] : [])).tells)
    .flatMap((tell) => tell.tell === 'brake' ? [tell.change] : []);
  say();
  return Object.assign(queue, {
    goes(seconds: number, next: Its = its) {
      its = next;
      const all = [];
      for (let at = 0; at < seconds; at += 10) { queue.pass(10); all.push(...say()); }
      return all;
    },
    cores: () => queue.state.brakes.map(({ since, cores }) => since === null ? 'not yet' : cores),
  });
}
const anvil = (load: number | null, more: Partial<Facts> = {}): Its => ({ Anvil: { cores: 6, processors: 10, load, ...more } });
const MINE = { typed_on: 'Anvil', may_go: ['Anvil'], measured: { cores: 2, memory_mb: null, seconds: 600 } };

test('it would hold after 30 seconds with two programs for each processor, and says so once', () => {
  const queue = place(anvil(20));
  assert.deepEqual([queue.goes(20), queue.cores()], [[], ['not yet']]);
  assert.deepEqual(queue.goes(10).map(({ what, group, load }) => [what, group, load]), [['brake', 'Anvil', 20]]);
  assert.deepEqual([queue.goes(600), queue.cores()], [[], [null]]);
});
test('a load just below the line, a short one and one that stands for long without a new word hold nothing', () => {
  assert.deepEqual(place(anvil(19.9)).goes(600), []);
  const queue = place(anvil(80));
  assert.deepEqual([queue.goes(20), queue.goes(10, anvil(19)), queue.goes(20, anvil(80)), queue.cores()], [[], [], [], ['not yet']]);
  const once = place(anvil(80));
  for (let at = 0; at < 10; at += 1) { once.pass(5); assert.deepEqual(once.move({ what: 'time' }).tells.filter(({ tell }) => tell !== 'memory'), []); }
  assert.deepEqual(once.cores(), ['not yet']);
});
test('it would let go after three calm minutes, then one core more comes back each minute, up to the usual number', () => {
  const queue = place(anvil(40));
  queue.goes(30);
  assert.deepEqual(queue.goes(600, anvil(15)), [], 'between the two lines nothing changes');
  assert.deepEqual([queue.goes(180, anvil(14.9)), queue.cores()], [[], [null]]);
  assert.deepEqual([queue.goes(10).map(({ what }) => what), queue.cores()], [['let-go'], [1]]);
  const seen = [2, 3, 4, 5].map(() => { assert.deepEqual(queue.goes(60), []); return queue.cores()[0]; });
  assert.deepEqual([seen, queue.goes(60), queue.cores()], [[2, 3, 4, 5], [], []], 'with the sixth it is over');
});
test('while the cores come back, a load between the lines stops that, and a high one holds again', () => {
  const queue = place(anvil(40));
  queue.goes(30); queue.goes(190, anvil(5)); queue.goes(60);
  assert.deepEqual(queue.cores(), [2]);
  queue.goes(300, anvil(17));
  assert.deepEqual(queue.cores(), [2]);
  assert.deepEqual([queue.goes(40, anvil(30)).map(({ what }) => what), queue.cores()], [['brake'], [null]]);
});
test('a lower line above the upper one counts as the same, so it does not swing', () => {
  const queue = place(anvil(25), setting({}, { easeLoad: 9, easeMinutes: 0 }));
  assert.deepEqual(queue.goes(600).map(({ what }) => what), ['brake']);
});

test('in a group only the one that stands for it counts, and when that one is silent or does not say its load nothing is judged', () => {
  const desk = { group: { name: called('Desk'), cores: 8, alone: called('Heron') }, processors: 10 };
  const both = (heron: number | null, mill: number | null): Its => ({ Heron: { system: 'macos', load: heron, ...desk }, Mill: { load: mill, ...desk } });
  assert.deepEqual(place(both(5, 99)).goes(600), []);
  assert.deepEqual(place(both(null, 99)).goes(600), []);
  const queue = place(both(30, 1));
  assert.deepEqual(queue.goes(30).map(({ what, group }) => [what, group]), [['brake', 'Desk']]);
  const { Mill = {} } = both(30, 1);
  assert.deepEqual([queue.goes(120, { Mill }).map(({ what, load }) => [what, load]), queue.cores()], [[['let-go', null]], []]);
  assert.deepEqual(place({ Mill }).goes(600), [], 'the one that stands for it has never been here');
});
test('an earlier version says no load, and that is unknown', () => {
  const { load: _, ...old } = facts();
  assert.equal(readFacts(old)?.load, null);
  assert.equal(readFacts({ ...old, load: 3.4 })?.load, 3.4);
});

test('what is noted has the numbers of that moment, and no name but that of the group', () => {
  const used = { used_cores: 9.5, outside_cores: 7, load: 40 };
  const queue = place(anvil(3, { used_cores: 9.5, outside_cores: 7 }));
  queue.hands('a', MINE); queue.starts('a');
  queue.hands('b', { ...MINE, alone: true }); queue.hands('m', { ...MINE, system: 'macos' }); queue.hands('far', { ...MINE, typed_on: 'Heron', may_go: ['Heron'] });
  const [note, ...more] = queue.goes(40, anvil(40, used));
  assert.deepEqual([note && { ...note, at: 0 }, more], [{ what: 'brake', group: 'Anvil', at: 0, load: 40, processors: 10, given: 2, jobs: 2.5, others: 7, waiting: 1 }, []]);
});

test('it is on trial: jobs start where, when and with as many cores as without it', () => {
  const day = (load: number | null) => {
    const queue = place({ ...anvil(load), Heron: { cores: 4, load } });
    const seen: unknown[] = [];
    for (let nth = 0; nth < 6; nth += 1) {
      queue.goes(60);
      queue.hands(`j${nth}`, { command: `run ${nth}`, may_go: ['Anvil', 'Heron'], measured: MINE.measured });
      if (queue.on(`j${nth}`)) queue.starts(`j${nth}`);
      if (nth === 4) queue.ends('j0');
      seen.push(queue.state.jobs.map(({ asks, run }) => [asks.mark, run?.on, run?.cores, run?.given]));
    }
    return [seen, queue.cores().length] as const;
  };
  const [[braked, held], [free, none]] = [day(90), day(null)];
  assert.deepEqual([held, none], [2, 0]);
  assert.deepEqual(braked, free);
});
