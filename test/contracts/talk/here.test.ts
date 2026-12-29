import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, open as openFile, readdir, readFile, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { inventedDoorway } from '../../../sim/ports/talk/here.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { endOf } from '../../../src/passage/adapters/end/wire.ts';
import type { End } from '../../../src/passage/offers.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { startsReceiver } from '../../../src/talk/adapters/here/installed.ts';
import { elsewhere, serviceOnLinux } from '../../../src/talk/adapters/here/linux.ts';
import { serviceOnMac } from '../../../src/talk/adapters/here/macos.ts';
import { hereIn } from '../../../src/talk/adapters/here/socket.ts';
import { toReceiver, type Here } from '../../../src/talk/offers.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { clearsOnMac, keptBySystem, until } from '../../driver/starts.ts';
import { beganHere, endsWithMe, IS_MAC, NOT_ALONE, SHORT, TRIAL } from '../../driver/system.ts';

/** On Linux the beginning of a program stands in a file. On a Mac a program has to be asked for it. */
const ASKS_MAC = IS_MAC && NOT_REAL;

type Both = { readonly command: Here; readonly receiver: Here };
function contract(side: string, open: (t: TestContext) => Promise<Both>, skip: string | false = false) {
  test(`${side} here: nobody is there until a receiver hangs its door, and what stands beside the door is that one`, { skip }, async (t) => {
    const { command, receiver } = await open(t);
    assert.deepEqual([await command.knock(), await command.holder()], ['nobody', 'nobody']);
    const came = Promise.withResolvers<End>();
    const shut = await receiver.hang(came.resolve);
    assert.ok(shut !== 'could not ask');
    const near = await command.knock();
    assert.ok(typeof near === 'object');
    await near.write(new TextEncoder().encode('status 10 0\n'));
    assert.deepEqual(await (await came.promise).line(64), { line: 'status 10 0' });
    const holder = await command.holder();
    assert.ok(typeof holder === 'object' && holder.number > 0);
    shut();
    assert.deepEqual([await command.knock(), await command.holder()], ['nobody', holder]);
    await near.write(new TextEncoder().encode('still here\n'));
    assert.deepEqual(await (await came.promise).line(64), { line: 'still here' });
    near.close();
    (await came.promise).close();
  });
  test(`${side} here: a receiver takes the place of a door that somebody left behind`, { skip }, async (t) => {
    const { command, receiver } = await open(t);
    const left = await receiver.hang(() => assert.fail('the door that was left'));
    const came = Promise.withResolvers<End>();
    const shut = await receiver.hang(came.resolve);
    assert.ok(left !== 'could not ask' && shut !== 'could not ask');
    const near = await command.knock();
    assert.ok(typeof near === 'object');
    (await came.promise).close();
    near.close();
    shut();
    left();
  });
  test(`${side} here: a program that only has the number of the receiver goes on`, { skip }, async (t) => {
    const { command, receiver } = await open(t);
    const shut = await receiver.hang((end) => end.close());
    const holder = await command.holder();
    assert.ok(typeof holder === 'object' && shut !== 'could not ask');
    assert.equal(await command.end({ ...holder, began: holder.began + 1 }), 'ended');
    const near = await command.knock();
    assert.ok(typeof near === 'object');
    near.close();
    shut();
  });
}
const folderOf = async (t: TestContext) => { const folder = await mkdtemp(join(tmpdir(), 'here-')); t.after(() => rm(folder, { recursive: true })); return folder; };
const NODE = { program: process.execPath, args: [], variables: {} };
const inFolder = (folder: string, args: readonly string[] = []) => hereIn({ folder, endOf, began: beganHere, own: process.pid, receiver: { ...NODE, args } });

contract('simulated', async () => { const doorway = inventedDoorway({ clock: inventedClock() }); return { command: doorway.command, receiver: doorway.receiver(doorway.next()) }; });
contract('real', async (t) => { const here = inFolder(await folderOf(t)); return { command: here, receiver: here }; }, ASKS_MAC);

