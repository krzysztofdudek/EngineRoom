import assert from 'node:assert/strict';
import test from 'node:test';
import type { Name } from '../../../src/shared/domain/texts.ts';
import type { Sees } from '../../../src/telling/domain/sees.ts';
import type { Held, Job, Stands, Unusual } from '../../../src/telling/domain/stands.ts';
import { statusFor } from '../../../src/telling/domain/status.ts';
import { rentForm } from '../../../src/telling/forms/rented.ts';
import { statusForm } from '../../../src/telling/forms/status.ts';
import { alone, at, CLIENT, computer, DESK, GABLE, job, name, runs, STANDS, TILL, waits } from '../../driver/alice.ts';

const told = (sees: Sees, more: Partial<Stands> = {}) => statusForm(statusFor(sees, { ...STANDS, ...more }));
const OWN = name('Own work');
const LOOKS: Sees = { ...DESK, steers: false };
const STRANGER: Sees = { self: null, areas: [], steers: false };
/** All that only the area of the client and of Till may read. */
const SECRET = /osprey|Osprey|Booking|till\/|Till|Figures|Skiff|carol/;

test('whoever may look and not steer reads no word of another area, only how many jobs and cores', () => {
  const status = told(LOOKS);
  assert.doesNotMatch(JSON.stringify(status), /osprey|Booking|till\/|Figures|Skiff|Gable/);
  assert.deepEqual(status.groups.slice(2), [2, 2].map((given) => ({ name: null, cores: 4, given, held: null, limits: null, only_own_jobs: null, processors: 12, used_cores: null, used_by_jobs: null, ceiling: 4, used_at: null, mode: null, computers: [], runs: [], hidden: { jobs: 1, cores: 2, computers: 1, gpu_jobs: 0 } })));
  assert.equal(status.waiting_hidden, 1);
});
test('whoever may steer reads the name of a group to take out, and still no job of it', () => {
  const status = told(DESK);
  assert.deepEqual(status.groups.map((one) => one.name), ['Anvil', 'Heron', 'Gable', 'Skiff']);
  assert.doesNotMatch(JSON.stringify(status), /osprey|Booking|till\/|Figures/);
});
test('the project of a rented computer that stays empty is read by whoever may steer, and by nobody else', () => {
  const { rented } = STANDS;
  assert.ok(rented);
  const empty = { project: name('osprey/till'), since: at('12:00:00'), until: null, minutes: 0, money_ends: false };
  const stands: Stands = { ...STANDS, rented: { ...rented, more: { ...rented.more, each: [{ name: name('Rented 1'), state: 'free', leaves: false, empty }] } } };
  const each = (sees: Sees) => JSON.parse(JSON.stringify(rentForm(statusFor(sees, stands)).rented?.each)) as unknown;
  assert.deepEqual(each(DESK), [{ name: 'Rented 1', state: 'free', leaves: false, empty: { project: 'osprey/till', since: new Date(empty.since).toISOString().replace('.000', ''), until: null, minutes: 0, money_ends: false } }]);
  assert.deepEqual(each(LOOKS), [{ name: 'Rented 1', state: 'free', leaves: false }]);
});
test('a computer of the client reads its own jobs, no other computer and no money', () => {
  const status = told(GABLE);
  assert.deepEqual(status.groups.map((one) => [one.name, one.runs.map(({ title }) => title)]), [[null, []], [null, []], ['Gable', ['Booking form']], [null, []]]);
  assert.doesNotMatch(JSON.stringify(status), /brook|Tides|Harbour|Anvil|Heron|Rented|Skiff/);
  assert.deepEqual([status.rented, status.unusual, status.waiting, status.waiting_hidden], [null, [], [], 3]);
});
test('a key without an area reads no name at all', () => {
  assert.doesNotMatch(JSON.stringify(told(STRANGER)), new RegExp(`${SECRET.source}|brook|Tides|Harbour|Anvil|Heron|Gable`));
});
test('work whose card says nothing is not even counted, and its cores are given', () => {
  const quiet = STANDS.runs.map((one) => one.area === CLIENT.area ? { ...one, outside: 'nothing' as const } : one);
  const [, , gable] = told(DESK, { runs: quiet, waits: [{ ...waits(job(484, 'Gable', name('osprey/booking'), null, '12:09:30', CLIENT), 2), outside: 'nothing' }] }).groups;
  assert.deepEqual([gable?.given, gable?.hidden], [2, { jobs: 0, cores: 0, computers: 1, gpu_jobs: 0 }]);
  assert.equal(told(DESK, { waits: [{ ...waits(job(484, 'Gable', null, null, '12:09:30', CLIENT), 2), outside: 'nothing' }] }).waiting_hidden, 0);
});
test('work whose card says all is shown to everybody', () => {
  assert.equal(told(DESK, { waits: [{ ...waits(job(484, 'Skiff', name('till/figures'), null, '12:09:30', TILL), 2), outside: 'all' }] }).waiting[0]?.project, 'till/figures');
});
test('a job on a graphics card that the reader may not see is counted there, and a hidden computer does not say that it has one', () => {
  const groups = STANDS.groups.map((one) => one.name === 'Gable' ? { ...one, computers: one.computers.map((its) => ({ ...its, gpu: 'works' as const })) } : one);
  const its = runs(job(480, 'Gable', name('osprey/booking'), name('Booking form'), '12:07:00', { ...CLIENT, gpu: true }), 'Gable', '12:07:05', 0);
  const [, , gable] = told(LOOKS, { groups, runs: [its] }).groups;
  assert.deepEqual([gable?.computers, gable?.hidden], [[], { jobs: 1, cores: 0, computers: 1, gpu_jobs: 1 }]);
  assert.deepEqual([told(GABLE, { groups, runs: [its] }).groups[2]?.computers[0]?.gpu, told(GABLE, { groups, runs: [its] }).groups[2]?.hidden.gpu_jobs], ['works', 0]);
});
const OWN_WORK = { ...CLIENT, area: OWN };
const ANVIL: Sees = { self: name('Anvil'), areas: [OWN], steers: false };
test('work without an area is counted for everybody but the computer where it was typed', () => {
  const [stays, next] = [500, 501].map((number) => job(number, 'Anvil', null, null, '12:01:00', { area: null, stays: true })) as [Job, Job];
  const told500 = (sees: Sees) => { const { groups: [anvil], waiting, waiting_hidden } = told(sees, { runs: [runs(stays, 'Anvil', '12:01:05', 1)], waits: [waits(next, 0)] }); return [anvil?.runs.map(({ number }) => number), anvil?.hidden.jobs, anvil?.given, waiting.map(({ number }) => number), waiting_hidden]; };
  assert.deepEqual(told500(ANVIL), [[500], 0, 1, [501], 0]);
  for (const sees of [DESK, { ...ANVIL, self: name('Heron') }, { self: name('Heron'), areas: 'all', steers: true } as const, STRANGER]) assert.deepEqual(told500(sees), [[], 1, 1, [], 1]);
});
test('what was typed on a computer is shown there whatever its card says, and shows nothing else of that area', () => {
  for (const outside of ['nothing', 'counts'] as const) {
    const theirs = (number: number, typedOn: string) => job(number, typedOn, name('osprey/booking'), name('Booking form'), '12:07:00', { ...CLIENT, outside });
    const more = { runs: [runs(theirs(510, 'Anvil'), 'Gable', '12:07:05', 1), runs(theirs(511, 'Gable'), 'Gable', '12:07:05', 2)], waits: [waits(theirs(512, 'Anvil'), 0, { why: 'one-computer-only', on: name('Gable'), reasons: [{ on: name('Gable'), why: 'cores', program: null, tuned: null, keptMb: null, alone: null, cores: { needs: 4, free: 1 } }] }), waits(theirs(513, 'Gable'), 1)] };
    const { groups, waiting, waiting_hidden } = told(ANVIL, more);
    assert.deepEqual(groups.flatMap((one) => one.runs.map(({ number }) => number)), [510]);
    assert.deepEqual(groups[2], { ...groups[2], name: null, given: 3, computers: [], held: null, limits: null, only_own_jobs: null, hidden: outside === 'counts' ? { jobs: 1, cores: 2, computers: 1, gpu_jobs: 0 } : { jobs: 0, cores: 0, computers: 1, gpu_jobs: 0 } });
    assert.deepEqual([waiting.map(({ number, on, reasons }) => [number, on, reasons]), waiting_hidden], [[[512, null, []]], outside === 'counts' ? 1 : 0]);
  }
});
test('which job wants nothing beside it is told as far as the reader may see that job, and since when to everybody', () => {
  const alone = (typedOn: string, whose: typeof OWN_WORK | typeof CLIENT) => ({ ...whose, on: name('Anvil'), typedOn: name(typedOn), number: 510, project: name('osprey/booking'), since: at('12:07:05') });
  const of = (its: ReturnType<typeof alone>) => told(ANVIL, { waits: [waits(job(512, 'Anvil', name('brook/tidebook'), null, '12:08:00'), 0, { reasons: [{ on: name('Anvil'), why: 'needs-quiet', program: null, tuned: null, keptMb: null, cores: null, alone: its }] })] }).waiting[0]?.reasons[0]?.alone;
  const [whole, hidden] = [{ on: 'Anvil', number: 510, project: 'osprey/booking', since: '2027-04-14T12:07:05Z' }, { on: 'Anvil', number: null, project: null, since: '2027-04-14T12:07:05Z' }];
  assert.deepEqual([of(alone('Heron', OWN_WORK)), of(alone('Gable', CLIENT)), of(alone('Anvil', CLIENT))], [whole, hidden, whole]);
  assert.deepEqual(of({ ...alone('Heron', OWN_WORK), on: name('Gable') }), { ...whole, on: null }, 'nor is a computer named that the reader may not see');
});
test('a job that the reader may see, on a computer that they may not, says no name of that computer', () => {
  const [mine, group] = [runs(job(510, 'Anvil', name('brook/tidebook'), null, '12:07:00'), 'Gable', '12:07:05', 1), STANDS.groups.find((one) => one.name === 'Gable')];
  assert.ok(group);
  const on = (sees: Sees, called: string) => told(sees, { groups: [{ ...group, name: name(called) }], runs: [mine] }).groups[0]?.runs.map((one) => one.on);
  assert.deepEqual([on(LOOKS, 'Gable'), on(DESK, 'Desk'), on(DESK, 'Gable'), on(GABLE, 'Desk')], [[null], [null], ['Gable'], []]);
  assert.deepEqual(on({ ...GABLE, areas: [...GABLE.areas, OWN] as Name[] }, 'Desk'), ['Gable']);
  assert.deepEqual(told(DESK).rented?.runs.map((one) => one.on).slice(0, 1), ['Rented 1'], 'a rented computer is nobody\'s secret');
});
test('a wait for one hidden computer says no name of it', () => {
  const one = { ...waits(job(481, 'Anvil', name('brook/tidebook'), null, '12:08:00'), 0), why: 'one-computer-only' as const, on: name('Skiff') };
  assert.deepEqual([LOOKS, DESK].map((sees) => told(sees, { waits: [one] }).waiting[0]?.on), [null, 'Skiff']);
});

