// Computers that somebody switches off and on as they like: machines inside another one, which shares its processor with them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { memoryLeft, togetherOn, usesOf, viewOf } from '../../../src/line/domain/view.ts';
import { DEFAULTS, type Facts, type There } from '../../../src/line/offers.ts';
import { standsOf } from '../../../src/telling/domain/line.ts';

type Asks = NonNullable<Parameters<ReturnType<typeof hand>['hands']>[1]>;
type Its = Partial<Facts>;
const GB = 1024;
const ALL = ['Heron', 'Skiff', 'Mill', 'Anvil'];
const EXACT = setting({}, { leaveCores: 0 });
/** Heron sees whole systems inside itself. Skiff and Mill are such systems, and Anvil stands apart. */
function desk({ alone = 'Heron', settings = EXACT, more = {} }: { readonly alone?: string; readonly settings?: typeof EXACT; readonly more?: Readonly<Record<string, Its>> } = {}) {
  const queue = hand(settings);
  const group = { name: called('Desk'), cores: 8, alone: called(alone) };
  const usual: Readonly<Record<string, Its>> = {
    Heron: { system: 'macos', group, cores: 8, processors: 10, memory_mb: 64 * GB, memory_free_mb: 40 * GB, outside_cores: 0, outside_memory_mb: 4 * GB, inside_cores: 0, inside_memory_mb: 0, used_cores: 0, used_memory_mb: 4 * GB },
    Skiff: { group, cores: 6, processors: 10, memory_mb: 16 * GB, memory_free_mb: 14 * GB, outside_cores: 0, outside_memory_mb: GB, used_cores: 0, used_memory_mb: GB },
    Mill: { group, cores: 6, processors: 10, memory_mb: 16 * GB, memory_free_mb: 14 * GB, outside_cores: 0, outside_memory_mb: GB, used_cores: 0, used_memory_mb: GB },
    Anvil: { cores: 2, processors: 2 },
  };
  let there: readonly string[] = ALL.filter((one) => one !== 'Anvil');
  let now: Readonly<Record<string, Its>> = more;
  const uses: Record<string, Partial<There>> = {};
  const say = (one: string) => queue.says(one, { ...usual[one], ...now[one] }, queue.state.jobs.flatMap(({ asks, run }) => run?.on === one && run.heard && !run.gone && !run.end ? [queue.there(asks.mark, uses[asks.mark])] : []));
  queue.begins(...there);
  for (const one of there) say(one);
  return Object.assign(queue, {
    uses,
    /** For so many seconds only these speak, and say this. */
    goes(seconds: number, who: readonly string[] = there, its: typeof now = now) {
      [there, now] = [who, its];
      for (let at = 0; at < seconds; at += 20) { queue.pass(Math.min(20, seconds - at)); for (const one of there) say(one); if (!there.length) queue.move({ what: 'time' }); }
    },
    /** Of every job that is on, its computer takes it and begins it. */
    types(mark: string, on: readonly string[], cores: number, more: Asks & { readonly memory_mb?: number | null } = {}) {
      const { memory_mb = null, ...asks } = more;
      queue.hands(mark, { command: mark, project: `brook/${mark}`, may_go: on, measured: { cores, memory_mb, seconds: 600 }, ...asks });
      if (queue.on(mark)) queue.starts(mark);
      return queue.on(mark);
    },
    why: (mark: string, on: string) => queue.stands(queue.job(mark).asks.typed_on).flatMap((tell) => tell.tell === 'waits' && tell.mark === mark ? tell.reasons.filter((one) => one.on === on) : [])[0],
    view: () => viewOf(queue.state, { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' }, settings),
    its(one: string) { const found = queue.state.computers.find(({ name }) => name === one); assert.ok(found); return found; },
    unusual: () => standsOf(queue.state, [], { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' }, settings).unusual,
    shown: () => standsOf(queue.state, [], { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' }, settings).groups[0],
  });
}
const MAC = ['Heron'];

test('what a machine held is free for the computer around it once that one has seen nothing work inside for three minutes', () => {
  const queue = desk();
  assert.equal(queue.types('theirs', ['Skiff'], 6, { memory_mb: 12 * GB }), 'Skiff');
  assert.equal(queue.types('wide', MAC, 6, { memory_mb: 30 * GB, system: 'macos' }), null);
  queue.goes(160, MAC);
  assert.equal(queue.on('wide'), null, 'it may still come back with all that it ran');
  queue.goes(20);
  assert.equal(queue.on('wide'), 'Heron');
  assert.deepEqual(togetherOn(queue.view(), queue.its('Heron')).given, 6);
});

test('a machine that is away owes nobody quiet, keeps no graphics card, and a place that it never took is no place', () => {
  const quiet = desk();
  quiet.types('theirs', ['Skiff'], 2, { alone: true });
  assert.equal(quiet.types('ours', MAC, 2), null);
  quiet.goes(200, MAC);
  assert.equal(quiet.on('ours'), 'Heron');

  const wants = desk();
  wants.hands('theirs', { command: 'theirs', may_go: ['Skiff'], measured: { cores: 2, memory_mb: null, seconds: 60 } });
  assert.equal(wants.runOf('theirs').heard, false);
  assert.equal(wants.types('ours', MAC, 2, { alone: true }), null);
  wants.goes(200, MAC);
  assert.equal(wants.on('ours'), 'Heron');

  const card = desk({ more: { Heron: { gpu: true }, Skiff: { gpu: true } } });
  card.types('theirs', ['Skiff'], 1, { gpu: true });
  assert.equal(card.types('ours', MAC, 1, { gpu: true }), null);
  card.goes(200, MAC);
  assert.equal(card.on('ours'), 'Heron');
});

test('a run that nobody here knows holds nothing for the others once its machine is away', () => {
  const queue = desk();
  const strange = { run: 'r9' as never, mark: 'm9' as never, begun: true, cores: 6, alone: true, gpu: false, most_seconds: 36_000, core_seconds: null, memory_mb: null };
  queue.says('Skiff', { group: queue.its('Skiff').facts.group, cores: 6 }, [strange]);
  assert.equal(queue.types('ours', MAC, 6), null);
  queue.goes(200, MAC);
  assert.equal(queue.on('ours'), 'Heron');
});

test('nothing that a machine last said of itself holds the computer around it back', () => {
  const says: Its = { memory_short: true, memory_spent: true, disk_free_mb: 100, battery: true, hot: true, group: { name: called('Desk'), cores: 2, alone: called('Heron') } };
  const queue = desk({ more: { Skiff: says } });
  assert.equal(queue.types('ours', MAC, 6, { typed_on: 'Mill' }), null);
  queue.goes(200, MAC);
  assert.equal(queue.on('ours'), 'Heron');
  assert.equal(queue.runOf('ours').cores, 6);
  assert.equal(queue.shown()?.cores, 8);
  assert.deepEqual([queue.shown()?.limits, queue.shown()?.onlyOwnJobs], [[], false], 'and lease status says nothing of it either');
});

test('what a machine used is soon no other work on the computer around it', () => {
  const works = { Heron: { outside_cores: 5, inside_cores: 5, used_cores: 5, outside_memory_mb: 20 * GB, inside_memory_mb: 16 * GB, used_memory_mb: 20 * GB }, Skiff: { used_cores: 5, used_memory_mb: 16 * GB } };
  const queue = desk({ more: works });
  queue.types('theirs', ['Skiff'], 5);
  queue.goes(1200);
  queue.goes(1200, MAC, {});
  assert.deepEqual([usesOf(queue.view(), queue.its('Heron')).uses, memoryLeft(queue.view(), queue.its('Heron'), 'now', true)], [0, (40 - 6.4) * GB], 'a tenth of its 64 GB stays free');
  // Somebody uses another machine there that is in no queue: that is work like any other.
  queue.goes(1200, MAC, { Heron: { outside_cores: 5, inside_cores: 5, used_cores: 5 } });
  assert.equal(usesOf(queue.view(), queue.its('Heron')).uses, 5);
});

/** Heron sees six cores work inside, and it uses nothing itself. */
const WORKING: Readonly<Record<string, Its>> = { Heron: { outside_cores: 6, inside_cores: 6, used_cores: 6 }, Skiff: { used_cores: 6 } };

test('a machine that only its network has left keeps its cores until its jobs have to be over, and then what it uses counts', () => {
  const queue = desk({ more: WORKING });
  queue.types('theirs', ['Skiff'], 6);
  queue.goes(1200);
  assert.equal(queue.types('ours', MAC, 7, { system: 'macos' }), null);
  queue.goes(1700, MAC);
  assert.equal(queue.on('ours'), null);
  queue.goes(200);
  assert.deepEqual([queue.on('ours'), queue.runOf('ours').cores, usesOf(queue.view(), queue.its('Heron')).uses], ['Heron', 4, 6], 'it gets what is left');
});

test('a machine that has only begun to work, or rests for one look, is not away', () => {
  const [young, rests] = [desk(), desk({ more: WORKING })];
  young.types('theirs', ['Skiff'], 6);
  rests.types('theirs', ['Skiff'], 6);
  rests.goes(1200);
  for (const queue of [young, rests]) assert.equal(queue.types('ours', MAC, 7, { system: 'macos' }), null);
  young.goes(300, MAC, WORKING);
  assert.equal(young.on('ours'), null);
  for (let nth = 0; nth < 4; nth += 1) { rests.goes(140, MAC, WORKING); rests.goes(20, MAC, {}); assert.equal(rests.on('ours'), null); }
});

test('when all were silent, the one that speaks first waits for the others as after any other silence', () => {
  for (const seconds of [120, 600]) {
    const queue = desk();
    assert.equal(queue.types('theirs', ['Skiff'], 6, { alone: true, typed_on: 'Skiff', runs: 'asked', no_job: true }), 'Skiff');
    queue.goes(seconds, []);
    queue.goes(20, MAC);
    assert.equal(queue.types('ours', MAC, 7, { system: 'macos', typed_on: 'Heron' }), null);
    queue.goes(140);
    assert.equal(queue.on('ours'), null);
    queue.goes(20, ['Heron', 'Skiff']);
    assert.deepEqual([queue.on('theirs'), queue.on('ours')], ['Skiff', null], `${seconds}`);
  }
  // The queue itself stood still, and nobody moved it meanwhile.
  const still = desk();
  still.types('theirs', ['Skiff'], 6);
  still.pass(600);
  still.goes(20, MAC);
  assert.equal(still.types('ours', MAC, 7, { system: 'macos', typed_on: 'Heron' }), null);
});

test('quiet and the graphics card wait for a machine that works on without its network', () => {
  const card: Its = { gpu: true };
  for (const asks of [{ alone: true }, { gpu: true }]) {
    const queue = desk({ more: { Heron: card, Skiff: card } });
    queue.types('theirs', ['Skiff'], 1, asks);
    assert.equal(queue.types('ours', MAC, 1, 'gpu' in asks ? asks : {}), null);
    queue.goes(1700, MAC, { Heron: { ...card, outside_cores: 1, inside_cores: 1, used_cores: 1 } });
    assert.equal(queue.on('ours'), null);
    queue.goes(200);
    assert.equal(queue.on('ours'), 'Heron');
  }
});

test('the one that its group names as alone goes on by itself without its network, so the others wait for what it runs', () => {
  const queue = desk({ alone: 'Skiff', more: WORKING });
  assert.equal(queue.types('ours', MAC, 2), 'Heron');
  queue.ends('ours');
  queue.goes(1700, MAC);
  assert.equal(queue.types('next', MAC, 2), null);
  assert.equal(queue.why('next', 'Heron')?.why, 'group-waits');
  queue.goes(200);
  assert.equal(queue.on('next'), 'Heron');
});

test('what another machine there says that it uses is not taken for the work of the silent one', () => {
  const queue = desk({ more: { Heron: { outside_cores: 3, inside_cores: 3, used_cores: 3 }, Mill: { used_cores: 3 } } });
  queue.types('theirs', ['Skiff'], 6);
  assert.equal(queue.types('ours', MAC, 6, { system: 'macos' }), null);
  queue.goes(200, ['Heron', 'Mill']);
  assert.equal(queue.on('ours'), 'Heron');
});

test('how long a machine has to be quiet before it is away follows the one that its group names as alone', () => {
  const minutes = (name: string) => setting({ some: new Map([[called(name), { outsideMinutes: 10 }]]) }, { leaveCores: 0 });
  for (const [name, on] of [['Heron', 'Heron'], ['Mill', null]] as const) {
    const queue = desk({ alone: 'Mill', settings: minutes(name) });
    queue.types('theirs', ['Skiff'], 6);
    assert.equal(queue.types('ours', MAC, 6, { system: 'macos' }), null);
    queue.goes(200, ['Heron', 'Mill']);
    assert.equal(queue.on('ours'), on, name);
  }
});

test('the one that its group names as alone can be away too, and the others go on', () => {
  const queue = desk({ alone: 'Skiff' });
  assert.equal(queue.types('theirs', ['Skiff'], 6), 'Skiff');
  assert.equal(queue.types('ours', MAC, 6), null);
  queue.goes(200, MAC);
  assert.equal(queue.on('ours'), 'Heron');
  assert.deepEqual(queue.stands('Heron').flatMap(({ tell }) => tell === 'start' ? [tell] : []), ['start'], 'and it is told to begin');
  queue.goes(180, ['Heron', 'Mill']);
  assert.equal(queue.types('more', ['Mill'], 2), 'Mill', 'and so does another machine');
});

test('where nobody sees the systems inside, the one that is named may still work by itself, and what it ran counts until its limit', () => {
  const queue = desk();
  assert.equal(queue.types('theirs', ['Heron'], 6, { system: 'macos' }), 'Heron');
  queue.goes(80, ['Skiff']);
  assert.equal(queue.types('ours', ['Skiff'], 2), null);
  assert.equal(queue.why('ours', 'Skiff')?.why, 'group-waits');
  assert.equal(togetherOn(queue.view(), queue.its('Skiff')).given, 6);
  queue.goes(1800);
  assert.equal(togetherOn(queue.view(), queue.its('Skiff')).given, 0);
});

test('a place that a silent computer never took is given back at its limit, also when a new holder has never heard that one', () => {
  const queue = desk();
  queue.hands('theirs', { command: 'theirs', system: 'macos', may_go: ['Heron'], measured: { cores: 6, memory_mb: null, seconds: 60 } });
  assert.equal(queue.on('theirs'), 'Heron');
  queue.goes(120, ['Skiff']);
  queue.move({ what: 'begins', expects: [] });
  queue.goes(80);
  assert.equal(togetherOn(queue.view(), queue.its('Skiff')).given, 6);
  queue.goes(1800);
  assert.equal(togetherOn(queue.view(), queue.its('Skiff')).given, 0);
});

test('a job that waits for the run of another one does not wait for code that lies on a computer that is away', () => {
  const queue = desk();
  const twin = { command: 'npm test', exactly: 'e1' as never, may_go: ['Heron', 'Mill'], measured: { cores: 2, memory_mb: null, seconds: 60 } };
  queue.hands('first', { ...twin, typed_on: 'Skiff' }, false);
  queue.goes(20);
  queue.hands('second', { ...twin, typed_on: 'Heron' });
  queue.hands('third', { ...twin, typed_on: 'Heron' });
  assert.deepEqual([queue.job('second').with, queue.job('third').with], ['first', 'first']);
  queue.goes(200, MAC);
  assert.deepEqual([queue.on('second'), queue.job('third').with, queue.on('first')], ['Heron', 'second', null]);
});

test('a landing in its own folder on a computer that is away keeps others waiting until its time is over', () => {
  const queue = desk();
  const landing = { landing: true, project: 'brook/tidebook' };
  assert.equal(queue.types('first', ['Skiff'], 2, { ...landing, typed_on: 'Skiff', runs: 'asked', no_job: true }), 'Skiff');
  assert.equal(queue.types('second', MAC, 2, landing), null);
  queue.goes(1700, MAC);
  assert.equal(queue.on('second'), null);
  queue.goes(200, MAC);
  assert.equal(queue.on('second'), 'Heron');
  assert.equal(queue.on('first'), 'Skiff', 'it may have changed something there, so it begins nowhere else');
});

test('a machine that comes and goes keeps no job for itself and nobody waiting', () => {
  const queue = desk();
  const goes = ['Skiff', 'Heron'];
  queue.types('fills', MAC, 7, { system: 'macos' });
  assert.equal(queue.types('job', goes, 1, { typed_on: 'Mill' }), 'Heron');
  queue.ends('job'); queue.ends('fills');
  for (let nth = 0; nth < 4; nth += 1) {
    queue.goes(140, ['Heron', 'Skiff']);
    const mark = `turn ${nth}`;
    queue.types(mark, goes, 6);
    queue.goes(200, MAC);
    assert.equal(queue.on(mark), 'Heron', mark);
    queue.starts(mark); queue.ends(mark);
    // It wakes for a moment only.
    queue.goes(40, ['Heron', 'Skiff']);
    queue.types(`only ${nth}`, ['Skiff'], 1);
    assert.equal(queue.why(`only ${nth}`, 'Skiff')?.why, 'just-back');
    queue.goes(200, MAC);
    assert.equal(queue.why(`only ${nth}`, 'Skiff')?.why, 'silent');
    queue.move({ what: 'cancel', mark: `only ${nth}` as never, by: null });
  }
});

test('a computer that is away is nothing unusual, and one whose system still runs is', () => {
  const [machines, all, itself] = [desk(), desk(), desk()];
  machines.goes(300, MAC);
  assert.deepEqual([machines.unusual(), machines.shown()?.computers.map(({ state }) => state)], [[], ['free', 'silent', 'silent']]);
  const since = 1_000_000_000 + itself.awake;
  all.goes(300, []);
  assert.deepEqual([all.unusual(), all.shown()?.computers.map((one) => [one.state, one.since])], [[], Array(3).fill(['silent', since])]);
  itself.goes(300, ['Skiff']);
  assert.deepEqual(itself.unusual(), [{ what: 'computer-silent', computer: 'Heron', since }], 'Skiff runs inside Heron, so Heron is on');
  // Both sleep, and the machine is heard a moment sooner.
  all.goes(60, ['Skiff']);
  assert.deepEqual(all.unusual(), []);
  all.goes(120);
  assert.equal(all.unusual().length, 1);
});

test('machines with jobs are switched off for a day, and come back', () => {
  const queue = desk({ alone: 'Skiff', settings: DEFAULTS });
  const both = ['Skiff', 'Heron'];
  assert.equal(queue.types('first', ['Skiff'], 4), 'Skiff');
  assert.equal(queue.types('moves', both, 4, { typed_on: 'Mill' }), 'Heron');
  queue.ends('moves');
  assert.equal(queue.types('second', ['Mill', 'Heron'], 2, { typed_on: 'Heron' }), 'Mill');
  assert.equal(queue.types('linux', ['Mill'], 2, { system: 'linux' }), 'Mill');
  assert.equal(queue.types('waits', MAC, 2), null);

  const gone = 1_000_000_000 + queue.awake;
  queue.goes(200, MAC);
  assert.deepEqual([queue.on('first'), queue.on('second'), queue.on('linux')], [null, 'Heron', null], 'what another one can run starts there');
  assert.equal(queue.on('waits'), 'Heron');
  for (const mark of ['second', 'waits']) { queue.starts(mark); queue.ends(mark); }
  for (let hour = 0; hour < 24; hour += 1) {
    queue.goes(3600);
    assert.equal(queue.types(`hour ${hour}`, MAC, 8), 'Heron', 'the whole computer is there for jobs');
    assert.equal(queue.runOf(`hour ${hour}`).cores, 8);
    queue.ends(`hour ${hour}`);
  }
  assert.deepEqual(queue.why('first', 'Skiff'), { on: 'Skiff', why: 'silent', since: gone });
  assert.deepEqual([queue.unusual(), queue.shown()?.computers.map((one) => [one.name, one.state, one.since])], [[], [['Heron', 'free', null], ['Skiff', 'silent', gone], ['Mill', 'silent', gone]]]);

  // They come back, with nothing left of what they ran, while a job of Heron's holds most of the cores.
  assert.equal(queue.types('long', MAC, 6), 'Heron');
  const there = ['Heron', 'Skiff', 'Mill'];
  queue.goes(100, there);
  assert.deepEqual([queue.on('first'), queue.on('linux')], [null, null], 'for two minutes nothing new');
  queue.goes(60);
  assert.deepEqual([queue.on('first'), queue.on('linux')].filter((one) => one !== null).length, 1, 'six of eight are given, so there is room for one of them on two');
  assert.ok(togetherOn(queue.view(), queue.its('Heron')).given <= 8);
  queue.ends('long');
  for (const mark of ['first', 'linux']) if (queue.runOf(mark).begun === null) queue.starts(mark);
  assert.deepEqual([queue.on('first'), queue.on('linux')], ['Skiff', 'Mill']);
  assert.equal(togetherOn(queue.view(), queue.its('Heron')).given, queue.runOf('first').cores + queue.runOf('linux').cores, 'each core is given once');
});

test('a computer hears that its run may start as soon as the one that goes on alone knows of it, also when that one does not say the group', () => {
  const queue = hand(EXACT);
  queue.begins('Heron', 'Skiff');
  queue.says('Heron');
  queue.says('Skiff', { group: { name: called('Desk'), cores: 8, alone: called('Heron') }, cores: 6 });
  queue.hands('ours', { may_go: ['Skiff'], measured: { cores: 2, memory_mb: null, seconds: 600 } });
  const { run } = queue.runOf('ours');
  const starts = (knows: readonly string[]) => queue.says('Heron', {}, [], { knows }).tells.filter((tell) => tell.tell === 'start').map((tell) => [tell.to, tell.run]);
  assert.deepEqual([starts([]), starts([run]), starts([run])], [[], [['Skiff', run]], []], 'not before Heron knows of it, and then once');
});
