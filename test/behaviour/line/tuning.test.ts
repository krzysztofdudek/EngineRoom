// The file by which the queue is tuned.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { DEFAULTS, goneWays, idleIn, readTuning, settingsAt, UNTUNED } from '../../../src/line/offers.ts';
import { FIELDS, GONE } from '../../../src/line/domain/tuning.ts';
import { tuningOf } from '../../driver/saved.ts';

const [ANVIL, GABLE] = [called('Anvil'), called('Gable')];
/** Each once, in the order of the list. */
const goneIn = (some: unknown) => { const names = new Set(goneWays(some).map(({ name }) => name)); return GONE.filter((name) => names.has(name)); };
const at = Date.parse('2027-04-14T20:00:00Z');
const tuned = (some: object, before = UNTUNED) => { const all = readTuning({ form: 1, ...some }, before); assert.ok(all); return all; };

test('every field has a line in the example, and does what it says', () => {
  const all = readTuning(tuningOf(1), UNTUNED);
  assert.ok(all);
  assert.deepEqual(all.wrong, []);
  const said = new Set(all.entries.flatMap(({ path }) => path));
  for (const field of [...Object.keys(FIELDS.whole), ...Object.keys(FIELDS.computer), ...Object.keys(FIELDS.only), 'gives', ...Object.keys(FIELDS.gives), 'setAside']) assert.ok(said.has(called(field)), field);
  const settings = settingsAt(all, at);
  assert.deepEqual(settings, {
    agedMinutes: 20, unknownSeconds: 90, fillSeconds: 60, rents: null, setAside: [{ project: 'brook/harbour', command: 'npm run waves', cores: 6, on: ['Anvil'] }],
    everywhere: { minutes: 45, quietMinutes: 5, silentSeconds: 90, outsideMinutes: 6, leaveCores: 2, guestDiskGb: 40, fullDiskGb: 3, guessCores: 3, copies: 4, briefSeconds: 20, briefCores: 1, lastMemoryGb: 2, lastDiskGb: 25, room: 'by-limits' },
    some: new Map([[ANVIL, { quietMinutes: 9 }], [GABLE, { quietMinutes: 7, room: 'by-use' }]]),
    computers: new Map([[ANVIL, { cores: 7, told: 4, jobs: 3, takes: 'bound', gives: { shared: 60, full: 90 }, person: 15 }], [GABLE, { takes: 'own', person: 'never' }]]),
  });
  assert.equal(settingsAt(all, at + 15 * 60_000).computers.get(ANVIL)?.takes, 'all', 'from its moment on the value holds that was to stay');
  assert.deepEqual(settingsAt(tuned({}), at), DEFAULTS);
});

test('a wrong value keeps what it was, and all others count', () => {
  const good = tuned({ agedMinutes: 20, copies: 5, computers: { Anvil: { cores: 4 } } });
  for (const wrong of ['20', -1, 0, 1.5, 1e9, null, [20], true, { value: '20' }, { value: 9, until: 'tomorrow', then: 9 }, { value: 9, until: '2027-04-14T22:15:00Z' }, { value: 9, until: '2027-04-14T22:15:00Z', then: 'more' }, { value: 9, then: 8 }, { value: 9, until: '2027-04-14T22:15:00', then: 9 }, { value: 9, sometimes: 1 }, { value: 9, on: ['Anvil'] }]) {
    const next = tuned({ agedMinutes: wrong, copies: 6, computers: { Anvil: { cores: 'many' }, Gable: { cores: -4 } } }, good);
    const settings = settingsAt(next, at);
    assert.deepEqual([settings.agedMinutes, settings.everywhere.copies, settings.computers.get(ANVIL)?.cores, settings.computers.get(GABLE)], [20, 6, 4, undefined], JSON.stringify(wrong));
    assert.deepEqual(next.wrong, [
      { path: ['agedMinutes'], why: 'wrong-value', holds: 20 }, { path: ['computers', 'Anvil', 'cores'], why: 'wrong-value', holds: 4 }, { path: ['computers', 'Gable', 'cores'], why: 'wrong-value', holds: null },
    ]);
  }
  assert.equal(settingsAt(tuned({}, good), at).agedMinutes, 30, 'a value that is taken away is no wrong one');
});

