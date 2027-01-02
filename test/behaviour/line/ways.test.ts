// A job that its project does in another way on each system: every computer is judged, measured and given it by the way of its own.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { DEFAULTS, newLine, sharesOf, toRent, type Facts, type Handed, type Line, type Rents } from '../../../src/line/offers.ts';
import { changed, read } from '../../../src/line/forms/state.ts';
import { expectedOf, endedOf, standsOf } from '../../../src/telling/domain/line.ts';
import { statusFor } from '../../../src/telling/domain/status.ts';
import { endedForm, readEnded } from '../../../src/telling/forms/ended.ts';
import { statusForm } from '../../../src/telling/forms/status.ts';
import type { CommandWord, Mark } from '../../../src/shared/domain/texts.ts';
import { KNOWS_WAYS, QUEUE_KNOWS_WAYS, TYPED_KNOWS_WAYS } from '../../../src/shared/domain/ways.ts';

type Queue = ReturnType<typeof hand>;
type Asks = NonNullable<Parameters<Queue['hands']>[1]>;
const program = (name: string, version: string | null = '30') => ({ name: called(name), version: version as never });
const needs = (name: string) => ({ name: called(name), least: null });
const KNOWS = program(KNOWS_WAYS, '0');
const LINUX: Partial<Facts> = { system: 'linux', docker: true, programs: [KNOWS, program('git')] };
const MAC: Partial<Facts> = { system: 'macos', docker: false, programs: [KNOWS, program('swift')] };
const ON: NonNullable<Handed['on']> = { linux: { programs: [needs(KNOWS_WAYS), needs('git')], docker: true }, macos: { programs: [needs(KNOWS_WAYS), needs('swift')], docker: false } };
const WAYS: Asks = { command: 'npm run check', needs: { programs: [needs(QUEUE_KNOWS_WAYS)], arm: false, memory: false, docker: false }, on: ON };
/** What is there of each run, and that all of them still do their work. */
const speaks = (queue: Queue, all: Readonly<Record<string, Partial<Facts>>>) => { for (const [name, its] of Object.entries(all)) queue.says(name, its, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark)] : [])); };
function queueOf(all: Readonly<Record<string, Partial<Facts>>>, known: Line['known'] = []) {
  const queue = hand(DEFAULTS, { ...newLine(null), known });
  queue.begins(...Object.keys(all));
  speaks(queue, all);
  return Object.assign(queue, { waits(minutes: number, now = all) { for (let nth = 0; nth < minutes * 2; nth += 1) { queue.pass(30); speaks(queue, now); } } });
}
const why = (queue: Queue, mark = 'a') => queue.stands('Heron').flatMap((one) => one.tell === 'waits' && one.mark === mark ? one.reasons.map((reason) => [reason.on, reason.why, 'program' in reason ? reason.program : null]) : []);
const row = (some: Partial<Line['known'][number]>): Line['known'][number] => ({ project: called('brook/tidebook'), command: 'npm run check' as CommandWord, arm: false, at: 1_000_000_000, seconds: [60], red_seconds: [], cores: [2], given: [2], memory_mb: [1_000], ...some });