test('real here: the folder and the door are open for this account alone', { skip: ASKS_MAC }, async (t) => {
  const folder = join(await folderOf(t), 'lease');
  const shut = await inFolder(folder).hang(() => {});
  assert.deepEqual([(await stat(folder)).mode & 0o777, (await stat(join(folder, 'here.json'))).mode & 0o777], [0o700, 0o600]);
  assert.ok(shut !== 'could not ask');
  shut();
  assert.deepEqual(await readdir(folder), ['here.json']);
});
test('real here: what stands beside the door and is no holder could not be asked', async (t) => {
  const folder = await folderOf(t);
  await writeFile(join(folder, 'here.json'), '{"number":1');
  assert.equal(await inFolder(folder).holder(), 'could not ask');
});
test('real here: an installed command starts the version that is there now, and any other the one beside it', async (t) => {
  const root = await folderOf(t);
  const beside = join(root, '1.0.0', 'src', 'programs', 'receiver.ts');
  assert.deepEqual(await startsReceiver(beside, '/node'), { program: '/node', args: [beside, 'until-idle'] });
  await writeFile(join(root, 'start'), '');
  assert.equal((await startsReceiver(beside, '/node')).program, '/node', 'a script of somebody else');
  await symlink('1.1.0', join(root, 'current'));
  await mkdir(join(root, '1.1.0'));
  assert.deepEqual(await startsReceiver(beside, '/node'), { program: join(root, 'start'), args: ['receiver', 'until-idle'] });
});
test('real here: a system that starts nothing for this account is known before anybody waits', async (t) => {
  const folder = await folderOf(t);
  const receiver = elsewhere({ program: '/bin/true', args: [], variables: { XDG_RUNTIME_DIR: folder } }, 0);
  assert.equal(await hereIn({ folder, endOf, began: beganHere, own: process.pid, receiver }).start(), 'no-services');
  await mkdir(join(folder, 'systemd'));
  const system = createServer((wire) => { wire.destroy(); });
  t.after(() => { system.close(); });
  await new Promise<void>((resolve) => { system.listen(join(folder, 'systemd', 'private'), resolve); });
  assert.equal(await receiver.can?.(), true);
});
test('real here: this program has begun, always at the same moment, and one that is not there has not', { skip: ASKS_MAC }, async () => {
  const mine = await beganHere(process.pid);
  assert.ok(typeof mine === 'number');
  if (IS_MAC) { const before = await beganHere(process.ppid); assert.ok(typeof before === 'number' && before <= mine, 'whoever started this one began before it'); }
  else assert.ok(Math.abs(Number((await readFile('/proc/uptime', 'utf8')).split(' ')[0]) - mine / 100 - process.uptime()) < 60);
  assert.deepEqual([await beganHere(process.pid), await beganHere(2 ** 30)], [mine, 'nobody']);
});

test('simulated here: where a service keeps the receiver it is asked, and nobody else starts one unless it has to', async () => {
  let [began, keeps] = [0, true];
  const { command } = inventedDoorway({ clock: inventedClock(), keeps: () => keeps, starts: () => { began += 1; } });
  assert.deepEqual([await command.start(), began, await command.start(true), began], ['asked', 0, 'started', 1]);
  keeps = false;
  assert.deepEqual([await command.start(), began], ['started', 2]);
});
/** The service of this home, with a program that says that it began and fails at once. */
async function serviceIn(t: TestContext) {
  const home = await realpath(await mkdtemp(join(SHORT, 'person-')));
  const name = `${TRIAL}.here.${basename(home)}`;
  t.after(IS_MAC ? clearsOnMac(home, [name]) : await endsWithMe(home, [name]));
  const root = join(home, '.oma/engine-room/program');
  await mkdir(root, { recursive: true });
  await writeFile(join(root, 'start'), `#!/bin/sh\n: >'${home}/began'\nexit 1\n`, { mode: 0o755 });
  const account = process.getuid?.() ?? 0;
  const asks = (of = home) => IS_MAC ? serviceOnMac(of, { account, name }) : serviceOnLinux(of, { account, variables: {}, name });
  const start = (alone: boolean, of?: string) => hereIn({ folder: join(home, 'lease'), endOf, began: beganHere, own: process.pid, receiver: { program: '/usr/bin/true', args: [], variables: {}, service: asks(of) } }).start(alone);
  return { start, home, lays: (on: boolean) => keptBySystem(home, name, on) };
}
test('real here: the service of this home is asked, also one that fails at once, and neither none nor that of another home', { skip: NOT_REAL || NOT_ALONE }, async (t) => {
  const { start, home, lays } = await serviceIn(t);
  assert.equal(await start(false), 'started');
  await lays(true);
  await until(async () => existsSync(join(home, 'began')));
  assert.deepEqual([await start(false), await start(true), await start(false, `${home}/other`)], ['asked', 'started', 'started']);
});
test('real here: a service that a person has switched off is left alone', { skip: NOT_REAL || (IS_MAC && 'on a Mac that stays noted after the test') }, async (t) => {
  const { start, home, lays } = await serviceIn(t);
  await lays(false);
  assert.deepEqual([await start(false), existsSync(join(home, 'began'))], ['started', false]);
});
test('real here: what launchd says of the service decides whether it is asked', { skip: NOT_REAL }, async (t) => {
  const [home, name] = [await folderOf(t), 'engine-room.receiver'];
  const [launchctl, plist] = [join(home, 'launchctl'), join(home, 'Library/LaunchAgents', `${name}.plist`)];
  const asked = () => readFile(join(home, 'asked'), 'utf8').catch(() => '');
  const door = join(home, 'begins');
  spawnSync('/usr/bin/mkfifo', [door]);
  /** `known`: what it prints of the service, or nothing when it does not know it. */
  async function says(known: string | null, off: string) {
    await writeFile(launchctl, `#!/bin/sh\ncase $1 in\nprint) ${known === null ? 'exit 113' : `echo '\tpath = ${known}'`} ;;\nprint-disabled) echo '\t\t"${name}" => ${off}' ;;\nkickstart) echo "$2" >'${home}/asked'; : <'${door}' ;;\nesac\n`);
    await chmod(launchctl, 0o755);
    return serviceOnMac(home, { account: 501, name, launchctl })();
  }
  assert.equal(await says(plist, 'enabled'), false, 'nobody has laid it');
  await mkdir(join(home, 'Library/LaunchAgents'), { recursive: true });
  await writeFile(plist, '');
  assert.deepEqual([await says(null, 'enabled'), await says(null, 'false'), await asked()], [true, true, ''], 'the installer lays it anew, and it comes by itself');
  assert.deepEqual([await says(null, 'disabled'), await says(null, 'true')], [false, false], 'a person has switched it off');
  assert.deepEqual([await says('/Users/bob/Library/LaunchAgents/engine-room.receiver.plist', 'enabled'), await asked()], [false, '']);
  const began = realClock.awake();
  assert.equal(await says(plist, 'enabled'), true);
  assert.ok(realClock.awake() - began < 5_000, 'launchd answers only when the service begins, and it holds one back that has just ended');
  await until(async () => await asked() === `gui/501/${name}\n`);
  await (await openFile(door, 'r+')).close();
});

