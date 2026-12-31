import assert from 'node:assert/strict';
import test from 'node:test';
import type { Computer, Job, Line, Settings } from '../../../src/line/offers.ts';
import { endedOf, standsOf, tellFor } from '../../../src/telling/domain/line.ts';
import { seesComputer } from '../../../src/telling/domain/sees.ts';
import { isCommandWord } from '../../../src/shared/domain/texts.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { name } from '../../driver/alice.ts';
import { ago, computer, job, line, mark, NOW, run, SETTINGS, waits } from '../../driver/lines.ts';

const stands = (some: Line, waiting: readonly Job[] = [], settings: Settings = SETTINGS) => standsOf(some, waiting.map((one, at) => waits(one, at + 1)), NOW, settings);
const word = (text: string) => given(isCommandWord, text);

const STATES: readonly (readonly [string, Computer, readonly Job[], string, number | null])[] = [
  ['that has a run', computer('Anvil'), [job('1', {}, { run: run('r1', 'Anvil', 60) })], 'works', null],
  ['that has none', computer('Anvil'), [], 'free', null],
  ['heard 60 seconds ago', computer('Anvil', {}, { heard: ago(60).line, heard_at: ago(60).wall }), [], 'free', null],
  ['heard 61 seconds ago', computer('Anvil', {}, { heard: ago(61).line, heard_at: ago(61).wall }), [], 'silent', ago(61).wall],
  ['that said that it goes to sleep', computer('Anvil', { asleep: true }, { heard: ago(900).line, heard_at: ago(900).wall }), [], 'asleep', ago(900).wall],
  ['that has not spoken to this holder', computer('Anvil', {}, { heard: null, heard_at: ago(900).wall }), [], 'silent', ago(900).wall],
];
for (const [what, one, jobs, state, since] of STATES) test(`a computer ${what} is ${state}`, () => {
  const [group] = stands(line([one], jobs)).groups;
  assert.deepEqual([group?.computers[0]?.state, group?.computers[0]?.since], [state, since]);
});
test('while a new holder still listens, nobody is silent', () => {
  const some = line([computer('Anvil', {}, { heard: null, heard_at: ago(900).wall })], [], { listens: ago(10).line });
  assert.deepEqual([stands(some).groups[0]?.computers[0]?.state, stands(some).unusual], ['free', []]);
});
test('of a computer that is silent its load is not known any more, and its disk is as it was', () => {
  const [one] = stands(line([computer('Anvil', {}, { heard: ago(300).line })])).groups[0]?.computers ?? [];
  assert.deepEqual([one?.loadPercent, one?.memoryFreeMb, one?.diskFreeMb], [null, null, 210_000]);
});

test('a computer says of its graphics card whether a job has it, whatever runs on its cores', () => {
  const card = (gpu: boolean, ...jobs: readonly Job[]) => stands(line([computer('Heron', { gpu })], jobs)).groups[0]?.computers[0]?.gpu;
  const on = (gpu: boolean, more: Partial<ReturnType<typeof run>> = {}) => job('1', { gpu }, { run: run('r1', 'Heron', 60, more) });
  assert.deepEqual([card(false), card(true), card(true, on(false)), card(true, on(true)), card(true, on(true, { gone: true })), card(true, job('2', { gpu: true }))], [null, 'free', 'free', 'works', 'free', 'free']);
  const desk = { gpu: true, group: { name: name('Desk'), cores: 12, alone: name('Heron') } };
  const both = stands(line([computer('Heron', desk), computer('Anvil', desk), computer('Mill', { ...desk, gpu: false }), computer('Gable', { gpu: true })], [on(true)])).groups;
  assert.deepEqual(both.flatMap(({ computers }) => computers.map((one) => [one.name, one.gpu])), [['Heron', 'works'], ['Anvil', 'works'], ['Mill', null], ['Gable', 'free']], 'computers with one processor have one card');
});