const HELD = { by: 'person' as const, why: name('the audit of Osprey Ferries'), until: null, on: null };
test('why a hidden computer is held is said to nobody, but that it is held to whoever steers', () => {
  const groups = [{ ...alone(computer('Gable', CLIENT.area), 4), held: [HELD] }];
  assert.deepEqual([GABLE, DESK, LOOKS].map((sees) => told(sees, { groups }).groups[0]?.held), [[HELD], [{ ...HELD, why: null }], null]);
});
test('of a pause that holds for a part of a group only the names are told that the reader may see, and why it is with them', () => {
  const [HERON, HIDDEN] = [name('Heron'), name('Gable')];
  const group = { ...alone(computer('Heron', OWN), 12), name: name('Desk'), computers: [computer('Heron', OWN), computer('Gable', CLIENT.area)] };
  const held = (on: Held['on']) => told(DESK, { groups: [{ ...group, held: [{ ...HELD, on }] }] }).groups[0]?.held?.map((one) => [one.on, one.why === null]);
  assert.deepEqual([held([HERON]), held([HIDDEN]), held(null)], [[[[HERON], false]], [[[], true]], [[null, false]]]);
});
test('of a group with a hidden computer the name is told, and that one is counted', () => {
  const groups = [{ ...alone(computer('Heron', name('Own work')), 12), name: name('Desk'), computers: [computer('Heron', name('Own work')), computer('Gable', CLIENT.area)] }];
  const [desk] = told(DESK, { groups }).groups;
  assert.deepEqual([desk?.name, desk?.computers.map((one) => one.name), desk?.hidden], ['Desk', ['Heron'], { jobs: 1, cores: 2, computers: 1, gpu_jobs: 0 }]);
  const unusual: Unusual[] = [{ what: 'computer-silent', computer: name('Gable'), since: at('11:21:00') }];
  assert.equal(told(DESK, { groups, unusual }).unusual[0]?.computer, null, 'a hidden one inside a group is not called');
});
test('whoever sees only the virtual machine of a group reads no number of the computer around it', () => {
  const [machine, around] = [computer('Kettle', OWN), computer('Gable', CLIENT.area)];
  const brakes = (of: string) => ({ brake: { of: name(of), since: at('12:05:00'), load: 41, processors: 10, cores: null }, memoryBrake: { of: name(of), since: at('12:05:00'), freeMb: 4_710, acts: false } });
  const group = (of: string) => told(LOOKS, { groups: [{ ...alone(machine, 4), name: name('Desk'), computers: [machine, around], ...brakes(of) }], runs: [], waits: [] }).groups[0];
  assert.deepEqual([group('Gable')?.name, group('Gable')?.computers.map((one) => one.name)], ['Desk', ['Kettle']]);
  assert.deepEqual([group('Gable')?.brake, group('Gable')?.memory_brake], [undefined, undefined]);
  assert.deepEqual([group('Kettle')?.brake?.load, group('Kettle')?.memory_brake?.free_mb], [41, 4_710]);
});
