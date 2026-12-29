// `lease leave` with every program that ships: the queue, two receivers and the commands, each in a home of its own.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import test from 'node:test';
import { twoHomes } from '../../driver/homes.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { NOT_ALONE } from '../../driver/system.ts';

const files = { 'job.sh': 'echo "$1" >> "$HOME/../began"\necho high tide\n' };
const TYPES = ['cpu', '--system', 'any', '--', 'sh', './job.sh'];
/** What it says of a queue that does not answer. */
const SILENT = [/^the queue does not answer/];

test('real lease: a job that is typed right after its computer has left begins there, though another one stands for the group', { skip: NOT_REAL || NOT_ALONE }, async (t) => {
  const homes = await twoHomes(t, { files, heavyOn: ['Heron', 'Anvil'] });
  const group = { group: { name: 'Desk', cores: cpus().length, alone: 'Heron' } };
  const [heron, anvil] = [await homes.computer('Heron', 0, group), await homes.computer('Anvil', cpus().length, group)];
  await homes.queue();
  await heron.receiver();
  await anvil.receiver();
  const left = anvil.types('leave');
  assert.equal(await left.ended, 0, `${left.out()}${left.err()}`);
  assert.match(left.out(), /^Anvil is in no queue any more, and has a line of its own/);
  const typed = anvil.types(...TYPES, 'after');
  assert.deepEqual([await typed.ended, typed.out()], [0, 'high tide\n'], typed.err());
  assert.equal(readFileSync(`${homes.root}/began`, 'utf8'), 'after\n');
});

test('real lease: a computer leaves a queue that is gone, also after a job of its own has run in the silence', { skip: NOT_REAL || NOT_ALONE }, async (t) => {
  const homes = await twoHomes(t, { files, heavyOn: ['Heron', 'Anvil'], may: SILENT, faster: 10 });
  const anvil = await homes.computer('Anvil', cpus().length);
  const queue = await homes.queue();
  await anvil.receiver();
  await queue.kill();
  const typed = anvil.types(...TYPES, 'alone');
  assert.deepEqual([await typed.ended, typed.out()], [0, 'high tide\n'], typed.err());
  const left = anvil.types('leave');
  assert.equal(await left.ended, 0, `${left.out()}${left.err()}`);
  assert.match(left.out(), /^Anvil is in no queue any more, and has a line of its own\. The queue did not answer\./);
});
