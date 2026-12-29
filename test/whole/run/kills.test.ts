// The way of a job between two computers, with every program that ships, while one of those in the middle is killed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import test from 'node:test';
import { HELD_UP } from '../../driver/good.ts';
import { twoHomes } from '../../driver/homes.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { NOT_ALONE } from '../../driver/system.ts';

test('real way: whoever is killed in the middle of a job, it runs once, and its output and its exit come home', { skip: NOT_REAL || NOT_ALONE }, async (t) => {
  // It prints, and waits until this test opens the way on.
  const files = { 'job.sh': 'echo "$1" >> "$HOME/../began"\necho one\nread -r _ < "$HOME/../go"\necho two\nexit 7\n' };
  const homes = await twoHomes(t, { may: HELD_UP, files, heavyOn: ['Heron', 'Anvil'] });
  const { root } = homes;
  execFileSync('mkfifo', [`${root}/go`]);
  // A queue that begins without their keys knows one of them before the other, and refuses what only the other could run.
  const [heron, anvil] = [await homes.computer('Heron', 0), await homes.computer('Anvil', cpus().length)];
  let queue = await homes.queue();
  const at = { heron: await heron.receiver(), anvil: await anvil.receiver() };
  const kills = {
    'the queue': async () => { await queue.kill(); queue = await homes.queue(); },
    'the receiver of the one who types': async () => { await at.heron.kill(); },
    'the receiver of the one who computes': async () => { await at.anvil.kill(); at.anvil = await anvil.receiver(); },
  };
  for (const [nth, [who, kill]] of Object.entries(kills).entries()) {
    const typed = heron.types('cpu', '--system', 'any', '--', 'sh', './job.sh', `job-${nth}`);
    await typed.says('one\n');
    await kill();
    writeFileSync(`${root}/go`, 'on\n');
    assert.deepEqual([await typed.ended, typed.out()], [7, 'one\ntwo\n'], `${who}: ${typed.err()}`);
    assert.equal(readFileSync(`${root}/began`, 'utf8'), Array.from({ length: nth + 1 }, (_, one) => `job-${one}\n`).join(''), `${who}: it began once`);
  }
});
