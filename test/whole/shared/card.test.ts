// The graphics card of a Mac is asked beside the looks. Programs of the test stand in for those that a Mac has, so this runs anywhere.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { machineOnMac } from '../../../src/shared/adapters/machine/macos.ts';
import { NOT_REAL } from '../../driver/real.ts';

const SAID = { memory: 32e9, pages: { size: 16_384, internal: 9, purgeable: 0, wired: 9, compressor: 0 }, short: 1, battery: false, heat: 0, state: null, inside: null };

/** A Mac whose card does what `card` says, each time that somebody asks for it. */
async function mac(t: TestContext, card: string) {
  const root = await mkdtemp(join(tmpdir(), 'person-'));
  t.after(() => rm(root, { recursive: true }));
  execFileSync('mkfifo', [join(root, 'says')]);
  await writeFile(join(root, 'python3'), `#!/bin/sh\ncase "$3" in\n*-card.py) echo asked >> '${root}/asked'\ncd '${root}'\n${card};;\n*) while read -r _; do echo '${JSON.stringify(SAID)}'; done;;\nesac\n`, { mode: 0o755 });
  const waits: number[] = [];
  /** The time that the first look gives the card is over at once, and no other look asks for any. */
  const ring = (after: number, what: () => void) => { if (after === 1_000) { waits.push(after); return realClock.ring(0, what); } return realClock.ring(after, what); };
  const machine = machineOnMac(root, { PATH: process.env.PATH ?? '', HOME: root }, { ...realClock, ring }, join(root, 'python3'));
  const gpu = async () => { const now = await machine.now(); return now === 'could not ask' ? 'no look' : now.gpu; };
  return { root, waits, gpu, asked: async () => { while (!existsSync(join(root, 'asked'))) await gpu(); return (await readFile(join(root, 'asked'), 'utf8')).trim().split('\n').length; }, says: (text: string) => writeFile(join(root, 'says'), text) };
}

test('real card: one that never answers keeps no look waiting, and counts from its answer on', { skip: NOT_REAL }, async (t) => {
  const { gpu, asked, says, waits } = await mac(t, 'read -r said < says; echo "$said"');
  assert.deepEqual([await gpu(), await gpu(), await gpu()], Array(3).fill('could not ask'));
  assert.deepEqual([await asked(), waits], [1, [1_000]], 'it is asked once, and only the first look waits for it');
  await says('1\n');
  let last: Awaited<ReturnType<typeof gpu>> = 'could not ask';
  while (last === 'could not ask') last = await gpu();
  assert.deepEqual([last, await gpu(), await asked()], [true, true, 1], 'and nobody asks again');
});
test('real card: one that says nothing is asked again by the next look', { skip: NOT_REAL }, async (t) => {
  const { gpu, root } = await mac(t, 'if [ -e known ]; then echo 0; else : > silent; fi');
  assert.equal(await gpu(), 'could not ask');
  while (!existsSync(join(root, 'silent'))) await gpu();
  await writeFile(join(root, 'known'), '');
  let last: Awaited<ReturnType<typeof gpu>> = 'could not ask';
  while (last === 'could not ask') last = await gpu();
  assert.equal(last, false);
});