test('after its time a value goes back to the one that was to stay, and never to an older one', () => {
  const until = '2027-04-14T22:00:00Z';
  const late = at + 3 * 3_600_000;
  const first = tuned({ agedMinutes: 20, computers: { Anvil: { cores: 7 } } });
  const next = tuned({ agedMinutes: { value: 5, until, then: 25 }, computers: { Anvil: { cores: { value: 2, until, then: 6 }, minutes: { value: 90, until, then: null } } } }, first);
  assert.deepEqual([settingsAt(next, at).agedMinutes, settingsAt(next, late).agedMinutes], [5, 25]);
  assert.deepEqual([at, late].map((now) => settingsAt(next, now).computers.get(ANVIL)?.cores), [2, 6]);
  assert.deepEqual([at, late].map((now) => settingsAt(next, now).some.get(ANVIL)?.minutes), [90, undefined], 'nothing is the default');
  assert.deepEqual(settingsAt(tuned({ agedMinutes: { value: 5, until, then: 25 } }), late).agedMinutes, 25, 'also when nobody remembers what stood there before');
});

test('what nobody knows is named, and what is no tuning changes nothing', () => {
  assert.deepEqual(tuned({ agedMinuts: 4, computers: { Anvil: { speed: 3 } }, setAside: { 'brook/tidebook': 4 }, rent: 'whatever' }).wrong, [
    { path: ['agedMinuts'], why: 'unknown-field', holds: null }, { path: ['computers', 'Anvil', 'speed'], why: 'unknown-field', holds: null },
    { path: ['setAside', 'brook/tidebook'], why: 'wrong-value', holds: null },
  ]);
  for (const some of [undefined, null, 3, 'text', [], {}, { form: 2 }, { form: '1', agedMinutes: 4 }]) assert.equal(readTuning(some, UNTUNED), undefined);
});

test('what a computer gives in each mode and when nobody is at it are read, and each part is judged by itself', () => {
  const its = (Anvil: object) => { const all = tuned({ computers: { Anvil } }); return [settingsAt(all, at).computers.get(ANVIL), all.wrong.map(({ path, why }) => [path.slice(2).join('.'), why])]; };
  assert.deepEqual(its({ gives: { shared: 40 } }), [{ gives: { shared: 40 } }, []]);
  assert.deepEqual(its({ gives: { shared: 5, full: 80, night: 3 }, person: 'nobody' }), [{ gives: { full: 80 } }, [['gives.shared', 'wrong-value'], ['gives.night', 'unknown-field'], ['person', 'wrong-value']]]);
  assert.deepEqual(its({ gives: 70, person: 0 }), [undefined, [['gives', 'wrong-value'], ['person', 'wrong-value']]]);
  const { computers } = settingsAt(tuned({ computers: { Anvil: { gives: { full: { value: 50, until: '2027-04-14T22:00:00Z', then: null } } } } }), at);
  assert.deepEqual(computers.get(ANVIL), { gives: { full: 50 } });
});

