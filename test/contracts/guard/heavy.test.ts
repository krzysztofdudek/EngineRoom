import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { closeSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { inventedHeavy } from '../../../sim/ports/guard/heavy.ts';
import { heavyOnLinux } from '../../../src/guard/adapters/heavy/linux.ts';
import { heavyOnMac } from '../../../src/guard/adapters/heavy/macos.ts';
import type { Heavy, Seen } from '../../../src/guard/offers.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { IS_MAC } from '../../driver/system.ts';

const FOLDER = realpathSync(tmpdir());
/** Works for a while, has a child do the same and waits for it, and then stays until somebody ends it. */
const WORKS = 'const { spawnSync } = require("node:child_process"); const works = "for (const from = process.cpuUsage(); process.cpuUsage(from).user < 150000;);"; eval(works); spawnSync(process.execPath, ["-e", works]); process.stdin.resume(); process.stdout.write("ready");';
type There = { readonly heavy: Heavy; readonly number: number; readonly words: readonly string[]; readonly over: Promise<unknown>; heard(): string; close(): void };

function contract(side: string, starts: (job: boolean) => Promise<There>, skip: string | false = false) {
  const find = async ({ heavy, number }: There): Promise<Seen> => { const all = await heavy.look(); return typeof all === 'object' && all.find((one) => one.number === number) || assert.fail('it is not there'); };
  test(`${side} guard/heavy: shows a program with its words, its folder, its parent, and its time apart from that of its children`, { skip }, async (t) => {
    const it = await starts(false);
    t.after(it.close);
    const one = await find(it);
    assert.deepEqual([one.words, one.folder, one.parent, one.job], [it.words, FOLDER, process.pid, false]);
    assert.deepEqual(one.sessions, ['s1']);
    assert.ok(one.own >= 140 && one.own < 60_000 && one.gone >= 140 && one.gone < 60_000, JSON.stringify([one.own, one.gone]));
  });
  test(`${side} guard/heavy: knows a program of a job`, { skip }, async (t) => {
    const it = await starts(true);
    t.after(it.close);
    assert.equal((await find(it)).job, true);
  });
  test(`${side} guard/heavy: says which file a program runs, and what it holds, and nothing of one that is gone`, { skip }, async (t) => {
    const it = await starts(false);
    t.after(it.close);
    const one = await find(it);
    const gone = { number: 2 ** 22 + 1, start: 1 };
    assert.deepEqual(await it.heavy.files([one, gone]), [realpathSync(process.execPath), null]);
    const holds = await it.heavy.holds([gone, one]);
    assert.ok(typeof holds === 'object' && holds[0] === null && (holds[1] ?? 0) > 4e6 && (holds[1] ?? 0) < 1e9, JSON.stringify(holds));
  });
  test(`${side} guard/heavy: ends the one that was meant, and not another one with its number`, { skip }, async (t) => {
    const it = await starts(false);
    t.after(it.close);
    const one = await find(it);
    await it.heavy.end({ ...one, start: one.start + 1 }, 'force');
    await it.heavy.end({ ...one, words: [...one.words, 'more'] }, 'force');
    assert.deepEqual((await find(it)).start, one.start);
    const isSaid = await it.heavy.says(one, 'lease: ended\n');
    await it.heavy.end(one, 'ask');
    await it.over;
    assert.deepEqual([it.heard(), isSaid], IS_MAC && side === 'real' ? ['', false] : ['lease: ended\n', true]);
    await it.heavy.end(one, 'force');
  });
}

contract('simulated', async (job) => {
  const words = [realpathSync(process.execPath), 'works.js'];
  const { heavy, said } = inventedHeavy([{ number: 7, start: 1, parent: process.pid, words, folder: FOLDER, own: 150, gone: 150, job, sessions: ['s1'] }], undefined, true, new Map([[7, 40e6]]));
  return { heavy, number: 7, words, over: Promise.resolve(), heard: () => said.join(''), close() {} };
});
contract('real', async (job) => {
  const words = [process.execPath, '-e', WORKS, '\u2192 \u2600', ''];
  // An agent has the output of its commands go into a file. Nobody can write into a socket from outside.
  const [own, given_] = [mkdtempSync(join(tmpdir(), 'person-')), words.slice(1)];
  const errors = openSync(join(own, 'errors'), 'a');
  const child: ChildProcess = spawn(process.execPath, given_, { cwd: FOLDER, stdio: ['pipe', 'pipe', errors], env: { PATH: process.env.PATH, CLAUDE_CODE_SESSION_ID: 's1', ...job && { LEASE_RUN: 'r1' } } });
  closeSync(errors);
  await once(child.stdout as NonNullable<ChildProcess['stdout']>, 'data');
  return { heavy: IS_MAC ? heavyOnMac(realClock) : heavyOnLinux(), number: child.pid as number, words, over: once(child, 'close'), heard: () => readFileSync(join(own, 'errors'), 'utf8'), close: () => { child.kill('SIGKILL'); rmSync(own, { recursive: true, force: true }); } };
}, NOT_REAL);
test('real guard/heavy: a shell of the system shows its words and its parent, and on a Mac its environment to nobody', { skip: NOT_REAL }, async (t) => {
  const words = ['/bin/bash', '-c', 'echo ready; read -r line; :'];
  const child = spawn('/bin/bash', words.slice(1), { cwd: FOLDER, stdio: ['pipe', 'pipe', 'ignore'], env: { PATH: process.env.PATH, LEASE_RUN: 'r1' } });
  t.after(() => { child.kill('SIGKILL'); });
  await once(child.stdout, 'data');
  const all = await (IS_MAC ? heavyOnMac(realClock) : heavyOnLinux()).look();
  const one = typeof all === 'object' && all.find(({ number }) => number === child.pid) || assert.fail('it is not there');
  assert.deepEqual([one.words, one.parent, one.job, one.hidden === true], [words, process.pid, !IS_MAC, IS_MAC]);
});
test('real guard/heavy: tells a program with a session of its own from one without, except on a Mac, and both keep their parent', { skip: NOT_REAL }, async (t) => {
  const starts = async (detached: boolean) => {
    const child = spawn(process.execPath, ['-e', 'process.stdin.resume(); process.stdout.write("ready");'], { cwd: FOLDER, stdio: ['pipe', 'pipe', 'ignore'], detached });
    t.after(() => { child.kill('SIGKILL'); });
    await once(child.stdout, 'data');
    return child.pid;
  };
  const numbers = [await starts(true), await starts(false)];
  const all = await (IS_MAC ? heavyOnMac(realClock) : heavyOnLinux()).look();
  assert.ok(typeof all === 'object');
  assert.deepEqual(numbers.map((number) => { const one = all.find((its) => its.number === number); return [one?.parent, one?.apart === true]; }), [[process.pid, !IS_MAC], [process.pid, false]]);
});
