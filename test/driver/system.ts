// What the tests of the real sides need from the system on which they run. Linux and a Mac have other programs for the same thing.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, statfsSync } from 'node:fs';
import { mkdir, readdir, readFile, readlink, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPARED } from '../../src/run/domain/kin.ts';
import { beganOnLinux } from '../../src/talk/adapters/here/linux.ts';
import { beganOnMac } from '../../src/talk/adapters/here/macos.ts';

export const IS_MAC = process.platform === 'darwin';
/** When a program began, as the programs that ship ask it here. */
export const beganHere = IS_MAC ? beganOnMac : beganOnLinux;
/** A group of its own comes from the system. On Linux it gives one to whoever asks, on a Mac only to a service of launchd, and somebody may sit at that Mac. */
export const NOT_ALONE: string | false = IS_MAC && process.env.ENGINE_ROOM_SERVICES !== 'yes' && 'on a Mac it lays short services with launchd: node test/real.mjs --services';
/** What the names of such services begin with. Each takes itself away. */
export const TRIAL = 'engine-room-trial';
/** Starts the rest of its words in a session of its own. */
export const APART = IS_MAC ? "/usr/bin/perl -MPOSIX -e 'setsid; exec @ARGV'" : 'setsid';
/** A copy of the system's shell does not run on a Mac. Node does, and there a copy takes no room. */
export const HIDDEN = (stays: string) => IS_MAC
  ? { copies: `cp -c '${process.execPath}' "$TMPDIR/hides"`, words: ['-e', `require("node:child_process").spawn(${JSON.stringify(stays.split(' ')[0])},[${JSON.stringify(stays.split(' ')[1])}])`] }
  : { copies: 'cp "$(command -v sh)" "$TMPDIR/hides"', words: ['-c', `${stays} & wait`] };

/** On a Mac the usual temporary folder is so deep that no door can hang in a home there. */
export const SHORT = IS_MAC ? '/tmp' : tmpdir();

/** What a program prints, whatever its end is. */
export const printed = (program: string, ...args: readonly string[]): Promise<string> => new Promise((resolve, reject) => {
  const child = spawn(program, args, { stdio: ['ignore', 'pipe', 'ignore'] });
  let out = '';
  child.stdout.setEncoding('utf8').on('data', (part: string) => { out += part; });
  child.once('error', reject);
  child.once('close', () => resolve(out));
});

