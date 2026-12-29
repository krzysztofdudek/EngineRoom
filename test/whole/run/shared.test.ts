// Two commands on one computer share a run on another one, with every program that ships and a long way between them.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { twoHomes } from '../../driver/homes.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { until } from '../../driver/starts.ts';
import { NOT_ALONE } from '../../driver/system.ts';

/** Two megabytes at its end, and six files. It waits in between until this test opens the way on. */
const JOB = `import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const lines = (from, to) => Array.from({ length: to - from }, (_, nth) => \`line \${from + nth} of \${process.argv[2]}\\n\`).join('');
mkdirSync('out');
for (let nth = 0; nth < 6; nth += 1) writeFileSync(\`out/\${nth}.txt\`, lines(nth * 10_000, (nth + 1) * 10_000));
process.stdout.write(lines(0, 40));
readFileSync(\`\${process.env.HOME}/../go\`);
process.stdout.write(lines(40, 100_000));
`;
const files = { 'job.mjs': JOB, 'lease.json': JSON.stringify({ form: 1, jobs: [{ command: 'node job.mjs *', system: 'any', bring: ['out/*'] }] }) };
const sum = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

test('real way: two commands that share a run elsewhere, and one that waits for the first, each get every byte and every file', { skip: NOT_REAL || NOT_ALONE }, async (t) => {
  const homes = await twoHomes(t, { files, heavyOn: ['Heron', 'Anvil'], may: [/^job \S+ (took the result of|is the same as|goes on)/] });
  execFileSync('mkfifo', [`${homes.root}/go`]);
  const [heron, anvil] = [await homes.computer('Heron', 0, {}, { slow: 25 }), await homes.computer('Anvil', cpus().length)];
  await homes.queue();
  await heron.receiver();
  await anvil.receiver();
  const words = ['node', 'job.mjs', 'tides'];
  const first = heron.types('cpu', '--', ...words);
  await first.says('line 39 of tides\n');
  const second = heron.types('cpu', '--', ...words);
  await until(async () => /job 2 /.test(second.err()));
  const again = heron.types('wait', '1');
  await again.says('line 39 of tides\n');
  writeFileSync(`${homes.root}/go`, 'on\n');
  const lines = (from: number, to: number) => Array.from({ length: to - from }, (_, nth) => `line ${from + nth} of tides\n`).join('');
  const right = lines(0, 100_000);
  for (const [who, its] of Object.entries({ first, second, again })) {
    assert.equal(await its.ended, 0, `${who}: ${its.err()}`);
    assert.deepEqual([its.out().length, sum(its.out())], [right.length, sum(right)], `${who}: ${its.err()}`);
    const folder = /the files it brought back are in (\S+)/.exec(its.err())?.[1]?.replace('~', `${homes.root}/heron`) ?? '';
    const below = join(folder, 'out');
    assert.deepEqual(readdirSync(below).sort().map((name, nth) => sum(readFileSync(join(below, name))) === sum(lines(nth * 10_000, (nth + 1) * 10_000))), Array.from({ length: 6 }, () => true), `${who}: ${its.err()}`);
  }
});
