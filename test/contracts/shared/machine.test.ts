import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, cp, link, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { inventedMachine } from '../../../sim/ports/shared/machine.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { hasCard, machineOn } from '../../../src/shared/adapters/machine/linux.ts';
import { machineOnMac } from '../../../src/shared/adapters/machine/macos.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isMark, isName, type Name, type WholePath } from '../../../src/shared/domain/texts.ts';
import type { Machine } from '../../../src/shared/ports/machine.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { until } from '../../driver/starts.ts';
import { IS_MAC, printed, TRIAL } from '../../driver/system.ts';

/** The first look that knows about the card. On a busy Mac some come before it, and they say so. */
async function withCard(machine: Machine): Promise<Exclude<Awaited<ReturnType<Machine['now']>>, string>> {
  for (;;) {
    const now = await machine.now();
    if (now === 'could not ask') return assert.fail(now);
    if (now.gpu !== 'could not ask') return now;
  }
}
function contract(side: string, open: (lie?: readonly string[]) => Machine, skip: string | false = false) {
  test(`${side} shared/machine: says what there is, and how much of it is free`, { skip }, async () => {
    const now = await withCard(open());
    assert.ok(Number.isInteger(now.processors) && now.processors > 0 && now.memory > 1e8);
    assert.ok(now.memory_held > 0 && now.memory_held < now.memory && now.memory_free > 0 && now.memory_free <= now.memory && (now.disk_free === null || now.disk_free >= 0), JSON.stringify(now));
    assert.ok(now.inside === null || (now.inside.busy >= 0 && now.inside.busy <= now.busy && now.inside.memory_held >= 0 && now.inside.memory_held < now.memory), JSON.stringify(now.inside));
    assert.ok(now.load === null || now.load >= 0, `${now.load}`);
    assert.deepEqual([typeof now.memory_short, typeof now.memory_spent, typeof now.battery, typeof now.hot, typeof now.gpu], ['boolean', 'boolean', 'boolean', 'boolean', 'boolean']);
  });
  test(`${side} shared/machine: what is left of the memory and the disk is said by itself too, and is the same`, { skip }, async () => {
    const machine = open();
    const [before, room, after] = [await machine.now(), await machine.room(), await machine.now()];
    if (before === 'could not ask' || room === 'could not ask' || after === 'could not ask') return assert.fail(JSON.stringify([before, room, after]));
    assert.equal(room.memory, before.memory);
    const near = (one: number, low: number, high: number) => assert.ok(one > Math.min(low, high) - room.memory * 0.1 && one < Math.max(low, high) + room.memory * 0.1, JSON.stringify([low, one, high]));
    near(room.memory_free, before.memory_free, after.memory_free);
    assert.equal(room.disk_free === null, before.disk_free === null);
    near(room.disk_free ?? 0, before.disk_free ?? 0, after.disk_free ?? 0);
  });
  test(`${side} shared/machine: the time that its processors have worked grows with work, and never goes back`, { skip }, async () => {
    const machine = open();
    const before = await machine.now();
    // A few ticks of work on one processor, counted by the processor itself.
    for (const began = process.cpuUsage(); process.cpuUsage(began).user < 30_000;);
    const after = await machine.now();
    assert.ok(typeof before === 'object' && typeof after === 'object' && after.busy > before.busy, JSON.stringify([before, after]));
  });
  // On the real side it starts that program.
  test(`${side} shared/machine: says the version of a program that is there, and of no other`, { skip: side === 'real' && NOT_REAL }, async () => {
    const machine = open();
    const name = (text: string) => given(isName, text);
    const git = await machine.program(name('git'));
    assert.match(typeof git === 'object' ? git.version ?? 'nothing' : git, /^\d+\.\d+/);
    for (const none of ['no-such-program-here', '/no/such/program', './git', '../git', 'git --version']) assert.deepEqual(await machine.program(name(none)), { version: null }, none);
  });
  test(`${side} shared/machine: a whole path is there when this account may read it, as a file, a program or a folder, and nobody starts it`, { skip: process.getuid?.() === 0 && 'an administrator may read everything' }, async (t) => {
    const root = await mkdtemp(join(tmpdir(), 'person-'));
    t.after(() => rm(root, { recursive: true }));
    const [file, program, folder, shut, shutFolder, none] = ['tides.txt', 'tides', 'Tide Table.app', 'shut.txt', 'shut', 'Moon Table.app'].map((one) => given(isName, `${root}/${one}`)) as [Name, Name, Name, Name, Name, Name];
    for (const path of [file, shut]) await writeFile(path, 'high at noon\n');
    await writeFile(program, `#!/bin/sh\necho began > '${root}/began'\necho 3.1\n`, { mode: 0o755 });
    for (const path of [folder, shutFolder]) await mkdir(path);
    for (const path of [shut, shutFolder]) await chmod(path, 0);
    const machine = open([file, program, folder]);
    for (const path of [file, program, folder]) assert.deepEqual(await machine.program(path), { version: '0' }, path);
    for (const path of [shut, shutFolder, none]) assert.deepEqual(await machine.program(path), { version: null }, path);
    await assert.rejects(readFile(`${root}/began`), { code: 'ENOENT' });
  });
}
let worked = 0;
contract('simulated', (lie = []) => inventedMachine(() => ({ busy: worked += 60 }), new Map([['git', '2.43.0'], ...lie.map((path) => [path, '3.1'] as const)])));
const own = { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: tmpdir() };
// On Linux a look reads files. On a Mac it starts a program, and so does a Linux for each session at its own screen, as on a rented computer that
// signs in by itself. So only test/real.mjs looks at the sessions that are there.
const SESSIONS = NOT_REAL ? '/nowhere' : undefined;
contract('real', () => IS_MAC ? machineOnMac(tmpdir(), own, realClock) : machineOn(tmpdir(), own, realClock, SESSIONS), IS_MAC && NOT_REAL);

