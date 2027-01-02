// Two computers for the contract of run/programs: an invented one, and this one with a worker beside the test.
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { TestContext } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { settled } from '../../sim/pace.ts';
import type { programsOf } from '../../sim/ports/run/programs.ts';
import { inventedClock } from '../../sim/things/clock.ts';
import { inventedSystem, type Does } from '../../sim/things/system.ts';
import type { programsOn } from '../../src/run/adapters/programs/linux.ts';
import type { programsOnMac } from '../../src/run/adapters/programs/macos.ts';
import type { Ends } from '../../src/run/domain/group.ts';
import type { Command, Programs } from '../../src/run/ports/programs.ts';
import { isMark, type Mark } from '../../src/shared/domain/texts.ts';
import { given } from '../../sim/worlds/one-job.ts';
import { startsOnMac } from '../../src/run/adapters/starts/macos.ts';
import { startsHere, workerOnMac } from './starts.ts';
import { APART, endsAll, HIDDEN, IS_MAC, smallDisk } from './system.ts';

/** Programs that stay until somebody ends them. When everything fails they end by themselves, a quarter of an hour later. */
export const STAYS = { plain: 'sleep 1001', deaf: 'sleep 1002', holds: 'sleep 1003', 'in a session of its own': 'sleep 1004', 'has lost its parent': 'sleep 1005', 'without variables': 'sleep 1006', parent: 'sleep 1007', 'started by one that hides itself': 'sleep 1008' } as const;
/** What a program does, as a shell reads it and as the invented system does. */
export const DOES = {
  prints: ['echo one; echo two >&2; exit 3', { steps: [{ prints: 'out', text: 'one\n' }, { prints: 'err', text: 'two\n' }], exit: 3 }],
  forced: ['kill -9 $$', { exit: 137 }],
  asked: ['kill $$', { exit: 143 }],
  stays: [`echo here; exec ${STAYS.plain}`, { steps: [{ prints: 'out', text: 'here\n' }], stays: true }],
  deaf: [`trap "" TERM; echo here; exec ${STAYS.deaf}`, { steps: [{ prints: 'out', text: 'here\n' }], stays: true, deaf: true }],
  leaves: [`${STAYS.holds} & echo left`, { steps: [{ starts: { stays: true }, called: STAYS.holds }, { prints: 'out', text: 'left\n' }] }],
  'lets go': [`(${APART} ${STAYS['in a session of its own']} >/dev/null 2>&1 &) ; (${STAYS['has lost its parent']} >/dev/null 2>&1 &) ; echo left`, { steps: [{ starts: { stays: true }, called: STAYS['in a session of its own'], letsGo: true }, { starts: { stays: true }, called: STAYS['has lost its parent'], letsGo: true }, { prints: 'out', text: 'left\n' }] }],
} satisfies Readonly<Record<string, readonly [string, Does]>>;
export type Kind = keyof typeof DOES;
/** The system lists a program by a name that can look like the end of that name and the fields behind it. */
export const ODDLY_NAMED = `ln -s "$(command -v sh)" "$TMPDIR/a) S 1 (b"; "$TMPDIR/a) S 1 (b" -c '${STAYS.plain}; true' & exec ${STAYS.parent}`;

/** The system shows nobody the variables, the folder or the owner of a program whose file nobody may read. `ssh-agent` hides itself in the same way. */
const { copies, words } = HIDDEN(STAYS['started by one that hides itself']);
export const HIDES = `${copies}; chmod 111 "$TMPDIR/hides"; (cd / && exec env -i ${APART} "$TMPDIR/hides" ${words[0]} '${words[1]}' >/dev/null 2>&1 &)`;
/** What the system lists of it then. */
export const HIDING = (tmp: string) => [`${tmp}/hides ${words.join(' ')}`, STAYS['started by one that hides itself']];
/** It throws away every sign of the job. Its parent stays for half a second, and only in that time can anybody see whose it is. */
export const SHEDS = `(cd / && exec env -i ${APART} sh -c 'ulimit -S -w unlimited 2>/dev/null || ulimit -S -x unlimited; exec ${STAYS['without variables']}' >/dev/null 2>&1) & exec sleep 0.5`;
/**
 * As a browser without a window is left behind: whoever started it has gone at once, it stands in a session of its own and in no folder of the job, and shows no
 * variables. The `:` keeps the shell of the job from being that starter itself. Only its words and the files that it has open still name the folder. `helper` is what it has started itself.
 */