/** Every program with its number, that of its parent, and its command with the variables that the system shows. */
export async function everybody(): Promise<readonly { readonly number: number; readonly parent: number; readonly said: string; readonly command: string }[]> {
  if (IS_MAC) {
    const listed = async (...more: readonly string[]) => new Map((await printed('/bin/ps', '-A', '-ww', ...more, '-o', 'pid=,ppid=,command=')).split('\n').flatMap((line) => { const row = /^\s*(\d+)\s+(\d+)\s(.*)$/.exec(line); return row ? [[Number(row[1]), { parent: Number(row[2]), text: row[3] as string }] as const] : []; }));
    const [plain, whole] = [await listed(), await listed('-E')];
    return [...plain].map(([number, { parent, text }]) => ({ number, parent, command: text, said: whole.get(number)?.text ?? '' }));
  }
  return Promise.all((await readdir('/proc')).filter((name) => /^\d+$/.test(name)).map(async (number) => {
    const [own = '', command = '', stat = ''] = await Promise.all(['environ', 'cmdline', 'stat'].map((name) => readFile(`/proc/${number}/${name}`, 'utf8').catch(() => '')));
    return { number: Number(number), parent: Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]), said: own.replaceAll('\0', ' '), command: command.replaceAll('\0', ' ').trimEnd() };
  }));
}
/** Read at once: when a test was cut, its copy of the program can be gone before what it left. */
const LOOKS = IS_MAC ? readFileSync(new URL('../../src/run/adapters/programs/macos.py', import.meta.url), 'utf8') : '';
/** What macOS says of the programs of this account: the number of each, its coalition and the folder in which it works. */
async function lookOnMac(): Promise<readonly { readonly number: number; readonly coalition: number; readonly folder: string }[]> {
  const child = spawn('/usr/bin/python3', ['-I', '-S', '-c', LOOKS, SPARED], { stdio: ['pipe', 'pipe', 'inherit'] });
  child.stdin.end('look\n');
  let out = '';
  for await (const part of child.stdout.setEncoding('utf8')) out += part;
  return JSON.parse(out).own;
}
/** What launchd keeps for the receivers with this folder, and `more` by their names, with the group of each. */
async function servicesOnMac(folder: string, more: readonly string[] = []): Promise<{ readonly domain: string; readonly labels: readonly string[]; readonly coalitions: readonly number[] }> {
  const [domain, before] = [`gui/${process.getuid?.()}`, `${TRIAL}.${createHash('sha256').update(folder).digest('hex').slice(0, 12)}.`];
  const labels = [...new Set((await printed('/bin/launchctl', 'print', domain)).split(/\s+/).filter((word) => word.startsWith(before) || more.includes(word)))];
  const coalitions = await Promise.all(labels.map(async (label) => Number(/^\tresource coalition = \{\n\t+ID = (\d+)$/m.exec(await printed('/bin/launchctl', 'print', `${domain}/${label}`))?.[1])));
  return { domain, labels, coalitions: coalitions.filter((one) => one > 0) };
}
/** On a Mac: whether launchd keeps a service for the receivers with this folder. */
export const isKeptOnMac = async (folder: string) => (await servicesOnMac(folder)).labels.length > 0;
/** On a Mac: ends every program of the services of the receivers with this folder, by force, and leaves the services. */
export async function killsOnMac(folder: string): Promise<void> {
  const { coalitions } = await servicesOnMac(folder);
  if (!coalitions.length) throw new Error(`no service for ${folder}`);
  const left = async () => (await lookOnMac()).filter(({ coalition }) => coalitions.includes(coalition));
  for (let all = await left(); all.length; all = await left()) for (const { number } of all) try { process.kill(number, 'SIGKILL'); } catch { /* it has ended by itself */ }
}
/**
 * On a Mac: takes away what the receivers with this folder have started, and what works in it, and says which. It asks nothing of the side that is
 * tested, because that one can be broken, and it looks a few times and no more. `more` are other services of the test, and go first.
 */
export async function takesAway(folder: string, more: readonly string[] = []): Promise<void> {
  const { domain, labels, coalitions } = await servicesOnMac(folder, more);
  for (const label of more) if (labels.includes(label)) await printed('/bin/launchctl', 'bootout', `${domain}/${label}`);
  for (let round = 0; round < 5; round += 1) {
    const left = (await lookOnMac()).filter((one) => one.number !== process.pid && (coalitions.includes(one.coalition) || one.folder === folder || one.folder.startsWith(`${folder}/`)));
    if (!left.length) break;
    for (const { number } of left) { console.log(`ends what the tested side has not: ${number}`); try { process.kill(number, 'SIGKILL'); } catch { /* it has ended by itself */ } }
  }
  for (const label of labels) await printed('/bin/launchctl', 'bootout', `${domain}/${label}`);
}
/** Ends every program that has this temporary folder in its variables or was started from it, and says which. */
export async function endsAll(tmp: string): Promise<void> {
  for (const { number, said, command } of await everybody()) {
    if (number === process.pid || (!` ${said} `.includes(` TMPDIR=${tmp} `) && !command.startsWith(`${tmp}/`))) continue;
    console.log(`ends what is left: ${number} ${command}`);
    try { process.kill(number, 'SIGKILL'); } catch { /* it has ended by itself */ }
  }
}
const ENDS_REST = fileURLToPath(new URL('ends-rest.ts', import.meta.url));
/** Ends every program that has this folder in its words or its variables, whoever has started it, and says how many it found. Who watches over the folder goes by itself. */
export async function endsFor(folder: string): Promise<number> {
  const all = (await everybody()).filter(({ said, command }) => `${said} ${command}`.includes(folder) && !command.includes(ENDS_REST));
  for (const { number } of all) try { process.kill(number, 'SIGKILL'); } catch { /* it has ended by itself */ }
  return all.length;
}
/**
 * From now on whatever runs for this folder ends with this test, and the folder goes. A receiver stands in a group of its own, a fault can take
 * away what would end it, and a test that is cut ends nothing. So somebody else does it, who outlives the group of the test. Gives what ends all of it now.
 * `names` are services of a trial that systemd keeps for it, and the group in which its workers stand.
 */
export async function endsWithMe(folder: string, names: readonly string[] = []): Promise<() => Promise<void>> {
  const words = [process.execPath, ENDS_REST, folder, ...names];
  const [program = '', ...args] = IS_MAC ? words : ['/usr/bin/systemd-run', '--user', '--scope', '--quiet', '--collect', ...words];
  const { PATH, XDG_RUNTIME_DIR } = process.env;
  const child = spawn(program, args, { cwd: '/', env: { PATH, XDG_RUNTIME_DIR }, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let bad = '';
  child.stderr.setEncoding('utf8').on('data', (part: string) => { bad += part; });
  const over = new Promise<number | null>((resolve) => { child.once('close', resolve); });
  await Promise.race([once(child.stdout, 'data'), over]);
  if (child.exitCode !== null) throw new Error(`nobody watches over ${folder}: ${bad}`);
  return async () => { child.stdin.end(); if (await over !== 0) throw new Error(`what ran for ${folder} was not ended: ${bad}`); };
}
/** The program with this command: the one with this number, or what it has started. */
export const numberOf = async (from: number, command: string): Promise<number | undefined> =>
  (await everybody()).find((one) => (one.number === from || one.parent === from) && one.command.startsWith(command))?.number;

/** What a program has started, by the beginning of its command. */
export const childrenOf = async (from: number, command: RegExp): Promise<readonly number[]> =>
  (await everybody()).filter((one) => one.parent === from && command.test(one.command)).map(({ number }) => number);

/** So large is a small disk on a Mac, in kilobytes. A file takes from it what shall not be free. */
const WHOLE = 20_480;
const PIECE = 4_096;
/** Mounts a disk in memory with so many kilobytes free, and gives what takes it away again. Only for a Mac: on Linux a program mounts its own. */
export async function smallDisk(place: string, free: number): Promise<() => Promise<void>> {
  await mkdir(place, { recursive: true });
  const disk = (await printed('/usr/bin/hdiutil', 'attach', '-nomount', `ram://${WHOLE * 2}`)).trim();
  if (!/^\/dev\/disk\d+$/.test(disk)) throw new Error(`no disk in memory: ${disk}`);
  await printed('/sbin/newfs_hfs', '-v', 'jobs', disk.replace('/dev/', '/dev/r'));
  await printed('/sbin/mount', '-t', 'hfs', '-o', 'nobrowse', disk, place);
  const left = () => { const { bavail, bsize } = statfsSync(place); return bavail * bsize; };
  if (left() > WHOLE * 1_024) throw new Error('the disk in memory is not at its place');
  const more = left() - free * 1_024;
  if (more > PIECE) {
    const takes = join(place, '.takes');
    await writeFile(takes, Buffer.alloc(more, 1));
    await truncate(takes, Math.max(0, more - Math.max(0, free * 1_024 - left())));
  }
  return async () => { await printed('/sbin/umount', '-f', place); await printed('/usr/bin/hdiutil', 'detach', '-force', disk); };
}

/** Everything that a program holds open to somebody else: a socket by its path, or by what stands at its other end. */
export async function connectionsOf(number: number): Promise<readonly string[]> { return (IS_MAC ? await onMac(number) : await onLinux(number)).toSorted(); }
async function onMac(number: number): Promise<readonly string[]> {
  const [listed, known] = [await printed('/usr/sbin/lsof', '-nP', '-U', '-F', 'pcfdn'), await printed('/usr/sbin/netstat', '-f', 'unix', '-an')];
  const address = (said: string) => said.replace(/^0x0*/, '');
  /** Who has the socket at an address open. */
  const holds = new Map<string, string>();
  const mine: string[] = [];
  let [pid, name] = [0, ''];
  for (const line of listed.split('\n')) {
    const [kind, rest] = [line[0], line.slice(1)];
    if (kind === 'p') pid = Number(rest); else if (kind === 'c') name = rest;
    else if (kind === 'd') { holds.set(address(rest), `users:(("${name}",pid=${pid}))`); if (pid === number) mine.push(address(rest)); }
  }
  const rows = new Map(known.split('\n').map((line) => line.trim().split(/\s+/)).filter((row) => row[1] === 'stream').map((row) => [address(row[0] as string), { inode: row[4], to: row[5] as string, path: row[8] }]));
  const others = (await printed('/usr/sbin/lsof', '-nP', '-a', '-p', String(number), '-i', '-F', 'n')).split('\n').filter((line) => line.startsWith('n')).map((line) => `a socket that is no file of this computer: ${line.slice(1)}`);
  return [...others, ...mine.map((one) => {
    const { inode = '0', to = '0', path = '*' } = rows.get(one) ?? {};
    return to === '0' && inode !== '0' ? `listens at ${path}` : `${path} to ${holds.get(address(to)) ?? 'nobody'}`;
  })];
}
async function onLinux(number: number): Promise<readonly string[]> {
  const rows = (await printed('ss', '-apnH')).split('\n').map((line) => line.trim().split(/\s+/)).filter(({ length }) => length > 6);
  const holds = new Map<string, string>();
  for (const row of rows) if (row[0]?.startsWith('u_')) holds.set(row[5] as string, row.slice(8).join(' '));
  const inodes = new Set<string>();
  for (const fd of await readdir(`/proc/${number}/fd`)) { const to = await readlink(`/proc/${number}/fd/${fd}`).catch(() => ''); const at = /^socket:\[(\d+)\]$/.exec(to); if (at) inodes.add(at[1] as string); }
  return [...inodes].map((inode) => {
    const row = rows.find((one) => one[0]?.startsWith('u_') && one[5] === inode);
    if (!row) return `a socket that is no file of this computer: ${rows.find((one) => one.join(' ').includes(`pid=${number},`) && !one[0]?.startsWith('u_'))?.join(' ') ?? inode}`;
    if (row[1] === 'LISTEN') return `listens at ${row[4]}`;
    return `${row[4]} to ${holds.get(row[7] as string) ?? 'nobody'}`;
  });
}
