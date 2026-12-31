import assert from 'node:assert/strict';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { commit, HANDED, mark, name, OVER, RUN, START } from '../../../sim/worlds/two-computers.ts';
import { isContainerNumber, isFileName } from '../../../src/shared/domain/texts.ts';
import { named, newTaken, readLeft, readRan, readTaken, readUnnamed, writtenLeft, writtenRan, writtenTaken, writtenUnnamed, type Left, type Ran, type TakenRun } from '../../../src/talk/offers.ts';
import { newTyped, readTyped, writtenTyped } from '../../../src/talk/forms/typed.ts';
import { rowsOf } from '../../driver/saved.ts';

const NOW = 1_766_800_000_000;
const { tell: _, ...start } = START as Extract<typeof START, { tell: 'start' }>;
const { found: { job }, picture } = HANDED;
assert.ok(picture);
const TYPED = [newTyped(HANDED, NOW), { ...newTyped(HANDED, NOW), number: name('412'), withdrawn: true, over: OVER, over_at: NOW + 60_000, result: RUN }, { ...newTyped(HANDED, NOW), number: name('413'), over_at: NOW, refused: 'not-for-here' as const }];
/** The same as a version kept it that did not say whether the work lies in a repository. */
const UNSAID = TYPED.map((one) => ({ ...one, job: { ...one.job, found: { ...one.job.found, in_repository: null } } }));
const FRESH = newTaken({ tell: 'start', ...start });
const TAKEN: readonly TakenRun[] = [FRESH, {
  ...FRESH, ends: true, up: true, told_at: NOW + 70_000, containers: [given(isContainerNumber, 'c1'.repeat(32))], files: [{ name: given(isFileName, 'report/1.html'), length: 90, runs: false }],
  work: { job, copy: mark('c07be1d4'), packages: picture.packages, code: { store: picture.store, work: picture.work, head: commit('e'), brought: picture.brought, branches: picture.branches }, leaves_nothing: true },
  over: { end: { how: 'ran', exit: 3 }, used: null, printed: 812, files: { count: 1 } },
}];
const LEFT: Left = { at: NOW + 60_000, over: { number: name('412'), how: 'ran', exit: 0, on: OVER.on } };
const RAN: readonly Ran[] = [{ at: NOW + 70_000, end: { how: 'ran', exit: 3 } }, { at: NOW + 70_000, end: { how: 'lost' } }];

/** A version before 0.6.1 did not write why the queue refused the code. */
const BEFORE = '"stays":null,';
const parsed = (all: readonly string[]) => all.map((one) => JSON.parse(one));
test('what an earlier receiver kept of its jobs and runs is read, and written the same way', () => {
  assert.deepEqual([parsed(rowsOf('typed', 1)).map(readTyped), parsed(rowsOf('taken', 1)).map(readTaken), parsed(rowsOf('left', 1)).map(readLeft), parsed(rowsOf('ran', 1)).map(readRan)], [UNSAID.map(writtenTyped), TAKEN.map(writtenTaken), [writtenLeft(LEFT)], RAN.map(writtenRan)]);
  assert.deepEqual(parsed(rowsOf('typed', '1.in a repository')).map(readTyped), TYPED.map(writtenTyped));
  assert.deepEqual([rowsOf('typed', '1.in a repository'), rowsOf('taken', 1), rowsOf('left', 1), rowsOf('ran', 1)], [TYPED.map((one) => JSON.stringify(writtenTyped(one)).replace(BEFORE, '')), TAKEN.map((one) => JSON.stringify(writtenTaken(one))), [JSON.stringify(writtenLeft(LEFT))], RAN.map((one) => JSON.stringify(writtenRan(one)))]);
});

test('a run of which nothing lies here any more says so, and one that says nothing of it has all', () => {
  const [row = ''] = rowsOf('taken', '1.let go');
  const { work, ...its } = TAKEN[1] ?? FRESH;
  const let_go: TakenRun = { ...its, work: work && { ...work, leaves_nothing: false }, files: [], let_go: true };
  assert.deepEqual([readTaken(JSON.parse(row)), readTaken({ ...JSON.parse(row), let_go: 'yes' })], [writtenTaken(let_go), undefined]);
});

test('the marks of what stays here are read, and whoever reads an answer finds the names, whatever stands in them', () => {
  const [first, other] = [name('unnamed-0123456789abcdefghij'), name('unnamed-k123456789abcdefghij')];
  const marks = new Map([[first, name('Osprey')], [other, name('/srv/tools/"tide"')]]);
  const [row = ''] = rowsOf('unnamed', 1);
  assert.deepEqual([row, readUnnamed(JSON.parse(row))], [JSON.stringify(writtenUnnamed(marks)), writtenUnnamed(marks)]);
  const said = (one: string, second: string) => ({ reasons: [{ program: one, least: null }], text: `${second}, and unnamed-9999999999999999999z` });
  assert.deepEqual(named(said(other, first), marks), said('/srv/tools/"tide"', 'Osprey'));
  const many = new Map(Array.from({ length: 300 }, (_, nth) => [name(`m${nth}`), name(`n${nth}`)]));
  assert.deepEqual([writtenUnnamed(many).names.length, writtenUnnamed(many).names.at(-1)?.name], [200, 'n299'], 'the oldest go first');
});

test('a job that was written down before there was a session opens without one', () => {
  const [old] = rowsOf('typed', 1).map((line) => readTyped(JSON.parse(line.replace(/,"session":"[^"]*"/, ''))));
  assert.equal(old?.job.typed.session, null);
});

test('a field of them that is missing or wrong is noticed, and an unknown one is passed over', () => {
  for (const [read, full] of [[readTyped, writtenTyped(TYPED[1] ?? newTyped(HANDED, NOW))], [readTaken, writtenTaken(TAKEN[1] ?? FRESH)], [readLeft, writtenLeft(LEFT)], [readRan, writtenRan(RAN[0] ?? { at: NOW, end: { how: 'lost' } })], [readUnnamed, writtenUnnamed(new Map())]] as const) {
    assert.deepEqual(read({ ...full, note: 'more' }), full);
    for (const field of Object.keys(full)) for (const wrong of [undefined, 'x\n', -1, {}, [null]]) assert.equal(read({ ...full, [field]: wrong }), undefined, `${field}: ${JSON.stringify(wrong)}`);
    for (const some of [undefined, null, 1, 'text']) assert.equal(read(some), undefined);
  }
});