test('computers that share a processor are one group with the smaller number of cores', () => {
  const desk = (cores: number) => ({ group: { name: name('Desk'), cores, alone: name('Heron') }, cores: 8 });
  const [group, other, ...more] = stands(line([computer('Heron', desk(12)), computer('Anvil'), computer('Mill', desk(10))])).groups;
  assert.deepEqual([group?.name, group?.cores, group?.computers.map((one) => one.name), other?.name, more], ['Desk', 10, ['Heron', 'Mill'], 'Anvil', []]);
});
test('what a brake would do says of which computer its numbers are: of the one that stands for the group', () => {
  const desk = { group: { name: name('Desk'), cores: 8, alone: name('Heron') } };
  const since = ago(60).wall;
  const [group] = stands(line([computer('Heron', desk), computer('Mill', desk)], [], {
    brakes: [{ group: name('Desk'), load: 41, processors: 12, high_from: 0, low_from: null, since, cores: null, stepped: 0 }],
    shortages: [{ group: name('Desk'), free_mb: 4_710, heard: 0, low_from: 0, calm_from: null, held: { from: 0, since, lowest_mb: 4_710 }, spent: false, hour: null }],
  })).groups;
  assert.deepEqual([group?.brake, group?.memoryBrake], [{ of: 'Heron', since, load: 41, processors: 12, cores: null }, { of: 'Heron', since, freeMb: 4_710, acts: false }]);
});
test('a computer that two cards name is named to whoever may see one of the areas', () => {
  const both = line([computer('Anvil', { areas: [name('Own work'), name('Osprey Ferries')] })]);
  const [anvil] = stands(both).groups[0]?.computers ?? [];
  assert.ok(anvil);
  assert.deepEqual(anvil.areas, ['Own work', 'Osprey Ferries']);
  const sees = (...areas: readonly string[]) => seesComputer({ self: null, areas: areas.map(name), steers: false }, anvil);
  assert.deepEqual([sees('Own work'), sees('Osprey Ferries'), sees('Larch Press'), sees()], [true, true, false, false]);
});
test('the tuning can only make the cores less', () => {
  for (const [cores, seen] of [[3, 3], [99, 8]] as const) assert.equal(stands(line([computer('Anvil')]), [], { ...SETTINGS, computers: new Map([[name('Anvil'), { cores }]]) }).groups[0]?.cores, seen);
});
test('what holds a computer back', () => {
  const out = { since: ago(60).wall, until: null, as: null, because: name('the lid is closed soon'), of_group: false, by: null };
  const [group] = stands(line([computer('Anvil', { battery: true, hot: true, memory_short: true, disk_free_mb: 100, cores: null }, { outs: [out] })])).groups;
  assert.deepEqual(group?.limits, ['short-memory', 'short-disk', 'on-battery', 'hot', 'one-at-a-time']);
  const disk = (...free: (number | null)[]) => {
    const shares = free.length > 1 ? { group: { name: name('Desk'), cores: 8, alone: name('Heron') } } : {};
    const [its] = stands(line(free.map((disk_free_mb, at) => computer(at ? 'Mill' : 'Heron', { disk_free_mb, ...shares })))).groups;
    return [its?.limits.includes('short-disk'), its?.onlyOwnJobs];
  };
  assert.deepEqual([2 * 1024 - 1, 2 * 1024, 30 * 1024 - 1, 30 * 1024, null].map((free) => disk(free)), [[true, false], [false, true], [false, true], [false, false], [false, false]], 'as the line itself decides');
  assert.deepEqual([disk(90_000, 22_000), disk(90_000, 100)], [[false, true], [true, false]], 'they share the disk');
  assert.deepEqual(group?.held, [{ by: 'person', why: out.because, until: null, on: null }]);
  assert.deepEqual(stands(line([computer('Anvil', {}, { outs: [{ ...out, until: NOW.now }] })])).groups[0]?.held, [], 'a time that has passed holds nothing');
});
test('a pause that holds for a part of a group says for whom', () => {
  const group = { name: name('Desk'), cores: 8, alone: name('Heron') };
  const pause = { since: ago(60).wall, until: null, as: null, because: null, of_group: false, by: null };
  const held = (...outs: readonly (readonly Computer['outs'][number][])[]) => stands(line(['Heron', 'Mill', 'Fen'].map((one, at) => computer(one, { group }, { outs: outs[at] ?? [] })))).groups[0]?.held.map(({ by, on }) => [by, on]);
  assert.deepEqual(held([pause], [], [pause]), [['person', ['Heron', 'Fen']]]);
  assert.deepEqual(held([pause], [pause], [pause]), [['person', null]]);
  const later = { ...pause, since: ago(30).wall };
  assert.deepEqual(held([pause], [pause], [later]), [['person', ['Heron', 'Mill', 'Fen']]], 'all are out, and not by the same pause');
  assert.deepEqual(held([pause], [pause, later], [pause]), [['person', null]], 'one of its own beside it changes nothing');
  assert.deepEqual(held([pause], [{ ...pause, as: name('Notes') }]), [['person', ['Heron']], ['program', ['Mill']]]);
  assert.deepEqual(held([pause, { ...pause, as: name('Notes') }, { ...pause, as: name('Films') }]), [['person', ['Heron']], ['program', ['Heron']]], 'two programs that hold the same one are told once');
});

