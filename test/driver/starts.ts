// The groups of this computer for the contract of `run/starts`: workers that say little, in the account of whoever types it.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import type { TestContext } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { endOf } from '../../src/passage/adapters/end/wire.ts';
import { waitingOn, type startsOn } from '../../src/run/adapters/starts/linux.ts';
import type { startsOnMac } from '../../src/run/adapters/starts/macos.ts';
import { waitingOnMac } from '../../src/run/adapters/starts/macos-own.ts';
import { doorOf } from '../../src/run/domain/waits.ts';
import type { Starts } from '../../src/run/ports/starts.ts';
import { realClock } from '../../src/shared/adapters/clock/node.ts';
import type { Mark } from '../../src/shared/domain/texts.ts';
import { endsWithMe, IS_MAC, killsOnMac, printed, takesAway, TRIAL } from './system.ts';

export async function until(is: () => Promise<boolean>) { while (!await is()) await pause(20); }

const systemctl = async (...words: readonly string[]) => (await promisify(execFile)('systemctl', ['--user', ...words])).stdout;

/** Where the kernel shows the group of a run that this test has started. */
async function groupOf(run: Mark): Promise<string> {
  const stdout = await systemctl('show', '--property=ControlGroup', '--value', `engineroom-${run}-${process.pid.toString(36)}*.scope`);
  assert.match(stdout, /^\/.*\/engineroom-[^\n]*\n$/);
  return `/sys/fs/cgroup${stdout.trim()}`;
}
/** Puts a program of that run into a group of its own within it, as a job can do, and has the kernel hold that one still or go on. */
export async function freezesWithin(run: Mark, program: string, is: boolean): Promise<void> {
  const group = await groupOf(run);
  await mkdir(`${group}/within`, { recursive: true });
  const all = (await readFile(`${group}/cgroup.procs`, 'utf8')).split('\n').filter(Boolean);
  for (const number of all) if ((await readFile(`/proc/${number}/cmdline`, 'utf8')).startsWith(program)) await writeFile(`${group}/within/cgroup.procs`, number);
  await writeFile(`${group}/within/cgroup.freeze`, is ? '1' : '0');
}
/** Has the kernel hold that group still, or go on, and waits until it does. */
export async function freezes(run: Mark, is: boolean): Promise<void> {
  const group = await groupOf(run);
  await writeFile(`${group}/cgroup.freeze`, is ? '1' : '0');
  await until(async () => (await readFile(`${group}/cgroup.events`, 'utf8')).includes(`frozen ${is ? 1 : 0}`));
}

/** The processor time that the kernel gives the group of a run that this test has started, and in how much time, in microseconds. Without the file, or with `max`, it holds nobody. */
export async function limitOf(run: Mark): Promise<string> {
  const group = await groupOf(run);
  assert.match(await readFile(`${group}/cgroup.events`, 'utf8'), /^populated 1$/m);
  const said = await readFile(`${group}/cpu.max`, 'utf8').catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error; return 'max'; });
  return said.startsWith('max') ? 'none' : said.trim();
}

