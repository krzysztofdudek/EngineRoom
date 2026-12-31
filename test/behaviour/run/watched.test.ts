import assert from 'node:assert/strict';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { NEW, type Progress } from '../../../src/passage/offers.ts';
import { newRun, overOf, readWatched, writtenWatched, type RunOver, type Watched } from '../../../src/run/offers.ts';
import { isFileName } from '../../../src/shared/domain/texts.ts';
import { watchedOf } from '../../driver/saved.ts';

const NOW = 1_766_800_000_000;
const CUT: Progress = { ...NEW, given: true, begun: 4, ending: true, at: 18_233, by: 'cut', ended: { exit: 143, files: 2 }, files: { came: 1, packed: 4_096, unpacked: 9_344 }, last: { name: given(isFileName, 'report/1.html'), packed: 4_096 } };
/** What stands in the kept example, written once more by hand. */
const SAVED: readonly Watched[] = [
  { progress: CUT, since: NOW, inLine: true, began: NOW + 9_500.25, over: { by: 'cut', at: NOW + 1_210_000 }, ends: { why: 'late', at: NOW + 1_209_501 } },
  { ...newRun(NOW), progress: { ...NEW, given: true, at: 18 } },
];

test('a run that an earlier program kept is read, and written the same way', () => {
  const kept = watchedOf(1);
  assert.deepEqual(kept.map((one) => readWatched(JSON.parse(one))), SAVED);
  assert.deepEqual(SAVED.map((one) => JSON.stringify(writtenWatched(one))), kept);
});

test('a run that is ended as a last resort is kept as one with a full disk, which an earlier program reads', () => {
  const run: Watched = { ...newRun(NOW), ends: { why: 'last-resort', at: NOW + 5 } };
  const { ends } = writtenWatched(run);
  assert.deepEqual(ends, { why: 'full-disk', at: NOW + 5, last: true });
  assert.deepEqual(readWatched(JSON.parse(JSON.stringify(writtenWatched(run)))), run);
});

const WRONG: Readonly<Record<string, readonly unknown[]>> = {
  form: [0, 2, '1', null], progress: [null, {}, { ...CUT, form: 2 }], since: [null, '1', Number.NaN], inLine: [1, null], began: ['1', false],
  over: [{}, 'cut', { by: 'cut' }, { at: 1 }, { by: 'nobody', at: 1 }, { by: 'cut', at: '1' }], ends: [{}, 'late', { why: 'late' }, { at: 1 }, { why: 'tired', at: 1 }, { why: 'late', at: null }],
};
test('a field of a kept run that is missing or wrong is noticed, and an unknown one is passed over', () => {
  const [full] = SAVED as [Watched];
  assert.deepEqual(Object.keys(WRONG).sort(), Object.keys(writtenWatched(full)).sort(), 'every field is tried');
  for (const [field, values] of Object.entries(WRONG)) for (const value of [undefined, ...values]) assert.equal(readWatched({ ...writtenWatched(full), [field]: value }), undefined, `${field}: ${JSON.stringify(value)}`);
  for (const some of [undefined, null, 1, 'text']) assert.equal(readWatched(some), undefined);
  assert.deepEqual(readWatched({ ...writtenWatched(full), note: 'more' }), full);
});

test('how a run ended, from what is kept of it', () => {
  const [itself, cut] = [{ by: 'itself', at: 5 }, { by: 'cut', at: 5 }] as const;
  const [late, hung, full, withdrawn] = [{ why: 'late', at: 4 }, { why: 'hung', at: 4 }, { why: 'full-disk', at: 4 }, { why: 'withdrawn', at: 4 }] as const;
  const run = (progress: Partial<Progress>, more: Partial<Watched> = {}) => overOf({ ...newRun(0), ...more, progress: { ...NEW, given: true, ...progress } });
  const [done, killed] = [{ over: 'whole', begun: 4, by: 'itself', ended: { exit: 3, files: 2 } }, { over: 'whole', begun: 4, by: 'cut', ended: { exit: 143, files: 'no-room' } }] as const;
  const gone = { over: 'worker-gone', begun: 4 } as const;
  const cases: readonly (readonly [string, RunOver | undefined, RunOver | undefined])[] = [
    ['it goes on', run({ begun: 4 }, { ends: late }), undefined],
    ['whole', run(done, { over: itself }), { how: 'whole', cut: null, exit: 3, files: 2 }],
    ['whole, and its limit passed at the last moment', run(done, { over: itself, ends: late }), { how: 'whole', cut: null, exit: 3, files: 2 }],
    ['cut at its limit', run(killed, { over: cut, ends: late }), { how: 'whole', cut: 'late', exit: 143, files: 'no-room' }],
    ['cut because it hung', run(killed, { over: cut, ends: hung }), { how: 'whole', cut: 'hung', exit: 143, files: 'no-room' }],
    ['cut because of a full disk', run(killed, { over: cut, ends: full }), { how: 'whole', cut: 'full-disk', exit: 143, files: 'no-room' }],
    ['cut as a last resort', run(killed, { over: cut, ends: { why: 'last-resort', at: 4 } }), { how: 'whole', cut: 'last-resort', exit: 143, files: 'no-room' }],
    ['ended while its disk filled up', run(done, { over: itself, ends: full }), { how: 'whole', cut: null, exit: 3, files: 2 }],
    ['cut because nobody wants it', run(killed, { over: cut, ends: withdrawn }), { how: 'whole', cut: 'withdrawn', exit: 143, files: 'no-room' }],
    ['not prepared', run({ over: 'not-ready', notReady: { why: 'did-not-prepare', exit: 2 } }), { how: 'not-ready', notReady: { why: 'did-not-prepare', exit: 2 } }],
    ['no code', run({ over: 'left' }), { how: 'no-code' }],
    ['not begun, because it was withdrawn before', run({ over: 'left' }, { ends: withdrawn }), { how: 'ended', why: 'withdrawn' }],
    ['a worker that lied', run({ over: 'broken' }, { ends: late }), { how: 'wrong' }],
    ['lost before it began', run({ over: 'worker-gone' }), { how: 'lost', begun: false }],
    ['lost', run(gone), { how: 'lost', begun: true }],
    ['lost after its command had ended by itself', run(gone, { over: itself, ends: late }), { how: 'lost', begun: true }],
    ['lost after its limit', run(gone, { ends: late }), { how: 'ended', why: 'late' }],
    ['lost after it was cut', run(gone, { over: cut, ends: hung }), { how: 'ended', why: 'hung' }],
    ['lost after nobody wanted it any more', run(gone, { over: itself, ends: withdrawn }), { how: 'ended', why: 'withdrawn' }],
  ];
  for (const [what, is, wanted] of cases) assert.deepEqual(is, wanted, what);
});
