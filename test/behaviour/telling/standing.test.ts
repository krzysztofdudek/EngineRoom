// What the first lines of a page are made of: what stands still and why, how all of it is, and how many jobs there were today.
import assert from 'node:assert/strict';
import test from 'node:test';
import { statusFor } from '../../../src/telling/domain/status.ts';
import { statusForm } from '../../../src/telling/forms/status.ts';
import { latelyOf, type Lately } from '../../../src/telling/domain/today.ts';
import type { NotThere, Stands, Waits } from '../../../src/telling/domain/stands.ts';
import { at, DESK, GABLE, name, STANDS } from '../../driver/alice.ts';
import { ended } from '../../driver/ended.ts';

const NOW = at('12:10:00');
const LOOKS = { ...DESK, areas: [name('Own work')], steers: false };
const [MINUTE, DAY] = [60_000, 86_400_000];
const [first, second] = STANDS.waits;
assert.ok(first && second);
const reason = (on: string, why: NotThere['why'], more: Partial<NotThere> = {}): NotThere => ({ on: name(on), why, program: null, cores: null, tuned: null, keptMb: null, alone: null, ...more });
const one = (more: Partial<Waits>): Waits => ({ ...first, sinceAt: NOW - MINUTE, ...more });
const { rented } = STANDS;
assert.ok(rented);
const CALM: Stands = { ...STANDS, unusual: [], waits: [], pause: null, lately: null, rented: { ...rented, whyNotMore: null } };
const formOf = (more: Partial<Stands>, sees = DESK) => statusForm(statusFor(sees, { ...CALM, ...more }));
const whyOf = (waits: Partial<Waits>, more: Partial<Stands> = {}) => { const [its] = formOf({ ...more, waits: [one(waits)] }).standing ?? []; return [its?.why, its?.ends_by, its?.on]; };
const FULL = reason('Anvil', 'cores', { cores: { needs: 4, free: 1 } });