test('real shared/machine: a receiver that may use one processor still counts all, as the work beside it is counted', { skip: NOT_REAL || (IS_MAC && 'a Mac holds no program to one processor') }, async () => {
  const program = fileURLToPath(new URL('../../driver/processors.ts', import.meta.url));
  const says = async (command: string, args: readonly string[]) => (await promisify(execFile)(command, args)).stdout.trim();
  const all = await says(process.execPath, [program]);
  assert.ok(Number(all) > 1, `this computer has ${all}, so it cannot show the difference`);
  const first = /^Cpus_allowed_list:\s*(\d+)/m.exec(await readFile('/proc/self/status', 'utf8'))?.[1] ?? '0';
  assert.equal(await says('taskset', ['--cpu-list', first, process.execPath, program]), all);
});

test('real shared/machine: a Mac holds as much memory as its own program for that says', { skip: NOT_REAL || (!IS_MAC && 'only a Mac has it') }, async () => {
  const machine = machineOnMac(tmpdir(), own, realClock);
  const [before, said, after] = [await machine.now(), await printed('/usr/bin/vm_stat'), await machine.now()];
  assert.ok(typeof before === 'object' && typeof after === 'object');
  assert.ok(before.inside && after.inside, 'a Mac can tell what whole systems inside it use');
  const pages = (name: string) => Number(new RegExp(`^${name}: +(\\d+)`, 'm').exec(said)?.[1]);
  const size = Number(/page size of (\d+) bytes/.exec(said)?.[1]);
  const held = (pages('Anonymous pages') - pages('Pages purgeable') + pages('Pages wired down') + pages('Pages occupied by compressor')) * size;
  assert.ok(Math.min(before.memory_held, after.memory_held) * 0.98 < held && held < Math.max(before.memory_held, after.memory_held) * 1.02, JSON.stringify([before.memory_held, held, after.memory_held]));
});
test('real shared/machine: a Mac has a graphics card for jobs when its own list of devices shows one', { skip: NOT_REAL || (!IS_MAC && 'only a Mac has it') }, async () => {
  const machine = machineOnMac(tmpdir(), own, realClock);
  const [first, listed, second] = [await withCard(machine), await printed('/usr/sbin/ioreg', '-r', '-d', '1', '-c', 'IOAccelerator'), await machine.now()];
  assert.deepEqual([first, second].map((now) => now !== 'could not ask' && now.gpu), Array(2).fill(listed.includes('+-o ')));
});
test('real shared/machine: a Mac says since when nobody has touched it as its own list of devices does, and a day while its screen is locked', { skip: NOT_REAL || (!IS_MAC && 'only a Mac has it') }, async () => {
  const machine = machineOnMac(tmpdir(), own, realClock);
  const idle = async () => Number(/"HIDIdleTime" = (\d+)/.exec(await printed('/usr/sbin/ioreg', '-r', '-d', '1', '-c', 'IOHIDSystem'))?.[1]) / 1e6;
  const [before, now, after, root] = [await idle(), await machine.now(), await idle(), await printed('/usr/sbin/ioreg', '-l', '-d', '1', '-w', '0')];
  assert.ok(typeof now === 'object');
  console.log(`untouched ${now.untouched}, by the list ${before} to ${after}, locked ${/"IOConsoleLocked" = (\w+)/.exec(root)?.[1]}`);
  if (now.untouched === null || now.untouched === 0) return;
  if (/"IOConsoleLocked" = Yes/.test(root)) assert.equal(now.untouched, 86_400_000);
  else assert.ok(after < before || (before - 1_000 <= now.untouched && now.untouched <= after + 1_000), JSON.stringify([before, now.untouched, after]));
});
test('real shared/machine: a command that would start a virtual machine is there when its file is, and nobody starts it to ask', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'person-'));
  t.after(() => rm(root, { recursive: true }));
  for (const one of ['orb', 'orbctl']) {
    assert.deepEqual(await machineOn(root, { PATH: root, HOME: root }, realClock).program(given(isName, one)), { version: null }, one);
    await writeFile(join(root, one), `#!/bin/sh\necho began >'${root}/began'\necho 3.1\n`, { mode: 0o755 });
    assert.deepEqual(await machineOn(root, { PATH: root, HOME: root }, realClock).program(given(isName, one)), { version: '0' }, one);
  }
  assert.equal(existsSync(join(root, 'began')), false);
});
test('real shared/machine: a card on which programs can calculate counts once this account may use it, and one that only draws never', { skip: process.getuid?.() === 0 && 'an administrator may use everything' }, async (t) => {
  const devices = await mkdtemp(join(tmpdir(), 'person-'));
  t.after(() => rm(devices, { recursive: true }));
  const lays = async (name: string) => { await writeFile(join(devices, name), ''); return hasCard(devices); };
  assert.deepEqual([await hasCard(devices), await hasCard(join(devices, 'none'))], [false, 'could not ask']);
  for (const one of ['nvidiactl', 'nvidia-uvm', 'card0', 'renderD128']) assert.equal(await lays(one), false, one);
  for (const one of ['nvidia0', 'kfd']) {
    assert.equal(await lays(one), true, one);
    for (const mode of [0, 0o400]) { await chmod(join(devices, one), mode); assert.equal(await hasCard(devices), false, `${one} ${mode}`); }
  }
});
test('real shared/machine: a Mac whose helper does not answer in time has said nothing', { skip: NOT_REAL || (!IS_MAC && 'only a Mac has it') }, async () => {
  const late = { now: () => 0, ring: (_: number, what: () => void) => { what(); return () => {}; } };
  assert.deepEqual([await machineOnMac(tmpdir(), own, late).now(), await machineOnMac(tmpdir(), own, late).room()], ['could not ask', 'could not ask']);
});
/** It stands in for the helper of a Mac: it answers once somebody writes into the way beside it how much its programs hold, and each helper leaves a line. */
const SLOW = `#!/bin/sh
echo began >>"$(dirname "$0")/began"
while read -r _; do
  read -r held <"$(dirname "$0")/way"
  echo '{"memory":1000,"pages":{"size":1,"internal":'"$held"',"purgeable":100,"wired":50,"compressor":50}}'
done
`;
test('real shared/machine: a Mac that answers late keeps its helper, and the next look has that answer', { skip: NOT_REAL }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'person-'));
  t.after(() => rm(root, { recursive: true }));
  await promisify(execFile)('mkfifo', [join(root, 'way')]);
  await writeFile(join(root, 'helper'), SLOW, { mode: 0o755 });
  // The first look waits until its helper is there and not for its answer, and every other alarm never comes.
  let [alarm, now, hears] = [undefined as (() => void) | undefined, 0, () => {}];
  const clock = { now: () => { hears(); return now; }, ring: (after: number, what: () => void) => { if (after < 10_000) alarm = what; return () => {}; } };
  const mac = machineOnMac(root, own, clock, join(root, 'helper'));
  const first = mac.room();
  await until(async () => existsSync(join(root, 'began')));
  alarm?.();
  assert.equal(await first, 'could not ask');
  const second = mac.room();
  await writeFile(join(root, 'way'), '300\n');
  assert.partialDeepStrictEqual(await second, { memory: 1000, memory_free: 700 });
  // It answers when the look has gone and no other has come yet.
  const between = async (held: number) => {
    const look = mac.room();
    alarm?.();
    assert.equal(await look, 'could not ask');
    const heard = new Promise<void>((resolve) => { hears = resolve; });
    await writeFile(join(root, 'way'), `${held}\n`);
    await heard;
  };
  await between(400);
  now += 10_000;
  assert.partialDeepStrictEqual(await mac.room(), { memory_free: 600 });
  await between(500);
  now += 10_001;
  const anew = mac.room();
  await writeFile(join(root, 'way'), '600\n');
  assert.partialDeepStrictEqual(await anew, { memory_free: 400 }, 'an older answer serves nobody');
  assert.equal(await readFile(join(root, 'began'), 'utf8'), 'began\n');
});
/** It stands in for both programs that a Mac asks. The one for the card says what somebody writes into the way beside it, and ends. */
const SLOW_CARD = `#!/bin/sh
case "$3" in *macos-card.py) echo began >>"$(dirname "$0")/began"; read -r said <"$(dirname "$0")/way"; echo "$said"; exit;; esac
while read -r _; do
  echo '{"memory":1000,"pages":{"size":1,"internal":300,"purgeable":100,"wired":50,"compressor":50},"short":1,"battery":false,"heat":0,"state":null,"inside":null,"seat":null}'
done
`;
test('real shared/machine: the first look at a Mac waits for its card a little, and a card that answers later is there for the looks after that', { skip: NOT_REAL }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'person-'));
  t.after(() => rm(root, { recursive: true }));
  await promisify(execFile)('mkfifo', [join(root, 'way')]);
  await writeFile(join(root, 'helper'), SLOW_CARD, { mode: 0o755 });
  const answers = () => writeFile(join(root, 'way'), '1\n');
  /** The look waits for its card only once it has set this alarm. Every other alarm never comes. */
  const opened = () => {
    const waits = Promise.withResolvers<() => void>();
    return { waits: waits.promise, mac: machineOnMac(root, own, { now: () => 0, ring: (after, what) => { if (after === 1_000) waits.resolve(what); return () => {}; } }, join(root, 'helper')) };
  };
  const calm = opened();
  const first = calm.mac.now();
  await calm.waits;
  await answers();
  assert.partialDeepStrictEqual(await first, { gpu: true });
  const busy = opened();
  const early = busy.mac.now();
  (await busy.waits)();
  assert.partialDeepStrictEqual(await early, { memory: 1000, gpu: 'could not ask' });
  assert.partialDeepStrictEqual(await busy.mac.now(), { gpu: 'could not ask' }, 'no later look waits for it');
  await answers();
  assert.equal((await withCard(busy.mac)).gpu, true);
  assert.equal(await readFile(join(root, 'began'), 'utf8'), 'began\nbegan\n', 'each was asked once');
});