export const LETS_GO = { helper: 'sleep 1010', names: '--user-data-dir=', text: `mkdir "$TMPDIR/profile"; (cd / && exec env -i ${APART} /bin/sh -c 'sleep 1010 & wait' "--user-data-dir=$TMPDIR/profile" >"$TMPDIR/profile/log" 2>&1 &); :` } as const;
/** The same in its first moment: it opens its file only when somebody has written into the pipe `go`. `kid` is in its words, and nobody else has it there. */
const KID = 'read go <"$0/go"; exec >"$0/log"; sleep 1010 & wait';
export const BEGINS_LATE = { kid: KID, text: `mkfifo "$TMPDIR/go"; (cd / && exec env -i ${APART} /bin/sh -c '${KID}' "$TMPDIR" >/dev/null 2>&1 &); :` } as const;
/** It ends at once, and its parent never asks how. */
export const UNASKED = `true & exec ${STAYS.parent}`;

export type Computer = {
  readonly programs: Programs; readonly ends: Ends; readonly tmp: string;
  /** The run of the job. On this computer nobody else has one of that name, and groups of the system are called by it. */
  readonly run: Mark;
  readonly variables: Readonly<Record<string, string>>;
  /** The program that a Mac never ends. Here it is an invented one. */
  readonly spared: string;
  /** The number of the worker, on this computer. */
  readonly worker: number;
  /** Whether the program that stood beside the worker before it goes on. */
  neighbour(): Promise<boolean>;
  /** Waits until something is so that nobody announces. */
  until(is: () => boolean | Promise<boolean>): Promise<void>;
};
export type Stands = { readonly alone: boolean; /** Its disk takes a few thousand bytes. */ readonly small?: boolean; /** The name of its run, when that matters. */ readonly run?: Mark };
const INVENTED = given(isMark, 'm4k2x8s1');

export async function invented({ alone, small = false }: Stands, sideOf: typeof programsOf): Promise<Computer> {
  const world = inventedClock();
  const system = inventedSystem(world);
  const beside = system.start('neighbour', { stays: true }, null);
  let room = small ? 2 : Infinity;
  const does = (what: Command): Does => {
    const text = 'text' in what ? what.text : what.words[2];
    return Object.values(DOES).find(([said]) => said === text)?.[1] ?? { exit: 127 };
  };
  const programs = sideOf({ system, alone, room: () => room-- > 0, does });
  return {
    programs, ends: await programs.begin(INVENTED, { copy: null, tmp: '/tmp/j-1' }), tmp: '/tmp/j-1', run: INVENTED, variables: {}, spared: '', worker: 0,
    neighbour: async () => system.programs.get(beside.number) === beside,
    async until(is) { await settled(); while (!await is()) { if (!world.next()) throw new Error('it never comes'); await settled(); } },
  };
}

/** After so many looks it does not come any more. They are counted, because a computer that holds the test still makes the time long and not the looks. */
const LOOKS = 400;
const goesOn = (child: ChildProcess) => child.exitCode === null && child.signalCode === null;
const HERE = fileURLToPath(new URL('worker-beside.ts', import.meta.url));

