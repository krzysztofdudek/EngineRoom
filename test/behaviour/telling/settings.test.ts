// What can be set from day to day: the list for each reader, the bounds, an end, and who changed it.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Entry, Line } from '../../../src/line/offers.ts';
import { changedIn, settingsSet, withSets, type Setting } from '../../../src/telling/domain/changed.ts';
import { dueIn, piled, type Pile } from '../../../src/telling/domain/ends.ts';
import { judged, listed, mendedBy, SETTINGS, type Wish } from '../../../src/telling/domain/settings.ts';
import { readHere, setForm, settingsForm } from '../../../src/telling/forms/settings.ts';
import { namedForm } from '../../../src/talk/offers.ts';
import { at, name } from '../../driver/alice.ts';
import { savedOf } from '../../driver/saved.ts';
import { HOLDS, MORE, STEERS } from '../../driver/settings.ts';

const HERE = name('Anvil');
const NOW = at('12:10:00');

test('the list is written as its first number wrote it', () => {
  // Of what kinds the hidden ones are and why a share has no effect came with 0.20.0.
  const { hidden_of, settings, ...first } = JSON.parse(JSON.stringify(settingsForm(listed(STEERS, MORE), NOW))) as Record<string, unknown> & { readonly settings: readonly Record<string, unknown>[] };
  assert.deepEqual({ ...first, settings: settings.map(({ idle_for, ...one }) => one) }, JSON.parse(savedOf('telling/settings', 1)));
  assert.deepEqual([hidden_of, settings.flatMap(({ idle_for }) => idle_for ?? [])], [{ rented: 0, computer: 0, area: 0 }, ['fixed-cores']]);
});
test('whoever sees no area hears nothing but how many there are, and a computer always sees itself', () => {
  const all = listed(STEERS, MORE);
  const nobody = listed({ self: null, areas: [], steers: false }, MORE);
  assert.deepEqual([all.settings.length, all.hidden, nobody.settings, nobody.hidden], [13, 0, [], 13]);
  const itself = listed({ self: name('Heron'), areas: [], steers: false }, MORE);
  assert.deepEqual(itself.settings.map(({ id, of, whyNot }) => [id, of, whyNot]), [['in_queue', 'Heron', null], ['gives.shared', 'Heron', 'may-not-steer'], ['person', 'Heron', 'may-not-steer']]);
  assert.equal(itself.hidden, 10);
  assert.deepEqual([all, nobody, itself].map(({ hidden_of }) => hidden_of), [{ rented: 0, computer: 0, area: 0 }, { rented: 5, computer: 6, area: 2 }, { rented: 5, computer: 3, area: 2 }]);
});
test('a limit that stands above the bounds is its own highest', () => {
  const high = listed(STEERS, { ...HOLDS, rented: { ...HOLDS.rented, holds: { ...HOLDS.rented.holds, 'rent.month': { value: 2_500 } } } }).settings.find(({ id }) => id === 'rent.month');
  const to = (value: number) => judged(high, { value, until: null, was: null }, NOW);
  assert.deepEqual([high?.max, to(2_500), to(1_200), to(2_500.5)], [2_500, { value: 2_500 }, { value: 1_200 }, { refused: 'out-of-bounds' }]);
});
test('each of them takes its bounds and its default, and nothing beside them', () => {
  const open = { ...MORE, computers: MORE.computers.filter((one) => one.name === 'Heron') };
  for (const one of listed(STEERS, open).settings.filter(({ whyNot }) => whyNot === null)) {
    const row = SETTINGS.find(({ id }) => id === one.id);
    assert.ok(row);
    const takes = (value: Wish['value'], more: Partial<Wish> = {}) => 'value' in judged(one, { value, until: null, was: null, ...more }, NOW);
    if (row.kind === 'switch') assert.deepEqual([takes(true), takes(false), takes(1)], [true, true, false], row.id);
    else assert.deepEqual([takes(row.min), takes(row.max), takes(row.min - 1), takes(row.max + 1), takes(true), takes(row.min + 1 / 3), takes(NaN), takes(Infinity)], [true, true, false, false, false, false, false, false], row.id);
    assert.equal(takes(null), row.default !== null, `${row.id}: what holds without a word`);
    assert.deepEqual([takes(one.value, { until: NOW }), takes(one.value, { until: NOW + 1 }), takes(one.value, { was: one.value })], [false, true, true], row.id);
  }
});
test('what would help is named in the steps of the setting, and never less than it needs', () => {
  const of = (at_least: number) => mendedBy({ of: 'month', at_least }).atLeast;
  assert.deepEqual([of(3_500_000), of(3_500_001), of(3_010_000), of(1)], [3.5, 4, 3.5, 0.5]);
  assert.deepEqual([mendedBy({ of: 'on', at_least: null }), mendedBy({ of: 'most', at_least: 4 })], [{ id: 'rent.on', why: 'off', atLeast: null }, { id: 'rent.most', why: 'most-at-once', atLeast: 4 }]);
});

