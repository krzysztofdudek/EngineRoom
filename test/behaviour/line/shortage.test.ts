// The brake for memory: when it holds a computer back, when it lets go, what waits meanwhile, and what is noted of the free memory.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand } from '../../../sim/things/queued.ts';
import type { Facts, Lacking, Settings } from '../../../src/line/offers.ts';

type Its = Readonly<Record<string, Partial<Facts>>>;
const GB = 1_024;
/** Computers that speak every twenty seconds. `goes` gives back what was noted meanwhile, without the least of each hour, which are `hours`, and what was free in each minute, which is `minutes`. */
function place(first: Its, settings?: Settings) {
  const queue = hand(settings);
  let its = first;
  const [hours, minutes]: [Lacking[], (Lacking & { readonly does: 'free' })[]] = [[], []];
  queue.begins(...Object.keys(first));
  const say = () => Object.entries(its).flatMap(([name, one]) => queue.says(name, one, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark, { memory_mb: 3 * GB })] : [])).tells)
    .flatMap((tell) => tell.tell === 'memory' ? [tell.change] : []).filter((one) => one.does === 'free' ? !minutes.push(one) : one.does !== 'lowest-of-hour' || !hours.push(one));
  say();
  return Object.assign(queue, {
    hours, minutes,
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

/** Of 64 GB a tenth is 6.4, a sixth 10.67 and a fifth 12.8. */
test('it holds at one look below a tenth of the memory, and not at a tenth', () => {
  const queue = place(anvil(20));
  assert.deepEqual([queue.does(20, anvil(6.4)), queue.does(20, anvil(6.39)), queue.does(120)], [[], ['hold'], []], 'said once');
});
test('below a sixth it holds after five minutes without a break', () => {
  const queue = place(anvil(20));
  assert.deepEqual([queue.does(300, anvil(10.6)), queue.does(20)], [[], ['hold']]);
  const broken = place(anvil(20));
  assert.deepEqual([broken.does(300, anvil(10.6)), broken.does(20, anvil(10.7)), broken.does(300, anvil(10.6)), broken.does(20)], [[], [], [], ['hold']]);
  const once = place(anvil(7));
  for (let at = 0; at < 10; at += 1) { once.pass(5); once.move({ what: 'time' }); }
  assert.deepEqual([once.holds(), place(anvil(10.7)).does(1_200)], [false, []]);
});
test('it lets go at the second look with a fifth free that comes a minute after the first, with none below in between', () => {
  const queue = place(anvil(4));
  assert.equal(queue.holds(), true);
  assert.deepEqual([queue.does(600, anvil(12.7)), queue.does(60, anvil(12.8)), queue.does(20, anvil(12)), queue.does(60, anvil(12.8))], [[], [], [], []]);
  const [note, ...more] = queue.goes(20);
  assert.deepEqual([note?.does, more, queue.holds()], ['let-go', [], false]);
  assert.deepEqual(note?.does === 'let-go' && [note.free_mb, note.lowest_mb, note.seconds], [12.8 * GB, 4 * GB, 760]);
  assert.deepEqual(queue.does(20, anvil(4)), ['hold'], 'and it holds anew at once');
});
test('after 30 minutes it lets go whatever is free, and holds anew only when a fifth was free for a minute', () => {
  const queue = place(anvil(4));
  assert.deepEqual([queue.does(1_780), queue.does(20), queue.does(7_200, anvil(3))], [[], ['let-go'], []]);
  assert.deepEqual([queue.does(20, anvil(12.7)), queue.does(20, anvil(3)), queue.does(20, anvil(12.8)), queue.does(20, anvil(3))], [[], [], [], []]);
  assert.deepEqual([queue.does(80, anvil(12.8)), queue.does(20, anvil(3))], [[], ['hold']]);
  const silent = place(anvil(4));
  assert.deepEqual([silent.does(1_800), silent.does(600, anvil(null)), silent.does(600, anvil(4))], [['let-go'], [], []], 'a silence is no memory that was free');
});
test('in a group only the one that stands for it counts, and what is unknown or silent is not judged', () => {
  const desk = { group: { name: called('Desk'), cores: 8, alone: called('Heron') } };
  const both = (heron: number | null, mill: number): Its => ({ Heron: { system: 'macos', memory_mb: 64 * GB, memory_free_mb: heron === null ? null : heron * GB, ...desk }, Mill: { memory_free_mb: mill * GB, ...desk } });
  assert.deepEqual([place(both(20, 1)).does(600), place(both(null, 1)).does(600)], [[], []]);
  const queue = place(both(20, 20));
  assert.deepEqual(queue.goes(20, both(4, 20)).flatMap((one) => one.does === 'free' ? [] : [[one.does, one.group]]), [['hold', 'Desk']]);
  const { Mill = {} } = both(4, 20);
  assert.deepEqual(queue.goes(120, { Mill }).map((one) => one.does === 'let-go' && [one.free_mb, one.others_mb, one.lowest_mb]), [[null, null, 4 * GB]]);
});

test('what is noted has the numbers of that moment, and no name but that of the group', () => {
  const queue = place(anvil(20));
  const mine = { typed_on: 'Anvil', may_go: ['Anvil'], measured: { cores: 2, memory_mb: 100, seconds: 600 } };
  queue.hands('a', mine); queue.starts('a');
  queue.hands('b', { ...mine, alone: true }); queue.hands('m', { ...mine, system: 'macos' }); queue.hands('far', { ...mine, typed_on: 'Heron', may_go: ['Heron'] });
  assert.deepEqual(queue.goes(20, anvil(4)).map((one) => ({ ...one, at: 0 })), [{ does: 'hold', group: 'Anvil', at: 0, free_mb: 4 * GB, jobs_mb: 3 * GB, others_mb: 57 * GB, waiting: 1 }]);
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

const mine = { typed_on: 'Anvil', may_go: ['Anvil'], measured: { cores: 1, memory_mb: 100, seconds: 600 } };
test('no job starts while it holds, and each one starts once it lets go', () => {
  const queue = place(anvil(20));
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
  queue.goes(80, anvil(13));
  assert.deepEqual(Object.keys(all).filter((mark) => queue.on(mark) !== 'Anvil'), []);
});
test('one that waits for very long waits for it too, and it ends after 30 minutes with as little free', () => {
  const queue = place(anvil(4));
  queue.hands('a', mine);
  queue.goes(1_760);
  assert.equal(queue.on('a'), null);
  queue.goes(60);
  assert.equal(queue.on('a'), 'Anvil');
});
test('--now says no and why', () => {
  const queue = place(anvil(4));
  queue.hands('a', { ...mine, now: true });
  const { over } = queue.job('a');
  assert.ok(over?.how === 'not-now' && over.reasons?.[0]?.why === 'short-memory' && over.reasons[0].brake?.minutes === 30, JSON.stringify(over));
});
test('it holds all computers of the group, and those of no other one', () => {
  const desk = { group: { name: called('Desk'), cores: 8, alone: called('Heron') } };
  const queue = place({ Heron: { system: 'macos', memory_mb: 64 * GB, memory_free_mb: 4 * GB, ...desk }, Mill: { memory_mb: 16 * GB, memory_free_mb: 12 * GB, ...desk } });
  queue.hands('a', { ...mine, may_go: ['Mill'], typed_on: 'Mill' });
  assert.equal(queue.on('a'), null);
  const both = place({ ...anvil(4), Gable: { cores: 4, memory_mb: 64 * GB, memory_free_mb: 20 * GB } });
  both.hands('b', { ...mine, may_go: ['Anvil'] }); both.hands('c', { ...mine, may_go: ['Anvil', 'Gable'], command: 'c' });
  assert.deepEqual([both.on('b'), both.on('c')], [null, 'Gable']);
});
test('its lines are a share of the memory, also on a small computer', () => {
  const small = (free: number) => anvil(free, { memory_mb: 8 * GB });
  assert.deepEqual([place(small(3)).does(20, small(0.81)), place(small(3)).does(20, small(0.79))], [[], ['hold']]);
  const back = place(small(0.5));
  assert.deepEqual([back.does(600, small(1.59)), back.does(80, small(1.61))], [[], ['let-go']]);
});
test('one look with enough free every five minutes does not let it hold all day', () => {
  const queue = place(anvil(4));
  let held = 0;
  for (let at = 0; at < 4 * 3_600; at += 20) { queue.goes(20, anvil(at % 300 === 280 ? 14 : 4)); held += queue.holds() ? 20 : 0; }
  assert.ok(held <= 1_800, `${held}`);
});
test('what is free on each computer is noted once a minute, with what its jobs hold and what was reckoned for them', () => {
  const queue = place({ ...anvil(20), Gable: { memory_mb: 32 * GB, memory_free_mb: null } });
  queue.hands('a', { ...mine, measured: { ...mine.measured, memory_mb: 5 * GB } }); queue.starts('a');
  queue.hands('b', { typed_on: 'Anvil', may_go: ['Anvil'], command: 'b' }); queue.starts('b');
  queue.goes(60);
  queue.minutes.length = 0;
  queue.goes(600);
  assert.equal(queue.minutes.length, 10);
  // Each of the two holds 3 GB. For the second, which nobody knows, 2 GB were reckoned.
  for (const { computers } of queue.minutes) assert.deepEqual(computers.map(({ cores: _, mode: __, t3: ___, ...its }) => its), [{ name: 'Anvil', memory_mb: 64 * GB, free_mb: 20 * GB, jobs_mb: 6 * GB, reckoned_mb: 7 * GB, over_mb: GB }], 'one that says nothing has no number');
  queue.goes(120, {});
  queue.minutes.length = 0;
  for (let at = 0; at < 10; at += 1) { queue.pass(60); queue.move({ what: 'time' }); }
  assert.deepEqual(queue.minutes, [], 'and a silent one neither');
});
test('each minute also has the cores of other work and of jobs, and the mode and why only when somebody has said it or a job waits for cores', () => {
  const queue = place(anvil(20, { processors: 12, outside_cores: 2, inside_cores: 0, used_cores: 5, untouched_minutes: 60, t3: [{ on: null, ms: 300, late: false }] }));
  queue.hands('a', { typed_on: 'Anvil', measured: { cores: 4, memory_mb: GB, seconds: 600 } });
  queue.starts('a');
  const last = () => { const [one] = queue.minutes.at(-1)?.computers ?? []; return one && [one.cores, one.mode && [one.mode.is, one.mode.said === null], one.t3]; };
  queue.goes(120);
  assert.deepEqual(last(), [{ processors: 12, others: 2, jobs: 3, given: 4 }, null, [{ on: null, ms: 300, late: false }]]);
  queue.move({ what: 'mode', of: called('Anvil'), is: 'shared', until: null, by: null });
  queue.goes(80, anvil(20, { processors: 12 }));
  assert.deepEqual(last(), [{ processors: 12, others: null, jobs: null, given: 4 }, ['shared', false], null], 'what an older receiver does not say is unknown');
  queue.goes(80, anvil(20, { processors: 12, outside_cores: 2, inside_cores: 0, used_cores: 5, load_percent: 20 }));
  queue.goes(80, anvil(20, { processors: 12, outside_cores: 2, inside_cores: 0, used_cores: 5, blind: true }));
  assert.deepEqual(last()?.[0], { processors: 12, others: null, jobs: null, given: 4 }, 'and so is what nobody can measure');
  const day = place(anvil(20, { processors: 12, cores: 4, outside_cores: 0, inside_cores: 0, untouched_minutes: 60 }));
  const mode = () => { day.goes(70); return day.minutes.at(-1)?.computers[0]?.mode?.is ?? null; };
  const wants = (mark: string, memory_mb: number) => day.hands(mark, { typed_on: 'Anvil', measured: { cores: 4, memory_mb, seconds: 600 } });
  wants('b', GB);
  day.starts('b');
  assert.equal(mode(), null);
  wants('c', GB);
  assert.equal(mode(), 'full', 'a later look asks whether it had to wait');
  day.move({ what: 'cancel', mark: 'c' as never, by: null });
  wants('d', 40 * GB);
  assert.equal(mode(), null, 'one that waits for memory asks nothing of the mode');
});
