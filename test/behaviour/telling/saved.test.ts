import assert from 'node:assert/strict';
import test from 'node:test';
import { REFUSED } from '../../../src/telling/domain/codes.ts';
import { statusFor } from '../../../src/telling/domain/status.ts';
import { rentForm } from '../../../src/telling/forms/rented.ts';
import { refusalForm, statusForm } from '../../../src/telling/forms/status.ts';
import { endedForm, readEnded } from '../../../src/telling/forms/ended.ts';
import { DESK, STANDS } from '../../driver/alice.ts';
import { AT_HOME, ended } from '../../driver/ended.ts';
import { MINUTES } from '../../driver/minutes.ts';
import { savedOf, statusOf } from '../../driver/saved.ts';
import lines from '../../saved/telling/ended/1.json' with { type: 'json' };
import status from '../../saved/telling/status/1.json' with { type: 'json' };

test('the status is written as its first number wrote it', () => {
  const written = JSON.parse(JSON.stringify(statusForm(statusFor(DESK, STANDS))));
  const { rented, ...rest } = written;
  assert.deepEqual(written, statusOf('1.wanted'));
  const { wanted, computers, hours_month, ...first } = rented;
  assert.deepEqual({ ...rest, rented: first }, status, 'and what came later stands beside the old fields');
});
for (const [example, stands, reader] of MINUTES) test(`the status is written as its example says: ${example}`, () => {
  assert.deepEqual(JSON.parse(JSON.stringify(statusForm(statusFor(reader, stands())))), statusOf(example));
});
test('how renting stands is written as its first number wrote it', () => {
  const written = JSON.parse(JSON.stringify(rentForm(statusFor(DESK, STANDS))));
  const { rented, ...rest } = written;
  assert.deepEqual(written, JSON.parse(savedOf('telling/rented', '1.wanted')));
  const { wanted, hours_month, each, ...first } = rented;
  assert.deepEqual({ ...rest, rented: first }, JSON.parse(savedOf('telling/rented', 1)), 'and what came later stands beside the old fields');
});
test('why no other computer comes goes along only while a job waits for one, and renting is on', () => {
  const { rented } = STANDS;
  assert.ok(rented);
  const said = (its: Partial<typeof rented>, more: Partial<typeof rented.more>) => statusForm(statusFor(DESK, { ...STANDS, rented: { ...rented, ...its, more: { ...rented.more, ...more } } })).rented?.no_more;
  assert.deepEqual(said({}, { isAwaited: true }), { why_not: 'money-set-aside', aside: 1.2, next_cost: 0.63, must_go: 2, goes_on_at: null, stopped: null, stopped_at: null });
  assert.deepEqual([said({}, {}), said({ on: false }, { isAwaited: true }), said({}, { isAwaited: true, whyNot: null })], [undefined, undefined, undefined]);
});
test('a refusal is written as its example says', () => {
  for (const refused of REFUSED) assert.deepEqual(refusalForm(refused), statusOf(`Refused, ${refused}`));
});

test('a line of the record is written as its first number wrote it, and read back the same', () => {
  for (const [at, one] of [ended(412, '10:04:31'), AT_HOME].entries()) {
    assert.deepEqual(JSON.parse(JSON.stringify(endedForm(one))), lines[at]);
    assert.deepEqual(readEnded(lines[at]), one);
  }
});
test('a field that nobody knows is passed over, and a line with a wrong or a missing one is none', () => {
  const [whole] = lines as unknown as [Record<string, unknown>];
  assert.deepEqual(readEnded({ ...whole, later: 'something' }), ended(412, '10:04:31'));
  for (const key of Object.keys(whole).filter((one) => one !== 'fault' && one !== 'area')) {
    assert.equal(readEnded({ ...whole, [key]: { wrong: 'yes' } }), undefined, key);
    assert.equal(readEnded(Object.fromEntries(Object.entries(whole).filter(([other]) => other !== key))), undefined, key);
  }
  for (const some of [null, 7, [], { ...whole, form: 2 }, { ...whole, area: null }]) assert.equal(readEnded(some), undefined);
});
