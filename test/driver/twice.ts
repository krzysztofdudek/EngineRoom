import assert from 'node:assert/strict';
import { live, type Ask, type Told } from '../../sim/world.ts';

/** Plays a world twice. The same number has to give the same record, or a failure could not be played again. */
export async function twice(ask: Ask): Promise<Told> {
  const [first, again] = [await live(ask), await live(ask)];
  assert.equal(again.journal.join('\n'), first.journal.join('\n'), 'the second time gave the same record');
  assert.deepEqual(again, first, 'the second time ended the same');
  return first;
}