/** What systemd does with a run that this test has started when the memory for one of its programs is not there. */
export const whenFull = async (run: Mark) => (await systemctl('show', '--property=OOMPolicy', '--value', `engineroom-${run}-${process.pid.toString(36)}*.scope`)).trim();
/** What launchd says of the worker that it has started for a run. */
async function saidOnMac(run: Mark): Promise<string> {
  const domain = `gui/${process.getuid?.()}`;
  const label = (await printed('/bin/launchctl', 'print', domain)).split(/\s+/).find((word) => word.startsWith(`${TRIAL}.`) && word.split('.')[2] === run);
  return label ? printed('/bin/launchctl', 'print', `${domain}/${label}`) : '';
}
/** The group that launchd has given it. Nobody else has that number. */
export async function coalitionOnMac(run: Mark): Promise<number> {
  const number = Number(/^\tresource coalition = \{\n\t+ID = (\d+)$/m.exec(await saidOnMac(run))?.[1]);
  assert.ok(number > 1, `no service of ${run}`);
  return number;
}
export async function workerOnMac(run: Mark): Promise<number> {
  const number = Number(/^\tpid = (\d+)$/m.exec(await saidOnMac(run))?.[1]);
  assert.ok(number > 1, `no worker of ${run}`);
  return number;
}
/** What it said to the system as it ended. */
export async function exitOnMac(run: Mark): Promise<number> {
  for (;;) { const code = /^\tlast exit code = (\d+)/m.exec(await saidOnMac(run))?.[1]; if (code !== undefined) return Number(code); await pause(20); }
}

export const partOf = (folder: string) => `engineroom-${createHash('sha256').update(folder).digest('hex').slice(0, 12)}.slice`;
/** Lays the programs in that folder, as the installer does, with a script of the test that says how a receiver begins. `more`: words that Node gets first. */
function laidIn(root: string, more: readonly string[] = []): string {
  mkdirSync(join(root, 'one'), { recursive: true });
  for (const one of ['src', 'package.json']) cpSync(resolve(one), join(root, 'one', one), { recursive: true });
  symlinkSync('one', join(root, 'current'));
  writeFileSync(join(root, 'start'), `#!/bin/sh\nname=$1; shift\nexec '${process.execPath}' ${more.map((word) => `'${word}' `).join('')}"${root}/one/src/programs/$name.ts" "$@" ${TRIAL}\n`, { mode: 0o755 });
  return join(root, 'one/src/programs/command.ts');
}
/**
 * The command that ships, for a home of a test. On a Mac it lies there as the installer lays it, because then a script of the test says how a receiver
 * begins that a command starts: its services would have the name that those of the owner of this Mac have, and here they get that of a trial.
 */
export const commandIn = (home: string, more: readonly string[] = []): string => IS_MAC ? laidIn(join(home, 'installed'), more) : resolve('src/programs/command.ts');
const rootIn = (home: string) => join(home, '.oma/engine-room/program');
/** The same where the installer lays it, and it asks for a service of that name: the one of the owner of this computer has the name that ships. */
export function installedIn(home: string, name: string, more: readonly string[] = []): string {
  const command = laidIn(rootIn(home), more);
  for (const one of ['linux', 'macos']) {
    const file = join(rootIn(home), 'one/src/talk/adapters/here', `${one}.ts`);
    const [before, ...after] = readFileSync(file, 'utf8').split("name = 'engine-room.receiver'");
    assert.equal(after.length, 1, file);
    writeFileSync(file, `${before}name = '${name}'${after[0]}`);
  }
  return command;
}

/** On a Mac: has everything of this home cleared when the test says so, and also when somebody has cut it. `labels` are its services beside those of the workers. */
export function clearsOnMac(home: string, labels: readonly string[] = []): () => Promise<void> {
  const child = spawn(process.execPath, [fileURLToPath(new URL('clears.ts', import.meta.url)), home, ...labels], { stdio: ['pipe', 'ignore', 'inherit'], detached: true });
  return () => new Promise((done) => { child.once('close', () => done()); child.stdin.end(); });
}
export type Service = {
  /** The number of its program, while one runs. */
  number(): Promise<number | undefined>;
  /** How often the system has started it since it was laid. */
  begun(): Promise<number>;
};
/** The units of a person that are gone when the computer starts again. */
const unitAt = (name: string) => `${process.env.XDG_RUNTIME_DIR}/systemd/user/${name}.service`;
const plistAt = (home: string, name: string) => join(home, 'Library/LaunchAgents', `${name}.plist`);
/**
 * Has systemd or launchd keep the receiver of this home, as the installer does. Nothing of it is there when the person signs in again. Without
 * `on` a person has switched it off, and on a Mac nobody can do that without leaving something behind. Whoever clears the home takes it away.
 */
export async function keptBySystem(home: string, name: string, on = true): Promise<Service> {
  const root = rootIn(home);
  if (!IS_MAC) {
    await mkdir(dirname(unitAt(name)), { recursive: true });
    await writeFile(unitAt(name), `[Unit]
Description=A trial of Engine Room
StartLimitIntervalSec=0
[Service]
ExecStart="/bin/sh" -c "exec '${root}/start' receiver"
Environment="HOME=${home}" "PATH=${process.env.PATH}"
Restart=always
RestartSec=2
[Install]
WantedBy=default.target
`);
    await systemctl('daemon-reload');
    if (on) { await systemctl('enable', '--quiet', '--runtime', `${name}.service`); await systemctl('start', '--no-block', `${name}.service`); }
    const of = async (what: string) => Number((await systemctl('show', `--property=${what}`, '--value', `${name}.service`)).trim());
    return { number: async () => await of('MainPID') || undefined, begun: async () => 1 + await of('NRestarts') };
  }
  const [domain, file, text] = [`gui/${process.getuid?.()}`, plistAt(home, name), (some: string) => `<string>${some}</string>`];
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key>${text(name)}
<key>ProgramArguments</key><array>${[join(root, 'start'), 'receiver'].map(text).join('')}</array>
<key>EnvironmentVariables</key><dict><key>HOME</key>${text(home)}<key>PATH</key>${text(process.env.PATH ?? '')}</dict>
${['RunAtLoad', 'KeepAlive', 'SessionCreate', 'AbandonProcessGroup'].map((one) => `<key>${one}</key><true/>`).join('')}
<key>ProcessType</key><string>Interactive</string><key>StandardOutPath</key>${text(join(home, 'receiver.log'))}<key>StandardErrorPath</key>${text(join(home, 'receiver.log'))}
</dict></plist>
`);
  await printed('/bin/launchctl', 'bootstrap', domain, file);
  const of = async (what: string) => Number(new RegExp(`^\\t${what} = (\\d+)$`, 'm').exec(await printed('/bin/launchctl', 'print', `${domain}/${name}`))?.[1]);
  return { number: async () => { const number = await of('pid'); return number > 1 ? number : undefined; }, begun: () => of('runs') };
}
/** On Linux: takes the services of a trial with these names away. */
export async function unitsGo(names: readonly string[]): Promise<void> {
  if (!names.length) return;
  const units = names.map((name) => { assert.ok(name.startsWith(`${TRIAL}.`), name); return `${name}.service`; });
  await systemctl('disable', '--quiet', '--runtime', ...units).catch(() => {});
  await systemctl('stop', ...units).catch(() => {});
  for (const name of names) await rm(unitAt(name), { force: true });
  await systemctl('daemon-reload');
}

/** On Linux: ends all that stands in this group of a test, by force, and takes the group away. */
export async function groupGoes(name: string): Promise<void> {
  assert.match(name, /^ertest[0-9a-f]{8}\.slice$/);
  // Nothing may have begun there yet.
  await systemctl('kill', '--signal=SIGKILL', name).catch(() => {});
  for (const what of ['stop', 'revert']) await systemctl(what, name);
}

/** Lets the part of a receiver go that has this folder. Nothing may run in it any more. */
export const partGoes = (folder: string) => systemctl('stop', partOf(folder));
const GROUPS = '/sys/fs/cgroup';
const stillAt = (group: string) => `${group}/${'cgroup.stat'}.local`;
/** Why this computer cannot say for how long a group was held still. */
export const NOT_COUNTED: string | false = existsSync(stillAt(`${GROUPS}/user.slice`)) ? false : 'this kernel does not count it';
const groupOfPart = async (folder: string) => `${GROUPS}${(await systemctl('show', '--property=ControlGroup', '--value', partOf(folder))).trim()}`;
/** For so many milliseconds the kernel has held the workers of that receiver still. */
export const partStill = async (folder: string) => Number(/^frozen_usec (\d+)$/m.exec(await readFile(stillAt(await groupOfPart(folder)), 'utf8'))?.[1]) / 1_000;
/** Has the kernel hold every worker of the receiver still that has this folder, or go on. */
export const partHeld = async (folder: string, is = true) => writeFile(`${await groupOfPart(folder)}/cgroup.freeze`, is ? '1' : '0');
/** Ends every worker of the receiver that has this folder, by force. */
export const partKilled = async (folder: string): Promise<void> => { if (IS_MAC) await killsOnMac(folder); else await systemctl('kill', '--signal=SIGKILL', partOf(folder)); };

export const LEAVES = [process.execPath, fileURLToPath(new URL('leaves-one.ts', import.meta.url))];
export async function startsHere(t: TestContext, side: typeof startsOn | typeof startsOnMac, worker: readonly string[] = LEAVES, spared?: string) {
  const folder = await realpath(await mkdtemp(join(tmpdir(), 'person-')));
  const own = Object.fromEntries(Object.entries({ ...process.env, SECRET_OF_THE_PERSON: 'never seen' }).flatMap(([name, value]) => value === undefined ? [] : [[name, value]]));
  const mine = new Set<Mark>();
  let count = 0;
  /** No name of a group comes twice, also not from a test beside this one. */
  const fresh = () => { count += 1; return `${process.pid.toString(36)}${Date.now().toString(36)}${count}`; };
  const above = `ertest${randomBytes(4).toString('hex')}`;
  const ends = await endsWithMe(folder, [`${above}.slice`]);
  const log = `${folder}/workers.log`;
  const person = { above, number: process.getuid?.() ?? 0, own, folder, fresh, endOf, worker, clock: realClock, kind: TRIAL, log, ...spared !== undefined && { spared } };
  const again = (): Starts => { const starts = side(person); return { ...starts, open: (run, cores) => { mine.add(run); return starts.open(run, cores); } }; };
  /** What a command does for a job in the folder of this test. */
  const works = async (job: Mark, its = worker) => {
    mine.add(job);
    const { program, args, variables } = (IS_MAC ? waitingOnMac : waitingOn)({ ...person, worker: its })(job);
    await new Promise((resolve) => { spawn(program, args, { cwd: folder, env: variables, stdio: 'ignore', detached: true }).once('spawn', resolve); });
  };
  t.after(async () => {
    const starts = again();
    for (const run of mine) if (await starts.runs(run) !== 'no') {
      console.log(`ends what is left: ${run}`);
      await starts.end(run);
      if (!IS_MAC) await until(async () => await starts.runs(run) === 'no');
    }
    if (IS_MAC) await takesAway(folder);
    await ends();
  });
  return {
    again, works, log, folder,
    /** The same with one that never hangs its door. */
    late: (job: Mark) => works(job, ['/bin/sh', '-c', 'sleep 1015; :', 'sh']),
    /** On a Mac two programs answer: launchd for its services, and the helper for a job in the person's folder that has hung its door. */
    deaf(job: Mark): Starts {
      if (IS_MAC) writeFileSync(doorOf(folder, job), '');
      return side({ ...person, groups: folder, launchctl: '/usr/bin/false', clock: { ring: (_, what) => { what(); return () => {}; } } });
    },
    freezes: IS_MAC ? async (run: Mark, is: boolean) => { process.kill(await workerOnMac(run), is ? 'SIGSTOP' : 'SIGCONT'); } : freezes,
    weight: async () => (await readFile(`${dirname(dirname(await groupOf([...mine][0] as Mark)))}/cpu.weight`, 'utf8')).trim(),
  };
}
