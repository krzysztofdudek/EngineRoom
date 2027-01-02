// One command that its project does in another way on each system, typed on one computer and run on the other, with the programs that ship.
import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import test from 'node:test';
import { twoHomes } from '../../driver/homes.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { IS_MAC } from '../../driver/system.ts';

const SAYS = "console.log(JSON.stringify([process.argv.slice(2), process.env.TIDE, existsSync('made') ? readFileSync('made', 'utf8') : null]));";
const wayOf = (system: string) => ({ command: `node on.mjs --on ${system} "two words" *`, env: { TIDE: system }, prepare: `echo ${system} > made`, keep: ['made'] });
const files = {
  'on.mjs': `import { existsSync, readFileSync } from 'node:fs';\n${SAYS}`, 'typed.mjs': 'process.exit(9);',
  'lease.json': JSON.stringify({ form: 1, jobs: [{ command: 'node typed.mjs *', system: 'any', programs: ['node'], on: { linux: wayOf('linux'), macos: wayOf('macos') } }] }),
};
const [HERE, NAME, OTHER] = IS_MAC ? ['macos', 'macOS', 'linux'] as const : ['linux', 'Linux', 'macos'] as const;
const TYPED = ['$HOME', "it's; echo no", '*', ''];

test('real way: the way of its system runs on the other computer, with the words as they were typed, and the other way runs nowhere', { skip: NOT_REAL }, async (t) => {
  const homes = await twoHomes(t, { files, heavyOn: ['Heron', 'Anvil'], faster: 1 });
  const [heron, anvil] = [await homes.computer('Heron', 0), await homes.computer('Anvil', cpus().length)];
  await homes.queue();
  await heron.receiver();
  await anvil.receiver();
  const typed = heron.types('cpu', '--', 'node', 'typed.mjs', ...TYPED);
  assert.equal(await typed.ended, 0, `${typed.out()}${typed.err()}`);
  assert.deepEqual(JSON.parse(typed.out()), [['--on', HERE, 'two words', ...TYPED], HERE, `${HERE}\n`]);
  assert.match(typed.err(), new RegExp(`^lease: job 1 runs on Anvil \\(${NAME}\\), on commit [^]*^lease: job 1 ran on Anvil \\(${NAME}\\)$`, 'm'));
  const other = heron.types('cpu', '--system', OTHER, '--now', '--', 'node', 'typed.mjs');
  assert.notEqual(await other.ended, 0);
  assert.equal(other.out(), '', 'neither way of it has run');
  const shown = heron.types('project', 'try', '--', 'node', 'typed.mjs', 'x');
  assert.equal(await shown.ended, 0, shown.err());
  for (const system of ['linux', 'macos']) assert.ok(shown.out().includes(`    runs "node on.mjs --on ${system} 'two words' x", prepared with "echo ${system} > made"\n`), shown.out());
});
