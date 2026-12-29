import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedRecord } from '../../../sim/ports/telling/record.ts';
import { faultOf, type Known } from '../../../src/telling/domain/ended.ts';
import type { Sees } from '../../../src/telling/domain/sees.ts';
import { report, writeDown } from '../../../src/telling/offers.ts';
import { at, CLIENT, DESK, GABLE, name } from '../../driver/alice.ts';
import { AT_HOME, ended, KNOWN } from '../../driver/ended.ts';

const CLIENTS = { area: CLIENT.area, project: name('osprey/booking'), title: name('Booking form'), typedOn: name('Gable'), waited: [], runs: [] };
async function told(sees: Sees, since = 0) {
  const record = inventedRecord();
  for (const one of [ended(412, '10:04:31'), AT_HOME, ended(414, '10:03:00', CLIENTS), ended(415, '10:06:00', { ...CLIENTS, outside: 'nothing' })]) await record.add(one);
  return report(record, sees, since);
}

test('a report tells the first that ended first, and of another area only numbers and moments', async () => {
  const lines = await told(DESK);
  assert.deepEqual(lines.map((one) => [one.job, 'project' in one]), [[414, false], [412, true], [413, false]]);
  assert.deepEqual(lines[0], { form: 1, job: 414, cores_set_aside: 4, typed_at: '2027-04-14T10:00:00Z', started_at: '2027-04-14T10:02:25Z', ended_at: '2027-04-14T10:03:00Z' });
  assert.doesNotMatch(JSON.stringify(lines), /osprey|Booking|Gable/);
});
test('a client reads its own jobs, and nothing of the others but that they were', async () => {
  const lines = await told(GABLE);
  assert.deepEqual(lines.map((one) => [one.job, 'project' in one]), [[414, true], [412, false], [413, false], [415, true]]);
  assert.doesNotMatch(JSON.stringify(lines), /brook|Tides|Anvil|Heron/);
});
test('a report begins with the moment it was asked for', async () => {
  assert.deepEqual((await told(DESK, at('10:04:31'))).map(({ job }) => job), [412, 413]);
});
test('a job stays in the record for 90 days, and not for ever', async () => {
  const record = inventedRecord();
  const now = at('10:10:00') + 200 * 86_400_000;
  for (const [job, days] of [[1, 91], [2, 89], [3, 0]] as const) await writeDown(record, { ...ended(job, '10:04:31'), endedAt: now - days * 86_400_000 }, now);
  assert.deepEqual((await record.since(0)).map(({ job }) => job), [2, 3]);
});
test('a line that the disk refuses is said to be refused, and nothing old goes for it', async () => {
  const record = inventedRecord();
  await record.add(ended(1, '10:04:31'));
  record.full(true);
  assert.equal(await writeDown(record, { ...ended(2, '10:04:31'), endedAt: at('10:00:00') + 40 * 86_400_000 }, at('10:00:00') + 40 * 86_400_000), 'not kept');
  assert.deepEqual((await record.since(0)).map(({ job }) => job), [1]);
});

const [HERON, ANVIL] = KNOWN.runs as [Known['runs'][number], Known['runs'][number]];
for (const [what, some, fault] of [
  ['a red run', { how: 'ran', exit: 1 }, 'code'], ['a green run', { how: 'ran', exit: 0 }, null], ['a withdrawn job', { how: 'withdrawn', exit: null }, null],
  ['one that lost its computer twice', { how: 'did-not-run', exit: null, because: 'lost-twice', runs: [HERON, HERON] }, 'computer'], ['one without a program anywhere', { how: 'did-not-run', exit: null, because: 'no-program', runs: [] }, 'computer'],
  ['one that no computer could prepare', { how: 'did-not-run', exit: null, because: 'not-prepared', runs: [HERON, ANVIL] }, 'code'],
  ['one that only one computer failed to prepare', { how: 'did-not-run', exit: null, because: 'not-prepared', runs: [ANVIL] }, null],
  ['one whose worker broke the rules', { how: 'did-not-run', exit: null, because: 'not-believed', runs: [ANVIL] }, null], ['one that ran too long', { how: 'too-long', exit: 143 }, null],
] as const) test(`whose fault it was: ${what}`, () => { assert.equal(faultOf({ ...KNOWN, ...some }), fault); });