test('a run starts, runs, and drags once it takes far longer than usual', () => {
  const known = [{ project: name('brook/tidebook'), command: word('npm test'), arm: false, at: 0, seconds: [100, 120, 110], red_seconds: [900], cores: [], given: [], memory_mb: [] }];
  const state = (one: Partial<ReturnType<typeof run>>, took: number) => stands(line([computer('Anvil')], [job('1', { command: word('npm test') }, { run: run('r1', 'Anvil', took + 5, one) })], { known })).runs[0];
  assert.deepEqual([state({ begun: null, begun_at: null }, 9)?.state, state({}, 420)?.state, state({}, 421)?.state], ['starts', 'runs', 'drags']);
  assert.equal(state({}, 9)?.usualSeconds, 120);
});
test('those that wait stand in the order of the line, with what they wait for', () => {
  const only = job('2', {}, { waited: [{ why: 'one-computer-only', on: name('Anvil'), since: ago(60).line }] });
  const all = [job('1'), only, job('3', {}, { waited: [{ why: 'nobody-can', on: null, since: 0 }] }), job('4', {}, { waited: [{ why: 'listens', on: null, since: 0 }] }), job('5', {}, { waited: [{ why: 'no-free-memory', on: name('Anvil'), since: 0 }] })];
  assert.deepEqual(stands(line([computer('Anvil')], all), all).waits.map(({ number, ahead, why, on }) => [number, ahead, why, on]), [
    [1, 0, 'no-free-cores', null], [2, 1, 'one-computer-only', 'Anvil'], [3, 2, 'nobody-takes-work', null], [4, 3, null, null], [5, 4, 'no-free-memory', 'Anvil'],
  ]);
});
test('a job that a computer began by itself keeps its name', () => {
  assert.equal(stands(line([computer('Heron')], [job('Heron-1', {}, { run: run('r1', 'Heron', 60) })])).runs[0]?.number, 'Heron-1');
});

test('unusual: a computer that is silent while a system inside it speaks, and none that may simply be off', () => {
  const old = { heard: ago(300).line, heard_at: ago(300).wall };
  const [group, small] = [{ name: name('Desk'), cores: 8, alone: name('Heron') }, { memory_mb: 8_000 }];
  const unusual = (...all: readonly Computer[]) => stands(line(all)).unusual;
  const silent = [{ what: 'computer-silent', computer: 'Heron', since: ago(300).wall }];
  const its = computer('Heron', { group }, old);
  assert.deepEqual(unusual(computer('Anvil'), computer('Heron', {}, old), computer('Kettle', { cores: 0 }, old), computer('Mill', { asleep: true }, old)), []);
  assert.deepEqual(unusual(its, computer('Mill', { group, ...small })), silent);
  assert.deepEqual(unusual(its, computer('Mill', { group, ...small }, { back: ago(121).line })), silent);
  assert.deepEqual(unusual(its, computer('Mill', { group, ...small }, { back: ago(119).line })), [], 'both may just have woken');
  assert.deepEqual(unusual(its, computer('Mill', { group, ...small }, old)), []);
  assert.deepEqual(unusual(its, computer('Mill', { group, ...small, asleep: true })), []);
  assert.deepEqual(unusual(computer('Heron', { group }), computer('Mill', { group, ...small }, old)), [], 'a machine is switched off while the computer around it goes on');
  assert.deepEqual(unusual(its, computer('Mill', { group })), [], 'nobody knows which one is around the other');
});
test('unusual: a job that others could take holds the one computer that another job needs, both for 20 minutes', () => {
  const holds = (seconds: number, asks = {}) => job('702', asks, { run: run('r1', 'Heron', seconds) });
  const needs = (seconds: number) => job('705', { system: 'macos' }, { waited: [{ why: 'one-computer-only', on: name('Heron'), since: ago(seconds).line }] });
  const found = (...jobs: Job[]) => stands(line([computer('Heron', { system: 'macos' }), computer('Anvil')], jobs)).unusual.map(({ what }) => what);
  assert.deepEqual(found(holds(1_200), needs(1_200)), ['held-without-need']);
  for (const jobs of [[holds(1_199), needs(1_200)], [holds(1_200), needs(1_199)], [holds(1_200)], [holds(1_200, { system: 'macos' }), needs(1_200)], [holds(1_200, { may_go: 'home' }), needs(1_200)]]) assert.deepEqual(found(...jobs), []);
});