test('each cause has one code, says who ends it, and names a computer only when it is the only one', () => {
  assert.deepEqual(whyOf({ reasons: [FULL] }), ['cores', 'by-itself', 'Anvil']);
  assert.deepEqual(whyOf({ reasons: [FULL, reason('Heron', 'cores', { cores: { needs: 4, free: 2 } })] }), ['cores', 'by-itself', null]);
  assert.deepEqual(whyOf({ reasons: [{ ...FULL, ceiling: { idle: 5, most: 8 } }] }), ['ceiling', 'by-itself', 'Anvil']);
  assert.deepEqual(whyOf({ reasons: [reason('Heron', 'on-battery')] }), ['on-battery', 'person', 'Heron']);
  assert.deepEqual(whyOf({ reasons: [reason('Heron', 'silent')] }), ['silent', 'by-itself', 'Heron']);
  assert.deepEqual(whyOf({ reasons: [] }), [null, null, null], 'nothing is made up');
});
test('cores that are not in use and that running jobs have are reserved', () => {
  const groups = STANDS.groups.map((group) => group.name === 'Anvil' ? { ...group, whole: { ...group.whole, used: { cores: 3, jobs: 2, at: NOW, of: name('Anvil') } } } : group);
  assert.deepEqual(whyOf({ reasons: [FULL] }, { groups }), ['reserved', 'by-itself', 'Anvil']);
});
test('why no rented computer takes it is said only when no own one that is on could ever do it', () => {
  const never = [reason('Anvil', 'system'), reason('Heron', 'silent')];
  const spent = { rented: { ...rented, whyNotMore: 'money-of-the-day' as const } };
  const cases: readonly (readonly [Partial<Waits>, Partial<Stands>, readonly (string | null)[]])[] = [
    [{ neverRented: 'card-says-no' }, {}, ['card-says-no', 'person', null]],
    [{ notRented: 'project-says-no', neverRented: null }, {}, ['project-says-no', 'project', null]],
    [{ neverRented: 'client-file' }, {}, ['client-file', 'project', null]],
    [{ mayBeRented: true }, spent, ['money-used-up', 'person', null]],
    [{ mayBeRented: true }, {}, ['silent', 'by-itself', 'Heron']],
  ];
  for (const [waits, more, wanted] of cases) {
    assert.deepEqual(whyOf({ reasons: never, onlyRented: true, notRented: null, neverRented: null, ...waits }, more), wanted);
    assert.deepEqual(whyOf({ reasons: [FULL], onlyRented: false, notRented: null, neverRented: null, ...waits }, more), ['cores', 'by-itself', 'Anvil'], 'one that is only full begins it by itself');
  }
});
test('jobs of one project with one cause are one entry, the largest first, and it says since when the oldest waits', () => {
  const waits = [one({ project: name('brook/letters'), reasons: [FULL] }), one({ reasons: [FULL], sinceAt: NOW - 5 * MINUTE }), one({ reasons: [FULL], sinceAt: NOW - 9 * MINUTE })];
  const { standing, state } = formOf({ waits });
  assert.deepEqual(standing?.map(({ project, count, since }) => [project, count, since]), [['brook/harbour', 2, '2027-04-14T12:01:00Z'], ['brook/letters', 1, '2027-04-14T12:09:00Z']].map(([project, ...rest]) => [project === 'brook/harbour' ? first.project : project, ...rest]));
  assert.equal(state?.waiting_since, '2027-04-14T12:01:00Z');
});
test('it is slow only when a job waits that a computer which is on could run, and longer than usual', () => {
  const is = (waits: Partial<Waits>, lately: Lately | null = null) => formOf({ waits: [one({ reasons: [FULL], ...waits })], lately }).state;
  const since = (minutes: number) => ({ sinceAt: NOW - minutes * MINUTE });
  assert.equal(is(since(29))?.is, 'well');
  assert.deepEqual(is({ ...since(30), startsAbout: NOW + 5 * MINUTE, usualSeconds: 120 }), { is: 'slow', why: 'cores', since: '2027-04-14T12:10:00Z', likely_done_at: '2027-04-14T12:17:00Z', ends_by: 'by-itself', waiting_since: '2027-04-14T11:40:00Z' });
  assert.equal(is(since(30))?.likely_done_at, null, 'nobody can say it honestly');
  assert.equal(is({ ...since(300), reasons: [reason('Heron', 'silent')] })?.is, 'well', 'a computer that is off is not slow');
  const lately = (waited: number): Lately => ({ midnight: 0, jobs: [1, 2, 3, 4, 5].map((days) => ({ area: first.area, outside: 'counts', typedAt: NOW - days * DAY, waited: waited * MINUTE })) });
  assert.deepEqual([is(since(9), lately(1))?.is, is(since(10), lately(1))?.is, is(since(20), lately(25))?.is, is(since(25), lately(25))?.is], ['well', 'slow', 'well', 'slow'], 'never before ten minutes');
});
test('of two states the more serious one is said', () => {
  const pause = { since: NOW - MINUTE, until: null, because: null };
  const waits = [one({ reasons: [FULL], sinceAt: NOW - 60 * MINUTE })];
  assert.equal(formOf({ waits, pause }).state?.is, 'paused');
  const { state, standing } = formOf({ waits, pause, unusual: [{ what: 'renting-stopped', computer: null, since: NOW - MINUTE }] });
  assert.deepEqual([state?.is, state?.why, state?.ends_by, standing?.[0]?.why], ['broken', 'renting-stopped', 'person', 'paused']);
  assert.equal(formOf({ unusual: [{ what: 'computer-silent', computer: name('Heron'), since: NOW }] }).state?.is, 'well', 'one that is away is not broken');
});
test('the usual number by this hour is the middle of the last days that had jobs, and unknown with fewer than four', () => {
  const typed = (days: number, hours: number) => ({ ...ended(days * 10 + hours, '12:00:00'), typedAt: NOW - days * DAY + hours * 3_600_000 });
  const today = (days: readonly number[]) => formOf({ lately: latelyOf(days.flatMap((many, at) => [...Array.from({ length: many }, () => typed(at + 1, -1)), ...many ? [typed(at + 1, 1)] : []]), NOW) }).today;
  assert.equal(today([3, 5, 0, 7, 4])?.usual_by_now, 5, 'what came later on those days does not count');
  assert.equal(today([3, 5, 7])?.usual_by_now, null);
});
test('whoever sees only some areas counts the other jobs and reads no name of them', () => {
  const typed = [first, { ...first, area: name('Osprey Ferries'), project: name('osprey/booking'), typedOn: name('Gable') }].map(({ area, outside, typedOn, project }) => ({ area, outside, typedOn, project, typedAt: NOW - MINUTE }));
  const { today, pause, standing_hidden, waiting_hidden } = formOf({ typed, waits: STANDS.waits }, LOOKS);
  assert.deepEqual([today?.jobs, today?.by_project.map(({ jobs }) => jobs), today?.hidden, pause, standing_hidden], [2, [1], 1, undefined, waiting_hidden]);
});
test('a job that a rented computer will take ends by itself, and state and standing give the same reason', () => {
  const MAC = reason('Heron', 'system');
  const old = { sinceAt: NOW - 60 * MINUTE };
  const cases: readonly (readonly [string, Partial<Waits>, Partial<Stands>, readonly (string | null)[]])[] = [
    ['all rented ones are busy', { reasons: [MAC, reason('Rented 1', 'cores', { cores: { needs: 4, free: 0 } })], onlyRented: true }, {}, ['cores', 'by-itself', null]],
    ['one is on its way', { reasons: [MAC], onlyRented: true, mayBeRented: true }, {}, ['cores', 'by-itself', null]],
    ['somebody has taken the own one out', { reasons: [reason('Anvil', 'out')], mayBeRented: true }, { groups: STANDS.groups.map((one) => ({ ...one, held: [{ by: 'person', why: null, until: null, on: null }] })) }, ['cores', 'by-itself', null]],
    ['renting has stopped', { reasons: [MAC], onlyRented: true, mayBeRented: true }, { rented: { ...rented, more: { ...rented.more, whyNot: 'stopped' } } }, ['system', 'person', null]],
  ];
  for (const [said, waits, more, wanted] of cases) {
    assert.deepEqual(whyOf({ ...old, notRented: null, neverRented: null, ...waits }, more), wanted, said);
    const { state, standing } = formOf({ ...more, waits: [one({ ...old, notRented: null, neverRented: null, ...waits })] });
    if (state?.is === 'slow') assert.deepEqual([state.why, state.ends_by], [standing?.[0]?.why, standing?.[0]?.ends_by], said);
  }
});
test('of a computer that the reader may not see standing gives the reason, and neither its name nor its numbers', () => {
  const [its] = formOf({ waits: [one({ reasons: [reason('Gable', 'cores', { cores: { needs: 4, free: 3 }, ceiling: { idle: 5, most: 4 } })] })] }, LOOKS).standing ?? [];
  assert.deepEqual([its?.why, its?.on, its?.free_cores, its?.ceiling], ['ceiling', null, null, null]);
});
test('the words of a pause go only to whoever may steer, and everybody else hears of it and its end', () => {
  const pause = { since: NOW - MINUTE, until: NOW + MINUTE, because: name('demo for Till') };
  const stopped = [{ what: 'renting-stopped', computer: null, since: NOW } as const];
  for (const sees of [LOOKS, GABLE]) for (const unusual of [[], stopped]) {
    const form = formOf({ pause, unusual }, sees);
    assert.equal(JSON.stringify(form).includes('demo'), false);
    assert.deepEqual(form.state?.paused, { until: '2027-04-14T12:11:00Z' });
    assert.ok(form.groups.filter(({ held }) => held).every(({ held }) => held?.[0]?.by === 'person' && held[0].why === null));
  }
  assert.equal(formOf({ pause }).groups[0]?.held?.[0]?.why, 'demo for Till');
});
test('time in a pause makes nothing slow, and moves no limit for what is slow', () => {
  const night = { from: NOW - 480 * MINUTE, to: NOW - 5 * MINUTE };
  const is = (minutes: number, pauses: Stands['pauses'], lately: Lately | null = null) => { const { state } = formOf({ waits: [one({ reasons: [FULL], sinceAt: NOW - minutes * MINUTE })], pauses, lately }); return [state?.is, state?.since]; };
  assert.deepEqual(is(490, [night]), ['well', null], 'it has waited for 15 minutes beside the night');
  assert.deepEqual(is(508, [night]), ['slow', '2027-04-14T12:07:00Z'], '28 minutes before the pause and 2 after it');
  assert.deepEqual(is(490, []), ['slow', '2027-04-14T04:30:00Z']);
  const days = [1, 2, 3, 4, 5].map((nth) => NOW - nth * DAY);
  const lately: Lately = { midnight: 0, jobs: days.map((typedAt) => ({ area: first.area, outside: 'counts', typedAt, waited: 481 * MINUTE })) };
  const nights = days.map((typedAt) => ({ from: typedAt + MINUTE, to: typedAt + 481 * MINUTE }));
  assert.equal(is(11, nights, lately)[0], 'slow');
});
test('jobs that wait for a system of which none is on are one entry, with the free computers that the reader may see', () => {
  const other = (...free: string[]) => ({ has: 'macos' as const, free: free.map(name) });
  const waits = [one({ system: 'linux', otherSystem: other('Heron'), sinceAt: NOW - 9 * MINUTE }), one({ system: 'linux', otherSystem: other('Heron', 'Gable') }), one({ system: 'linux' })];
  const entry = { needs: 'linux', has: 'macos', count: 2, since: '2027-04-14T12:01:00Z' };
  assert.deepEqual(formOf({ waits }).other_system, [{ ...entry, on: ['Heron', 'Gable'] }]);
  assert.deepEqual(formOf({ waits }, LOOKS).other_system, [{ ...entry, on: ['Heron'] }]);
  assert.equal('other_system' in formOf({ waits: [one({ system: 'linux', otherSystem: other('Gable') })] }, LOOKS), false);
  assert.equal('other_system' in formOf({ waits: [one({})] }), false);
});
