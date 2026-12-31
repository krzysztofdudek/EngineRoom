// Shows that our own runner turns red on each way a test can go wrong that Node's runner sees too, and that it leaves out no file of tests
// after a change that this one could notice: node test/warm/tried.mjs
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HEAD = "import assert from 'node:assert/strict'; import test from 'node:test';\n";
const RED = {
  'a test that is wrong': "test('one', () => { assert.equal(1, 2); });",
  'a rejected promise that nobody handles': "test('one', async () => { Promise.reject(new Error('lost')); });",
  'an error thrown after its test has ended': "test('one', async () => { setTimeout(() => { throw new Error('late'); }, 5); });",
  'an error thrown after its test has ended, while the next one runs': "test('one', () => { setImmediate(() => { throw new Error('late'); }); }); test('two', async () => { await new Promise((resolve) => { setTimeout(resolve, 20); }); });",
  'a test that never ends': "test('one', async () => { await new Promise(() => {}); });",
  'a test that never ends and stays busy': "test('one', async () => { for (;;) await new Promise((resolve) => { setTimeout(resolve, 1); }); });",
  'a test that runs in a circle': "test('one', () => { for (;;) {} });",
  'a test that ends its process': "test('one', () => { process.exit(0); });",
  'a file that does not load': "import './is-not-there.js'; test('one', () => {});",
  'a file with no test': 'assert.ok(true);',
  'an only as an option': "test('one', { only: true }, () => {}); test('two', () => {});",
  'an only as a call': "test.only('one', () => {});",
  'a variable of the process left for the next test': "test('one', () => { process.env.LEFT = 'x'; });",
  'a global left for the next test': "test('one', () => { globalThis.left = 1; });",
  'a clock left for the next test': "test('one', () => { Date.now = () => 0; });",
  'a listener left for the next test': "test('one', () => { process.on('exit', () => {}); });",
  'a folder left for the next test': "test('one', () => { process.chdir('/'); });",
  'a last deed that goes wrong': "test('one', (t) => { t.after(() => { throw new Error('clearing'); }); });",
  'a last deed of the file that goes wrong': "import { after } from 'node:test'; after(() => { throw new Error('clearing'); }); test('one', () => {});",
};
const GREEN = {
  'a test that is right': "test('one', async (t) => { t.after(() => {}); assert.equal(await Promise.resolve(1), 1); });",
  'a test that waits long for the thread pool': "import { pbkdf2 } from 'node:crypto'; test('one', async () => { const { promise, resolve } = Promise.withResolvers(); pbkdf2('a', 'b', 500_000, 32, 'sha512', resolve); await promise; });",
  'a test that writes a small file after each long piece of work': "import { mkdtemp, rm, writeFile } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; test('one', async (t) => { const folder = await mkdtemp(join(tmpdir(), 'tried-')); t.after(() => rm(folder, { recursive: true })); for (let nth = 0; nth < 4; nth += 1) { for (const from = performance.now(); performance.now() - from < 60;); await writeFile(join(folder, 'a'), 'x'); } });",
};

const place = mkdtempSync(join(tmpdir(), 'tried-'));
process.on('exit', () => rmSync(place, { recursive: true, force: true }));
cpSync(fileURLToPath(new URL('..', import.meta.url)), join(place, 'test'), { recursive: true, filter: (path) => !/\/test\/(?!warm|measure)[^/]+/.test(path) });
// The process looks for its files beside itself, so it has to be the copy.
const { runs } = await import(pathToFileURL(join(place, 'test/warm/pool.mjs')));
writeFileSync(join(place, 'package.json'), '{"type":"module"}');
mkdirSync(join(place, 'tried'));
const all = Object.entries({ ...RED, ...GREEN }).map(([what, text], nth) => ({ what, file: `tried/${nth}.test.js`, text }));
for (const { file, text } of all) writeFileSync(join(place, file), HEAD + text);
const wrong = [];
await Promise.all(all.map(async ({ what, file }) => {
  const { told, broken } = await runs({ files: [file], jobs: 1, cwd: place, env: { TEST_HANGS_MS: '1500' }, silent: 5000 });
  const why = [...told.filter((one) => one.ok === false), ...broken][0]?.why?.split('\n')[0];
  if ((what in RED) !== (why !== undefined)) wrong.push(what);
  console.log(`${why === undefined ? 'green' : 'red  '} ${what}${why ? `  (${why})` : ''}`);
}));

