import assert from 'node:assert/strict';
import test from 'node:test';
import { clockOf, sleepingClock } from '../../../sim/ports/shared/clock.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { clockThatRests } from '../../../src/shared/adapters/clock/macos.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { counted } from '../../../src/shared/domain/awake.ts';
import type { Clock } from '../../../src/shared/ports/clock.ts';

/** `passes` lets time go on until a promise is kept. */
function contract(side: string, clock: Clock, passes: () => void) {
  test(`${side} clock: rings in the order of the moments, and never what was called off`, async () => {
    const heard: string[] = [];
    const last = Promise.withResolvers<void>();
    const from = clock.awake();
    clock.ring(12, () => { heard.push('second'); last.resolve(); });
    clock.ring(1, () => heard.push('first'));
    clock.ring(2, () => heard.push('called off'))();
    passes();
    await last.promise;
    assert.deepEqual(heard, ['first', 'second']);
    assert.ok(clock.awake() - from >= 11);
    assert.ok(Number.isFinite(clock.now()));
  });
}
const world = inventedClock();
contract('simulated', clockOf(world), () => { while (world.next()); });
contract('real', realClock, () => {});
contract('real', clockThatRests(), () => {});

test('real clock: of a night asleep a few seconds count at the most, and of the steps between two looks all', () => {
  const moments = [1_000, 2_000, 6_000, 6_000, 5_000, 8 * 3_600_000, 8 * 3_600_000 + 1_500];
  assert.deepEqual(moments.reduce((sums, now) => { const { sum, at } = sums.at(-1) ?? { sum: 0, at: 0 }; return [...sums, counted({ sum, at }, now)]; }, [] as { sum: number; at: number }[]).map(({ sum }) => sum), [1_000, 2_000, 6_000, 6_000, 6_000, 11_000, 12_500]);
});
test('simulated clock: a sleep stands between two moments, and what was to ring in it rings after it', () => {
  const sleeps = inventedClock();
  const clock = sleepingClock(sleeps, { from: 10, until: 1_000 });
  const heard: [string, number, number][] = [];
  for (const [what, after] of [['before', 5], ['asleep', 20], ['awake', 1_010]] as const) clock.ring(after, () => heard.push([what, clock.now(), clock.awake()]));
  while (sleeps.next());
  assert.deepEqual(heard, [['before', 5, 5], ['asleep', 1_000, 10], ['awake', 1_010, 20]]);
});
