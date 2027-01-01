// Whether somebody is at a computer, from what Caretaker and its system say, and how T3 answers there.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes } from '../../../sim/things/passing.ts';
import { careIn, doorIn, type Care } from '../../../src/shared/domain/caretaker.ts';
import { LONG_AWAY_MS, seatedIn, seatOf, untouchedBy, untouchedOf } from '../../../src/shared/domain/presence.ts';
import { two } from '../../driver/two.ts';

const NOW = Date.parse('2031-03-10T08:03:00.000Z');
const at = (seconds = 0) => new Date(NOW - seconds * 1_000).toISOString();
const person = (more: object = {}, seconds = 0) => ({ form: 1, at: at(), answers: [], person: { at: at(seconds), idle_seconds: 1_900, locked: false, display_held: false, ...more } });
const untouched = (said: unknown) => careIn(said, null, NOW)?.untouched_ms;

test('nobody is there when the screen is locked, or when nothing was touched and no program keeps it on', () => {
  assert.equal(untouched(person()), 1_900_000);
  assert.equal(untouched(person({ locked: true, idle_seconds: null, display_held: null })), LONG_AWAY_MS);
  assert.equal(untouched(person({ display_held: true })), 0, 'a film');
  for (const more of [{ idle_seconds: null }, { idle_seconds: -1 }, { idle_seconds: 'long' }, { locked: null }, { display_held: null }, { display_held: undefined }]) assert.equal(untouched(person(more)), null, JSON.stringify(more));
  assert.deepEqual([untouched(person({}, 60)), untouched(person({}, 61)), untouched(person({ locked: true }, 61))], [1_900_000, null, null], 'an old word is none');
  assert.equal(untouched({ form: 1, answers: [], person: null }), 'unasked');
  for (const said of [undefined, null, 'text', [], {}, { form: 2 }]) assert.equal(careIn(said, null, NOW), null);
});
test('T3 is late once no answer came, or once two answers in a row took two seconds, and never for one that is gone', () => {
  const says = (its: object, before: Care | null = null) => careIn({ form: 1, answers: [{ what: 't3', on: null, at: at(), ms: 40, since: null, why: null, ...its }], person: null }, before, NOW);
  const late = (care: Care | null) => care?.t3.map((one) => one.late);
  assert.deepEqual([late(says({})), late(says({ ms: null, why: 'late' })), late(says({ ms: null, why: 'gone' })), late(says({ ms: null, why: 'refused' })), late(says({ ms: null, why: null }))], [[false], [true], [], [], []]);
  const slow = says({ ms: 2_000, at: at(10) });
  assert.deepEqual([late(slow), late(says({ ms: 2_000, at: at(10) }, slow)), late(says({ ms: 2_400 }, slow)), late(says({ ms: 1_999 }, slow)), late(says({ ms: 2_400, on: 'Mill' }, slow))], [[false], [false], [true], [false], [false]], 'the same answer read twice is one');
  const second = says({ ms: 2_400 }, slow);
  assert.deepEqual([late(says({ ms: 2_400 }, second)), late(says({ ms: null, why: 'late', at: at(61) }))], [[true], []]);
  assert.deepEqual([late(says({ what: 'mail' })), late(says({ on: 'a\nb' }))], [[], []]);
});
test('Caretaker is asked at the port of its settings, and nowhere without one', () => {
  assert.deepEqual([{ door: { port: 4_100 } }, { door: null }, {}, null, { door: { port: '80' } }, { door: { port: 70_000 } }].map(doorIn), [4_100, null, null, null, null, null]);
});
test('on a Linux only a session with a screen or at its own keys is somebody, and each is asked for how long it rests', () => {
  const file = (name: string, its: object) => ({ name, text: `# private\n${Object.entries(its).map(([key, value]) => `${key}=${value}`).join('\n')}\n` });
  const [ssh, greeter, manager, drawn, keys, shut] = [
    file('1', { TYPE: 'tty', CLASS: 'user', STATE: 'active', REMOTE: 1 }), file('c1', { TYPE: 'wayland', CLASS: 'greeter', STATE: 'active', SEAT: 'seat0' }), file('2', { TYPE: 'unspecified', CLASS: 'manager', STATE: 'active' }),
    file('3', { TYPE: 'wayland', CLASS: 'user', STATE: 'online', SEAT: 'seat0' }), file('4', { TYPE: 'tty', CLASS: 'user', STATE: 'active', SEAT: 'seat0' }), file('5', { TYPE: 'x11', CLASS: 'user', STATE: 'closing' }),
  ];
  assert.deepEqual([seatedIn([ssh, greeter, manager, shut]), seatedIn([ssh, drawn, keys]), seatedIn([file('6', { STATE: 'active' })])], [[], ['3', '4'], ['6']]);
  const said = (idle: string, locked = 'no', since = (NOW - 900_000) * 1_000) => seatOf(`IdleHint=${idle}\nIdleSinceHint=${since}\nLockedHint=${locked}\n`, NOW);
  assert.deepEqual([said('yes'), said('no'), said('no', 'yes'), said('yes', 'no', 0), seatOf('', NOW)].map(untouchedOf), [900_000, 0, LONG_AWAY_MS, null, null]);
  assert.deepEqual([untouchedBy([]), untouchedBy([said('yes'), said('no', 'yes')]), untouchedBy([said('yes'), said('no')]), untouchedBy([said('no', 'yes'), seatOf('', NOW)])], [LONG_AWAY_MS, 900_000, 0, null], 'whoever was there last counts');
});
test('a computer says how long nobody was at it: by Caretaker when that answers, else by its system, and nothing when neither can tell', async () => {
  let [care, system, isDeaf]: [unknown, number | null, boolean] = [undefined, 1_260_000, false];
  const told: unknown[] = [];
  const { clock } = await two({ anvil: { care: () => care, machine: () => isDeaf ? 'could not ask' : { untouched: system }, tells: ({ untouched_minutes, t3 }) => { told.push([untouched_minutes, t3]); } } });
  const now = () => new Date(clock.now()).toISOString();
  const says = async () => { await passes(clock, 60_000); return told.at(-1); };
  assert.deepEqual(await says(), [10, null], 'that the ten minutes have passed, and not how many there were');
  care = { form: 1, answers: [], person: null };
  assert.deepEqual(await says(), [10, []], 'on a Linux it says nothing of a person');
  isDeaf = true;
  assert.deepEqual(await says(), [null, []], 'that nobody is there does not go on by itself');
  isDeaf = false; system = null;
  assert.deepEqual(await says(), [null, []]);
  // It speaks at the moment in which it is asked.
  Object.defineProperty(care = {}, 'form', { value: 1, enumerable: true });
  Object.defineProperties(care, { person: { enumerable: true, get: () => ({ at: now(), idle_seconds: 130, locked: false, display_held: false }) }, answers: { enumerable: true, get: () => [{ what: 't3', on: null, at: now(), ms: null, why: 'late' }] } });
  assert.deepEqual(await says(), [0, [{ on: null, ms: null, late: true }]]);
});
test('a computer says only whether the minutes have passed that the queue has for it, and nothing when nobody ever sits there', async () => {
  let minutes = 12;
  const told: unknown[] = [];
  const { clock, place } = await two({ anvil: { machine: () => ({ untouched: minutes * 60_000 }), tells: ({ untouched_minutes }) => { told.push(untouched_minutes); } } });
  const says = async (is: number) => { minutes = is; await passes(clock, 90_000); return told.at(-1); };
  const tunes = (person: number | 'never') => place.tunes(JSON.stringify({ form: 1, computers: { Anvil: { person } } }));
  assert.deepEqual([await says(9), await says(12), await says(700)], [0, 10, 10]);
  tunes(15);
  assert.deepEqual([await says(12), await says(16)], [0, 15]);
  tunes('never');
  assert.deepEqual([await says(3), await says(700)], [0, 0]);
});
