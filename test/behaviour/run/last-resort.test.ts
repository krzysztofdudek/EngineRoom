// When a computer has so little left that its largest job is ended.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NEW } from '../../../src/passage/offers.ts';
import { largestOf, lookedAt, NOT_LOOKED, type Room } from '../../../src/run/domain/last-resort.ts';
import { endsAt, lastFor, newRun, type Watched, type Watching } from '../../../src/run/domain/watch.ts';

const GB = 1_073_741_824;
const LINES = { memory: 3, disk: 15 };
const NEW_WATCH: Watching = { back: 0, refused: false, emptied: null, waits: null };
const room = (free: number, disk: number | null, memory = 64): Room => ({ memory: memory * GB, memory_free: free * GB, disk_free: disk === null ? null : disk * GB });
/** At which of these looks one is ended, when each such time ends one. */
function endsIn(looks: readonly (Room | 'could not ask')[], lines = LINES): readonly number[] {
  let so = NOT_LOOKED;
  return looks.flatMap((look, nth) => { const { isTime, ...next } = lookedAt(so, look, lines); so = isTime ? { ...next, isDone: true } : next; return isTime ? [nth] : []; });
}
const [SHORT, MUCH] = [room(2.9, 14.9), room(20, 80)];

test('it is time at the second look in a row at which both are short, and then not again until one of them was above its line', () => {
  assert.deepEqual(endsIn([SHORT]), []);
  assert.deepEqual(endsIn([MUCH, SHORT, SHORT, SHORT, SHORT, SHORT]), [2]);
  assert.deepEqual(endsIn([SHORT, MUCH, SHORT, MUCH, SHORT]), []);
  for (const again of [room(3, 14), room(2, 15)]) assert.deepEqual(endsIn([SHORT, SHORT, SHORT, again, SHORT, SHORT]), [1, 5], 'exactly on its line is enough');
});
test('what nobody knows is no sign of want, and none of plenty', () => {
  for (const unknown of [room(2, null), 'could not ask'] as const) {
    assert.deepEqual(endsIn([SHORT, unknown, SHORT, unknown]), []);
    assert.deepEqual(endsIn([SHORT, SHORT, unknown, SHORT, SHORT]), [1]);
  }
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
test('its programs are asked at once, and after ten seconds the system ends them, whatever else goes on', () => {
  const run: Watched = { ...newRun(0), progress: { ...NEW, given: true, begun: 4 }, began: 1_000 };
  assert.deepEqual(endsAt(run, 'last-resort', 1_200, 5_000), { why: 'last-resort', at: 5_000 });
  const ending: Watched = { ...run, ends: { why: 'last-resort', at: 5_000 } };
  for (const more of [{}, { refused: true }, { back: 9_000 }]) assert.equal(lastFor(ending, { ...NEW_WATCH, ...more }), 15_000);
});
