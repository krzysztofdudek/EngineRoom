// Room by what is really used: who is there, the mode that follows, and what jobs may have then.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { readJob } from '../../../src/line/domain/reads.ts';
import { modeOn } from '../../../src/line/domain/room.ts';
import { besides, freeOn, viewOf } from '../../../src/line/domain/view.ts';
import { DEFAULTS, newLine, type Facts, type Known, type Settings } from '../../../src/line/offers.ts';

const DESK = { name: called('Desk'), cores: 8, alone: called('Heron') };
const NEVER = setting({ computers: new Map([[called('Anvil'), { person: 'never' }]]) });
/** The mode of the processor of one computer, by what the first one said last. */
function modeOf(its: Readonly<Record<string, Partial<Facts>>>, { settings = DEFAULTS, silent = 0, hand: said }: { readonly settings?: Settings; readonly silent?: number; readonly hand?: 'full' | 'shared' } = {}) {
  const queue = hand(settings);
  queue.begins(...Object.keys(its));
  for (const [name, facts] of Object.entries(its)) queue.says(name, facts);
  const [name = ''] = Object.keys(its);
  if (said) queue.move({ what: 'mode', of: called(name), is: said, until: null, by: null });
  queue.pass(silent);
  const looked = { line: queue.state, now: { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' as never }, settings };
  const { is, said: word, person } = modeOn(looked, besides(queue.state, queue.state.computers.find((one) => one.name === name) as never));
  return [is, word === null ? 'seen' : 'said', person];
}

test('a computer that nobody has touched for ten minutes is used in full, and whatever nobody can tell counts as somebody', () => {
  const touched = (untouched_minutes: number | null, more: Parameters<typeof modeOf>[1] = {}) => modeOf({ Anvil: { untouched_minutes } }, more);
  assert.deepEqual([0, 9, 10, 1440].map((minutes) => touched(minutes)), [['shared', 'seen', 'yes'], ['shared', 'seen', 'yes'], ['full', 'seen', 'no'], ['full', 'seen', 'no']]);
  assert.deepEqual(touched(null), ['shared', 'seen', 'unknown'], 'an older receiver, or one that cannot tell');
  assert.deepEqual(touched(1440, { silent: 61 }), ['shared', 'seen', 'unknown'], 'one that is silent');
  assert.deepEqual(touched(12, { settings: setting({ computers: new Map([[called('Anvil'), { person: 15 }]]) }) }), ['shared', 'seen', 'yes']);
  assert.deepEqual([touched(0, { settings: NEVER }), touched(null, { settings: NEVER, silent: 61 })], [['full', 'seen', 'no'], ['full', 'seen', 'no']], 'nobody ever sits there');
});
test('a word by hand goes before what is seen, and what is seen is still told', () => {
  assert.deepEqual(modeOf({ Anvil: { untouched_minutes: 0 } }, { hand: 'full' }), ['full', 'said', 'yes']);
  assert.deepEqual(modeOf({ Anvil: { untouched_minutes: 60 } }, { hand: 'shared' }), ['shared', 'said', 'no']);
});
test('for all that share a processor the computer around them speaks, because nobody sits at a system inside it', () => {
  const both = (heron: number | null, mill: number | null) => modeOf({ Mill: { untouched_minutes: mill, group: DESK }, Heron: { system: 'macos', untouched_minutes: heron, group: DESK } });
  assert.deepEqual([both(60, 0), both(0, 1440), both(null, 1440)], [['full', 'seen', 'no'], ['shared', 'seen', 'yes'], ['shared', 'seen', 'unknown']]);
  assert.deepEqual(modeOf({ Mill: { untouched_minutes: 1440, group: DESK } }), ['shared', 'seen', 'unknown'], 'nobody has heard it yet');
});

const BY_USE = setting({}, { room: 'by-use' });
const AWAY = { cores: 4, untouched_minutes: 60, outside_cores: 0, inside_cores: 0 };
/** `run a` has run so many times, and each time used so many cores of the `given` ones. */
const ran = (command: string, uses: readonly number[], given = uses.map((one) => Math.ceil(one) + 4)): Known => ({
  project: called('brook/tidebook'), command: command as never, arm: false, at: 1_000_000_000, seconds: [60, 60, 60], red_seconds: [], cores: uses.slice(-3), uses, given, memory_mb: [100],
});
/** A queue with one computer of twelve cores that speaks every ten seconds. `uses`: cores that each job there uses. */
function room(first: Partial<Facts> = {}, { settings = BY_USE, known = [] }: { readonly settings?: Settings; readonly known?: readonly Known[] } = {}) {
  const queue = hand(settings, { ...newLine(null), known });
  const [spent, uses]: [Map<string, number>, Map<string, number | null>] = [new Map(), new Map()];
  let its: Partial<Facts> = { ...AWAY, ...first };
  const runs = () => queue.state.jobs.filter(({ run }) => run?.begun != null && !run.gone).map(({ asks }) => asks.mark as string);
  const says = () => queue.says('Anvil', { ...its, used_cores: null }, runs().map((mark) => queue.there(mark, { core_seconds: uses.get(mark) === null ? null : spent.get(mark) ?? 0 })));
  queue.begins('Anvil');
  says();
  const own = {
    queue,
    is(some: Partial<Facts>) { its = { ...its, ...some }; return own; },
    pass(seconds: number) {
      for (let at = 0; at < seconds; at += 10) { queue.pass(10); for (const mark of runs()) spent.set(mark, (spent.get(mark) ?? 0) + 10 * (uses.get(mark) ?? 0)); says(); }
      return own;
    },
    /** A job begins, when it gets a place, and uses so many cores from then on. */
    begins(mark: string, cores: number | null, some: Parameters<typeof queue.hands>[1] = {}) {
      queue.hands(mark, { typed_on: 'Anvil', command: `run ${mark}`, ...some });
      uses.set(mark, cores);
      if (queue.on(mark)) { queue.starts(mark); says(); }
      return queue.job(mark).run?.cores ?? null;
    },
    free: () => { const view = viewOf(queue.state, { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' as never }, settings); return freeOn(view, view.line.computers[0] as never); },
    why: (mark: string) => queue.stands('Anvil').flatMap((one) => one.tell === 'waits' && one.mark === mark ? one.reasons : [])[0],
  };
  return own;
}

test('jobs count with what they really use, so many small ones find room where the limits of the settings let in two', () => {
  const day = room();
  assert.equal(day.free(), 11, 'twelve cores, and one of ten stays free');
  assert.equal(day.begins('a', 0.2), 2, 'a command that nobody has measured gets two');
  assert.equal(day.free(), 9, 'in its first minute it counts with what it was given');
  assert.equal(day.pass(70).free(), 10, 'then with what it uses, and never with less than a half');
  assert.equal(day.begins('b', 6), 2);
  assert.equal(day.pass(70).free(), 4, 'one that takes more than it was given counts with that');
});
test('a known command counts with the middle of its last ten runs, or with what it uses when that is more', () => {
  const day = room({}, { known: [ran('run a', [3, 3, 9, 2.6, 2.6, 3])] });
  assert.equal(day.begins('a', 1), 3, 'one large run changes nothing');
  assert.equal(day.pass(70).free(), 8, 'it is quiet now, and may work any moment');
  const busy = room({}, { known: [ran('run a', [3, 3, 3])] });
  busy.begins('a', 5);
  assert.equal(busy.pass(70).free(), 6);
});
test('a command that once got fewer cores is not given fewer for good', () => {
  assert.equal(room({}, { known: [ran('run a', [2, 4, 5, 3.9, 4, 4], [2, 4, 8, 4, 4, 4])] }).begins('a', 5), 5);
});
test('other work is taken off by its last minute, and a pause of it is no room for long', () => {
  const day = room({ outside_cores: 6 });
  assert.equal(day.free(), 5);
  assert.equal(day.is({ outside_cores: 0 }).pass(10).free(), 5, 'half a pause');
  assert.ok(day.pass(120).free() >= 10);
  assert.equal(room({ outside_cores: null }).free(), 8, 'one that cannot say it is taken to use a quarter');
});
test('while somebody is there all jobs together count for seven of ten cores, and the sentence names the ceiling', () => {
  const day = room({ untouched_minutes: 0 }, { known: [ran('run a', [6, 6, 6]), ran('run b', [5, 5, 5])] });
  assert.equal(day.free(), 8);
  assert.equal(day.begins('a', 6), 6);
  assert.equal(day.begins('b', 5), null);
  const why = day.why('b');
  assert.deepEqual(why?.why === 'cores' && why.ceiling, { idle: 5, most: 8, used: 6, by: 'computer' });
  day.is({ untouched_minutes: 10 }).pass(10);
  assert.equal(day.queue.job('b').run?.cores, 5, 'nobody is there any more');
  assert.equal(day.queue.on('a'), 'Anvil');
});
test('one job may always begin where none runs, when a whole core is free', () => {
  const known = [ran('run a', [8, 8, 8])];
  assert.equal(room({ outside_cores: 9 }, { known }).begins('a', 8), 2, 'on what is left');
  assert.equal(room({ outside_cores: 10.9 }, { known }).begins('a', 8), 1);
  const full = room({ outside_cores: 11.5 }, { known });
  assert.equal(full.begins('a', 8), null);
  assert.equal(full.pass(3590).queue.on('a'), null);
  assert.equal(full.pass(10).queue.on('a'), 'Anvil', 'after an hour it begins all the same');
});
test('no number of jobs and no other limit of the settings holds there, but no cores until an hour still means none', () => {
  const settings = setting({ computers: new Map([[called('Anvil'), { cores: 1, jobs: 1 }]]), setAside: [{ project: called('brook/tidebook'), command: 'run *' as never, cores: 9, on: null }] }, { room: 'by-use', leaveCores: 6 });
  const day = room({ cores: null }, { settings });
  assert.deepEqual(['a', 'b', 'c'].map((mark) => day.begins(mark, 1)), [2, 2, 2]);
  const none = room({ gpu: true }, { settings: setting({ computers: new Map([[called('Anvil'), { cores: 0, noCoresUntil: 2_000_000_000 }]]) }, { room: 'by-use' }) });
  assert.equal(none.begins('a', 1), null);
  assert.deepEqual(none.why('a'), { on: 'Anvil', why: 'no-jobs', tuned: { until: 2_000_000_000 } });
  assert.equal(none.begins('card', 1.5, { gpu: true }), 0, 'the graphics card counts for itself');
});
test('a job on the graphics card takes no core of its own, and what it uses comes off', () => {
  const day = room({ gpu: true });
  assert.equal(day.begins('card', 2.5, { gpu: true }), 0);
  assert.equal(day.pass(70).free(), 8);
});
test('two systems on one processor have one room, and the inner one no more than its own cores', () => {
  const queue = hand(BY_USE);
  queue.begins('Heron', 'Mill');
  const says = (heron: Partial<Facts>, mill: Partial<Facts>) => { queue.says('Heron', { ...AWAY, system: 'macos', memory_mb: 48_000, group: DESK, ...heron }); queue.says('Mill', { ...AWAY, processors: 6, untouched_minutes: 1440, group: DESK, ...mill }); };
  const free = () => { const view = viewOf(queue.state, { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' as never }, BY_USE); return view.line.computers.map((one) => freeOn(view, one)); };
  says({}, {});
  assert.deepEqual(free(), [11, 6]);
  says({ untouched_minutes: 0 }, {});
  assert.deepEqual(free(), [8, 6]);
  says({ outside_cores: 5, inside_cores: 4 }, { used_cores: 4, outside_cores: 1 });
  queue.pass(120);
  says({ outside_cores: 5, inside_cores: 4 }, { used_cores: 4, outside_cores: 1 });
  assert.deepEqual(free(), [9, 5], 'what jobs inside use is no other work of the one around it');
});
test('a rented computer and one that says otherwise keep their limits', () => {
  const settings = setting({ some: new Map([[called('Anvil'), { room: 'by-limits' }]]) }, { room: 'by-use' });
  assert.equal(room({}, { settings }).free(), 4);
  assert.equal(room({}, { settings: setting({ some: new Map([[called('Anvil'), { room: 'by-use' }]]) }) }).free(), 11);
});
test('cores that a project asks for in its settings go before what was measured, and an older version that does not say them costs nothing', () => {
  const asks = { limits: { minutes: null, quiet_minutes: null, cores: 2 } };
  const known = [ran('run a', [6, 6, 6])];
  assert.equal(room({}, { known }).begins('a', 6), 6);
  const day = room({}, { known });
  assert.deepEqual([day.begins('a', 2, asks), day.queue.job('a').run?.told], [2, 2]);
  assert.equal(room({}, { known, settings: DEFAULTS }).begins('a', 2, asks), 4, 'not where the limits decide');
  const { asks: handed } = day.queue.job('a');
  assert.deepEqual([readJob(JSON.parse(JSON.stringify(day.queue.job('a'))))?.asks.limits, handed.limits], [asks.limits, asks.limits]);
});

test('while T3 answers late nothing new begins on that processor, for half an hour at the most', () => {
  const late = (ms: number | null) => [{ on: null, ms, late: true }];
  const day = room({ gpu: true, t3: late(null) });
  assert.deepEqual([day.begins('a', 1), day.begins('card', 1, { gpu: true })], [null, null], 'the graphics card waits too');
  const why = day.why('a');
  assert.deepEqual(why?.why === 'busy-beside' && why.late, { on: 'Anvil', until: 1_000_000_000 + 30 * 60_000 });
  assert.equal(day.pass(1790).queue.on('a'), null);
  assert.equal(day.pass(10).queue.on('a'), 'Anvil', 'it never holds for longer');
  assert.equal(day.begins('b', 1), 2, 'and not anew while the same slowness lasts');
  const calm = room({ t3: late(2500) });
  calm.begins('a', 1);
  assert.equal(calm.is({ t3: [{ on: null, ms: 80, late: false }] }).pass(10).queue.on('a'), 'Anvil', 'the first good answer ends it');
  assert.equal(room({ t3: late(null) }, { settings: DEFAULTS }).begins('a', 1), 2, 'by the limits of the settings it holds nothing');
});
test('T3 of a system inside another one is named only when that is a computer of the queue', () => {
  const queue = hand(BY_USE);
  queue.begins('Heron', 'Mill');
  const says = (on: string) => { queue.says('Heron', { ...AWAY, system: 'macos', group: DESK, t3: [{ on: called(on), ms: null, late: true }] }); queue.says('Mill', { ...AWAY, untouched_minutes: 1440, group: DESK }); };
  const lateOn = () => queue.stands('Mill').flatMap((one) => one.tell === 'waits' ? one.reasons.map((why) => why.why === 'busy-beside' && [why.on, why.late?.on]) : []);
  says('Mill');
  queue.hands('a', { typed_on: 'Mill', may_go: ['Heron', 'Mill'] });
  assert.deepEqual(lateOn(), [['Heron', 'Mill'], ['Mill', 'Mill']]);
  says('Granary');
  assert.deepEqual(lateOn(), [['Heron', null], ['Mill', null]]);
});

const MEASURED = { cores: 3, memory_mb: 100, seconds: 60 };
test('a job that stays at home counts with the usual number that its own computer has measured, and so does a known one', () => {
  const home = { command: null as never, project: null, measured: MEASURED };
  const day = room();
  assert.equal(day.begins('a', 0, home), 3);
  assert.equal(day.pass(70).free(), 8, 'also while it is quiet');
  for (const mark of ['b', 'c']) assert.equal(day.begins(mark, 0, home), 3);
  day.pass(600);
  assert.equal(day.begins('d', 0, home), 2, 'on what is left');
  assert.equal(day.begins('e', 0, home), null, 'a fifth would not fit when all of them work');
  const guess = room();
  guess.begins('a', 0, { ...home, measured: { ...MEASURED, guess: true } });
  assert.equal(guess.pass(70).free(), 10, 'a guess is no measure');
});
test('while a computer cannot measure, a run counts with the larger of what it was given and its last known use, and other work with its last number and a quarter at the least', () => {
  const blind = { blind: true } as const;
  const day = room({ load_percent: 50 });
  day.begins('a', 7);
  assert.equal(day.pass(80).free(), 4);
  day.queue.pass(10);
  const says = (facts: Partial<Facts>, core_seconds: number) => day.queue.says('Anvil', { ...AWAY, load_percent: 50, ...facts }, [day.queue.there('a', { core_seconds, ...facts.blind && { blind: true } })]);
  for (let at = 0; at < 60; at += 1) { says(blind, 7 * 80); day.queue.pass(10); }
  assert.equal(day.free(), 1, 'twelve, less one, less the seven of the run and a quarter for the rest');
  says({}, 7 * 690);
  assert.equal(day.free(), 4, 'the next word measures again, and the run keeps its number until there are two');
  const other = room({ load_percent: 50, outside_cores: 6 });
  other.pass(120).is(blind).pass(600);
  assert.equal(other.free(), 5, 'the last number goes on');
  const one = room();
  one.begins('a', 7);
  one.pass(80);
  for (let at = 0; at < 60; at += 1) { one.queue.pass(10); one.queue.says('Anvil', AWAY, [one.queue.there('a', { core_seconds: 7 * 80, blind: true })]); }
  assert.equal(one.free(), 4, 'a single run that nobody can measure keeps its last use');
});
test('a computer that cannot measure is never taken for an idle one, by whichever rule, also by a queue that has just begun or does not know the word', () => {
  const busy = { ...AWAY, load_percent: 95, outside_cores: 11 };
  const LIMITS = setting({}, { room: 'by-limits' });
  for (const [settings, gets] of [[LIMITS, null], [BY_USE, 1]] as const) for (const isNew of [false, true]) for (const word of [{ blind: true } as const, {}]) {
    const queue = hand(settings);
    queue.begins('Anvil');
    if (!isNew) for (let at = 0; at < 12; at += 1) { queue.says('Anvil', busy); queue.pass(10); }
    for (let at = 0; at < 12; at += 1) { queue.says('Anvil', { ...busy, ...word }); queue.pass(10); }
    queue.hands('a', { typed_on: 'Anvil', measured: { cores: 4, memory_mb: 100, seconds: 60 } });
    assert.equal(queue.job('a').run?.cores ?? null, gets, JSON.stringify([settings === BY_USE, isNew, word]));
  }
});
test('the spare never takes the only core', () => {
  assert.equal(room({ processors: 1, outside_cores: 0 }).begins('a', 1), 1);
  assert.equal(room({ processors: 1, outside_cores: 0.1, untouched_minutes: 0 }).begins('a', 1), 1);
  assert.equal(room({ processors: 1, outside_cores: 0.8 }).begins('a', 1), null, 'other work has it');
  assert.equal(room({ processors: 2, outside_cores: 0 }).free(), 1);
});