test('either system takes it, each for what its own way needs', () => {
  for (const [name, its] of [['Anvil', LINUX], ['Gable', MAC]] as const) {
    const queue = queueOf({ [name]: its });
    queue.hands('a', WAYS);
    assert.equal(queue.on('a'), name);
  }
});
test('a computer lacks only what the way of its system needs', () => {
  const queue = queueOf({ Anvil: { ...LINUX, docker: false }, Gable: { ...MAC, programs: [KNOWS, program('swift', null)] } });
  queue.hands('a', WAYS);
  assert.deepEqual([queue.on('a'), why(queue)], [null, [['Anvil', 'docker', null], ['Gable', 'lacks', 'swift']]]);
});
test('each computer is asked only for the programs of its own way', () => {
  const queue = queueOf({ Anvil: { ...LINUX, programs: [], cores: 0 }, Gable: { ...MAC, programs: [] } });
  queue.hands('a', WAYS);
  const asked = (computer: string) => queue.stands(computer).flatMap((one) => one.tell === 'look-for' ? one.programs : []);
  assert.deepEqual([asked('Gable'), asked('Anvil').includes(called('swift'))], [[KNOWS_WAYS, 'swift'], false]);
});
test('an older computer never gets it, and one that knows it does', () => {
  const older = { ...LINUX, programs: [program('git'), program(KNOWS_WAYS, null)] };
  const queue = queueOf({ Anvil: older });
  queue.hands('a', WAYS);
  const { over } = queue.job('a');
  assert.deepEqual(over?.how === 'did-not-run' && over.reasons, [{ on: 'Anvil', why: 'lacks', program: KNOWS_WAYS, least: null, has: null }]);
  queue.says('Anvil', LINUX);
  queue.hands('b', WAYS);
  assert.equal(queue.on('b'), 'Anvil');
});
test('a job whose ways were lost before this queue heard of it goes to nobody, and the computer where it was typed is named', () => {
  const queue = queueOf({ Anvil: LINUX, Gable: MAC });
  const { on: _, ...older } = WAYS;
  queue.hands('a', older);
  const { over } = queue.job('a');
  assert.deepEqual(over?.how === 'did-not-run' && over.reasons.map((one) => one.why === 'lacks' && one.program), [TYPED_KNOWS_WAYS, TYPED_KNOWS_WAYS]);
});
test('whoever named one system hears that the other is free, whatever the way there needs, and nobody hears it who named none', () => {
  const speaksAlone = (asks: Asks) => {
    const queue = queueOf({ Heron: MAC, Anvil: LINUX });
    for (let nth = 0; nth < 20; nth += 1) { queue.pass(20); queue.says('Heron', MAC); }
    queue.hands('a', { ...asks, measured: { cores: 2, memory_mb: 100, seconds: 300 } });
    return queue.stands('Heron').flatMap((one) => one.tell === 'waits' ? [one.other_system] : []);
  };
  const narrowed: Asks = { ...WAYS, system: 'linux', on: { linux: ON.linux as never } };
  assert.deepEqual(speaksAlone(narrowed), [{ has: 'macos', free: ['Heron'] }]);
  const red: Asks = { ...WAYS, shares: { words: '--share {k}/{n}' as CommandWord, most: 4, only: { n: 4, ks: [1], on: { linux: [1] } } } };
  assert.deepEqual(speaksAlone(red).filter(Boolean), [], 'the queue itself keeps a red share on its system');
});

test('what it takes is learned for each system by itself', () => {
  const all = { Anvil: LINUX, Gable: MAC };
  const queue = queueOf(all);
  const runs = (mark: string, system: 'linux' | 'macos', cores: number, memory_mb: number) => {
    queue.hands(mark, { ...WAYS, system });
    queue.starts(mark); queue.waits(2);
    queue.ends(mark, { how: 'ran', exit: 0 }, { core_seconds: cores * 120, usual_cores: cores, memory_mb } as never);
  };
  runs('a', 'linux', 2, 4_000); runs('b', 'macos', 5, 900);
  assert.deepEqual(queue.state.known.map(({ system, memory_mb }) => [system, memory_mb]), [['linux', [4_000]], ['macos', [900]]]);
});
test('what one system has shown is a guess on the other, and only while that one has shown nothing', () => {
  const wants = (known: Line['known'], its: Partial<Facts>, name: string, asks: Asks = WAYS) => { const queue = queueOf({ [name]: its }, known); queue.hands('a', asks); return queue.runOf('a').wants; };
  const mac = row({ system: 'macos', cores: [5, 5, 5], given: [8, 8, 8], seconds: [60, 60, 60] }), linux = row({ system: 'linux', cores: [2, 2, 2], given: [4, 4, 4], seconds: [60, 60, 60] });
  const unknown = wants([], LINUX, 'Anvil');
  assert.deepEqual([wants([mac, linux], LINUX, 'Anvil'), wants([mac, linux], MAC, 'Gable')], [2, 5]);
  assert.equal(wants([mac], LINUX, 'Anvil'), 5, 'nothing else is known');
  assert.equal(wants([row({ cores: [3, 3, 3], given: [5, 5, 5], seconds: [60, 60, 60] })], LINUX, 'Anvil'), 3, 'also what was learned before the project had ways');
  assert.notEqual(unknown, 5);
  const { on: _, needs: _needs, ...plain } = WAYS;
  assert.equal(wants([mac], LINUX, 'Anvil', plain), unknown, 'a job without ways hears nothing of them');
});
test('the usual time in the status is that of the system where it runs', () => {
  const known = [row({ system: 'linux', seconds: [600], at: 1 }), row({ system: 'macos', seconds: [60], at: 2 })];
  const queue = queueOf({ Anvil: { ...LINUX, cores: 0 } }, known);
  queue.hands('a', WAYS);
  assert.equal(expectedOf(queue.state, queue.job('a')), 60, 'while it waits the last run counts');
});