/** The programs that ship, on a Mac whose `/usr/bin` and whose places for Apple's command line tools are folders of the test. Each program that stands in for one of them opens a window. */
async function macWithout(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'person-'));
  t.after(() => rm(root, { recursive: true }));
  const [bin, window] = [join(root, 'bin'), join(root, 'window')];
  await cp(resolve('src'), join(root, 'src'), { recursive: true });
  for (const [file, ...swaps] of [
    ['src/careful/programs.ts', "'/usr/bin'", "'/var/db/xcode_select_link'", "'/Applications/Xcode.app/Contents/Developer'", "'/Library/Developer/CommandLineTools'"],
    ['src/shared/adapters/machine/macos.ts', "'/usr/bin/python3'"], ['src/run/adapters/starts/macos.ts', "'/usr/bin/python3'"],
  ] as const) {
    let text = await readFile(join(root, file), 'utf8');
    for (const one of swaps) {
      assert.equal(text.split(one).length, 2, one);
      text = text.replace(one, one.replace('/usr/bin', bin).replace('/var/db', `${root}/db`).replace(/'\/(Applications|Library)/, `'${root}/$1`));
    }
    await writeFile(join(root, file), text);
  }
  for (const one of ['bin', 'db', 'said']) await mkdir(join(root, one));
  const lies = (path: string, text: string) => writeFile(path, `#!/bin/sh\n${text}\n`, { mode: 0o755 });
  await lies(join(bin, 'git'), `echo "$0" >>'${window}'\necho 9.9`);
  for (const one of ['python3', 'make']) await link(join(bin, 'git'), join(bin, one));
  await lies(join(bin, 'xcode-select'), 'exit 1');
  await lies(join(bin, 'jq'), 'echo jq-1.7');
  await lies(join(root, 'launchctl'), `[ "$1" != bootstrap ] || echo "$0" >>'${window}'`);
  const load = async <T>(file: string) => await import(pathToFileURL(join(root, file)).href) as T;
  const { foldersOf } = await load<typeof import('../../../src/code/adapters/folder/git.ts')>('src/code/adapters/folder/git.ts');
  const { machineOnMac: machine } = await load<typeof import('../../../src/shared/adapters/machine/macos.ts')>('src/shared/adapters/machine/macos.ts');
  const { startsOnMac } = await load<typeof import('../../../src/run/adapters/starts/macos.ts')>('src/run/adapters/starts/macos.ts');
  const own = { PATH: `${root}/said:${bin}`, HOME: root };
  const starts = startsOnMac({ number: 501, own, worker: ['/bin/false'], folder: root, log: join(root, 'log'), fresh: () => 'one', endOf: () => assert.fail('nobody comes'), clock: realClock, kind: TRIAL, launchctl: join(root, 'launchctl') });
  return {
    root, machine: machine(root, own, realClock), starts, lies,
    /** What a receiver does each hour, whoever is there. */
    async tidies() { await mkdir(join(root, 'code/a1/store.git'), { recursive: true }); await foldersOf(root as WholePath, own).tidy(0, []); },
    brings: async (folder: string) => { await mkdir(join(root, folder, 'usr/bin'), { recursive: true }); for (const one of ['git', 'python3']) await writeFile(join(root, folder, 'usr/bin', one), ''); },
    windows: async () => { const all = existsSync(window) ? (await readFile(window, 'utf8')).split('\n').filter(Boolean).length : 0; await rm(window, { force: true }); return all; },
  };
}
const TOOLS = 'Library/Developer/CommandLineTools';
test("real shared/machine: on a Mac that has lost Apple's command line tools nobody starts what opens a window", { skip: NOT_REAL }, async (t) => {
  const { root, machine, starts, lies, tidies, brings, windows } = await macWithout(t);
  const name = (text: string) => given(isName, text);
  const says = (program: string) => machine.program(name(program));
  const none = async (why: string) => {
    assert.equal(await machine.now(), 'could not ask', why);
    for (const one of ['git', 'python3', 'make']) assert.deepEqual(await says(one), { version: null }, `${why}: ${one}`);
    assert.deepEqual([await starts.ready(), await starts.open(given(isMark, 'm4k2x8s1'), null)], ['no', 'could not ask'], why);
    await tidies();
    assert.equal(await windows(), 0, why);
    assert.deepEqual(await says('jq'), { version: '1.7' }, 'the other programs of the system are asked');
  };
  await none('nothing is there');
  await symlink(join(root, 'gone'), join(root, 'db/xcode_select_link'));
  await brings(TOOLS);
  await none('the link that holds leads nowhere');
  await rm(join(root, 'db/xcode_select_link'));
  assert.deepEqual([await says('git'), await says('make'), await starts.ready(), await windows()], [{ version: '9.9' }, { version: '9.9' }, 'yes', 3], 'they are back');
  await tidies();
  assert.notEqual(await windows(), 0, 'Git is asked in earnest');
  await symlink(join(root, 'Xcode'), join(root, 'db/xcode_select_link'));
  await brings('Xcode');
  await rm(join(root, 'Library'), { recursive: true });
  assert.deepEqual([await says('git'), await windows()], [{ version: '9.9' }, 1], 'where the link leads');
  await rm(join(root, 'Xcode'), { recursive: true });
  await lies(join(root, 'said/git'), 'echo 2.50');
  assert.deepEqual([await says('git'), await windows()], [{ version: '2.50' }, 0], 'a Git from elsewhere needs none of them');
});
