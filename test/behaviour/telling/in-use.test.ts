import assert from 'node:assert/strict';
import test from 'node:test';
import type { Computer, Job, Settings } from '../../../src/line/offers.ts';
import { standsOf } from '../../../src/telling/domain/line.ts';
import type { Sees } from '../../../src/telling/domain/sees.ts';
import { statusFor } from '../../../src/telling/domain/status.ts';
import { statusForm } from '../../../src/telling/forms/status.ts';
import { CLIENT, DESK, name } from '../../driver/alice.ts';
import { ago, computer, job, line, mark, NOW, run, SETTINGS } from '../../driver/lines.ts';

const OWN = name('Own work');
/** What the entry of the first group says of its processor: all its cores, those in use, those that jobs use, those that jobs may have, and when it was measured. */
function told(computers: readonly Computer[], jobs: readonly Job[] = [], sees: Sees = DESK, settings: Settings = SETTINGS) {
  const [group] = statusForm(statusFor(sees, standsOf(line(computers, jobs), [], NOW, settings))).groups;
  assert.ok(group);
  return [group.processors, group.used_cores, group.used_by_jobs, group.ceiling, group.used_at];
}
const AT = '2027-04-14T12:09:58Z';
const there = (called: string, gpu = false) => ({ there: [{ run: mark(called), mark: mark('m1'), begun: true, cores: 4, alone: false, gpu, most_seconds: 1_800, core_seconds: 60, memory_mb: 900 }] });
const works = (called: string, on: string, more: Partial<Job> = {}) => job('1', {}, { run: run(called, on, 60), ...more });
const silent = { heard: ago(300).line, heard_at: ago(300).wall };

test('a computer says what all on it uses and what its jobs use of that, as it was measured last and not on an average', () => {
  const average = { outside: { cores: 1, memory_mb: null }, used: { cores: 2, memory_mb: null } };
  assert.deepEqual(told([computer('Anvil', { used_cores: 9.5, outside_cores: 3.2 }, { ...average, ...there('r1') })], [works('r1', 'Anvil')]), [12, 9.5, 6.3, 8, AT]);
  assert.deepEqual(told([computer('Anvil', { used_cores: 0, outside_cores: 0 })]), [12, 0, 0, 8, AT], 'nothing is a measurement too');
});
test('a job on the graphics card counts with what it uses of the processor', () => {
  assert.deepEqual(told([computer('Anvil', { gpu: true, used_cores: 2.4, outside_cores: 0.6 }, there('r1', true))], [job('1', { gpu: true }, { run: run('r1', 'Anvil', 60, { cores: 0 }) })]), [12, 2.4, 1.8, 8, AT]);
});

const SHARES = { group: { name: name('Desk'), cores: 10, alone: name('Heron') } };
/** A Mac on which 9.1 of 14 cores are in use, 7 of them by its virtual machines. */
const mac = (facts: Partial<Computer['facts']> = {}, more: Partial<Computer> = {}) => computer('Heron', { ...SHARES, system: 'macos', cores: 13, processors: 14, memory_mb: 48_000, used_cores: 9.1, outside_cores: 8.3, inside_cores: 7, ...facts }, { ...there('r3'), ...more });
const mill = (facts: Partial<Computer['facts']> = {}, more: Partial<Computer> = {}) => computer('Mill', { ...SHARES, cores: 13, processors: 14, memory_mb: 32_000, used_cores: 5.2, outside_cores: 1, ...facts }, { ...there('r1'), ...more });
const fen = (facts: Partial<Computer['facts']> = {}, more: Partial<Computer> = {}) => computer('Fen', { ...SHARES, cores: 6, processors: 8, memory_mb: 16_000, used_cores: 1.4, outside_cores: 1.4, ...facts }, more);