test('ends lie on each other: each goes back to the one that lasts longer, and the last one to what was there', () => {
  const sets = (all: readonly (readonly [number, number | null])[]) => all.reduce<{ pile: Pile<number>; value: number }>(({ pile, value }, [next, until]) => ({ pile: piled(pile, { value: next, until, back: value }), value: next }), { pile: [], value: 40 });
  /** What holds after each moment. */
  const plays = (all: readonly (readonly [number, number | null])[]) => {
    let { pile, value } = sets(all);
    return [1, 2, 3, 4].map((now) => { const due = dueIn(pile, value, now); if (due !== 'nothing' && due !== 'drops') { value = due.back; pile = due.rest; } return value; });
  };
  assert.deepEqual(plays([[90, 2]]), [90, 40, 40, 40]);
  assert.deepEqual(plays([[90, 3], [20, 2]]), [20, 90, 40, 40]);
  assert.deepEqual(plays([[90, 2], [20, 3]]), [20, 20, 40, 40]);
  assert.deepEqual(plays([[90, 4], [60, 3], [20, 2]]), [20, 60, 90, 40]);
  assert.deepEqual(plays([[90, 4], [60, 2], [20, 3]]), [20, 20, 90, 40]);
  assert.deepEqual(plays([[90, 2], [20, null]]), [20, 20, 20, 20], 'for good');
  const { pile } = sets([[90, 4], [20, 2]]);
  assert.deepEqual(dueIn(pile, 20, 5), { back: 40, rest: [] }, 'when both are over at once, what was there before both');
  assert.equal(dueIn(pile, 30, 1), 'drops', 'somebody has said another one');
});

const holds = (rent: { readonly day: number } | null, on: boolean, more: { readonly entries?: readonly Entry[]; readonly computers?: Line['computers']; readonly ends?: ReadonlyMap<string, number> } = {}, last: readonly Setting[] = []) =>
  settingsSet({ entries: [], rent: {}, limits: rent && { day: rent.day * 1_000_000, month: 40_000_000 }, size: null, computers: [], on: { is: on, until: null }, ends: new Map(), ...more }, last, NOW);
test('a change says who made it only for the one that they changed, and that is known until the next one', () => {
  const [first, next] = [holds({ day: 6 }, true), holds({ day: 8 }, false)];
  const word = { by: 'person', on: HERE, from: name('page') } as const;
  const changes = changedIn(first, next, NOW, (one) => one === 'rent.limit.day' ? word : undefined);
  assert.deepEqual(changes.map(({ name: one, from, to, word: its }) => [one, from, to, its.by, its.on, its.from]), [['rent.limit.day', 6, 8, 'person', 'Anvil', 'page'], ['rent.on', true, false, null, null, null]]);
  const kept = withSets(first, next, changes);
  const later = withSets(kept, holds({ day: 8 }, false), []);
  assert.deepEqual(later.find((one) => one.name === 'rent.limit.day')?.set, { ...word, since: NOW });
  assert.equal(later.find((one) => one.name === 'rent.limit.month')?.set, undefined);
});
test('that renting is on is no change when a newer version only begins to write it down', () => {
  const before = holds({ day: 6 }, true).filter((one) => one.name !== 'rent.on');
  assert.deepEqual(changedIn(before, holds({ day: 6 }, true), NOW), []);
  assert.deepEqual(holds(null, false), [], 'and without a limit there is nothing');
});
test('another end is a change too', () => {
  const ends = new Map([['rent.limit.day', NOW + 1]]);
  assert.deepEqual(changedIn(holds({ day: 6 }, true), holds({ day: 6 }, true, { ends }), NOW).map(({ from, to, until }) => [from, to, until]), [[6, 6, NOW + 1]]);
});

test('whoever may not see the computer where one was set hears only that a person did it', () => {
  const sets = new Map([['rent.month', { by: 'person', on: name('Heron'), from: name('page'), since: NOW }] as const]);
  const reads = (self: string, areas: readonly string[]) => listed({ self: name(self), areas: areas.map(name), steers: false }, { ...MORE, sets }).settings.find(({ id }) => id === 'rent.month')?.set;
  assert.deepEqual(reads('Anvil', ['Own work']), { by: 'person', on: null, from: null, since: NOW });
  for (const [self, areas] of [['Anvil', ['Own work', 'Osprey Ferries']], ['Heron', ['Own work']]] as const) assert.deepEqual(reads(self, areas), sets.get('rent.month'), self);
});

test('an area whose mark nobody here can read is only counted, also in what an older queue says, and every other field loses a mark', () => {
  const mark = name(`unnamed-${'a1b2c'.repeat(4)}`);
  const all = listed(STEERS, { ...MORE, areas: [...HOLDS.areas, { name: mark, rented: false }] });
  const reads = (some: object) => { const said = namedForm({ form: new TextEncoder().encode(JSON.stringify(some)) }, new Map()); assert.ok('form' in said); return JSON.parse(new TextDecoder().decode(said.form as Uint8Array)); };
  const before = settingsForm(all, NOW);
  assert.equal(before.settings.at(-1)?.of.name, mark);
  assert.deepEqual(readHere(reads(before)), { ...before, settings: before.settings.slice(0, -1), hidden: 1, hidden_of: { rented: 0, computer: 0, area: 1 } });
  const { hidden_of: _, ...older } = before;
  assert.deepEqual(readHere(reads(older)), { ...older, settings: before.settings.slice(0, -1), hidden: 1 }, 'an older queue does not say of what they are');
  const one = all.settings.at(-1);
  assert.ok(one);
  assert.deepEqual(readHere(reads(setForm(one, NOW))), { form: 1, refused: 'unknown-setting' });
  assert.deepEqual(reads({ project: mark, title: 'Own work' }), { project: null, title: 'Own work' });
});
