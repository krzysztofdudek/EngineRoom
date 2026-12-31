// The brake for memory: when it holds a computer back, when it lets go, that it changes nothing on trial, and what it does where it acts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import type { Facts, Lacking, Settings } from '../../../src/line/offers.ts';

type Its = Readonly<Record<string, Partial<Facts>>>;
const GB = 1_024;
/** Computers that speak every twenty seconds. `goes` gives back what was noted meanwhile, without the least of each hour, and `hours` those. */
function place(first: Its, settings?: Settings) {
  const queue = hand(settings);
  let its = first;
  const hours: Lacking[] = [];
  queue.begins(...Object.keys(first));
  const say = () => Object.entries(its).flatMap(([name, one]) => queue.says(name, one, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark, { memory_mb: 3 * GB })] : [])).tells)
    .flatMap((tell) => tell.tell === 'memory' ? [tell.change] : []).filter((one) => one.does !== 'lowest-of-hour' || !hours.push(one));
  say();
  return Object.assign(queue, {
    hours,
    goes(seconds: number, next: Its = its) {
      its = next;
      const all = [];
      for (let at = 0; at < seconds; at += 20) { queue.pass(20); all.push(...say()); }
      return all;
    },
    does(seconds: number, next?: Its) { return this.goes(seconds, next).map(({ does }) => does); },
    holds: () => queue.state.shortages.some(({ held }) => held),
  });
}
const anvil = (free: number | null, more: Partial<Facts> = {}): Its => ({ Anvil: { cores: 6, memory_mb: 64 * GB, memory_free_mb: free === null ? null : free * GB, ...more } });

test('it would hold at one look below 5 GB, and not at 5', () => {
  const queue = place(anvil(12));
  assert.deepEqual([queue.does(20, anvil(5)), queue.does(20, anvil(4.9)), queue.does(120)], [[], ['hold'], []], 'said once');
});
test('below 8 GB it would hold after five minutes without a break', () => {
  const queue = place(anvil(12));
  assert.deepEqual([queue.does(300, anvil(7.9)), queue.does(20)], [[], ['hold']]);
  const broken = place(anvil(12));
  assert.deepEqual([broken.does(300, anvil(7.9)), broken.does(20, anvil(8)), broken.does(300, anvil(7.9)), broken.does(20)], [[], [], [], ['hold']]);
  const once = place(anvil(7));
  for (let at = 0; at < 10; at += 1) { once.pass(5); once.move({ what: 'time' }); }
  assert.deepEqual([once.holds(), place(anvil(8)).does(1_200)], [false, []]);
});
test('it would let go at the second look with 10 GB that comes a minute after the first, with none below in between', () => {
  const queue = place(anvil(4));
  assert.equal(queue.holds(), true);
  assert.deepEqual([queue.does(600, anvil(9.9)), queue.does(60, anvil(10)), queue.does(20, anvil(9)), queue.does(60, anvil(10))], [[], [], [], []]);
  const [note, ...more] = queue.goes(20);
  assert.deepEqual([note?.does, more, queue.holds()], ['let-go', [], false]);
  assert.deepEqual(note?.does === 'let-go' && [note.free_mb, note.lowest_mb, note.seconds], [10 * GB, 4 * GB, 760]);
  assert.deepEqual(queue.does(20, anvil(4)), ['hold'], 'and it holds anew at once');
});
test('after 30 minutes it would let go whatever is free, and hold anew only when 10 GB were free for a minute', () => {
  const queue = place(anvil(4));
  assert.deepEqual([queue.does(1_780), queue.does(20), queue.does(7_200, anvil(3))], [[], ['let-go'], []]);
  assert.deepEqual([queue.does(20, anvil(9.9)), queue.does(20, anvil(3)), queue.does(20, anvil(10)), queue.does(20, anvil(3))], [[], [], [], []]);
  assert.deepEqual([queue.does(80, anvil(10)), queue.does(20, anvil(3))], [[], ['hold']]);
  const silent = place(anvil(4));
  assert.deepEqual([silent.does(1_800), silent.does(600, anvil(null)), silent.does(600, anvil(4))], [['let-go'], [], []], 'a silence is no memory that was free');
});
test('in a group only the one that stands for it counts, and what is unknown or silent is not judged', () => {
  const desk = { group: { name: called('Desk'), cores: 8, alone: called('Heron') } };
  const both = (heron: number | null, mill: number): Its => ({ Heron: { system: 'macos', memory_mb: 64 * GB, memory_free_mb: heron === null ? null : heron * GB, ...desk }, Mill: { memory_free_mb: mill * GB, ...desk } });
  assert.deepEqual([place(both(12, 1)).does(600), place(both(null, 1)).does(600)], [[], []]);
  const queue = place(both(12, 12));
  assert.deepEqual(queue.goes(20, both(4, 12)).map(({ does, group }) => [does, group]), [['hold', 'Desk']]);
  const { Mill = {} } = both(4, 12);
  assert.deepEqual(queue.goes(120, { Mill }).map((one) => one.does === 'let-go' && [one.free_mb, one.others_mb, one.lowest_mb]), [[null, null, 4 * GB]]);
});
test('the numbers come from the tuning, and an upper line below the lower one counts as the same', () => {
  const queue = place(anvil(12), setting({}, { brakeMemoryOnceGb: 2, brakeMemoryGb: 6, brakeMemoryMinutes: 1, brakeMemoryMostMinutes: 10, easeMemoryGb: 1, easeMemorySeconds: 20 }));
  assert.deepEqual([queue.does(60, anvil(5)), queue.does(20), queue.does(580), queue.does(20)], [[], ['hold'], [], ['let-go']]);
  assert.deepEqual([queue.does(40, anvil(6)), queue.does(80, anvil(5)), queue.does(20, anvil(6)), queue.does(20)], [[], ['hold'], [], ['let-go']]);
  assert.deepEqual(place(anvil(0.5), setting({}, { brakeMemoryOnceGb: 0, brakeMemoryGb: 0 })).does(3_600), [], 'with 0 it never holds');
});

