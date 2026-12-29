import assert from 'node:assert/strict';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { NEW, readKept, written, type Progress } from '../../../src/passage/offers.ts';
import { isContainerNumber, isFileName } from '../../../src/shared/domain/texts.ts';
import { progressesOf } from '../../driver/saved.ts';

const NO_FILES = { came: 0, packed: 0, unpacked: 0 };
/** What stands in the kept examples, written once more by hand. */
const SAVED: readonly Progress[] = [
  { given: true, begun: 4, ending: true, at: 18_233, containers: { came: 2, last: given(isContainerNumber, '4be1c07d'.repeat(8)) }, notReady: null, by: 'cut', ended: { exit: 143, files: 3 }, files: { came: 2, packed: 5_210, unpacked: 9_344 }, last: { name: given(isFileName, 'report/deep/1.html'), packed: 4_096 }, over: null },
  { given: true, begun: null, ending: false, at: 18, containers: { came: 0, last: null }, notReady: { why: 'did-not-prepare', exit: 1 }, by: null, ended: null, files: NO_FILES, last: null, over: 'not-ready' },
  { given: true, begun: 4, ending: false, at: 65_536, containers: { came: 0, last: null }, notReady: null, by: 'itself', ended: { exit: 0, files: 'too-large' }, files: NO_FILES, last: null, over: 'whole' },
  { given: true, begun: null, ending: false, at: 0, containers: { came: 0, last: null }, notReady: null, by: null, ended: null, files: NO_FILES, last: null, over: 'worker-gone' },
];

test('what an earlier receiver kept is read, and written the same way', () => {
  const kept = progressesOf(1);
  assert.deepEqual(kept.map((one) => readKept(JSON.parse(one))), SAVED);
  assert.deepEqual(SAVED.map((one) => JSON.stringify(written(one))), kept);
  assert.deepEqual(readKept(JSON.parse(JSON.stringify(written(NEW)))), NEW);
  for (const notReady of [{ why: 'no-room' }, { why: 'no-room', taken: true }] as const) assert.deepEqual(readKept(JSON.parse(JSON.stringify(written({ ...NEW, notReady }))))?.notReady, notReady);
});

const [FULL] = SAVED as [Progress];
const WRONG: Readonly<Record<string, readonly unknown[]>> = {
  form: [0, 2, '1', null], given: [1, null], begun: [0, -1, 1.5, '4'], ending: ['no', null], at: [-1, 1.5, '9', null],
  containers: [null, 2, {}, { came: 1 }, { came: -1, last: null }, { came: 1, last: 'database' }, { last: null }],
  notReady: ['no-code', {}, { why: 'tired' }, { why: 'did-not-prepare' }, { why: 'did-not-prepare', exit: 256 }],
  by: ['nobody', 1, false], ended: [0, {}, { exit: 0 }, { exit: 256, files: 0 }, { exit: 0, files: -1 }, { exit: 0, files: 'lost' }],
  files: [null, 2, {}, { came: 1, packed: 1 }, { came: 1, unpacked: 1 }, { packed: 1, unpacked: 1 }, { came: -1, packed: 1, unpacked: 1 }],
  last: ['a', {}, { name: 'a' }, { packed: 1 }, { name: '../a', packed: 1 }, { name: 'a', packed: -1 }], over: ['tired', 1, false],
};

test('a field that is missing or wrong is noticed, and an unknown one is passed over', () => {
  assert.deepEqual(Object.keys(WRONG).sort(), Object.keys(written(FULL)).sort(), 'every field is tried');
  for (const [field, values] of Object.entries(WRONG)) for (const value of [undefined, ...values]) assert.equal(readKept({ ...written(FULL), [field]: value }), undefined, `${field}: ${JSON.stringify(value)}`);
  for (const some of [undefined, null, 1, 'text', [written(FULL)]]) assert.equal(readKept(some), undefined);
  assert.deepEqual(readKept({ ...written(FULL), note: 'more' }), FULL);
});
