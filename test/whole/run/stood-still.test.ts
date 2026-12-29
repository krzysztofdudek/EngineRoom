// A job that the kernel really holds still, from the typed command to its last lines, with every program that ships.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import test from 'node:test';
import { promisify } from 'node:util';
import { twoHomes } from '../../driver/homes.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { NOT_COUNTED, partHeld, partStill, until } from '../../driver/starts.ts';

/** It is over once somebody writes into the way that lies in the home of its computer. */
const JOB = "import { readFileSync } from 'node:fs'; console.log('began'); readFileSync(`${process.env.HOME}/go`); process.exitCode = 1;";
const files = { 'job.mjs': JOB, 'lease.json': JSON.stringify({ form: 1, jobs: [{ command: 'node job.mjs' }] }) };

test('real way: a red job says for how long it was held still, and on which computer', { skip: NOT_REAL || NOT_COUNTED }, async (t) => {
  const homes = await twoHomes(t, { may: [/^this job stood still for /], files, heavyOn: ['Heron', 'Anvil'] });
  const [heron, anvil] = [await homes.computer('Heron', 0), await homes.computer('Anvil', cpus().length)];
  await homes.queue();
  await heron.receiver();
  await anvil.receiver();
  const go = `${homes.root}/anvil/go`;
  await promisify(execFile)('mkfifo', [go]);
  const typed = heron.types('cpu', '--', 'node', 'job.mjs');
  await typed.says('began');
  const doors = `${homes.root}/anvil/.oma/engine-room/data/doors`;
  await partHeld(doors);
  await until(async () => await partStill(doors) >= 2_000);
  await partHeld(doors, false);
  await writeFile(go, 'on');
  assert.equal(await typed.ended, 1, `${typed.out()}${typed.err()}`);
  assert.match(typed.err(), /^lease: this job stood still for ([2-9]|\d{2,}) s, because something on Anvil stopped it for a while\. .*\nlease: this red result comes from Anvil/m);
});
