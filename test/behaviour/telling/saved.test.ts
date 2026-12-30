import assert from 'node:assert/strict';
import test from 'node:test';
import { REFUSED } from '../../../src/telling/domain/codes.ts';
import { statusFor } from '../../../src/telling/domain/status.ts';
import { rentForm } from '../../../src/telling/forms/rented.ts';
import { refusalForm, statusForm } from '../../../src/telling/forms/status.ts';
import { endedForm, readEnded } from '../../../src/telling/forms/ended.ts';
import { brakeForm } from '../../../src/telling/forms/brake.ts';
import { at, DESK, name, STANDS } from '../../driver/alice.ts';
import { AT_HOME, ended } from '../../driver/ended.ts';
import { MINUTES } from '../../driver/minutes.ts';
import { savedOf, statusOf } from '../../driver/saved.ts';
import lines from '../../saved/telling/ended/1.json' with { type: 'json' };
import brakes from '../../saved/telling/brake/1.json' with { type: 'json' };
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
test('a line about the brake is written as its first number wrote it', () => {
  const desk = { group: name('Desk'), processors: 10 };
  assert.deepEqual([
    brakeForm({ ...desk, what: 'brake', at: at('12:10:00'), load: 41, given: 6, jobs: 3.21, others: 6.58, waiting: 4 }),
    brakeForm({ ...desk, what: 'let-go', at: at('12:31:20'), load: null, given: 0, jobs: null, others: null, waiting: 0 }),
  ], brakes);
});
test('what the brake would do stands in the status of its group, for whoever may read its name', () => {
  const brake = { since: at('12:10:00'), load: 41, processors: 10, cores: null };
  const stands = { ...STANDS, groups: STANDS.groups.map((one) => ({ ...one, brake })) };
  const { groups } = statusForm(statusFor(DESK, stands));
  assert.deepEqual(groups[0]?.brake, { trial: true, since: '2027-04-14T12:10:00Z', load: 41, processors: 10, cores: null });
  const blind = statusForm(statusFor({ ...DESK, areas: [], steers: false, self: name('Skiff') }, stands)).groups.filter((one) => one.name === null);
  assert.ok(blind.length > 0 && blind.every((one) => !('brake' in one)));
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