/** On a Mac launchd gives a group of its own, and one connection for both directions. */
async function onLaunchd(t: TestContext, run: Mark, worker: readonly string[]) {
  const starts = (await startsHere(t, startsOnMac, ['/bin/sh', '-c', 'exec "$@" >&0', 'sh', ...worker])).again();
  const end = await starts.open(run, null);
  if (end === 'could not ask') throw new Error('launchd starts no worker');
  return {
    async goes() { end.close(); await starts.end(run); },
    says: (line: string) => { void end.write(new TextEncoder().encode(line)); },
    /** Until it is gone. */
    async hears(heard: (line: string) => void) { for (;;) { const line = await end.line(1_000_000); if (typeof line === 'string') return; heard(Buffer.from(line.line, 'latin1').toString()); } },
  };
}
/** `alone` has the system give the worker a group, as its service does. Otherwise it stands in the group of this test. */
export async function onThis(t: TestContext, { alone, small = false, run = given(isMark, randomBytes(6).toString('hex')) }: Stands, side: typeof programsOn | typeof programsOnMac): Promise<Computer> {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'jobs-')));
  const tmp = await realpath(await mkdtemp('/tmp/j-'));
  await mkdir(join(home, 'runs', run), { recursive: true });
  const beside = spawn('sleep', ['1009'], { stdio: 'ignore' });
  const worker = [process.execPath, HERE, home, side.name];
  const words = alone ? ['systemd-run', '--user', '--scope', '--quiet', '--collect', ...worker]
    : small && !IS_MAC ? ['unshare', '-rm', 'sh', '-c', 'mount -t tmpfs -o size=8k none "$1" && mkdir -p "$1/runs/$2" && shift 2 && exec "$@"', 'sh', home, run, ...worker] : worker;
  const away = small && IS_MAC ? await smallDisk(home, 24) : async () => {};
  if (small) await mkdir(join(home, 'runs', run), { recursive: true });
  const child = alone && IS_MAC ? undefined : spawn(words[0] as string, words.slice(1), { stdio: ['pipe', 'pipe', 'inherit'] });
  // What launchd has started for it is ended when this one has cleared, so this comes first.
  let clears = async () => {};
  t.after(() => clears());
  const stands = child ? undefined : await onLaunchd(t, run, worker);
  const answers = new Map<number, (what: never) => void>();
  const hears = new Map<number, (said: { readonly prints?: 'out' | 'err'; readonly bytes: string; readonly exit?: number; readonly silent?: true }) => void>();
  const heard = (line: string) => {
    const said = JSON.parse(line);
    if ('answers' in said) answers.get(said.answers)?.(said.what as never); else hears.get(said.of)?.(said);
  };
  if (child) createInterface({ input: child.stdout }).on('line', heard);
  const gone = child ? new Promise((resolve) => { child.once('close', resolve); }) : stands?.hears(heard);
  const says = (line: string) => { if (child) child.stdin.write(line); else stands?.says(line); };
  let calls = 0;
  const call = <T>(name: string, ...all: readonly unknown[]): Promise<T> => new Promise((resolve) => { calls += 1; answers.set(calls, resolve as (what: never) => void); says(`${JSON.stringify({ call: calls, name, given: all })}\n`); });
  const programs: Programs = {
    begin: (...all) => call('begin', ...all),
    async start(what, folder, variables, prints, measures = false) {
      const [exit, silent] = [Promise.withResolvers<number>(), Promise.withResolvers<void>()];
      const number = calls + 1;
      hears.set(number, (said) => { if (said.prints) prints(said.prints, Buffer.from(said.bytes, 'base64')); else if (said.silent) silent.resolve(); else exit.resolve(said.exit as number); });
      await call('start', what, folder, variables, measures);
      return { exit: exit.promise, silent: silent.promise, reads(goes) { void call('reads', number, goes); } };
    },
    running: () => call('running'),
    shows: (...all) => call('shows', ...all),
    end: (...all) => call('end', ...all),
    release: () => call('release'),
    write: (bytes) => call('write', Buffer.from(bytes).toString('base64')),
    read: async (at, size) => Uint8Array.from(Buffer.from(await call<string>('read', at, size), 'base64')),
  };
  clears = async () => {
    const left = await Promise.race([programs.running(), gone?.then(() => 'could not ask' as const) ?? 'could not ask' as const]);
    if (left !== 'could not ask') for (const one of left) { console.log(`ends what is left: ${one.number} ${one.command}`); await programs.end(one, 'force'); }
    for (const one of child ? [child, beside] : [beside]) if (goesOn(one)) { one.kill('SIGKILL'); await new Promise((resolve) => { one.once('close', resolve); }); }
    await stands?.goes();
    // What a broken side does not find carries the folder of the run.
    await endsAll(tmp);
    await away();
    for (const path of [home, tmp]) await rm(path, { recursive: true, force: true });
  };
  const ends = await programs.begin(run, { copy: null, tmp });
  return {
    programs, ends, tmp, run, worker: child?.pid ?? await workerOnMac(run), variables: { PATH: '/usr/bin:/bin', TMPDIR: tmp }, spared: `${home}/security`,
    neighbour: async () => goesOn(beside),
    async until(is) { for (let looks = 0; !await is(); looks += 1) { if (looks === LOOKS) throw new Error('it never comes'); await pause(20); } },
  };
}