const LOST = run('r1', 'Heron', 500, { begun: null, begun_at: null, ended: ago(400).line, ended_at: ago(400).wall, end: { how: 'silent' } });
const DONE = run('r2', 'Anvil', 300, { begun: ago(290).line, begun_at: ago(290).wall, ended: ago(40).line, ended_at: ago(40).wall, end: { how: 'ran', exit: 1 }, used: { core_seconds: 800, memory_mb: 1_800, still_seconds: null } });
const OVER = { how: 'ran', exit: 1, on: name('Anvil'), run: mark('r2'), of: null, from_memory: false, missing: null, had_company: null, still_seconds: null } as const;
const ENDED = job('412', { command: word('npm test') }, {
  before: [LOST], run: DONE, over: OVER,
  waited: [{ why: 'no-free-cores', on: name('Heron'), since: ago(600).line }, { why: 'no-free-mac', on: null, since: ago(400).line }, { why: 'starts-now', on: null, since: ago(330).line }],
});
test('the record: every try with its place, its start and its end, and each second of the wait', () => {
  const { known, ...bare } = endedOf(ENDED, NOW, 120);
  assert.deepEqual(bare, { job: 412, coresSetAside: 4, typedAt: ago(600).wall, startedAt: ago(290).wall, endedAt: ago(40).wall });
  assert.deepEqual(known?.runs, [
    { run: LOST.run, on: 'Heron', givenAt: ago(500).wall, begunAt: null, endedAt: ago(400).wall, cores: 4, endedBy: 'computer-silent' },
    { run: DONE.run, on: 'Anvil', givenAt: ago(300).wall, begunAt: ago(290).wall, endedAt: ago(40).wall, cores: 4, endedBy: 'itself' },
  ]);
  assert.deepEqual(known?.waited, [{ why: 'no-free-cores', on: 'Heron', seconds: 100 }, { why: 'no-free-mac', on: null, seconds: 70 }, { why: 'starts-now', on: null, seconds: 30 }]);
  assert.deepEqual([known?.cpuSeconds, known?.coresUsed, known?.memoryMb, known?.expectedSeconds, known?.command, known?.exit], [800, 3.2, 1_800, 120, 'npm test', 1]);
});
test('the record: of work that stays at home only numbers and moments', () => {
  for (const asks of [{ may_go: 'home' as const }, { area: null }, { project: null }]) assert.equal(endedOf({ ...ENDED, asks: { ...ENDED.asks, ...asks } }, NOW, null).known, null);
});
test('the record: no path, also not inside a command', () => {
  for (const [text, kept] of [['npm test -- a/b.ts', true], ['cat /home/alice/x', false], ['~/bin/check', false], ['make DIR=/srv', false], ['sh -c "/x"', false]] as const) {
    assert.equal(endedOf({ ...ENDED, asks: { ...ENDED.asks, command: word(text) } }, NOW, null).known?.command, kept ? text : null, text);
  }
});
test('the record: why nobody took a job, and no computer that could never have had it', () => {
  const nobody = job('9', {}, {
    waited: [{ why: 'nobody-can', on: null, since: ago(60).line }],
    over: { how: 'did-not-run', because: 'nobody-can', reasons: [{ on: name('Gable'), why: 'may-not-go' }, { on: name('Anvil'), why: 'silent', since: 1 }, { on: name('Heron'), why: 'lacks', program: name('swift'), least: null, has: null }], stays: null },
  });
  const { known, startedAt } = endedOf(nobody, NOW, null);
  assert.deepEqual([startedAt, known?.how, known?.because, known?.waited], [null, 'did-not-run', 'no-program', [{ why: 'nobody-can', on: null, seconds: 60, nobody: [{ on: 'Anvil', why: 'silent' }, { on: 'Heron', why: 'lacks' }] }]]);
});
test('how long a command usually takes is told of the processor that the job needs', () => {
  const as = (arm: boolean, seconds: number) => ({ project: name('brook/tidebook'), command: word('npm test'), arm, at: 0, seconds: [seconds], red_seconds: [], cores: [], memory_mb: [], given: [] });
  const known = [as(false, 100), as(true, 400)];
  for (const [arm, seconds] of [[false, 100], [true, 400]] as const) {
    const its = job('1', { command: word('npm test'), needs: { programs: [], arm, memory: false, docker: false } }, { run: run('r1', 'Anvil', 60) });
    assert.equal(stands(line([computer('Anvil')], [its], { known })).runs[0]?.usualSeconds, seconds);
  }
});
test('a job that wants quiet is named only to whoever may see it', () => {
  const all = line([computer('Anvil'), computer('Gable', { areas: [name('Osprey Ferries')] })], [job('1'), job('2', { alone: true, typed_on: name('Anvil') }), job('3', { alone: true, typed_on: name('Gable'), area: name('Osprey Ferries'), project: name('osprey/booking') })]);
  const heard = (number: string, project: string, on = 'Anvil') => {
    const reasons = [{ on: name('Anvil'), why: 'needs-quiet', alone: { on: name(on), number: name(number), project: name(project), since: 7 } }];
    const tell = tellFor(all, { self: name('Heron'), areas: [name('Own work')], steers: false }, { ...waits(job('1'), 1), reasons } as Parameters<typeof tellFor>[2]);
    return tell && 'reasons' in tell && tell.reasons.map((one) => 'alone' in one && one.alone);
  };
  assert.deepEqual([heard('2', 'brook/tidebook'), heard('3', 'osprey/booking'), heard('2', 'brook/tidebook', 'Gable')], [[{ on: 'Anvil', number: '2', project: 'brook/tidebook', since: 7 }], [{ on: 'Anvil', number: null, project: null, since: 7 }], [{ on: null, number: '2', project: 'brook/tidebook', since: 7 }]]);
});
test('a computer hears of the other half of a pair only when it may see where that ran', () => {
  const [OWN, HIDDEN] = [name('Own work'), name('Osprey Ferries')];
  const all = line([computer('Heron', { areas: [OWN] }), computer('Anvil', { areas: [OWN] }), computer('Kettle', { areas: [OWN] }), computer('Gable', { areas: [HIDDEN] })], [job('1')]);
  const tell = { ...waits(job('1'), 1), reasons: [{ on: name('Anvil'), why: 'with-its-pair', pair: name('Kettle') }, { on: name('Kettle'), why: 'with-its-pair', pair: name('Gable') }] } as Parameters<typeof tellFor>[2];
  const heard = tellFor(all, { self: name('Heron'), areas: [OWN], steers: false }, tell);
  assert.deepEqual(heard && 'reasons' in heard && heard.reasons, [{ on: 'Anvil', why: 'with-its-pair', pair: 'Kettle' }]);
});
test('a computer hears for which silent one its group waits only when it may see that one', () => {
  const [OWN, HIDDEN] = [name('Own work'), name('Osprey Ferries')];
  const all = line([computer('Heron', { areas: [OWN] }), computer('Anvil', { areas: [OWN] }), computer('Kettle', { areas: [OWN] }), computer('Gable', { areas: [HIDDEN] })], [job('1')]);
  const tell = { ...waits(job('1'), 1), reasons: [['Kettle', 'Anvil'], ['Kettle', 'Gable'], ['Heron', 'Gable']].map(([on, head]) => ({ on: name(on!), why: 'group-waits', head: name(head!) })) } as Parameters<typeof tellFor>[2];
  const heard = tellFor(all, { self: name('Heron'), areas: [OWN], steers: false }, tell);
  assert.deepEqual(heard && 'reasons' in heard && heard.reasons.map((one) => 'head' in one && one.head), ['Anvil', null, 'Gable'], 'the settings of a computer name the head of its own group');
});
test('the record: a result that was given again names its job, and so does one that ran for two', () => {
  for (const [from_memory, names] of [[true, [401, null]], [false, [null, 401]]] as const) {
    const { known } = endedOf({ ...ENDED, before: [], run: null, over: { ...OVER, of: name('401'), from_memory } }, NOW, null);
    assert.deepEqual([known?.fromMemory, known?.runsWith], names);
  }
});