test('a job whose computer is gone begins on the other system, by what is known of it there', () => {
  const all = { Anvil: LINUX, Gable: { ...MAC, cores: 0 } };
  const queue = queueOf(all, [row({ system: 'linux', cores: [2, 2, 2], given: [4, 4, 4], seconds: [60, 60, 60] }), row({ system: 'macos', cores: [5, 5, 5], given: [8, 8, 8], seconds: [60, 60, 60] })]);
  queue.hands('a', WAYS);
  assert.deepEqual([queue.on('a'), queue.runOf('a').wants], ['Anvil', 2]);
  queue.starts('a');
  queue.waits(10, { Gable: MAC } as never);
  assert.deepEqual([queue.on('a'), queue.runOf('a').wants], ['Gable', 5]);
  queue.starts('a'); queue.ends('a');
  const { over } = queue.job('a');
  assert.deepEqual(over && 'system' in over && [over.on, over.system], ['Gable', 'macos']);
});
test('a program that a run missed on one system is asked of no computer with the other', () => {
  const queue = queueOf({ Anvil: LINUX, Gable: { ...MAC, cores: 1 } });
  queue.hands('before', { system: 'macos' }); queue.starts('before');
  queue.hands('a', WAYS); queue.starts('a');
  queue.ends('a', { how: 'lacks', program: called('pandoc'), exit: 127 });
  assert.deepEqual([queue.job('a').over, queue.job('a').also_needs.map(({ name, system }) => [name, system])], [null, [['pandoc', 'linux']]]);
  queue.ends('before');
  assert.equal(queue.on('a'), 'Gable');
  assert.ok(!queue.stands('Gable').some((one) => one.tell === 'look-for' && one.programs.includes(called('pandoc'))));
});
test('whoever asks for either system takes a green of either, and whoever names one only that of one', () => {
  const queue = queueOf({ Anvil: LINUX, Gable: { ...MAC, cores: 0 } });
  const same = { exactly: 'x' as Mark };
  queue.hands('a', { ...WAYS, ...same }); queue.starts('a'); queue.ends('a');
  queue.hands('b', { ...WAYS, ...same }); queue.hands('c', { ...WAYS, ...same, system: 'macos', on: { macos: ON.macos as never } });
  const { over } = queue.job('b');
  assert.deepEqual(over && 'of' in over && [over.of, over.on, over.system], ['1', 'Anvil', 'linux']);
  assert.notEqual(queue.job('c').over?.how, 'ran');
});

