// A job that is ended as a last resort, from the typed command to its last lines, with every program that ships. The line for the disk is
// set above all that is free, and the computer is told that it has little memory: nothing is filled.
import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { twoHomes } from '../../driver/homes.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { until } from '../../driver/starts.ts';
import { IS_MAC } from '../../driver/system.ts';

/** It holds a little more than a hundred megabytes, and never ends by itself. */
const JOB = "import { createServer } from 'node:net'; globalThis.holds = Buffer.alloc(100 * 1024 * 1024, 1); createServer().listen(0, '127.0.0.1', () => console.log('holds it'));";
const files = { 'job.mjs': JOB, 'lease.json': JSON.stringify({ form: 1, jobs: [{ command: 'node job.mjs' }] }) };
const LITTLE = 'MemTotal:         524288 kB\nMemFree:           20480 kB\nMemAvailable:      20480 kB\n';

test('real way: a job that holds much is ended while hardly any memory and disk are left, and it says so', { skip: NOT_REAL || (IS_MAC && 'a Mac says its memory in another way') }, async (t) => {
  const homes = await twoHomes(t, { may: [/^the job was ended as a last resort, /], files, heavyOn: ['Heron', 'Anvil'], own: { NODE_OPTIONS: `--import=${fileURLToPath(new URL('../../driver/little-room.ts', import.meta.url))}` } });
  const at = `${homes.root}/q/.oma/engine-room`;
  await writeFile(`${at}/config/computers.json`, JSON.stringify({ form: 1, all: { limits: { outsideMinutes: 0, leaveCores: 0 }, older: { guestDiskGb: 0, lastDiskGb: 10_000 } } }));
  const [heron, anvil] = [await homes.computer('Heron', 0), await homes.computer('Anvil', cpus().length)];
  await homes.queue();
  await heron.receiver();
  await anvil.receiver();
  const typed = heron.types('cpu', '--', 'node', 'job.mjs');
  await typed.says('holds it');
  await writeFile(`${homes.root}/anvil/memory`, LITTLE);
  assert.notEqual(await typed.ended, 0, `${typed.out()}${typed.err()}`);
  assert.match(typed.err(), /^lease: the job was ended as a last resort, because Anvil had less than 1 GB of memory and \d+ GB of its disk left\. It held less than 1 GB of memory\. Type it again when more is free there, or make it smaller\nlease: job 1 was ended on Anvil$/m);
  const record = `${at}/data/queue/record`;
  const noted = async () => { const name = (await readdir(record).catch(() => [])).find((one) => one.endsWith('.brake.ndjson')); return name ? (await readFile(`${record}/${name}`, 'utf8')).split('\n').find((one) => one.includes('"last-resort"')) : undefined; };
  await until(async () => await noted() !== undefined);
  const { group, memory_free_mb, held_mb } = JSON.parse(await noted() ?? '{}') as Record<string, unknown>;
  assert.deepEqual([group, memory_free_mb], ['Anvil', 20]);
  assert.ok(Number(held_mb) >= 100 && Number(held_mb) < 1_000, `${held_mb}`);
});
