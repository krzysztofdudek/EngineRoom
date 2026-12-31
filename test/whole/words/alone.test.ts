// The first example of docs/design.md with the programs that ship: one laptop, no card, a job that runs and one that waits.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { ran } from '../../driver/ends-with-test.ts';
import { onlyGood } from '../../driver/good.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { CALM, laysNode } from '../../driver/shipped.ts';
import { clearsOnMac, commandIn, installedIn, keptBySystem, until } from '../../driver/starts.ts';
import { endsWithMe, IS_MAC, NOT_ALONE, SHORT, TRIAL } from '../../driver/system.ts';

/** What test/driver/calm.ts says is free. */
const CALM_FREE_MB = 11_718;

/** `installed`: the programs lie where the installer lays them, and ask for a service with the name of this trial. They see a laptop on which nothing else works, or a job would wait for as long as this computer is busy. */
async function potter(t: TestContext, { installed = false } = {}) {
  const home = realpathSync(mkdtempSync(join(SHORT, 'person-')));
  const [label, state] = [`${TRIAL}.receiver.${basename(home)}`, join(home, '.oma/engine-room/data/here.json')];
  t.after(IS_MAC ? clearsOnMac(home, [label]) : await endsWithMe(home, [label]));
  const [folder, go] = [join(home, 'kiln-log'), join(home, 'go')];
  mkdirSync(folder);
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'kiln-log', version: '0.9.0', scripts: { once: `echo began >> '${home}/began'; until [ -e '${go}' ]; do sleep 0.1; done`, test: `until [ -e '${go}' ]; do sleep 0.1; done`, firing: 'echo 1240 degrees' } }));
  const env = { PATH: process.env.PATH, HOME: home, XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR, DBUS_SESSION_BUS_ADDRESS: process.env.DBUS_SESSION_BUS_ADDRESS };
  for (const words of [['init', '-q', '-b', 'main'], ['add', '-A'], ['-c', 'user.name=Bob', '-c', 'user.email=bob@example.com', 'commit', '-qm', 'The log']]) assert.equal(spawnSync('git', words, { cwd: folder, env }).status, 0);
  const goes = () => { writeFileSync(go, ''); };
  const PROGRAM = installed ? installedIn(home, label, [CALM]) : commandIn(home, [CALM]);
  const node = laysNode(join(home, 'node'), 1, [CALM]);
  return {
    goes, home,
    /** Who says that it is the receiver now. */
    receiver: (): number | undefined => { try { return JSON.parse(readFileSync(state, 'utf8')).number; } catch { /* None has begun, or one is just writing it. */ return undefined; } },
    kept: (on = true) => keptBySystem(home, label, on),
    lease: async (...words: readonly string[]) => (await ran(t, node, [PROGRAM, ...words], { cwd: folder, env })).stdout,
    types(...words: readonly string[]) {
      const one = spawn(node, [PROGRAM, 'cpu', '--', ...words], { cwd: folder, env, stdio: ['ignore', 'pipe', 'pipe'] });
      let said = '';
      for (const from of [one.stdout, one.stderr]) from.setEncoding('utf8').on('data', (text: string) => { said += text; });
      return { said: () => said, gone: new Promise<number | null>((resolves) => { one.once('close', resolves); }).then((exit) => { onlyGood(said); return exit; }) };
    },
  };
}

test('real lease: a laptop without a card shows the job that runs and the one that waits, as the design does', { skip: NOT_REAL || NOT_ALONE, timeout: 25_000 }, async (t) => {
  const { goes, lease, types } = await potter(t);
  const first = types('npm', 'test');
  await until(async () => /job 1 runs/.test(first.said()));
  const second = types('npm', 'run', 'firing');
  await until(async () => /job 2 is handed in/.test(second.said()));
  assert.match(await lease('status'), /^job 1 {2}npm test {8}runs for \d+ s\njob 2 {2}npm run firing {2}waits for \d+ s, until job 1 ends\n$/);
  if (!IS_MAC) assert.equal(JSON.parse(await lease('status', '--json')).groups[0].computers[0].memory_free_mb, CALM_FREE_MB, 'the receiver sees the calm laptop too');
  goes();
  assert.deepEqual(await Promise.all([first.gone, second.gone]), [0, 0], `${first.said()}${second.said()}`);
  assert.match(first.said(), /\nlease: job 1 ran on this computer\n$/);
  assert.match(second.said(), /\n1240 degrees\nlease: job 2 ran on this computer\n$/);
  assert.equal(await lease('status'), 'nothing runs, and nothing waits\n');
});

const LEFT_OUT = NOT_REAL || NOT_ALONE;
test('real lease: while the service begins anew a command that waits lets it, and its job runs on and runs once', { skip: LEFT_OUT, timeout: 38_000 }, async (t) => {
  const { goes, home, kept, lease, receiver, types } = await potter(t, { installed: true });
  const service = await kept();
  await until(async () => receiver() !== undefined && receiver() === await service.number());
  const before = receiver() as number;
  const one = types('npm', 'run', 'once');
  await until(async () => existsSync(join(home, 'began')));
  assert.equal(receiver(), before, 'the command has found the receiver that was there');
  process.kill(before, 'SIGKILL');
  await until(async () => ![undefined, before].includes(receiver()));
  assert.equal(receiver(), await service.number(), 'whoever comes next is the service, and none that the command has started');
  goes();
  assert.equal(await one.gone, 0, one.said());
  assert.match(one.said(), /\nlease: job 1 ran on this computer\n$/);
  assert.equal(readFileSync(join(home, 'began'), 'utf8'), 'began\n');
  assert.equal(await lease('status'), 'nothing runs, and nothing waits\n');
  assert.equal(await service.begun(), 2);
});

test('real lease: a receiver that a command has started makes way for the service once its job is over, and the service waits for that and does not end', { skip: LEFT_OUT, timeout: 38_000 }, async (t) => {
  const { goes, home, kept, receiver, types } = await potter(t, { installed: true });
  const one = types('npm', 'run', 'once');
  await until(async () => existsSync(join(home, 'began')));
  const alone = receiver() as number;
  const service = await kept();
  await until(async () => await service.number() !== undefined);
  const its = await service.number();
  assert.notEqual(its, alone);
  goes();
  assert.equal(await one.gone, 0, one.said());
  await until(async () => receiver() === its);
  assert.deepEqual([await service.number(), await service.begun()], [its, 1]);
});

test('real lease: where a person has switched the service off a command goes on alone, and does not wait for it', { skip: LEFT_OUT || (IS_MAC && 'on a Mac that stays noted after the test'), timeout: 25_000 }, async (t) => {
  const { kept, lease, receiver } = await potter(t, { installed: true });
  const service = await kept(false);
  assert.equal(await lease('status'), 'nothing runs, and nothing waits\n');
  assert.ok(receiver());
  assert.equal(await service.number(), undefined);
});