test('a job that waits because of the tuning alone hears what its computer is held to', () => {
  const holds = (its: { readonly jobs?: number; readonly cores?: number }, runs: number, takes = 2) => {
    const queue = hand(setting({ computers: new Map([[ANVIL, its]]) }));
    queue.begins('Anvil');
    queue.says('Anvil', { cores: 8 });
    const measured = { cores: takes, memory_mb: null, seconds: 60 };
    for (let nth = 0; nth < runs; nth += 1) queue.hands(`r${nth}`, { command: `run ${nth}`, project: `brook/${nth}`, may_go: ['Anvil'], measured });
    queue.hands('a', { may_go: ['Anvil'], measured });
    const said = queue.stands('Heron').find((tell) => tell.tell === 'waits' && tell.mark === 'a');
    const [reason] = said?.tell === 'waits' ? said.reasons : [];
    return reason?.why === 'cores' ? reason.tuned : reason?.why ?? 'has a place';
  };
  assert.deepEqual(holds({ jobs: 1 }, 1), { jobs: 1, cores: null });
  assert.deepEqual(holds({ cores: 4 }, 2), { jobs: null, cores: 4 });
  assert.deepEqual(holds({ jobs: 1, cores: 4 }, 1, 3), { jobs: 1, cores: 4 }, 'raising one of them alone would not help');
  assert.deepEqual(holds({ jobs: 1, cores: 6 }, 1), { jobs: 1, cores: null }, 'the cores are enough');
  assert.equal(holds({ jobs: 4, cores: 8 }, 4), null, 'its own eight cores are taken');
  assert.equal(holds({ cores: 6 }, 4, 3), null, 'without the tuning it would have no room either');
  assert.equal(holds({ jobs: 2, cores: 6 }, 1), 'has a place');
});
test('a field of an earlier version that has no meaning any more is no fault, changes nothing and is named, wherever it stands', () => {
  assert.deepEqual(goneIn(tuningOf(1)), GONE, 'the example has all of them');
  const file = { form: 1, agedMinutes: 20, calmMinutes: 'many', memoryBrake: { value: 'acts', on: ['Anvil'] }, computers: { Anvil: { cores: 4, leaveMemoryGb: 9, calmMinutes: 5 }, Gable: { leaveMemoryGb: 3 } } };
  assert.deepEqual(goneIn(file), ['leaveMemoryGb', 'calmMinutes', 'memoryBrake'], 'each once');
  const { form, ...all } = file;
  assert.deepEqual([form, tuned(all)], [1, tuned({ agedMinutes: 20, computers: { Anvil: { cores: 4 } } })]);
  for (const some of [undefined, 'text', [], { form: 1 }, { computers: ['calmMinutes'] }, { setAside: { calmMinutes: 1 } }]) assert.deepEqual(goneIn(some), [], JSON.stringify(some));
});
test('a limit that says nothing any more, because what is really used decides wherever it stands, is named, and no cores until an hour is none of them', () => {
  const ANVIL_BY_USE = { room: 'by-use' };
  const idle = (some: object) => idleIn(readTuning({ form: 1, ...some }, UNTUNED) ?? UNTUNED, at);
  const limits = { leaveCores: 2, briefCores: 1, setAside: { 'brook/harbour': { make: 4 } } };
  for (const [some, expected] of [
    [limits, []], [{ ...limits, room: 'by-use' }, ['leaveCores', 'briefCores', 'setAside']],
    [{ ...limits, room: 'by-use', computers: { Gable: { room: 'by-limits' } } }, []],
    [{ ...limits, computers: { Anvil: { ...ANVIL_BY_USE, jobs: 3, cores: 6 }, Gable: { cores: 2 } } }, ['jobs']],
    [{ leaveCores: { value: 2, on: ['Anvil'] }, computers: { Anvil: ANVIL_BY_USE } }, ['leaveCores']],
    [{ computers: { Anvil: { ...ANVIL_BY_USE, cores: 0 } } }, []],
    [{ computers: { Anvil: { ...ANVIL_BY_USE, cores: { value: 0, until: '2027-04-14T22:00:00Z', then: 6 } } } }, []],
    [{ computers: { Anvil: { room: { value: 'by-use', until: '2027-04-14T19:00:00Z', then: 'by-limits' }, jobs: 3 } } }, []],
    [{ room: 'by-use', copies: 2, minutes: 40 }, []],
  ] as const) assert.deepEqual(idle(some), expected, JSON.stringify(some));
});