const SHARES: NonNullable<Handed['shares']> = { words: '--share {k}/{n}' as CommandWord, most: 4 };
test('each share goes to either system, and the result says which one ran where', () => {
  const all = { Anvil: { ...LINUX, cores: 2 }, Gable: { ...MAC, cores: 2 } };
  const measured = { cores: 1, memory_mb: null, seconds: 600 };
  const queue = queueOf(all);
  queue.hands('a', { ...WAYS, shares: SHARES, measured });
  const shares = sharesOf(queue.state, queue.job('a'));
  assert.deepEqual(shares.map(({ run }) => run?.on).toSorted(), ['Anvil', 'Anvil', 'Gable', 'Gable']);
  const at = (on: string) => shares.filter(({ run }) => run?.on === on).map(({ share }) => share?.k ?? 0).toSorted();
  const [red] = at('Gable');
  for (const { asks, share, run } of shares) {
    queue.starts(asks.mark);
    queue.ends(asks.mark, { how: 'ran', exit: share?.k === red ? 1 : 0 });
    assert.ok(run);
    queue.move({ what: 'gathered', mark: queue.job('a').asks.mark, k: share?.k ?? 0 });
  }
  const { over } = queue.job('a');
  assert.ok(over && 'exit' in over && over.shares);
  assert.deepEqual([over.exit, over.system, over.shares.on, over.shares.red], [1, undefined, { linux: at('Anvil'), macos: at('Gable') }, [red]]);

  const again = queueOf(all);
  again.hands('b', { ...WAYS, shares: { ...SHARES, only: { n: 4, ks: [1, 3], on: { macos: [3] } } }, measured });
  const [first, third] = [1, 3].map((k) => sharesOf(again.state, again.job('b')).find(({ share }) => share?.k === k));
  assert.deepEqual([first?.asks.system, third?.asks.system, third?.run?.on, Object.keys(third?.asks.on ?? {})], ['any', 'macos', 'Gable', ['macos']]);
});