test('of computers that share a processor the one around the others says what all use, and nothing stands in it twice', () => {
  assert.deepEqual(told([mill(), mac(), fen()]), [14, 9.1, 5, 10, AT], '0.8 on the Mac itself and 4.2 on Mill');
  assert.deepEqual(told([mill({ used_cores: 12, outside_cores: 0 }), mac(), fen()]), [14, 9.1, 9.1, 10, AT], 'they do not measure at the same moment, and a part is never more than all');
  assert.deepEqual(told([mac({}, { heard_at: ago(9).wall }), mill()])[4], '2027-04-14T12:09:51Z', 'the moment is that of the whole');
  const other = { ...SHARES, group: { ...SHARES.group, alone: name('Mill') } };
  assert.deepEqual(told([mill(other), mac(other)]).slice(1, 3), [9.1, 5], 'whichever of them goes on alone while the queue is silent');
});
test('while the computer around the others is silent, sleeps, or has not said it, nobody says what is in use', () => {
  const unknown = [14, null, null, 10, null];
  assert.deepEqual(told([mac({}, silent), mill(), fen()]), unknown);
  assert.deepEqual(told([mac({ asleep: true }), mill(), fen()]), unknown);
  assert.deepEqual(told([mac({ used_cores: null, outside_cores: null, inside_cores: null }), mill(), fen()]), unknown, 'its first word, or an earlier version');
  assert.deepEqual(told([mill(), fen()]), unknown, 'nobody has ever heard of the one around them');
  assert.deepEqual(told([computer('Anvil', {}, silent)]), [12, null, null, 8, null]);
  assert.deepEqual(told([computer('Anvil', { used_cores: 3, outside_cores: 1 }, silent)]), [12, null, null, 8, null], 'what it said last is no news');
  assert.deepEqual(told([computer('Anvil', { used_cores: 3, outside_cores: null })]), [12, null, null, 8, null]);
});
test('while a machine with jobs cannot be measured, nothing is said, and one without jobs is in the way of nothing', () => {
  const unknown = [14, null, null, 10, null];
  assert.deepEqual(told([mac(), mill({}, silent), fen()], [works('r1', 'Mill')]), unknown, 'it is silent');
  assert.deepEqual(told([mac(), mill({}, silent), fen()]), unknown, 'and nobody here knows its job');
  assert.deepEqual(told([mac(), mill({ used_cores: null, outside_cores: null }), fen()], [works('r1', 'Mill')]), unknown, 'it does not say it');
  assert.deepEqual(told([mac(), mill(), fen({}, silent)]), [14, 9.1, 5, 10, AT]);
  assert.deepEqual(told([mac(), mill(), fen({ used_cores: null, outside_cores: null })]), [14, 9.1, 5, 10, AT]);
  const goesOn = { ...SHARES, group: { ...SHARES.group, alone: name('Fen') } };
  assert.deepEqual(told([mac(goesOn), mill(goesOn), fen(goesOn, silent)]), unknown, 'the one that goes on alone may have begun a job of which nobody heard');
});
test('jobs may have the lowest of what the computers, their group, the tuning and the processor allow', () => {
  const ceiling = (computers: readonly Computer[], cores?: number) => told(computers, [], DESK, cores === undefined ? SETTINGS : { ...SETTINGS, computers: new Map(computers.map((one) => [one.name, { cores }])) })[3];
  assert.deepEqual([ceiling([computer('Anvil')]), ceiling([computer('Anvil')], 3), ceiling([computer('Anvil', { cores: 8, processors: 4 })])], [8, 3, 4]);
  assert.deepEqual([ceiling([mac(), mill()]), ceiling([mac(), mill()], 4)], [10, 8]);
  assert.equal(ceiling([computer('Anvil', { cores: null })]), 12, 'one job at a time may have all of them');
});
test('whoever may not see the computer that measured it does not learn what it does', () => {
  const [ours, theirs] = [{ areas: [OWN] }, { areas: [CLIENT.area] }];
  const looks: Sees = { self: null, areas: [OWN], steers: false };
  assert.deepEqual(told([mac(theirs), mill(ours)], [], looks), [14, null, null, 10, null]);
  assert.deepEqual(told([mac(theirs), mill(ours)], [], { ...looks, steers: true }), [14, null, null, 10, null]);
  assert.deepEqual(told([mac(ours), mill(theirs)], [], looks), [14, 9.1, 5, 10, AT], 'jobs of other areas are a number in it');
  assert.deepEqual(told([mac(theirs)], [], looks), [14, null, null, 10, null]);
});