test('what is noted has the numbers of that moment, and no name but that of the group', () => {
  const queue = place(anvil(20));
  const mine = { typed_on: 'Anvil', may_go: ['Anvil'], measured: { cores: 2, memory_mb: 100, seconds: 600 } };
  queue.hands('a', mine); queue.starts('a');
  queue.hands('b', { ...mine, alone: true }); queue.hands('m', { ...mine, system: 'macos' }); queue.hands('far', { ...mine, typed_on: 'Heron', may_go: ['Heron'] });
  assert.deepEqual(queue.goes(20, anvil(4)).map((one) => ({ ...one, at: 0 })), [{ does: 'hold', group: 'Anvil', at: 0, free_mb: 4 * GB, jobs_mb: 3 * GB, others_mb: 57 * GB, waiting: 1, acts: false }]);
});
test('the least of each hour is noted once, also when it holds nothing, and an hour without a word has none', () => {
  const HOUR = 3_600_000;
  const queue = place(anvil(20));
  // The clock of the test stands somewhere in an hour, so the first note is for what is left of that one.
  queue.goes(3_600);
  const first = queue.hours.length;
  const since = queue.hours.at(-1)?.at ?? 0;
  queue.goes(1_200, anvil(11)); queue.goes(3_000, anvil(20));
  const [note, ...more] = queue.hours.slice(first);
  assert.deepEqual([first, note?.does === 'lowest-of-hour' && note.lowest_mb, more], [1, 11 * GB, []]);
  assert.equal(Math.floor((note?.at ?? 0) / HOUR), Math.floor(since / HOUR) + 1, 'it carries the moment of that look');
  assert.deepEqual(queue.does(4_200), [], 'nothing was held');
  const before = queue.hours.length;
  queue.goes(4 * 3_600, {});
  for (let at = 0; at < 3; at += 1) { queue.pass(3_600); queue.move({ what: 'time' }); }
  assert.ok(queue.hours.length <= before + 1, 'silent hours have no note');
});

test('on trial jobs start where, when and with as many cores as without it', () => {
  const day = (everywhere: Partial<Settings['everywhere']>) => {
    const queue = place({ ...anvil(4), Heron: { cores: 4, memory_free_mb: 6 * GB } }, setting({}, everywhere));
    const seen: unknown[] = [];
    let held = 0;
    for (let nth = 0; nth < 8; nth += 1) {
      held += queue.does(120).filter((does) => does === 'hold').length + Number(queue.holds());
      queue.hands(`j${nth}`, { command: `run ${nth}`, may_go: ['Anvil', 'Heron'], measured: { cores: 2, memory_mb: 900, seconds: 600 } });
      if (queue.on(`j${nth}`)) queue.starts(`j${nth}`);
      if (nth === 4) queue.ends('j0');
      seen.push(queue.state.jobs.map(({ asks, run }) => [asks.mark, run?.on, run?.cores, run?.given]));
    }
    return [seen, held > 0] as const;
  };
  const [[braked, held], [free, none]] = [day({}), day({ brakeMemoryOnceGb: 0, brakeMemoryGb: 0 })];
  assert.deepEqual([held, none], [true, false]);
  assert.deepEqual(braked, free);
});

