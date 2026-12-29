// Ends whatever still runs for the folder of a test, and takes the folder away, as soon as nobody holds its input any more: the test
// is over, or somebody has cut it. Its arguments are that folder, and the names of services and groups that a test has laid for it.
import { globSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { groupGoes, partGoes, unitsGo, until } from './starts.ts';
import { endsAll, endsFor, IS_MAC, takesAway } from './system.ts';

const [folder = '', ...names] = process.argv.slice(2);
// Whoever was cut does not read any more.
process.stdout.on('error', () => {});
process.stdout.write('watches\n');
await new Promise((resolve) => { process.stdin.once('close', resolve).resume(); });

/** The folder is a home, holds some, or holds the temporary folder of tests that made such ones. */
const below = (path: string) => globSync(`${folder}/{,*/,*/*/,*/*/*/}${path}`);
const isGroup = (name: string) => name.endsWith('.slice');
await unitsGo(names.filter((name) => !isGroup(name)));
if (IS_MAC && names.some(isGroup)) await takesAway(folder); else for (const name of names.filter(isGroup)) await groupGoes(name);
// A command that still lives starts a new receiver, so it takes until a look finds nobody.
await until(async () => await endsFor(folder) === 0);
if (!IS_MAC) for (const doors of below('.oma/engine-room/data/doors')) await partGoes(doors);
for (const run of [...below('.oma/engine-room/cache/jobs/runs/*/tmp'), ...globSync(`${folder}/jobs/runs/*/tmp`)]) {
  const tmp = readFileSync(run, 'utf8');
  if (/^(\/private)?\/tmp\/j-\w{6}$/.test(tmp)) { await endsAll(tmp); await rm(tmp, { recursive: true, force: true }); }
}
await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
