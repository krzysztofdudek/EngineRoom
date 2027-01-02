import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { constants, existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, open, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { startsOf, type Groups, type Waiting } from '../../../sim/ports/run/starts.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import type { End } from '../../../src/passage/offers.ts';
import { startsOn } from '../../../src/run/adapters/starts/linux.ts';
import { startsOnMac } from '../../../src/run/adapters/starts/macos.ts';
import { ownOnMac, waitingOnMac } from '../../../src/run/adapters/starts/macos-own.ts';
import { handsOn } from '../../../src/run/offers.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import type { Starts } from '../../../src/run/ports/starts.ts';
import { isContainerNumber, isMark, type ContainerNumber } from '../../../src/shared/domain/texts.ts';
import { asks, boxOf, NO_DOCKER, throwaway } from '../../driver/docks.ts';
import { inTime } from '../../driver/in-time.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { coalitionOnMac, freezesWithin, limitOf, NOT_COUNTED, partOf, startsHere, until, whenFull } from '../../driver/starts.ts';
import { everybody, IS_MAC, NOT_ALONE, TRIAL } from '../../driver/system.ts';

const [RUN, OTHER, NOBODY] = [given(isMark, 'm4k2x8s1'), given(isMark, 'm4k2x8s'), given(isMark, 'w7d3n5q2')];
type Side = { /** For a program that has just started. */ again(): Starts; /** Starts the worker of a job as its command does. */ works(job: typeof RUN): Promise<void>; /** The same with one that never hangs its door. */ late(job: typeof RUN): Promise<void>; /** What starts programs for the person gives no answer. */ deaf(job: typeof RUN): Starts; /** Somebody has the system hold a run still, or lets it go on. */ freezes(run: typeof RUN, is: boolean): Promise<void> };
const say = (end: End, text: string) => end.write(new TextEncoder().encode(`${text}\n`));
async function opened(starts: Starts, run: typeof RUN, cores: number | null = null): Promise<End> {
  const end = await starts.open(run, cores);
  assert.ok(end !== 'could not ask');
  assert.match(await heard(end), /^here/);
  return end;
}
async function heard(end: End) { const line = await end.line(4_000); return typeof line === 'object' ? line.line : line; }

/** So long the system may take to answer one question. */
const ORDER = 10_000;
/** The same side for a busy computer: what brought no answer in that time is asked anew. */
function asksAnew(starts: Starts): Starts {
  const sure = <T>(asks: () => Promise<T>) => inTime(ORDER, asks, (said) => said === 'could not ask');
  return {
    ...starts, ready: () => sure(() => starts.ready()), runs: (run) => sure(() => starts.runs(run)), all: () => sure(() => starts.all()), end: (run) => sure(() => starts.end(run)),
    uses: (run, containers) => sure(() => starts.uses(run, containers)), words: (job) => sure(() => starts.words(job)), knock: (job, cores) => sure(() => starts.knock(job, cores)),
  };
}

/** The worker says `here`, leaves a program behind when it hears `leave`, and goes at `go`. */
function contract(side: string, lays: (t: TestContext) => Promise<Side>, skip: string | false = false) {
  const opens = async (t: TestContext): Promise<Side> => { const its = await lays(t); return { ...its, again: () => asksAnew(its.again()) }; };
  test(`${side} run/starts: a worker is there under the name of its run until nothing of it is left, also for the next program`, { skip }, async (t) => {
    const { again } = await opens(t);
    const starts = again();
    assert.deepEqual([await starts.ready(), await starts.runs(RUN), await starts.uses(RUN, [])], ['yes', 'no', []]);
    const [end, neighbour] = [await opened(starts, RUN), await opened(starts, OTHER)];
    assert.deepEqual([await starts.runs(RUN), await starts.runs(OTHER), await starts.runs(NOBODY)], ['yes', 'yes', 'no']);
    const all = await again().all();
    assert.deepEqual([RUN, OTHER, NOBODY].filter((run) => all.includes(run)).sort(), [OTHER, RUN]);
    const uses = await starts.uses(RUN, []);
    assert.ok(typeof uses === 'object' && uses.length === 1 && uses.every(({ processor, memory }) => processor > 0 && memory > 0), JSON.stringify(uses));
    await say(end, 'leave');
    assert.equal(await heard(end), 'left one');
    await say(end, 'go');
    assert.equal(await heard(end), 'gone');
    assert.equal(await again().runs(RUN), 'yes', 'what it has left behind is a program of the run');
    assert.equal(await again().end(RUN), 'asked');
    await until(async () => await starts.runs(RUN) === 'no');
    assert.equal(await starts.runs(OTHER), 'yes', 'and nobody else is ended');
    await say(neighbour, 'go');
    await until(async () => await starts.runs(OTHER) === 'no');
  });
  test(`${side} run/starts: a second worker of a run is one more program of it, and the end of a run ends both`, { skip }, async (t) => {
    const starts = (await opens(t)).again();
    const [one, other] = [await opened(starts, RUN), await opened(starts, RUN)];
    await say(other, 'go');
    assert.equal(await heard(other), 'gone');
    assert.equal(await starts.runs(RUN), 'yes');
    const third = await opened(starts, RUN);
    assert.equal(await starts.end(RUN), 'asked');
    assert.deepEqual([await heard(one), await heard(third)], ['gone', 'gone']);
    await until(async () => await starts.runs(RUN) === 'no');
    assert.equal(await starts.end(RUN), 'asked', 'there is nobody to end');
  });
  test(`${side} run/starts: a run that is held still is there and says so, until it is let go, and it can be ended meanwhile`, { skip }, async (t) => {
    const { again, freezes } = await opens(t);
    const starts = again();
    const [end, neighbour] = [await opened(starts, RUN), await opened(starts, OTHER)];
    await freezes(RUN, true);
    assert.deepEqual([await starts.runs(RUN), await starts.runs(OTHER)], ['frozen', 'yes']);
    assert.ok((await starts.all()).includes(RUN));
    await freezes(RUN, false);
    assert.equal(await starts.runs(RUN), 'yes');
    await say(end, 'leave');
    assert.equal(await heard(end), 'left one');
    await freezes(RUN, true);
    assert.equal(await starts.end(RUN), 'asked');
    await until(async () => await starts.runs(RUN) === 'no');
    await say(neighbour, 'go');
    await until(async () => await starts.runs(OTHER) === 'no');
  });
  test(`${side} run/starts: a worker that a command has started waits for whoever talks with it, and is there like any other`, { skip: side === 'real' ? NOT_REAL : skip }, async (t) => {
    const { again, works } = await opens(t);
    const starts = again();
    assert.deepEqual([await starts.knock(RUN, null), await starts.waits(RUN)], ['nobody', false]);
    await works(RUN);
    await until(() => starts.waits(RUN));
    assert.deepEqual([await starts.waits(RUN), await starts.runs(RUN), await starts.knock(OTHER, null)], [true, 'yes', 'nobody'], 'whoever only looks takes nothing away');
    const words = await starts.words(RUN);
    assert.ok(typeof words === 'object' && words.length > 0 && words.every(([program]) => program), JSON.stringify(words));
    assert.deepEqual(await starts.words(OTHER), []);
    const gone = await starts.knock(RUN, 1);
    assert.ok(typeof gone === 'object');
    gone.close();
    const end = await again().knock(RUN, 2);
    assert.ok(typeof end === 'object');
    assert.match(await heard(end), /^here/);
    await say(end, 'leave');
    assert.equal(await heard(end), 'left one');
    assert.deepEqual([await starts.waits(RUN), await starts.knock(RUN, null)], [false, 'nobody']);
    assert.equal(await again().end(RUN), 'asked');
    assert.equal(await heard(end), 'gone');
    await until(async () => await starts.runs(RUN) === 'no');
  });
  test(`${side} run/starts: a worker that a command has started is there before it hangs its door, and can be ended`, { skip: side === 'real' ? NOT_REAL : skip }, async (t) => {
    const { again, late } = await opens(t);
    const starts = again();
    assert.equal(await starts.runs(RUN), 'no');
    await late(RUN);
    await until(async () => await starts.runs(RUN) === 'yes');
    assert.deepEqual([await starts.knock(RUN, null), await starts.waits(RUN), await starts.runs(OTHER)], ['nobody', false, 'no']);
    const found = await again().all();
    assert.ok(typeof found === 'object' && found.includes(RUN), `the next receiver finds it too: ${JSON.stringify(found)}`);
    assert.equal(await again().end(RUN), 'asked');
    await until(async () => await starts.runs(RUN) === 'no');
  });
  test(`${side} run/starts: a system that gives no answer has not said that nothing runs`, { skip }, async (t) => {
    const deaf = (await opens(t)).deaf(RUN);
    assert.deepEqual([await deaf.ready(), await deaf.runs(RUN), await deaf.all(), await deaf.end(RUN), await deaf.uses(RUN, []), await deaf.words(RUN), await deaf.knock(RUN, null)], Array(7).fill('could not ask'));
  });
}

contract('simulated', async () => {
  const groups: Groups = new Map();
  const still = new Set<string>();
  const frozen = (run: string) => still.has(run);
  const behind: Parameters<typeof startsOf>[1] = async (_, end, group) => {
    await say(end, 'here');
    let left = 0;
    for (;;) {
      const said = await heard(end);
      if (said !== 'leave') break;
      left += 1;
      await say(end, 'left one');
    }
    if (left) end.close(); else group.gone();
  };
  const slow = new Set<string>();
  const waiting: Waiting = async (job, hang, group) => {
    if (slow.has(job)) return;
    const came: End[] = [];
    let wake = () => {};
    const shuts = hang((end) => { came.push(end); wake(); });
    for (;;) {
      const end = came.shift();
      if (!end) { await new Promise<void>((resolve) => { wake = resolve; }); continue; }
      await say(end, 'here');
      if (await heard(end) === 'gone') continue;
      shuts();
      group.atEnd(() => end.close());
      await say(end, 'left one');
      return;
    }
  };
  const starts = startsOf(groups, behind, { frozen, waiting });
  return { again: () => starts, works: async (job) => starts.starts(job), late: async (job) => { slow.add(job); starts.starts(job); }, freezes: async (run, is) => { if (is) still.add(run); else still.delete(run); }, deaf: () => startsOf(groups, behind, { silent: () => true }) };
});
const LEFT_OUT = NOT_REAL || NOT_ALONE;
const here = IS_MAC ? startsOnMac : startsOn;
contract('real', (t) => startsHere(t, IS_MAC ? startsOnMac : startsOn), LEFT_OUT);

test('real run/starts: a worker gets what it needs of the variables of the person, and nothing else', { skip: LEFT_OUT }, async (t) => {
  const starts = (await startsHere(t, here)).again();
  const end = await starts.open(RUN, null);
  assert.ok(end !== 'could not ask');
  const names = (await heard(end)).split(' ').slice(1);
  assert.ok(names.includes('PATH') && names.includes('HOME'));
  assert.deepEqual(names.filter((name) => /SECRET|CLAUDE|TOKEN|KEY|SSH_|XPC_/.test(name)), []);
  await say(end, 'go');
  await until(async () => await starts.runs(RUN) === 'no');
});

test('real run/starts: a worker that a command has started gets all variables, which the system shows nobody, and its cores only at the knock', { skip: NOT_REAL || (IS_MAC && 'a Mac holds nobody to a number of cores') }, async (t) => {
  const { again, works } = await startsHere(t, startsOn);
  const starts = again();
  await works(RUN);
  await until(() => starts.waits(RUN));
  assert.equal(await limitOf(RUN), 'none');
  for (const [cores, limit] of [[0.5, '50000 100000'], [null, 'none'], [2, '200000 100000']] as const) {
    const end = await starts.knock(RUN, cores);
    assert.ok(typeof end === 'object');
    assert.equal(await limitOf(RUN), limit);
    if (cores !== 2) { end.close(); continue; }
    const said = await end.line(64_000);
    assert.ok(typeof said === 'object' && said.line.split(' ').includes('SECRET_OF_THE_PERSON'));
    const { stdout } = await promisify(execFile)('systemctl', ['--user', 'show', `engineroom-${RUN}-*.scope`]);
    assert.match(stdout, /^Description=.*leaves-one/m);
    assert.doesNotMatch(stdout, /SECRET_OF_THE_PERSON|never seen/);
    await say(end, 'go');
  }
  await until(async () => await starts.runs(RUN) === 'no');
});

test('real run/starts: a worker that a command has started is no child of that command, so whoever ends the command with all its children leaves it', { skip: NOT_REAL }, async (t) => {
  const { again, works, folder } = await startsHere(t, IS_MAC ? startsOnMac : startsOn);
  const starts = again();
  await works(RUN);
  await until(() => starts.waits(RUN));
  const { stdout } = await promisify(execFile)('/bin/ps', ['-A', '-o', 'pid=', '-o', 'ppid=', '-o', 'args=']);
  const all = stdout.split('\n').map((line) => line.trim().split(/\s+/));
  const its = all.filter((words) => words.at(-1) === `${folder}/${RUN}.waits`);
  assert.equal(its.length, 1, JSON.stringify(its));
  for (let at = its[0]?.[1]; at && at !== '0'; at = all.find(([number]) => number === at)?.[1]) assert.notEqual(Number(at), process.pid);
  const end = await starts.knock(RUN, null);
  assert.ok(typeof end === 'object');
  await say(end, 'go');
  await until(async () => await starts.runs(RUN) === 'no');
});

test('real run/starts: nobody asks systemd for the cores of a worker whose door does not hang yet', { skip: NOT_REAL || (IS_MAC && 'a Mac holds nobody to a number of cores') }, async (t) => {
  const { again, late } = await startsHere(t, startsOn);
  const starts = again();
  await late(RUN);
  await until(async () => await starts.runs(RUN) === 'yes');
  assert.deepEqual([await starts.knock(RUN, 0.5), await limitOf(RUN)], ['nobody', 'none']);
  assert.equal(await starts.end(RUN), 'asked');
  await until(async () => await starts.runs(RUN) === 'no');
});

test('real run/starts: what starts a worker apart on a Mac needs nothing but Node, and the worker leads a group of its own, in the same folder, with the same variables', { skip: NOT_REAL }, async (t) => {
  const folder = await realpath(await mkdtemp(join(tmpdir(), 'person-')));
  t.after(() => rm(folder, { recursive: true }));
  const says = 'const { pid } = process; process.kill(-pid, 0); require("node:fs").writeFileSync("said", JSON.stringify([process.cwd(), process.argv.at(-1), process.env.SECRET_OF_THE_PERSON, process.env.NOT_NAMED ?? null]))';
  const { program, args, variables } = waitingOnMac({ own: { PATH: process.env.PATH ?? '', SECRET_OF_THE_PERSON: 'a = b' }, worker: [process.execPath, '-e', says], folder })(RUN);
  assert.equal(program, process.execPath);
  await promisify(execFile)(program, args, { cwd: folder, env: { ...variables, NOT_NAMED: 'added by the system' } });
  await until(async () => (await readFile(join(folder, 'said'), 'utf8').catch(() => '')).endsWith(']'));
  assert.deepEqual(JSON.parse(await readFile(join(folder, 'said'), 'utf8')), [folder, join(folder, `${RUN}.waits`), 'a = b', null]);
});

test('real run/starts: on a Mac a worker is found by the last of its words before its door hangs, and only by whoever asks whether it is there', { skip: NOT_REAL }, async (t) => {
  const folder = await realpath(await mkdtemp(join(tmpdir(), 'person-')));
  t.after(() => rm(folder, { recursive: true }));
  const one = (number: number, session: number, last: string) => ({ number, start: number, by: 1, parent: 1, coalition: 7, processes: session, session, words: ['node', last], file: '', folder: '', tmpdir: '' });
  const own = [one(50, 50, join(folder, `${RUN}.waits`)), one(51, 9, join(folder, `${OTHER}.waits`)), one(52, 52, join(folder, 'notes.txt'))];
  const look = JSON.stringify({ boot: 'b', own, everybody: own.map(({ number }) => [number, 1, number, 7]) });
  const helper = `require("node:readline").createInterface({ input: process.stdin }).on("line", () => console.log(${JSON.stringify(look)}))`;
  const owns = ownOnMac({ python: [process.execPath, '-e', helper, '--'], folder, spared: 'x', within: 10_000, clock: realClock });
  assert.deepEqual(await owns.all(), []);
  assert.deepEqual((await owns.all(true)).map(({ job, programs }) => [job, programs.map(({ number }) => number)]), [[RUN, [50]]]);
  assert.deepEqual((await owns.all()).map(({ job }) => job), [RUN], 'and then it is known');
});

test('real run/starts: the kernel holds a worker to its cores, and one without a number to none', { skip: NOT_REAL || (IS_MAC && 'a Mac holds nobody to a number of cores') }, async (t) => {
  const starts = (await startsHere(t, startsOn)).again();
  for (const [run, cores, limit] of [[RUN, 2, '200000 100000'], [OTHER, 0.5, '50000 100000'], [NOBODY, null, 'none']] as const) {
    const end = await opened(starts, run, cores);
    assert.equal(await limitOf(run), limit);
    await say(end, 'go');
    await until(async () => await starts.runs(run) === 'no');
  }
});

test('real run/starts: all jobs together weigh a tenth of a neighbour, and one program without memory does not end its worker', { skip: NOT_REAL || (IS_MAC && 'a Mac has no such groups') }, async (t) => {
  const side = await startsHere(t, startsOn);
  const starts = side.again();
  const end = await opened(starts, RUN);
  assert.deepEqual([await side.weight(), await whenFull(RUN)], ['10', 'continue']);
  await say(end, 'go');
  await until(async () => await starts.runs(RUN) === 'no');
});

test('real run/starts: a container of the run is one more group, at either place where Docker keeps it, and one that has gone is none', async (t) => {
  const groups = await mkdtemp(join(tmpdir(), 'groups-'));
  t.after(() => rm(groups, { recursive: true }));
  const [one, other, gone] = ['c1', 'd2', 'e3'].map((two) => given(isContainerNumber, two.repeat(32))) as [ContainerNumber, ContainerNumber, ContainerNumber];
  const lies = async (at: string, files: Readonly<Record<string, string>>) => { await mkdir(join(groups, at), { recursive: true }); for (const [name, text] of Object.entries(files)) await writeFile(join(groups, at, name), text); };
  await lies('user.slice/user-7.slice/user@7.service', { 'cgroup.events': 'populated 1\nfrozen 0\n' });
  const kernel = (ms: number, bytes: number, files: number) => ({ 'cpu.stat': `usage_usec ${ms * 1_000}\nuser_usec 5\n`, 'memory.current': `${bytes}\n`, 'memory.stat': `anon 5\nfile ${files}\nshmem 0\n` });
  await lies(`system.slice/docker-${one}.scope`, kernel(1_500, 9_000, 2_000));
  await lies(`docker/${other}`, { ...kernel(20, 800, 0), 'memory.swap.current': '5000\n' });
  const starts = startsOn({ number: 7, own: {}, worker: [], folder: groups, fresh: () => 'x', endOf: () => assert.fail('nothing starts here'), groups });
  assert.deepEqual(await starts.uses(RUN, [one, other, gone]), [{ of: one, processor: 1_500, memory: 7_000, still: null }, { of: other, processor: 20, memory: 800, still: null }], 'what is swapped out it does not hold');
});

test('real run/starts: how long a run was held still is that of its longest group and never a sum, and a kernel that does not count says nothing', async (t) => {
  const groups = await mkdtemp(join(tmpdir(), 'groups-'));
  t.after(() => rm(groups, { recursive: true }));
  const mine = `${groups}/user.slice/user-7.slice/user@7.service`;
  const its = `${mine}/engineroom.slice/${partOf(groups)}/engineroom-${RUN}-x.scope`;
  const lies = async (at: string, files: Readonly<Record<string, string>>) => { await mkdir(at, { recursive: true }); for (const [name, text] of Object.entries(files)) await writeFile(join(at, name), text); };
  await lies(mine, { 'cgroup.events': 'populated 1\nfrozen 0\n' });
  await lies(its, { 'cgroup.events': 'populated 1\nfrozen 0\n', 'cpu.stat': 'usage_usec 5000\n', 'memory.current': '9\n', 'memory.stat': 'file 0\nshmem 0\n' });
  const starts = startsOn({ number: 7, own: {}, worker: [], folder: groups, fresh: () => 'x', endOf: () => assert.fail('nothing starts here'), groups });
  const still = async () => { const uses = await starts.uses(RUN, []); return typeof uses === 'object' ? uses.map((one) => one.still) : uses; };
  assert.deepEqual(await still(), [null]);
  const micros = (count: number) => ({ [`${'cgroup.stat'}.local`]: `frozen_usec ${count}\n` });
  await lies(its, micros(5_000_000));
  await lies(`${its}/web`, micros(5_000_000));
  assert.deepEqual(await still(), [5_000]);
  await lies(`${its}/web/below`, micros(8_250_000));
  await lies(`${its}/other`, micros(6_000_000));
  assert.deepEqual(await still(), [8_250]);
});

test('real run/starts: the kernel counts how long a run was held still, itself or a group within it', { skip: NOT_REAL || NOT_COUNTED }, async (t) => {
  const { again, freezes } = await startsHere(t, startsOn);
  const starts = again();
  const end = await opened(starts, RUN);
  const still = async () => { const uses = await starts.uses(RUN, []); assert.ok(typeof uses === 'object' && uses.length === 1); return uses[0]?.still ?? null; };
  await freezes(RUN, true);
  await until(async () => (await still() ?? 0) >= 1_000);
  await freezes(RUN, false);
  const first = await still() ?? 0;
  assert.ok(first >= 1_000 && await still() === first, 'and it stands once the run goes on');
  await say(end, 'leave');
  assert.equal(await heard(end), 'left one');
  await freezesWithin(RUN, 'sleep', true);
  await until(async () => (await still() ?? 0) >= first + 200);
  await freezesWithin(RUN, 'sleep', false);
  assert.equal(await starts.end(RUN), 'asked');
  await until(async () => await starts.runs(RUN) === 'no');
});

/** A launchd that knows these services and writes down what it is told. `services` are named by their runs. */
async function saying(t: TestContext, runs: Readonly<Record<string, string>>) {
  const folder = await mkdtemp(join(tmpdir(), 'person-'));
  const services = Object.fromEntries(Object.entries(runs).map(([run, said]) => [run.includes('.') ? run : labelIn(folder, run), said]));
  t.after(() => rm(folder, { recursive: true }));
  const domain = `gui/${process.getuid?.()}`;
  await mkdir(join(folder, 'says'), { recursive: true });
  const row = (label: string) => `\t\t       0      - \t${label}\n`;
  await writeFile(join(folder, 'says', domain.replace('/', '.')), `${domain} = {\n\tservices = {\n${Object.keys(services).map(row).join('')}\t}\n}\n`);
  for (const [label, said] of Object.entries(services)) await writeFile(join(folder, 'says', `${domain}/${label}`.replaceAll('/', '.')), said);
  const launchctl = join(folder, 'launchctl');
  await writeFile(launchctl, `#!/bin/sh\necho "$*" >> '${folder}/told'\n[ "$1" != print ] || cat '${folder}/says/'"$(echo "$2" | tr / .)" 2>/dev/null\n`, { mode: 0o700 });
  const rings: (() => void)[] = [];
  const starts = startsOnMac({
    number: process.getuid?.() ?? 0, own: {}, worker: ['/nowhere'], folder, log: `${folder}/log`, fresh: () => 'x7', kind: TRIAL, launchctl, endOf: () => assert.fail('nobody comes'),
    clock: { ring(after, what) { if (after === 30_000) rings.push(what); return () => {}; } },
  });
  const told = async () => (await readFile(join(folder, 'told'), 'utf8')).split('\n').filter((line) => line && !line.startsWith('print'));
  return { starts, folder, domain, rings, told };
}
const labelIn = (folder: string, run: string) => `${TRIAL}.${createHash('sha256').update(folder).digest('hex').slice(0, 12)}.${run}.x7`;
const ONLY_A_MAC = !IS_MAC && 'only a Mac has it';
test('real run/starts: a worker that never comes to the door is taken away, with all that was laid down for it', { skip: NOT_REAL || ONLY_A_MAC }, async (t) => {
  const { starts, folder, domain, rings, told } = await saying(t, {});
  const opens = starts.open(RUN, null);
  await until(async () => rings.length === 1 && (await readFile(join(folder, 'told'), 'utf8').catch(() => '')).includes('bootstrap'));
  rings[0]?.();
  assert.equal(await opens, 'could not ask');
  assert.deepEqual(await told(), [`bootstrap ${domain} ${folder}/x7.plist`, `bootout ${domain}/${labelIn(folder, RUN)}`]);
  assert.deepEqual((await readdir(folder)).sort(), ['launchctl', 'says', 'told']);
});
/** No system has ever had so many coalitions. */
const NONE = 4_000_000_000_000;
const service = (state: string, runs: number) => `x = {\n\tstate = ${state}\n\truns = ${runs}\n\tresource coalition = {\n\t\tID = ${NONE}\n\t}\n}\n`;
test('real run/starts: a service whose worker has gone with all it had started is taken away, and one that is still to begin stays', { skip: NOT_REAL || ONLY_A_MAC }, async (t) => {
  const { starts, folder, domain, told } = await saying(t, { [RUN]: service('not running', 1), [OTHER]: service('spawn scheduled', 0), 'com.example.sounds': service('not running', 1) });
  assert.deepEqual(await starts.all(), [OTHER]);
  assert.deepEqual([await starts.runs(OTHER), await starts.runs(NOBODY), await starts.uses(OTHER, [])], ['yes', 'no', []]);
  assert.deepEqual([...new Set(await told())], [`bootout ${domain}/${labelIn(folder, RUN)}`]);
});
test('real run/starts: a worker on a Mac calculates on the graphics card', { skip: NOT_REAL || ONLY_A_MAC || NOT_ALONE }, async (t) => {
  const { again } = await startsHere(t, startsOnMac, ['/usr/bin/python3', '-I', '-S', fileURLToPath(new URL('../../driver/on-the-card.py', import.meta.url))]);
  const end = await again().open(RUN, null);
  assert.ok(end !== 'could not ask');
  assert.equal(await heard(end), 'right');
  await until(async () => await again().runs(RUN) === 'no');
});
test('real run/starts: what a worker says of its errors comes into the log, and nowhere else', { skip: NOT_REAL || ONLY_A_MAC || NOT_ALONE }, async (t) => {
  const { again, log } = await startsHere(t, startsOnMac, [process.execPath, '-e', 'console.error("it went wrong"); console.log("lost")']);
  const end = await again().open(RUN, null);
  assert.ok(end !== 'could not ask');
  assert.equal(await heard(end), 'gone');
  assert.equal(await readFile(log, 'utf8'), 'it went wrong\n');
  await until(async () => await again().runs(RUN) === 'no');
});
const inFolder = (what: string, does: (side: Awaited<ReturnType<typeof startsHere>>) => Promise<void>) => test(`real run/starts: on a Mac ${what}`, { skip: NOT_REAL || ONLY_A_MAC }, async (t) => does(await startsHere(t, startsOnMac)));
inFolder('a worker that a command has started gets all variables, and nothing of them is written down', async ({ again, works, folder }) => {
  const starts = again();
  await works(RUN);
  await until(() => starts.waits(RUN));
  const end = await starts.knock(RUN, 1);
  assert.ok(typeof end === 'object');
  const said = await end.line(64_000);
  assert.ok(typeof said === 'object' && said.line.split(' ').includes('SECRET_OF_THE_PERSON'));
  for (const name of await readdir(folder)) if (!name.endsWith('.waits')) assert.doesNotMatch(await readFile(join(folder, name), 'utf8'), /SECRET_OF_THE_PERSON|never seen/, name);
  await say(end, 'go');
  await until(async () => await starts.runs(RUN) === 'no');
  assert.deepEqual(await readdir(folder), []);
});
inFolder('what a killed worker has left in the person\'s folder is found by the next receiver and ended, and a program of the person beside it lives', async ({ again, works, folder }) => {
  const beside = spawn('/bin/cat', { cwd: folder, stdio: ['pipe', 'ignore', 'ignore'] });
  try {
    await works(RUN);
    await until(() => again().waits(RUN));
    const end = await again().knock(RUN, null);
    assert.ok(typeof end === 'object');
    await heard(end);
    await say(end, 'leave');
    assert.equal(await heard(end), 'left one');
    const { worker } = JSON.parse(await readFile(join(folder, `${RUN}.worker`), 'utf8')) as { worker: { number: number } };
    process.kill(worker.number, 'SIGKILL');
    assert.equal(await heard(end), 'gone');
    const next = again();
    assert.deepEqual([await next.runs(RUN), await next.all()], ['yes', [RUN]]);
    assert.equal(await next.end(RUN), 'asked');
    assert.deepEqual([await next.runs(RUN), await next.all(), await readdir(folder)], ['no', [], []]);
    assert.deepEqual([beside.exitCode, beside.signalCode], [null, null]);
  } finally { beside.kill('SIGKILL'); }
});
inFolder('a worker in the person\'s folder that is held still says so, and what it has used only grows', async ({ again, works, folder }) => {
  const starts = again();
  await works(RUN);
  await until(async () => await starts.waits(RUN) && await starts.runs(RUN) === 'yes');
  const { worker } = JSON.parse(await readFile(join(folder, `${RUN}.worker`), 'utf8')) as { worker: { number: number } };
  const used = async () => { const uses = await starts.uses(RUN, []); assert.ok(typeof uses === 'object' && uses.length === 1 && uses[0]); return uses[0]; };
  const before = await used();
  assert.ok(before.processor > 0 && before.memory > 1e6, JSON.stringify(before));
  process.kill(worker.number, 'SIGSTOP');
  assert.equal(await starts.runs(RUN), 'frozen');
  assert.ok((await used()).processor >= before.processor);
  assert.equal(await starts.end(RUN), 'asked');
  assert.equal(await starts.runs(RUN), 'no');
});
test("real run/starts: on a Mac a job in the person's folder has used what its programs used that have ended", { skip: NOT_REAL || ONLY_A_MAC }, async (t) => {
  const { again, works, folder } = await startsHere(t, startsOnMac, ['/bin/sh', '-c', '/usr/bin/perl -e "1 while (times)[0] < 0.3"; : > "$1.over"; /bin/sleep 1014; :', 'sh']);
  await writeFile(join(folder, `${RUN}.waits`), '');
  await works(RUN);
  const starts = again();
  await until(async () => (await readdir(folder)).includes(`${RUN}.waits.over`));
  const uses = await starts.uses(RUN, []);
  assert.ok(typeof uses === 'object' && (uses[0]?.processor ?? 0) >= 300, JSON.stringify(uses));
  assert.equal(await starts.end(RUN), 'asked');
});
test('real run/starts: on a Mac a receiver that a job in the own folder has started ends the job, and neither itself nor what it asks', { skip: NOT_REAL || ONLY_A_MAC }, async (t) => {
  const { folder } = await startsHere(t, startsOnMac);
  const door = join(folder, `${RUN}.waits`);
  await writeFile(door, '');
  const worker = spawn(process.execPath, [resolve('test/driver/ends-its-own.ts'), folder, door], { cwd: folder, stdio: ['pipe', 'pipe', 'inherit'], detached: true });
  const ended = new Promise((resolves) => { worker.once('exit', (_, signal) => resolves(signal)); });
  let said = '';
  for await (const part of worker.stdout.setEncoding('utf8')) said += part;
  assert.deepEqual([said, await ended], ['["yes","asked","no"]\n', 'SIGKILL']);
});
/** Node under the name of the program that is never ended. It goes when its input ends. */
async function sparedIn(folder: string) {
  const spared = join(folder, 'security');
  await copyFile(process.execPath, spared, constants.COPYFILE_FICLONE);
  return { spared, starts: `"${spared}" -e 'console.log("here"); process.stdin.resume()'` };
}
for (const [where, skip] of [['in the own folder', false], ['of a service', NOT_ALONE]] as const) test(`real run/starts: on a Mac the end of a job ${where} spares the program that may be waiting for a password, and does not wait for it`, { skip: NOT_REAL || ONLY_A_MAC || skip }, async (t) => {
  const home = await realpath(await mkdtemp('/tmp/person-'));
  t.after(() => rm(home, { recursive: true }));
  const { spared, starts: begins } = await sparedIn(home);
  execFileSync('/usr/bin/mkfifo', [join(home, 'holds')]);
  const { again, works, folder } = await startsHere(t, startsOnMac, ['/bin/sh', '-c', `${begins} < '${home}/holds' > '${home}/said' & /bin/cat '${home}/holds'; :`, 'sh'], spared);
  const holds = await open(join(home, 'holds'), 'r+');
  t.after(() => holds.close());
  const starts = again();
  if (where === 'of a service') assert.ok(await starts.open(RUN, null) !== 'could not ask');
  else { await writeFile(join(folder, `${RUN}.waits`), ''); await works(RUN); }
  await until(async () => (await readFile(join(home, 'said'), 'utf8').catch(() => '')) === 'here\n');
  const its = async () => (await everybody()).filter(({ command }) => command.startsWith(`${spared} `)).map(({ number }) => number);
  const [number] = await its();
  assert.ok(number);
  assert.equal(await starts.end(RUN), 'asked');
  assert.deepEqual([await starts.runs(RUN), await its()], ['no', [number]]);
  process.kill(number, 'SIGKILL');
  await until(async () => !(await its()).length);
});
test('real run/starts: on a Mac whoever ends the programs of a worker never ends those beside which it stands itself, whatever it is told', { skip: NOT_REAL || ONLY_A_MAC || NOT_ALONE }, async (t) => {
  // What the receiver asks is the worker of a service here. So it stands beside nobody whom a broken one could end.
  const asks = ['/usr/bin/python3', '-I', '-S', resolve('src/run/adapters/starts/macos.py'), '/nowhere'];
  const starts = (await startsHere(t, startsOnMac, ['/bin/sh', '-c', 'exec "$@" >&0', 'sh', ...asks])).again();
  const end = await starts.open(RUN, null);
  assert.ok(end !== 'could not ask');
  const its = await coalitionOnMac(RUN);
  await say(end, `end ${its}`);
  assert.equal(await heard(end), 'null');
  await say(end, `look ${its}`);
  assert.match(String(await heard(end)), new RegExp(`^\\{"${its}": \\{"programs": 1,`));
  assert.equal(await starts.end(RUN), 'asked');
  assert.equal(await heard(end), 'gone');
});

test("real run/starts: a program that hands the work of a job in the person's folder on to a container is seen, also behind a script", { skip: NOT_REAL }, async (t) => {
  // On a Mac a worker is found by its door, so this one lays something there.
  const { again, works } = await startsHere(t, IS_MAC ? startsOnMac : startsOn, ['/bin/bash', '-c', ': >"$1"; (exec -a docker /bin/sleep 1015) & wait', 'bash']);
  await works(RUN);
  const starts = again();
  await until(async () => { const words = await starts.words(RUN); return typeof words === 'object' && words.some(handsOn); });
  assert.equal(await starts.end(RUN), 'asked');
  await until(async () => await starts.runs(RUN) === 'no');
});
test('real run/starts: a job that works in a container which was there already is seen to hand the work on', { skip: NOT_REAL || NO_DOCKER }, async (t) => {
  const dock = await throwaway(false);
  t.after(() => dock.ends());
  const ask = asks(dock.socket);
  const { json: { Id } } = await ask('POST', '/containers/create', boxOf(['sleep', '1016']));
  assert.equal((await ask('POST', `/containers/${Id}/start`)).status, 204);
  const { again, works, folder } = await startsHere(t, startsOn, ['/bin/sh', '-c', `docker -H 'unix://${dock.socket}' exec ${Id} sh -c 'echo began; while :; do :; done' >said 2>&1; :`, 'sh']);
  await works(RUN);
  await until(async () => (await readFile(join(folder, 'said'), 'utf8').catch(() => '')) === 'began\n');
  const starts = again();
  const words = await starts.words(RUN);
  assert.ok(typeof words === 'object' && words.some(handsOn), JSON.stringify(words));
  assert.equal(await starts.end(RUN), 'asked');
  await until(async () => await starts.runs(RUN) === 'no');
});
test('real tests: one that is ended by force leaves no worker, nothing that a worker has started, and no folder', { skip: NOT_REAL || NOT_ALONE }, async (t) => {
  // A worker gets few variables, and `PATH` is one of them.
  const mark = `/cut-${randomBytes(6).toString('hex')}`;
  const theirs = async () => (await everybody()).filter(({ said }) => said.includes(mark)).length;
  const cut = spawn(process.execPath, [fileURLToPath(new URL('../../driver/starts-worker.ts', import.meta.url))], { env: { ...process.env, PATH: `${process.env.PATH}:${mark}` }, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => { cut.kill('SIGKILL'); });
  const folder = String(await new Promise<Buffer>((resolve, reject) => { cut.stdout.once('data', resolve); cut.once('exit', () => reject(new Error('it has started no worker'))); })).trim();
  assert.ok(await theirs() >= 3, 'the test, its worker and what that one has left behind');
  cut.kill('SIGKILL');
  await until(async () => await theirs() === 0 && !existsSync(folder));
});