/** Works for longer than its limit, and only a slow computer may take so long. */
const LONG = "import { pbkdf2 } from 'node:crypto'; test('one', async () => { const { promise, resolve } = Promise.withResolvers(); pbkdf2('a', 'b', 2_000_000, 32, 'sha512', resolve); await promise; });";
writeFileSync(join(place, 'tried/long.test.js'), HEAD + LONG);
for (const [what, slow, isRight] of [['a test over its limit on a calm computer', 1, false], ['the same on one that is a hundred times slower', 100, true]]) {
  const { told: [one] } = await runs({ files: ['tried/long.test.js'], jobs: 1, cwd: place, clock: 200, slow: () => slow });
  if (one?.ok !== isRight) wrong.push(what);
  console.log(`${one?.ok ? 'green' : 'red  '} ${what}${one?.why ? `  (${one.why.split('\n')[0]})` : ''}`);
}
console.log(wrong.length ? `FAULT our runner is mistaken about: ${wrong.join('; ')}` : `${all.length + 2} of ${all.length + 2} as they should be`);

/** A project in which each file of tests notices something else. */
const FILES = {
  'src/used.js': "export * from './deep.js';",
  'src/deep.js': 'export const deep = 1;',
  'src/later.js': 'export const later = 1;',
  'src/reads.js': "import { readFileSync } from 'node:fs'; let kept; export const text = () => kept ??= readFileSync('docs/text.txt', 'utf8');",
  'src/aside.js': 'export const aside = 1;',
  'docs/text.txt': 'one', 'docs/aside.txt': 'one', 'test/saved/1.txt': 'one',
  'test/imports.test.js': `${HEAD}import { deep } from '../src/used.js'; test('one', () => { assert.ok(deep); });`,
  'test/later.test.js': `${HEAD}test('one', async () => { assert.ok((await import('../src/later.js')).later); });`,
  'test/first.test.js': `${HEAD}import { text } from '../src/reads.js'; test('one', () => { assert.ok(text()); });`,
  'test/second.test.js': `${HEAD}import { text } from '../src/reads.js'; test('one', () => { assert.ok(text()); });`,
  'test/lists.test.js': `${HEAD}import { readdir } from 'node:fs/promises'; const all = await readdir(new URL('saved', import.meta.url)); test('one', () => { assert.ok(all.length); });`,
  'test/looks.test.js': `${HEAD}import { existsSync } from 'node:fs'; test('one', () => { existsSync('docs/comes.txt'); });`,
  'test/starts.test.js': `${HEAD}import { spawnSync } from 'node:child_process'; test('one', () => { spawnSync('sh', ['-c', 'cat docs/text.txt']); });`,
  'test/asks.test.js': `${HEAD}import { spawnSync } from 'node:child_process'; test('one', () => { spawnSync('git', ['log', '-1']); });`,
  'test/elsewhere.test.js': `${HEAD}import { spawnSync } from 'node:child_process'; test('one', () => { spawnSync('git', ['-C', '/', 'log', '-1']); });`,
};
/** What is changed, and who has to run again. Whoever starts a program does after each change, and whoever asks Git about the project does without any. */
const AGAIN = {
  'src/used.js': ['imports'], 'src/deep.js': ['imports'], 'src/later.js': ['later'], 'docs/text.txt': ['first', 'second'], 'src/reads.js': ['first', 'second'], 'test/saved/1.txt': ['lists'],
  'test/saved/2.txt': ['lists'], 'docs/comes.txt': ['looks'], 'src/aside.js': [], 'docs/aside.txt': [], 'test/later.test.js': ['later'],
};
for (const [path, text] of Object.entries(FILES)) { mkdirSync(dirname(join(place, path)), { recursive: true }); writeFileSync(join(place, path), text); }
const { greens, reachedBy } = await import(pathToFileURL(join(place, 'test/warm/green.mjs')));
const names = Object.keys(FILES).filter((path) => path.endsWith('.test.js')).map((path) => path.slice(5, -8));
const fileOf = (name) => `test/${name}.test.js`;
const { told, broken, ended } = await runs({ files: names.map(fileOf), jobs: 1, cwd: place });
const [green, reached] = [greens(place, 'run'), reachedBy(ended)];
for (const name of names) green.keep(fileOf(name), reached(fileOf(name)), told.filter((one) => one.file === fileOf(name)));
const again = () => { const now = greens(place, 'run'); return names.filter((name) => !now.told(fileOf(name))).sort().join(); };
const mistakes = [...broken.map(({ why }) => why), ...again() !== 'asks' ? [`with no change at all ${again() || 'nothing'} would run again`] : []];
for (const [path, wanted] of Object.entries(AGAIN)) {
  const before = path in FILES ? readFileSync(join(place, path), 'utf8') : null;
  writeFileSync(join(place, path), `${before ?? ''}\n`);
  const right = [...wanted, 'asks', 'starts'].sort().join();
  const is = again();
  console.log(`${path} is another: ${is} again`);
  if (is !== right) mistakes.push(`after a change of ${path} ${is || 'nothing'} runs again, and ${right} should`);
  if (before === null) rmSync(join(place, path)); else writeFileSync(join(place, path), before);
}
for (const one of mistakes) console.log(`FAULT ${one}`);
process.exitCode = wrong.length || mistakes.length ? 1 : 0;