const ACTS = setting({}, { memoryBrake: 'acts' });
const mine = { typed_on: 'Anvil', may_go: ['Anvil'], measured: { cores: 1, memory_mb: 100, seconds: 600 } };
test('where it acts no job starts while it holds, and each one starts once it lets go', () => {
  const queue = place(anvil(20), ACTS);
  queue.hands('runs', { ...mine, command: 'runs' }); queue.starts('runs');
  queue.goes(20, anvil(4));
  const all = { usual: { project: 'brook/harbour' }, here: { runs: 'asked', no_job: true }, small: { measured: { cores: 1, memory_mb: 1, seconds: 2 } }, landing: { landing: true } } as const;
  for (const [mark, some] of Object.entries(all)) queue.hands(mark, { ...mine, command: mark, ...some });
  queue.goes(1_200);
  assert.deepEqual(Object.keys(all).filter((mark) => queue.on(mark) !== null), [], 'nobody goes before it');
  const said = queue.stands('Anvil').find((tell) => tell.tell === 'waits' && tell.mark === 'usual');
  const reasons = said?.tell === 'waits' ? said.reasons : [];
  assert.deepEqual(reasons.map(({ on, why }) => [on, why]), [['Anvil', 'short-memory']]);
  assert.ok(reasons[0]?.why === 'short-memory' && reasons[0].brake?.minutes === 30 && reasons[0].free_mb === 4 * GB);
  assert.equal(queue.on('runs'), 'Anvil', 'what runs goes on');
  queue.goes(80, anvil(12));
  assert.deepEqual(Object.keys(all).filter((mark) => queue.on(mark) !== 'Anvil'), []);
});
test('one that waits for very long waits for it too, and it ends after 30 minutes with as little free', () => {
  const queue = place(anvil(4), ACTS);
  queue.hands('a', mine);
  queue.goes(1_760);
  assert.equal(queue.on('a'), null);
  queue.goes(60);
  assert.equal(queue.on('a'), 'Anvil');
});
test('--now says no and why', () => {
  const queue = place(anvil(4), ACTS);
  queue.hands('a', { ...mine, now: true });
  const { over } = queue.job('a');
  assert.ok(over?.how === 'not-now' && over.reasons?.[0]?.why === 'short-memory' && over.reasons[0].brake?.minutes === 30, JSON.stringify(over));
});
test('it holds all computers of the group, and those of no other one', () => {
  const desk = { group: { name: called('Desk'), cores: 8, alone: called('Heron') } };
  const settings = setting({ some: new Map([[called('Heron'), { memoryBrake: 'acts' }]]) });
  const queue = place({ Heron: { system: 'macos', memory_mb: 64 * GB, memory_free_mb: 4 * GB, ...desk }, Mill: { memory_mb: 16 * GB, memory_free_mb: 12 * GB, ...desk } }, settings);
  queue.hands('a', { ...mine, may_go: ['Mill'], typed_on: 'Mill' });
  assert.equal(queue.on('a'), null);
  const both = place({ ...anvil(4), Gable: { cores: 4, memory_mb: 64 * GB, memory_free_mb: 20 * GB } }, ACTS);
  both.hands('b', { ...mine, may_go: ['Anvil'] }); both.hands('c', { ...mine, may_go: ['Anvil', 'Gable'], command: 'c' });
  assert.deepEqual([both.on('b'), both.on('c')], [null, 'Gable']);
});
test('its lines are a share of the memory, and a number that is written counts as it stands', () => {
  const small = (free: number) => anvil(free, { memory_mb: 8 * GB });
  assert.deepEqual([place(small(3)).does(20, small(0.63)), place(small(3)).does(20, small(0.62))], [[], ['hold']]);
  const back = place(small(0.5));
  assert.deepEqual([back.does(600, small(1.24)), back.does(80, small(1.25))], [[], ['let-go']]);
  assert.deepEqual(place(small(3), setting({}, { brakeMemoryOnceGb: 5 })).holds(), true);
});
test('one look with enough free every five minutes does not let it hold all day', () => {
  const queue = place(anvil(4), ACTS);
  let held = 0;
  for (let at = 0; at < 4 * 3_600; at += 20) { queue.goes(20, anvil(at % 300 === 280 ? 11 : 4)); held += queue.holds() ? 20 : 0; }
  assert.ok(held <= 1_800, `${held}`);
});
