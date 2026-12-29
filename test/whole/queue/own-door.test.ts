// The queue and the command that ship, in one home without a `computer.json`: they find each other through a door on the disk.
import assert from 'node:assert/strict';
import { access, stat } from 'node:fs/promises';
import test from 'node:test';
import { twoHomes } from '../../driver/homes.ts';
import { NOT_REAL } from '../../driver/real.ts';

test('real queue: `lease rent` finds the one of its own home, also after the queue was killed and begins again', { skip: NOT_REAL }, async (t) => {
  const homes = await twoHomes(t, { files: {}, heavyOn: [] });
  const off = async () => { const its = homes.typesAtQueue('rent', 'off', '--now'); return [await its.ended, its.out() + its.err()] as const; };
  const [alone, said] = await off();
  assert.deepEqual([alone, /with one computer nothing is rented/.test(said)], [1, true], said);
  let queue = await homes.queue();
  const folder = `${homes.root}/q/.oma/engine-room/data/queue`;
  assert.equal((await stat(folder)).mode & 0o777, 0o700);
  assert.deepEqual([(await off())[0]], [0]);
  await queue.kill();
  await access(`${folder}/here`);
  assert.deepEqual(await off(), [1, 'lease: the queue does not answer. Nothing changed\n']);
  queue = await homes.queue();
  const [exit, now] = await off();
  assert.equal(exit, 0, now);
  await queue.goes();
  assert.deepEqual(await off(), [1, 'lease: the queue does not answer. Nothing changed\n']);
});
