// A worker that is ended by force, from the typed command to the last file of its job, with every program that ships.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { twoHomes } from '../../driver/homes.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { partKilled, until } from '../../driver/starts.ts';
import { IS_MAC, isKeptOnMac, NOT_ALONE } from '../../driver/system.ts';

const PLAN = 'nobody else may read this plan';
const files = { 'job.sh': 'cp plan.txt "$TMPDIR/plan"\necho began\nexec tail -f /dev/null\n', 'plan.txt': `${PLAN}\n` };
/** The files below a folder in which this text stands. One that goes meanwhile holds nothing. */
async function holding(folder: string, text: string): Promise<readonly string[]> {
  const all = await readdir(folder, { recursive: true, withFileTypes: true }).catch(() => []);
  const found = await Promise.all(all.filter((one) => one.isFile()).map(async (one) => { const at = join(one.parentPath, one.name); return (await readFile(at, 'utf8').catch(() => '')).includes(text) ? [at] : []; }));
  return found.flat();
}

for (const kind of ['own', 'client'] as const) test(`real way: what a killed worker leaves of ${kind === 'own' ? 'a job' : "a client's job"} without Docker is cleared, though no next job comes`, { skip: NOT_REAL || NOT_ALONE }, async (t) => {
  const homes = await twoHomes(t, { files, heavyOn: ['Heron', 'Anvil'], kind });
  const [heron, anvil] = [await homes.computer('Heron', 0), await homes.computer('Anvil', cpus().length)];
  await homes.queue();
  await heron.receiver();
  await anvil.receiver();
  const typed = heron.types('cpu', '--system', 'any', '--', 'sh', './job.sh');
  await typed.says('began');
  const jobs = `${homes.root}/anvil/.oma/engine-room/cache/jobs`;
  const [run = ''] = (await readdir(`${jobs}/runs`)).filter(isMark);
  const tmp = await readFile(`${jobs}/runs/${run}/tmp`, 'utf8');
  assert.deepEqual(await readFile(`${tmp}/plan`, 'utf8'), `${PLAN}\n`);
  // Nobody wants it any more, so it is not given out again, and nothing else has the receiver clear up.
  const doors = `${homes.root}/anvil/.oma/engine-room/data/doors`;
  await partKilled(doors);
  assert.equal(await heron.types('cancel', '1').ended, 0);
  // On a slow computer it has begun once more before the word came that nobody wants it.
  await until(async () => !(await readdir(`${jobs}/runs`)).some(isMark));
  assert.equal(existsSync(tmp), false);
  if (IS_MAC) await until(async () => !await isKeptOnMac(doors));
  if (kind === 'client') assert.deepEqual([...await holding(`${homes.root}/anvil/.cache`, PLAN), ...await holding(`${homes.root}/anvil/.local`, PLAN)], []);
});