const watched = async (t: TestContext) => { const folder = await mkdtemp(join(tmpdir(), 'here-')); t.after(await endsWithMe(folder)); return folder; };
const APART = fileURLToPath(new URL('../../driver/receiver-apart.ts', import.meta.url));
test('real here: a command starts a receiver, asks it, and ends that one alone', { skip: NOT_REAL }, async (t) => {
  const folder = await watched(t);
  const here = inFolder(folder, [APART, folder]);
  const command = toReceiver(here, realClock);
  const said = await command.status();
  assert.ok(typeof said === 'object' && 'form' in said);
  const holder = await here.holder();
  assert.ok(typeof holder === 'object');
  assert.equal(new TextDecoder().decode(said.form), String(holder.number));
  assert.equal(await here.end({ ...holder, began: holder.began + 1 }), 'ended');
  assert.equal(await beganHere(holder.number), holder.began);
  const near = await here.knock();
  assert.ok(typeof near === 'object');
  assert.equal(await here.end(holder), 'ended');
  assert.equal(await near.some(1), 'gone');
  // The system closes what a program held one by one, so its door can answer for a moment longer.
  await until(async () => { const end = await here.knock(); if (typeof end === 'object') end.close(); return end === 'nobody'; });
});

const ASKS = fileURLToPath(new URL('../../driver/asks-receiver.ts', import.meta.url));
/** A program in a group of its own has started a receiver, and then everything that belongs to that program is ended at once. */
async function cut(folder: string, ...how: readonly string[]) {
  const group = `engineroom-test-${process.pid}.scope`;
  const words = [process.execPath, ASKS, folder, ...how];
  const [program = '', ...args] = IS_MAC ? words : ['/usr/bin/systemd-run', '--user', '--scope', '--quiet', '--collect', `--unit=${group}`, ...words];
  const asks = spawn(program, args, { stdio: ['ignore', 'pipe', 'inherit'], detached: IS_MAC });
  const stops = () => { if (!IS_MAC) spawnSync('/usr/bin/systemctl', ['--user', 'kill', '--signal=SIGKILL', group]); else if (asks.exitCode === null && asks.signalCode === null) process.kill(-(asks.pid as number), 'SIGKILL'); };
  const gone = new Promise((resolve) => { asks.once('close', resolve); });
  const number = Number(await new Promise<Buffer>((resolve) => { asks.stdout.once('data', resolve); }));
  const holder = await inFolder(folder).holder();
  assert.ok(typeof holder === 'object' && holder.number === number, String(number));
  stops();
  await gone;
  return holder;
}
test('real here: a receiver goes on when everything that belongs to whoever started it is ended', { skip: NOT_REAL }, async (t) => {
  const folder = await watched(t);
  const here = inFolder(folder);
  const holder = await cut(folder);
  assert.equal(await beganHere(holder.number), holder.began, 'the receiver is still there');
  const near = await here.knock();
  assert.ok(typeof near === 'object');
  assert.equal(await here.end(holder), 'ended');
  assert.equal(await near.some(1), 'gone');
});
test('real tests: one that is cut leaves no receiver and no folder', { skip: NOT_REAL }, async (t) => {
  const folder = await watched(t);
  const { number, began } = await cut(folder, 'watched');
  await until(async () => !existsSync(folder));
  assert.notEqual(await beganHere(number), began);
});
