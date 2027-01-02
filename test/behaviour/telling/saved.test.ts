import assert from 'node:assert/strict';
import test from 'node:test';
import { REFUSED } from '../../../src/telling/domain/codes.ts';
import { statusFor } from '../../../src/telling/domain/status.ts';
import { rentForm } from '../../../src/telling/forms/rented.ts';
import { refusalForm, statusForm } from '../../../src/telling/forms/status.ts';
import { endedForm, readEnded } from '../../../src/telling/forms/ended.ts';
import { brakeForm } from '../../../src/telling/forms/brake.ts';
import { memoryForm } from '../../../src/telling/forms/memory.ts';
import { lastResortForm } from '../../../src/telling/forms/last-resort.ts';
import { changedForm, saidForm } from '../../../src/telling/forms/said.ts';
import { at, DESK, name, STANDS } from '../../driver/alice.ts';
import { AT_HOME, ended } from '../../driver/ended.ts';
import { MINUTES } from '../../driver/minutes.ts';
import { savedOf, statusOf } from '../../driver/saved.ts';
import lines from '../../saved/telling/ended/1.json' with { type: 'json' };
import brakes from '../../saved/telling/brake/1.json' with { type: 'json' };
import lacks from '../../saved/telling/memory/1.json' with { type: 'json' };
import said from '../../saved/telling/said/1.json' with { type: 'json' };
import resort from '../../saved/telling/last-resort/1.json' with { type: 'json' };
import status from '../../saved/telling/status/1.json' with { type: 'json' };

