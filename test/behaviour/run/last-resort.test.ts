// When a computer has so little left that its largest job is ended.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NEW } from '../../../src/passage/offers.ts';
import { largestOf, lookedAt, restAfter, type Room } from '../../../src/run/domain/last-resort.ts';
import { endsAt, lastFor, newRun, type Watched, type Watching } from '../../../src/run/domain/watch.ts';

const GB = 1_073_741_824;
const LINES = { memory: 3, disk: 15 };
const NEW_WATCH: Watching = { back: 0, refused: false, emptied: null, waits: null };
const room = (free: number, disk: number | null, memory = 64): Room => ({ memory: memory * GB, memory_free: free * GB, disk_free: disk === null ? null : disk * GB });
type Look = Room | 'could not ask';
/** At which of these looks it is time. They come two seconds apart, or as far as `after` says. */
function endsIn(looks: readonly (Look | { readonly after: number; readonly look: Look })[], lines = LINES): readonly number[] {
  let [short, now] = [null as number | null, 1_000_000];
  return looks.flatMap((one, nth) => {
    const { after, look } = typeof one === 'object' && 'look' in one ? one : { after: 2_000, look: one };
    const next = lookedAt(short, look, lines, now += after);
    short = next.short;
    return next.isTime ? [nth] : [];
  });
}
const [SHORT, MUCH] = [room(2.9, 14.9), room(20, 80)];

const later = (after: number, look: Look = SHORT) => ({ after, look });

test('it is time at the second look in a row at which both are short, and not once either had room between them', () => {
  assert.deepEqual([endsIn([SHORT]), endsIn([MUCH, SHORT, SHORT])], [[], [2]]);
  for (const has of [MUCH, room(3, 14), room(2, 15), room(3, null)]) assert.deepEqual(endsIn([SHORT, has, SHORT, has, SHORT]), [], 'exactly on its line is enough');
});
test('after an end the computer rests for half an hour, and never longer when its clock was set back', () => {
  const [MINUTE, at] = [60_000, 100 * 60_000];
  assert.deepEqual([0, 29, 30, 90, -5, -60].map((later) => restAfter(at, at + later * MINUTE) / MINUTE), [30, 1, 0, 0, 30, 30]);
});
test('a look without an answer changes nothing, and two that were short count together within 30 seconds', () => {
  for (const unknown of [room(2, null), 'could not ask'] as const) {
    assert.deepEqual(endsIn([SHORT, unknown, SHORT]), [2]);
    assert.deepEqual(endsIn([unknown, unknown, SHORT, unknown]), []);
    assert.deepEqual(endsIn([SHORT, later(16_000, unknown), later(14_000)]), [2]);
    assert.deepEqual(endsIn([SHORT, later(16_000, unknown), later(14_001), SHORT]), [3]);
  }
});
test('what was seen before a sleep does not count with the first look after it', () => {
  assert.deepEqual(endsIn([SHORT, later(8 * 3_600_000), SHORT]), [2]);
});
test('one of them alone is no sign, and a nought in either line switches it off', () => {
  assert.deepEqual([endsIn([room(1, 15), room(1, 15)]), endsIn([room(3, 1), room(3, 1)])], [[], []]);
  for (const lines of [{ memory: 0, disk: 15 }, { memory: 3, disk: 0 }]) assert.deepEqual(endsIn([room(0, 0), room(0, 0)], lines), []);
});
test('on a small computer the line for the memory is a tenth of what it has', () => {
  assert.deepEqual(endsIn([room(0.8, 5, 8), room(0.8, 5, 8)]), []);
  assert.deepEqual(endsIn([room(0.79, 5, 8), room(0.79, 5, 8)]), [1]);
});
test('the largest is chosen, and nobody when it goes already or holds less than a tenth of all memory', () => {
  const one = (held: number, goes = false) => ({ held: held * GB, goes });
  const [small, large, going] = [one(5), one(40), one(41, true)];
  assert.equal(largestOf([small, large], MUCH), large);
  assert.equal(largestOf([small, large, going], MUCH), null, 'what it gives back comes by itself');
  assert.equal(largestOf([small, one(6.3)], MUCH), null);
  assert.equal(largestOf([], MUCH), null);
});
test('a cancel does not lengthen it, and does not take the place of what was decided first', () => {
  const ends = { why: 'last-resort', at: 5_000 } as const;
  assert.deepEqual(endsAt({ ...newRun(0), ends }, 'withdrawn', 1_200, 7_000), ends);
  assert.deepEqual(endsAt({ ...newRun(0), ends: { why: 'late', at: 5_000 } }, 'withdrawn', 1_200, 7_000), { why: 'withdrawn', at: 7_000 });
});
test('its programs are asked at once, and after ten seconds the system ends them, whatever else goes on', () => {
  const run: Watched = { ...newRun(0), progress: { ...NEW, given: true, begun: 4 }, began: 1_000 };
  assert.deepEqual(endsAt(run, 'last-resort', 1_200, 5_000), { why: 'last-resort', at: 5_000 });
  const ending: Watched = { ...run, ends: { why: 'last-resort', at: 5_000 } };
  for (const more of [{}, { refused: true }, { back: 9_000 }]) assert.equal(lastFor(ending, { ...NEW_WATCH, ...more }), 15_000);
});
