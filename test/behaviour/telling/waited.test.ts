// How long something waited, without the time in which all work was paused.
import assert from 'node:assert/strict';
import test from 'node:test';
import { waitedFor, waitedIn } from '../../../src/telling/domain/today.ts';

test('time that two pauses share is taken off once, and nobody has waited for less than nothing', () => {
  const pauses = [{ from: 40, to: 70 }, { from: 10, to: 50 }, { from: 20, to: 30 }];
  assert.deepEqual([waitedIn({ from: 0, to: 100 }, pauses), waitedIn({ from: 10, to: 60 }, pauses), waitedIn({ from: 60, to: 50 }, pauses)], [40, 0, 0]);
  assert.equal(waitedFor(40, 0, pauses), 100, 'and the moment at which it had waited so long agrees');
  assert.equal(waitedIn({ from: 0, to: 100 }, [{ from: 10, to: 20 }, { from: 30, to: 40 }]), 80);
});
