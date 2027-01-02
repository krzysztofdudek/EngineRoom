import assert from 'node:assert/strict';
import test from 'node:test';
import { apartFrom, leadersOf, leftOf, SYSTEM, type Told } from '../../../src/run/domain/kin.ts';
import { doorOf, isWaitingAt, jobsIn, noteOf, readNote, workedOn } from '../../../src/run/domain/waits.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';

const FOLDER = '/srv/work/tides';
/** The number that a process has and the one that the system gives it only once are the same here, plus a thousand. */
const told = (start: number, by: number, more: Partial<Told> = {}): Told => ({
  number: start + 1_000, start, by, parent: by + 1_000, words: ['x'], coalition: 7, processes: start + 1_000, session: start + 1_000, file: '/bin/x', folder: FOLDER, tmpdir: '/tmp/of-the-person', terminal: false, ...more,
});
const [shell, worker] = [told(40, SYSTEM), told(50, 40)];
const known = (start: number) => ({ number: start + 1_000, start });
const orphan = (more: Partial<Told> = {}) => told(70, SYSTEM, more);

test('on a Mac only the line of parents, and a group that the job has led, show what a job in the own folder has left', () => {
  const table: readonly (readonly [what: string, one: Told, expected: boolean, more?: { others?: readonly Told[]; known?: readonly { number: number; start: number }[]; gone?: boolean }])[] = [
    ['the worker', worker, true],
    ['a child', told(60, 50), true],
    ['a child when the worker has gone', told(60, 50), true, { gone: true }],
    ['the child of one that is known and has gone', told(70, 60), true, { known: [known(60)], gone: true }],
    ['one that has lost its parent and stands in the session of the worker', orphan({ session: 1_050 }), true, { gone: true }],
    ['one in the group of a program that is known and has gone', orphan({ processes: 1_060 }), true, { known: [known(60)], gone: true }],
    ['one that is known itself', orphan(), true, { known: [known(70)], gone: true }],
    ['whoever typed it', shell, false],
    ['another program of whoever typed it, in the same folder with the same variables', told(70, 40), false],
    ['one that has lost its parent, in the same folder with the same variables and from the same terminal', orphan(), false, { gone: true }],
    ['one in a group whose number belongs to a stranger now', orphan({ processes: 1_060 }), false, { others: [told(61, 40, { number: 1_060 })], known: [known(60)] }],
    ['one in such a group from another terminal', orphan({ processes: 1_060, coalition: 8 }), false, { known: [known(60)] }],
  ];
  for (const [what, one, expected, { others = [], known: its = [], gone = false } = {}] of table) {
    const all = [told(SYSTEM, 0), shell, ...gone ? [] : [worker], ...others].filter(({ start }) => start !== one.start).concat(one);
    const left = leftOf(all, all, worker, its);
    assert.equal(left.includes(one), expected, what);
    assert.equal(left.includes(worker), !gone, what);
  }
  const other = told(90, 40, { number: worker.number });
  assert.deepEqual(leftOf([shell, other], [shell, other], worker, []), [], 'the number of the worker belongs to another one');
});

test('a receiver that descends from a job is none of its programs, and neither is what it has started', () => {
  const [command, receiver, asks, starts] = [told(60, 50), told(70, 60), told(80, 70), told(90, 80)];
  const beside = told(100, 60);
  const all = [shell, worker, command, receiver, asks, starts, beside];
  const left = leftOf(all, all, worker, []);
  assert.deepEqual(left, [worker, command, receiver, asks, starts, beside]);
  assert.deepEqual(apartFrom(left, all, all, receiver.number), [worker, command, beside]);
  assert.deepEqual(apartFrom(left, all, all, shell.number), left, 'whoever is not of the job has nothing in it');
  assert.deepEqual(apartFrom(left, all, all, 9), left);
});

test('a note names those that lead a group in which one of the job still stands', () => {
  assert.deepEqual(leadersOf([worker, told(60, 50)], []), [known(50), known(60)]);
  assert.deepEqual(leadersOf([told(60, 50, { processes: 1_050, session: 1_050 })], [known(50), known(55)]), [known(50)]);
  assert.deepEqual(leadersOf([told(60, 50, { processes: 1_002, session: 1_002 })], []), []);
});

test('the worker of a job is known by its door, and only as long as it leads its session', () => {
  const job = 'c07be1d4' as Mark;
  const door = doorOf('/srv/doors', job);
  assert.deepEqual([door, noteOf('/srv/doors', job)], ['/srv/doors/c07be1d4.waits', '/srv/doors/c07be1d4.worker']);
  const table: readonly (readonly [words: readonly string[], session: number, expected: boolean])[] = [
    [['node', 'worker.ts', door], 1_050, true], [['node', 'worker.ts', door], 1_040, false], [['cat', door, '-'], 1_050, false], [['node', `${door}2`], 1_050, false], [[], 1_050, false],
  ];
  for (const [words, session, expected] of table) assert.equal(isWaitingAt(door)({ words, session, number: 1_050 }), expected, words.join(' '));
  assert.deepEqual(jobsIn(['c07be1d4.waits', 'c07be1d4.worker', 'a1.worker', 'a2.plist', 'No Mark.waits', '.waits', 'x']), ['c07be1d4', 'a1']);
});

test('a note counts only when it is whole and of this start of the computer', () => {
  const note = { boot: 'b1', worker: { number: 1_050, start: 50, coalition: 7 }, leaders: [known(60)] };
  assert.deepEqual(readNote(JSON.stringify(note), 'b1'), note);
  const bad: readonly (string | null)[] = [
    null, '', 'null', '7', '{}', JSON.stringify(note).slice(0, -5), JSON.stringify({ ...note, boot: 'b0' }), JSON.stringify({ ...note, worker: known(50) }), JSON.stringify({ ...note, worker: null }),
    JSON.stringify({ ...note, leaders: {} }), JSON.stringify({ ...note, leaders: [{ number: 1_060 }] }), JSON.stringify({ ...note, leaders: [{ number: -1, start: 60 }] }),
  ];
  for (const text of bad) assert.equal(readNote(text, 'b1'), undefined, String(text));
});

test('what a job has used never becomes less, also when the system forgets a part of it', () => {
  let worked = { seen: 0, lost: 0 };
  const all = [5, 9, 4, 6, 0].map((now) => { worked = workedOn(worked, now); return worked.seen + worked.lost; });
  assert.deepEqual(all, [5, 9, 9, 11, 11]);
});
