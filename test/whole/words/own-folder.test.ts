// Jobs in the person's own folder with the programs that ship, in an empty home: each gets the variables of whoever typed it, nobody
// else can read them, and neither the end of its command nor that of the receiver takes it away.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { ran } from '../../driver/ends-with-test.ts';
import { onlyGood } from '../../driver/good.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { CALM, laysNode } from '../../driver/shipped.ts';
import { clearsOnMac, commandIn, until } from '../../driver/starts.ts';
import { endsWithMe, everybody, IS_MAC, NOT_ALONE, SHORT, TRIAL } from '../../driver/system.ts';

/** Work in a container of the person can be no job elsewhere. This `docker` stands before the real one, says what it finds, and goes on when somebody writes into its file. */
const DOCKER = `#!/bin/sh
echo "$2 in $(pwd) with $(printf %s "$TOKEN" | sha256sum | cut -c1-12), $ODD" | tr '\\n' ' '
echo
: > "$HOME/$2.began"
read -r _ < "$HOME/$2.go"
echo "$2 goes on"
exit 7
`;
const sumOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12);

async function person(t: TestContext) {
  const home = realpathSync(mkdtempSync(join(SHORT, 'person-')));
  t.after(IS_MAC ? clearsOnMac(home) : await endsWithMe(home));
  const [folder, state] = [join(home, 'my work'), join(home, '.oma/engine-room/data')];
  for (const one of [folder, join(home, 'bin'), join(home, '.oma/engine-room/config')]) mkdirSync(one, { recursive: true });
  writeFileSync(join(home, 'bin/docker'), DOCKER);
  chmodSync(join(home, 'bin/docker'), 0o755);
  writeFileSync(join(home, '.oma/engine-room/config/computer.json'), '{ "cores": 1 }');
  const variables = { PATH: `${home}/bin:${process.env.PATH}`, HOME: home, XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR };
  // A variable may name a file as it is seen from the folder, and then a program that starts elsewhere does not start at all.
  writeFileSync(join(folder, 'own.cjs'), '');
  const receiver = () => { try { return JSON.parse(readFileSync(join(state, 'here.json'), 'utf8')).number as number; } catch { /* None has begun. */ return undefined; } };
  const ends = () => { const number = receiver(); if (number !== undefined) try { process.kill(number, 'SIGKILL'); } catch { /* It has gone already. */ } };
  // On a computer that is busy with other tests the second job would wait for as long as they run.
  const [PROGRAM, node] = [commandIn(home, [CALM]), laysNode(join(home, 'node'), 1, [CALM])];
  return {
    home, folder, ends,
    /** Types it in a group of its own, as a program does that ends all it has started. */
    types(name: string, token: string) {
      const group = `engineroom-test-${process.pid}-${name}.scope`;
      assert.equal(spawnSync('mkfifo', [join(home, `${name}.go`)]).status, 0);
      const [program, ...words] = [...IS_MAC ? [] : ['/usr/bin/systemd-run', '--user', '--scope', '--quiet', '--collect', `--unit=${group}`], node, PROGRAM, '--here', 'cpu', '--', 'docker', 'exec', name];
      const typed = spawn(program as string, words, { cwd: folder, detached: IS_MAC, env: { ...variables, TOKEN: token, ODD: 'two\nlines', NODE_OPTIONS: '--require ./own.cjs' }, stdio: ['ignore', 'pipe', 'pipe'] });
      let said = '';
      for (const from of [typed.stdout, typed.stderr]) from.setEncoding('utf8').on('data', (text: string) => { said += text; });
      const kills = () => { if (IS_MAC) process.kill(-(typed.pid as number), 'SIGKILL'); else spawnSync('/usr/bin/systemctl', ['--user', 'kill', '--signal=SIGKILL', group]); };
      return { kills, said: () => said, gone: new Promise<number | null>((resolves) => { typed.once('close', resolves); }).then((exit) => { onlyGood(said); return exit; }) };
    },
    lease: (...words: readonly string[]) => ran(t, node, [PROGRAM, ...words], { cwd: folder, env: variables }),
    began: (name: string) => until(async () => existsSync(join(home, `${name}.began`))),
    goesOn: (name: string) => { writeFileSync(join(home, `${name}.go`), 'go\n'); },
  };
}
/** Every file below a folder that a text can stand in. */
const filesBelow = (folder: string): readonly string[] => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => join(one.parentPath, one.name));

test('real lease: a job in the own folder has the variables of its own command, also when that was ended while it waited', { skip: NOT_REAL || NOT_ALONE, timeout: 25_000 }, async (t) => {
  const { home, folder, types, lease, began, goesOn, ends } = await person(t);
  const [one, two] = [randomBytes(12).toString('hex'), randomBytes(12).toString('hex')];
  const first = types('first', one);
  await began('first');
  if (IS_MAC) assert.equal((await everybody()).filter(({ command }) => command.includes(`${home}/`) && command.endsWith(`receiver.ts until-idle ${TRIAL}`)).length, 1, 'the command has started a receiver, under the name of a trial');
  const second = types('second', two);
  await until(async () => /job 2 /.test(second.said()));

  // Both commands are ended with everything that belongs to them, and the receiver after them.
  await until(async () => existsSync(join(home, '.oma/engine-room/data/doors')) && readdirSync(join(home, '.oma/engine-room/data/doors')).some((name) => name.endsWith('.waits')));
  first.kills(); second.kills();
  await Promise.all([first.gone, second.gone]);
  ends();

  const words = (await everybody()).map(({ command }) => command);
  const units = IS_MAC ? '' : spawnSync('/usr/bin/systemctl', ['--user', 'show', 'engineroom-*', '*.scope', '--all'], { encoding: 'utf8', maxBuffer: 100_000_000 }).stdout;
  if (!IS_MAC) assert.match(units, /engineroom-[0-9a-z]+-[0-9a-z]+\.scope/);
  const status = await lease('status', '--json');
  assert.equal(JSON.parse(status.stdout).own.length, 2);
  const seen = [...words, units, status.stdout, ...filesBelow(home).map((path) => { try { return readFileSync(path, 'utf8'); } catch { /* It lay there for a moment only, as what a new worker is started from does. */ return ''; } })];
  for (const token of [one, two]) assert.deepEqual(seen.filter((text) => text.includes(token)).map((text) => text.slice(0, 200)), [], 'a variable stands where others can read it');

  goesOn('first');
  const over = await lease('wait', '1');
  assert.deepEqual([over.status, over.stdout], [7, `first in ${folder} with ${sumOf(one)}, two lines \nfirst goes on\n`], over.stderr);
  await began('second');
  goesOn('second');
  const next = await lease('wait', '2');
  assert.deepEqual([next.status, next.stdout], [7, `second in ${folder} with ${sumOf(two)}, two lines \nsecond goes on\n`], next.stderr);
});