test('a rented computer may come for the way of Linux, and for no job that is only for a Mac', () => {
  const sizes = { default: { cores: 4, memory_mb: 7_168 }, large: { cores: 8, memory_mb: 16_384 } };
  const rents: Rents = { sizes, lets: { has: () => true }, there: new Map(), came: [], comes: [], pays: null, halts: null, until: null, too_large: [], no_large: false, lacks: new Set(), in_vain: new Map(), aside: new Map([[called('brook/tidebook'), 0]]) };
  const queue = queueOf({ Anvil: { ...LINUX, cores: 1 }, Gable: { ...MAC, cores: 1 } });
  for (const [mark, system] of [['one', 'linux'], ['two', 'macos']] as const) { queue.hands(mark, { system, command: mark }); queue.starts(mark); }
  queue.hands('a', WAYS);
  queue.hands('b', { ...WAYS, system: 'macos', on: { macos: ON.macos as never } });
  const asks = toRent(queue.state, { now: 0, awake: queue.awake, key: '' }, setting({ rents }));
  const [away] = (() => { queue.hands('kept', { ...WAYS, command: 'kept', rent: 'no', to_rented: 'no', on: { ...ON, linux: { programs: [], docker: true, to_rented: 'large' } } as never }); return toRent(queue.state, { now: 0, awake: queue.awake, key: '' }, setting({ rents })).filter(({ mark }) => mark === 'kept'); })();
  assert.deepEqual([away?.not, away?.size], [null, 'large'], 'what its way says holds');
  const of = (name: string) => { const its = asks.find(({ mark }) => mark === name); return [its?.not, its?.programs]; };
  assert.deepEqual([of('a'), of('b')[0]], [[null, [KNOWS_WAYS, 'git']], 'needs-a-mac']);
});
test('the record names the programs of both ways, and no sign', () => {
  const queue = queueOf({ Anvil: LINUX });
  queue.hands('a', { ...WAYS, area: called('Own work') });
  queue.starts('a'); queue.ends('a');
  assert.deepEqual(endedOf(queue.job('a'), { now: 2_000_000_000, awake: 1, key: '' }, null).known?.needs, ['git', 'swift']);
});
test('a queue that begins anew reads all of it back: both ways, what was learned on each, and where it ran', () => {
  const queue = queueOf({ Anvil: LINUX, Gable: MAC });
  for (const mark of ['a', 'b']) { queue.hands(mark, { ...WAYS, system: mark === 'a' ? 'linux' : 'macos', command: mark }); queue.starts(mark); queue.waits(1); queue.ends(mark, { how: 'ran', exit: 1 }, { core_seconds: 60, usual_cores: 1, memory_mb: 100 } as never); }
  queue.hands('c', { ...WAYS, shares: { ...SHARES, only: { n: 4, ks: [3], on: { macos: [3] } } } });
  const puts = changed(null, queue.state).puts.map((row) => JSON.parse(JSON.stringify(row)) as { kind: string; holds: unknown });
  const of = (kind: string) => puts.filter((row) => row.kind === kind).map(({ holds }) => holds);
  const found = read(of('line')[0], { jobs: of('job'), computers: of('computer'), known: of('known-on') });
  assert.deepEqual(of('known'), [], 'an older queue reads these, and would take them for one command');
  assert.ok(found && found !== 'newer' && found.wrong === 0);
  assert.deepEqual(found.line.jobs.map(({ asks: { on }, over }) => [on, over && 'system' in over && over.system]), queue.state.jobs.map(({ asks: { on }, over }) => [on, over && 'system' in over && over.system]));
  assert.deepEqual(found.line.known, queue.state.known);
  assert.deepEqual(found.line.known.map(({ system }) => system), ['linux', 'macos']);
});
test('the status and the record say on which system a job runs or ran, and what it asked for stays as it was', () => {
  const queue = queueOf({ Anvil: LINUX, Gable: { ...MAC, cores: 1 } });
  const { on: _, needs: _needs, ...plain } = WAYS;
  queue.hands('a', { ...WAYS, area: called('Own work') }); queue.hands('plain', { ...plain, system: 'linux', command: 'other' });
  for (const mark of ['a', 'plain']) queue.starts(mark);
  const now = { now: 2_000_000_000, awake: queue.awake, key: '' as never };
  const runs = (self: string | null) => statusForm(statusFor({ self: self === null ? null : called(self), areas: [], steers: self !== null }, standsOf(queue.state, [], now, setting({})))).groups.flatMap((group) => group.runs);
  assert.deepEqual(runs('Heron').map((one) => [one.number, one.on, one.on_system, one.system]), [[1, 'Anvil', 'linux', 'any'], [2, 'Anvil', undefined, 'linux']]);
  for (const mark of ['a', 'plain']) queue.ends(mark);
  const ended = (mark: string) => endedOf(queue.job(mark), now, null, [], queue.state);
  assert.deepEqual(ended('a').known?.runs.map(({ on, onSystem }) => [on, onSystem]), [['Anvil', 'linux']]);
  const form = JSON.parse(JSON.stringify(endedForm(ended('a')))) as { runs?: unknown };
  assert.ok(JSON.stringify(form).includes('"on":"Anvil","on_system":"linux"'));
  assert.deepEqual(readEnded(form), ended('a'));
  assert.ok(!JSON.stringify(endedForm(ended('plain'))).includes('on_system'));
});
test('no job that waits goes through what is known of other commands', () => {
  let looked = 0;
  const others = Array.from({ length: 20 }, (_, nth) => { const one = row({ command: `other ${nth}` as CommandWord }); return Object.defineProperty(one, 'system', { enumerable: true, get() { looked += 1; return 'linux'; } }); });
  const queue = queueOf({ Anvil: { ...LINUX, cores: 1 }, Gable: { ...MAC, cores: 1 } }, others);
  for (let nth = 0; nth < 10; nth += 1) queue.hands(`w${nth}`, { ...WAYS, command: `waits ${nth}` });
  assert.equal(looked, 0, 'each message would cost as much as jobs times commands');
});
