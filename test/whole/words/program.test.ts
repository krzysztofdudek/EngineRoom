// The program `lease` itself on this computer, with an empty home. Nothing here needs a receiver, and none is started.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { endsWith, ran } from '../../driver/ends-with-test.ts';
import { NOT_REAL } from '../../driver/real.ts';

const PROGRAM = resolve('src/programs/command.ts');

test('real lease: the program answers, and gives on the exit code of a command', { skip: NOT_REAL }, async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'lease-'));
  t.after(() => rmSync(home, { recursive: true }));
  const types = async (words: readonly string[], more: Readonly<Record<string, string>> = {}) => {
    const { status, stdout, stderr } = await ran(t, process.execPath, [PROGRAM, ...words], { cwd: home, env: { PATH: process.env.PATH, HOME: home, ...more } });
    return [status, stdout, stderr];
  };
  assert.deepEqual(await types(['nonsense']), [2, '', 'lease: expected lease cpu -- <command>; lease help shows the rest. Nothing ran\n']);
  assert.deepEqual(await types(['cpu', '--', 'sh', '-c', 'echo one; echo two >&2; exit 7'], { LEASE_RUN: 'm4k2x8s1' }), [7, 'one\n', 'two\n']);
  // Linux would take this word. A worker would not, and the job would begin again and again.
  assert.deepEqual(await types(['cpu', '--system', 'any', '--', 'echo', 'x'.repeat(125_000)]), [2, '', 'lease: this command is too long: one word of it may have 120 KB, and all of them together 900 KB. Put what is long into a file that the command reads. Nothing ran\n']);
  assert.deepEqual(readdirSync(home), [], 'none of them leaves anything');
});

test('real lease: an old password with much history behind it is named, and the command ends as it does without one', { skip: NOT_REAL }, async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'lease-'));
  t.after(() => rmSync(home, { recursive: true }));
  const [folder, env] = [join(home, 'long'), { PATH: process.env.PATH, HOME: home }];
  const lays = (name: string, what: unknown) => { mkdirSync(join(home, name, '..'), { recursive: true }); writeFileSync(join(home, name), JSON.stringify(what)); };
  lays('.oma/areas/own.json', { area: 1, name: 'Own work', kind: 'own', recognise: { repositories: ['example.com/alice/*'] }, heavy_on: ['Anvil'] });
  lays('.oma/engine-room/config/computer.json', { form: 1, name: 'Heron', server: { address: 'anvil.example.com:7433', key: '~/.oma/engine-room/config/key' } });
  lays('long/lease.json', { form: 1, jobs: [{ command: 'cat 1.txt', system: 'any' }] });
  const git = (words: readonly string[], input = '') => assert.equal(spawnSync('git', words, { cwd: folder, env, input }).status, 0);
  git(['init', '-q', '-b', 'main']);
  git(['remote', 'add', 'origin', 'https://example.com/alice/long.git']);
  const [large, commits] = ['words '.repeat(50_000), 60];
  git(['fast-import', '--quiet'], Array.from({ length: commits }, (_, nth) => `commit refs/heads/main\ncommitter a <alice@example.com> ${1_700_000_000 + nth} +0000\ndata 1\nm\nM 100644 inline ${nth}.txt\ndata ${large.length + 2}\n${large}${nth + 10}\n${nth === 15 ? 'M 100644 inline old/.env\ndata 5\nA = 1\n' : nth === 16 ? 'D old/.env\n' : ''}`).join(''));
  git(['reset', '-q', '--hard']);
  for (const time of ['first', 'second']) {
    const { status, stdout, stderr } = await ran(t, process.execPath, [PROGRAM, 'project', 'try', '--', 'cat', '1.txt'], { cwd: folder, env });
    assert.equal(status, 0, `${time}: ${stdout}${stderr}`);
    assert.match(stderr, /^lease: old\/\.env looks like a file of passwords, so this code does not leave/m, time);
    assert.doesNotMatch(stderr, /Error/);
  }
});

test('real lease: commands that are typed at once in one folder all get their code', { skip: NOT_REAL }, async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'lease-'));
  t.after(() => rmSync(home, { recursive: true }));
  const [folder, env] = [join(home, 'tidebook'), { PATH: process.env.PATH, HOME: home }];
  mkdirSync(folder);
  writeFileSync(join(folder, 'lease.json'), JSON.stringify({ form: 1, jobs: [{ command: 'npm test *', system: 'any' }] }));
  for (const words of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=a', '-c', 'user.email=alice@example.com', 'commit', '-qm', 'a']]) assert.equal(spawnSync('git', words, { cwd: folder, env }).status, 0);
  // The first eight find no store, and the others the one that these have made.
  for (const time of ['none', 'there', 'again']) {
    const all = await Promise.all(Array.from({ length: 8 }, async (_, part) => {
      const command = endsWith(t, spawn(process.execPath, [PROGRAM, 'project', 'try', '--', 'npm', 'test', String(part)], { cwd: folder, env, stdio: ['ignore', 'ignore', 'pipe'] }));
      let said = '';
      command.stderr.setEncoding('utf8').on('data', (piece: string) => { said += piece; });
      const [code] = await once(command, 'close') as [number | null];
      return code === 0 ? null : said;
    }));
    assert.deepEqual(all.filter((said) => said !== null), [], time);
  }
});