const runsOf = (all: readonly Record<string, unknown>[]) => all.map(({ expected_seconds, fewer_cores, ...one }) => one);
test('the status is written as its first number wrote it', () => {
  const written = JSON.parse(JSON.stringify(statusForm(statusFor(DESK, STANDS))));
  const { rented, standing, standing_hidden, state, today, pause, first: goesFirst, avoids, avoids_hidden, ...rest } = written;
  assert.deepEqual(written, statusOf('1.wanted'));
  const { wanted, computers, hours_month, renews_at, price_hour, switched, mends, ...first } = { ...rented, runs: runsOf(rented.runs) };
  const groups = rest.groups.map(({ processors, used_cores, used_by_jobs, ceiling, used_at, mode, runs, ...one }: { runs: readonly Record<string, unknown>[] } & Record<string, unknown>) => ({ ...one, runs: runsOf(runs) }));
  assert.deepEqual({ ...rest, groups, rented: first }, status, 'and what came later stands beside the old fields');
});
/** When the examples were written the brake for memory was on trial, which it is nowhere since 0.12.0, and no project could go first or keep off a computer. */
const asOfToday = (example: unknown) => ({ ...JSON.parse(JSON.stringify(example), (field, its) => field === 'memory_brake' ? { ...its, trial: false } : its), first: null, avoids: [], avoids_hidden: 0 });
for (const [example, stands, reader] of MINUTES) test(`the status is written as its example says: ${example}`, () => {
  assert.deepEqual(JSON.parse(JSON.stringify(statusForm(statusFor(reader, stands())))), asOfToday(statusOf(example)));
});
test('how renting stands is written as its first number wrote it', () => {
  const written = JSON.parse(JSON.stringify(rentForm(statusFor(DESK, STANDS))));
  const { rented, ...rest } = written;
  assert.deepEqual(written, JSON.parse(savedOf('telling/rented', '1.wanted')));
  const { wanted, hours_month, each, ...first } = { ...rented, runs: runsOf(rented.runs) };
  assert.deepEqual({ ...rest, rented: first }, JSON.parse(savedOf('telling/rented', 1)), 'and what came later stands beside the old fields');
});
test('when the money of the month counts anew is known only when the renting service names the end of its month, whatever renting does', () => {
  const { rented } = STANDS;
  assert.ok(rented);
  for (const whyNot of ['off', 'most-at-once', 'stopped', 'unknown-money', null] as const) assert.equal(statusForm(statusFor(DESK, { ...STANDS, rented: { ...rented, more: { ...rented.more, whyNot, isBilled: false } } })).rented?.renews_at, null);
  assert.equal(statusForm(statusFor(DESK, { ...STANDS, rented: { ...rented, on: false, more: { ...rented.more, whyNot: 'off' } } })).rented?.renews_at, '2027-04-27T09:00:00Z');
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
    const written = JSON.parse(JSON.stringify(endedForm(one)));
    assert.deepEqual(readEnded(written), one);
    const first = written.runs ? { ...written, runs: written.runs.map(({ run, ...its }: { run: unknown }) => its) } : written;
    assert.deepEqual(first, lines[at], 'and what came later stands beside the old fields');
  }
});
test('each run in the record has what its programs had in LEASE_RUN, and null when an older queue wrote it down', () => {
  const runsOf = (some: unknown) => { const one = readEnded(some); return one?.known && JSON.parse(JSON.stringify(endedForm(one))).runs.map(({ run }: { run: unknown }) => run); };
  assert.deepEqual(runsOf(endedForm(ended(412, '10:04:31'))), ['r1p5s8w2', 'r1p5s8w3']);
  assert.deepEqual(runsOf(lines[0]), [null, null]);
});
test('a line about the brake is written as its first number wrote it', () => {
  const desk = { group: name('Desk'), processors: 10 };
  assert.deepEqual([
    brakeForm({ ...desk, what: 'brake', at: at('12:10:00'), load: 41, given: 6, jobs: 3.21, others: 6.58, waiting: 4 }),
    brakeForm({ ...desk, what: 'let-go', at: at('12:31:20'), load: null, given: 0, jobs: null, others: null, waiting: 0 }),
  ], brakes);
});
test('a line about the brake for memory is written as its first number wrote it', () => {
  const group = name('Desk');
  assert.deepEqual([
    memoryForm({ does: 'hold', group, at: at('12:10:00'), free_mb: 4_710.3, jobs_mb: 14_200, others_mb: 13_857.7, waiting: 4 }),
    memoryForm({ does: 'let-go', group, at: at('12:14:20'), free_mb: 12_300, jobs_mb: 6_100, others_mb: 14_368, waiting: 2, lowest_mb: 3_120, seconds: 260 }),
    memoryForm({ does: 'lowest-of-hour', group, at: at('12:11:40'), lowest_mb: 3_120 }),
  ], lacks.map((one) => one.does === 'lowest-of-hour' ? one : { ...one, acts: true }), 'and with the word that no job starts there');
  assert.deepEqual(memoryForm({ does: 'free', at: at('12:12:00'), computers: [{ name: group, memory_mb: 65_536, free_mb: 20_480.4, jobs_mb: 6_100, reckoned_mb: 7_000, over_mb: 0.7, cores: { processors: 12, others: 2.14, jobs: null, given: 6 }, mode: { is: 'shared', said: null, person: 'unknown' }, t3: [{ on: null, ms: 240, late: false }] }] }), {
    form: 1, what: 'memory', does: 'free', at: '2027-04-14T12:12:00Z', computers: [{ on: 'Desk', memory_mb: 65_536, free_mb: 20_480, jobs_mb: 6_100, reckoned_mb: 7_000, over_mb: 1, cores: { of: 12, others: 2.1, jobs: null, given: 6 }, mode: 'shared', mode_by: 'seen', t3: [{ on: 'Desk', ms: 240, late: false }] }],
  }, 'what is free on each computer, once a minute');
  const quiet = memoryForm({ does: 'free', at: at('12:12:00'), computers: [{ name: group, memory_mb: 65_536, free_mb: 20_480, jobs_mb: 0, reckoned_mb: 0, over_mb: 0, cores: { processors: 12, others: 2, jobs: 0, given: 0 }, mode: null, t3: null }] });
  assert.deepEqual('computers' in quiet && Object.keys(quiet.computers[0] ?? {}).filter((field) => field.startsWith('mode')), [], 'and nothing of a mode that nobody needs');
});
test('what would let another rented computer come is written with what it is set by', () => {
  const { rented } = STANDS;
  assert.ok(rented);
  const mends = [{ id: 'rent.on', why: 'off', atLeast: null }, { id: 'rent.month', why: 'money-of-the-month', atLeast: 23.5 }] as const;
  assert.deepEqual(statusForm(statusFor(DESK, { ...STANDS, rented: { ...rented, more: { ...rented.more, mends } } })).rented?.mends, [{ id: 'rent.on', why: 'off', at_least: null }, { id: 'rent.month', why: 'money-of-the-month', at_least: 23.5 }]);
});
test('a line about a word by hand is written as its first number wrote it', () => {
  const setting = { name: name('computers.Anvil.cores'), from: 6, to: null, at: at('18:10:00'), until: null } as const;
  const { typed_on, through, ...first } = changedForm({ ...setting, word: { by: null, on: null, from: null } });
  assert.deepEqual([typed_on, through], [null, null], 'and what came later stands beside the old fields');
  const { by, typed_on: on, through: from } = changedForm({ ...setting, word: { by: 'person', on: name('Anvil'), from: name('page') } });
  assert.deepEqual([by, on, from], ['person', 'Anvil', 'page']);
  assert.deepEqual([
    saidForm({ what: 'pause', of: null, from: 'works', to: 'paused', by: 'person', at: at('11:18:00'), until: at('13:00:00') }),
    saidForm({ what: 'pause', of: null, from: 'paused', to: 'works', by: 'program', at: at('13:00:00'), until: null }),
    saidForm({ what: 'mode', of: name('Desk'), from: null, to: 'full', by: 'person', at: at('18:02:00'), until: at('18:02:00') + 12 * 3_600_000 }),
    saidForm({ what: 'out', of: name('Heron'), from: 'in', to: 'out', by: 'program', at: at('18:05:00'), until: at('18:35:00') }),
    first,
  ], said);
});
test('the project that goes first stands in the status with who has said it, and whoever may not see its name hears that another one does', () => {
  const first = { project: name('brook/harbour'), area: name('Own work'), outside: 'nothing', since: at('10:12:00'), until: at('12:12:00'), typedOn: name('Anvil') } as const;
  const of = (sees: Partial<typeof DESK>, more: object = {}) => statusForm(statusFor({ ...DESK, ...sees }, { ...STANDS, first: { ...first, ...more } })).first;
  const whole = { project: 'brook/harbour', by: 'person', typed_on: 'Anvil', since: '2027-04-14T10:12:00Z', until: '2027-04-14T12:12:00Z' };
  assert.deepEqual(of({}), whole);
  const blind = { areas: [], steers: false, self: name('Skiff') };
  assert.deepEqual(of(blind), { ...whole, project: null, typed_on: null });
  assert.deepEqual(of({ ...blind, self: name('Anvil') }), whole, 'who has said it knows it');
  assert.deepEqual(of({ ...blind, areas: [name('Own work')] })?.project, 'brook/harbour');
  assert.deepEqual(of({ ...blind, areas: [name('Own work')] }, { area: null })?.project, null, 'of one that nobody knows nothing is said');
  assert.deepEqual(saidForm({ what: 'first', of: first.project, from: null, to: 'first', by: 'person', at: first.since, until: first.until, typed_on: first.typedOn }),
    { form: 1, what: 'first', of: 'brook/harbour', from: null, to: 'first', by: 'person', at: whole.since, until: whole.until, typed_on: 'Anvil' });
});
test('each project that keeps off a computer stands in the status with its reason, and for whoever may not see one of the two names it is only counted', () => {
  const avoid = { project: name('brook/harbour'), area: name('Own work'), outside: 'nothing', since: at('10:12:00'), until: at('18:00:00'), typedOn: name('Anvil'), on: name('Anvil'), because: name('harbour release') } as const;
  const of = (sees: Partial<typeof DESK>, more: object = {}) => { const { avoids, avoids_hidden: hidden } = statusForm(statusFor({ ...DESK, ...sees }, { ...STANDS, avoids: [{ ...avoid, ...more }] })); return [avoids, hidden]; };
  assert.deepEqual(of({}), [[{ project: 'brook/harbour', on: 'Anvil', by: 'person', why: 'harbour release', typed_on: 'Anvil', since: '2027-04-14T10:12:00Z', until: '2027-04-14T18:00:00Z' }], 0]);
  const blind = { areas: [], steers: false, self: name('Skiff') };
  assert.deepEqual([of(blind), of({ ...blind, self: name('Anvil') })[1], of(blind, { outside: 'all', area: name('Own work') })], [[[], 1], 0, [[], 1]], 'the project alone is not enough');
  assert.deepEqual(saidForm({ what: 'avoid', of: avoid.on, project: avoid.project, from: null, to: 'avoids', by: 'person', at: avoid.since, until: avoid.until, typed_on: avoid.typedOn }),
    { form: 1, what: 'avoid', of: 'Anvil', project: 'brook/harbour', from: null, to: 'avoids', by: 'person', at: '2027-04-14T10:12:00Z', until: '2027-04-14T18:00:00Z', typed_on: 'Anvil' });
});
test('a line about a last resort is written as its first number wrote it', () => {
  assert.deepEqual(lastResortForm({ group: name('Anvil'), at: at('12:05:00'), memory_free_mb: 2_209.6, disk_free_mb: 11_400, held_mb: 53_700.2 }), resort);
});
test('that a job was ended as a last resort stands in the status of its group, for whoever may see the computer whose numbers they are', () => {
  const its = { memory_free_mb: 2_210, disk_free_mb: 11_400, held_mb: 53_700 };
  const stands = { ...STANDS, groups: STANDS.groups.map((one) => ({ ...one, lastResort: { of: name('Anvil'), at: at('12:05:00'), ...its } })) };
  const { groups } = statusForm(statusFor(DESK, stands));
  assert.deepEqual(groups[0]?.last_resort, { at: '2027-04-14T12:05:00Z', ...its });
  assert.ok(groups.slice(1).every((one) => !('last_resort' in one)));
});
test('the line of such a job in the record says it beside what an older reader knows, and is read back', () => {
  const lastResort = { memory_free_mb: 2_210, disk_free_mb: 11_400, held_mb: 53_700 };
  const one = ended(618, '10:04:31', { how: 'short-disk', lastResort });
  const written = JSON.parse(JSON.stringify(endedForm(one)));
  assert.deepEqual([written.how, written.last_resort], ['short-disk', lastResort]);
  assert.deepEqual(readEnded(written), one);
});
test('what the brake would do stands in the status of its group, for whoever may see the computer whose numbers they are', () => {
  const brake = { of: name('Anvil'), since: at('12:10:00'), load: 41, processors: 10, cores: null };
  const stands = { ...STANDS, groups: STANDS.groups.map((one) => ({ ...one, brake, memoryBrake: { of: name('Anvil'), since: at('12:11:00'), freeMb: 4_710, acts: false } })) };
  const { groups } = statusForm(statusFor(DESK, stands));
  assert.deepEqual(groups[0]?.brake, { trial: true, since: '2027-04-14T12:10:00Z', load: 41, processors: 10, cores: null });
  assert.deepEqual(groups[0]?.memory_brake, { trial: true, since: '2027-04-14T12:11:00Z', free_mb: 4_710 });
  assert.ok(groups.slice(1).every((one) => !('brake' in one) && !('memory_brake' in one)));
  const blind = statusForm(statusFor({ ...DESK, areas: [], steers: false, self: name('Skiff') }, stands)).groups.filter((one) => one.name === null);
  assert.ok(blind.length > 0 && blind.every((one) => !('brake' in one) && !('memory_brake' in one)));
});
test('a field that nobody knows is passed over, and a line with a wrong or a missing one is none', () => {
  const [whole] = lines as unknown as [Record<string, unknown>];
  assert.deepEqual(readEnded({ ...whole, later: 'something' }), readEnded(whole));
  for (const key of Object.keys(whole).filter((one) => one !== 'fault' && one !== 'area')) {
    assert.equal(readEnded({ ...whole, [key]: { wrong: 'yes' } }), undefined, key);
    assert.equal(readEnded(Object.fromEntries(Object.entries(whole).filter(([other]) => other !== key))), undefined, key);
  }
  for (const some of [null, 7, [], { ...whole, form: 2 }, { ...whole, area: null }]) assert.equal(readEnded(some), undefined);
});
