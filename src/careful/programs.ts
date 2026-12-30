import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, lstatSync, statSync } from 'node:fs';
import { constants } from 'node:os';
import { basename, dirname } from 'node:path';
import type { Wire } from './wires.ts';

export type Ended = { readonly code: number | null; readonly out: string; readonly bad: string };
/** Only what every program needs. Whatever else stands in the variables of this one may be a key. */
const VARIABLES = { PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', LANG: 'C.UTF-8' };

/** Where a Mac looks for Apple's command line tools: at a link when there is one, and else in these folders. */
const [STANDS_IN, LINK, FOLDERS] = ['/usr/bin', '/var/db/xcode_select_link', ['/Applications/Xcode.app/Contents/Developer', '/Library/Developer/CommandLineTools']];
const isLink = (path: string) => lstatSync(path, { throwIfNoEntry: false }) !== undefined;
const fileOf = (path: string) => statSync(path, { throwIfNoEntry: false })?.ino;
/**
 * For each of these tools a Mac has a program in `/usr/bin` that only passes its words on. Without the tools it opens a window that offers
 * them, each time that somebody starts it. So nothing here does, and to whoever asks it is not there.
 */
export function isEmpty(program: string, path = VARIABLES.PATH): boolean {
  const whole = program.includes('/') ? program : path.split(':').map((folder) => `${folder}/${program}`).find((one) => existsSync(one)) ?? '';
  const name = basename(whole);
  if (dirname(whole) !== STANDS_IN || !existsSync(`${STANDS_IN}/xcode-select`)) return false;
  // They are one file with many names.
  if (!['git', 'python3'].includes(name) && fileOf(whole) !== fileOf(`${STANDS_IN}/git`)) return false;
  return !(isLink(LINK) ? [LINK] : FOLDERS).some((folder) => existsSync(`${folder}/usr/bin/${name === 'python3' ? name : 'git'}`));
}
const BEHIND = ['nice', '-n', '19'] as const;

/** Nothing when the system refuses it at once, as it does with words that are too long. A mistake in how it is called stays an error. */
function born<T>(starts: () => T): T | { readonly refused: string } {
  try { return starts(); } catch (error) { if ((error as NodeJS.ErrnoException).syscall !== undefined) return { refused: (error as Error).message }; throw error; }
}

/** Programs that end together. Once they were ended, none is started among them any more. */
export type Together = { isOver: boolean; readonly all: Set<ChildProcess> };
export const together = (): Together => ({ isOver: false, all: new Set() });
/** Ends them with all that they have started, as far as the system still shows who has started whom. Without `ps` only they themselves end. */
export async function endsTogether(those: Together): Promise<void> {
  those.isOver = true;
  if (!those.all.size) return;
  const { out } = await start('ps', ['-A', '-o', 'pid=', '-o', 'ppid='], 2_000);
  const below = Map.groupBy(out.split('\n').map((line) => line.trim().split(/\s+/).map(Number)), ([, parent]) => parent);
  const goes = (number: number | undefined): readonly number[] => number === undefined ? [] : (below.get(number) ?? []).flatMap(([one]) => one === undefined ? [] : [one, ...goes(one)]);
  for (const one of [...those.all]) {
    const its = goes(one.pid);
    one.kill('SIGKILL');
    for (const number of its) try { process.kill(number, 'SIGKILL'); } catch { /* It has ended by itself. */ }
  }
}
function joins<T extends ChildProcess>(child: T, those: Together | undefined): T {
  those?.all.add(child);
  for (const end of ['error', 'exit']) child.once(end, () => those?.all.delete(child));
  return child;
}

/** For what this program asks by itself. What a person typed is theirs, and so is the window. */
const asks = <T extends ChildProcess>(program: string, args: readonly string[], { PATH }: Readonly<Record<string, string>>, starts: () => T, those?: Together) => those?.isOver ? { refused: 'over' } : isEmpty(program === BEHIND[0] ? args[BEHIND.length - 1] ?? '' : program, PATH) ? { refused: 'no-tools' } : born(() => joins(starts(), those));

/** What a program has written lies in its pipes when it ends, and is read at once. So these two seconds are only for last words of those that it has started. */
const [LOOKS_EACH, QUIET_LOOKS] = [250, 8];
/**
 * What a program has started can live on and hold its pipes open. After the end of the program those are read on only while something comes: when they were
 * empty and brought nothing at so many looks one after the other, they end here as if everybody had let go. It takes several looks, because one that comes
 * late, after this program or the whole computer stood still, comes before what has arrived meanwhile.
 */
function endsWhenQuiet(pipes: readonly Wire[], before = -1, quiet = 0): void {
  const open = pipes.filter((pipe) => !pipe.readableEnded && !pipe.destroyed);
  if (!open.length) return;
  const come = pipes.reduce((sum, pipe) => sum + pipe.bytesRead, 0);
  // While its reader has not taken everything, a pipe may not be read any further, and its silence says nothing.
  const now = come === before && open.every((pipe) => pipe.readableLength === 0) ? quiet + 1 : 0;
  if (now < QUIET_LOOKS) { AbortSignal.timeout(LOOKS_EACH).addEventListener('abort', () => endsWhenQuiet(pipes, come, now), { once: true }); return; }
  for (const pipe of open) { pipe.push(null); pipe.read(0); }
}
/** At its limit nobody waits for what the program has left behind, whatever still comes. */
const letsGoAtEnd = (child: ChildProcess) => {
  child.once('exit', () => {
    const pipes = [child.stdout, child.stderr].filter((pipe) => pipe !== null) as Wire[];
    if (child.killed) for (const pipe of pipes) pipe.destroy(); else endsWhenQuiet(pipes);
  });
};

/** Starts a program with a list of arguments, an empty input and a limit in milliseconds, and waits for its end. `stops` ends it before, and so does the end of `those`. */
export const start = (program: string, args: readonly string[], limit: number, variables: Readonly<Record<string, string>> = {}, stops?: AbortSignal, those?: Together): Promise<Ended> => new Promise((resolve) => {
  const child = asks(program, args, variables, () => spawn(program, args, { env: { ...VARIABLES, ...variables }, stdio: ['ignore', 'pipe', 'pipe'], timeout: limit, killSignal: 'SIGKILL', ...stops && { signal: stops } }), those);
  if ('refused' in child) return resolve({ code: null, out: '', bad: child.refused });
  letsGoAtEnd(child);
  let [out, bad] = ['', ''];
  child.stdout.setEncoding('utf8').on('data', (part: string) => { out += part; });
  child.stderr.setEncoding('utf8').on('data', (part: string) => { bad += part; });
  child.once('error', (error) => resolve({ code: null, out, bad: error.message }));
  child.once('close', (code) => resolve({ code, out, bad }));
});

/**
 * Starts a program with a wire as its input, and lets go of both: the program goes on when this one ends. What it says to its
 * error output goes where this one's goes. `false` when it could not start.
 */
export const startOn = (wire: Wire, program: string, args: readonly string[], variables: Readonly<Record<string, string>>): Promise<boolean> => new Promise((resolve) => {
  const child = spawn(program, args, { cwd: '/', env: variables, stdio: [wire, 'ignore', 'inherit'], detached: true });
  // While this program held the other end too, it would never hear that the started one is gone.
  const lets = (how: boolean) => { wire.destroy(); resolve(how); };
  child.once('error', () => lets(false));
  child.once('spawn', () => lets(true));
  child.unref();
});
/** Starts a program that goes on when this one ends, in a group of its own. Says whether it has started. */
export const startApart = (program: string, args: readonly string[], variables: Readonly<Record<string, string>>, folder = '/'): Promise<boolean> => new Promise((resolve) => {
  const child = spawn(program, args, { cwd: folder, env: variables, stdio: 'ignore', detached: true });
  child.once('error', () => resolve(false));
  child.once('spawn', () => { child.unref(); resolve(true); });
});

const beginsJob = (program: string, args: readonly string[], variables: Readonly<Record<string, string>>) => spawn(program, args, { cwd: '/', env: variables, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
/** A program that prints, and goes on until it ends by itself or somebody ends it by its number. */
export type Prints = { readonly number: number | undefined; readonly exit: Promise<{ readonly code: number | null; readonly signal: NodeJS.Signals | null }>; readonly silent: Promise<void>; reads(goes: boolean): void };
/**
 * Starts the program of a job with these variables and no others, an empty input, and a group of processes of its own. It has no
 * limit here: the receiver has a clock of its own, and says `end`.
 */
export function startJob(program: string, args: readonly string[], variables: Readonly<Record<string, string>>, prints: (from: 'out' | 'err', bytes: Uint8Array) => void): Prints {
  let child: ReturnType<typeof beginsJob>;
  try { child = beginsJob(program, args, variables); } catch (error) {
    // Words that are too long for the system. The job has not begun, and nothing else is hurt.
    if ((error as NodeJS.ErrnoException).code !== 'E2BIG') throw error;
    prints('err', new TextEncoder().encode(`${(error as Error).message}\n`));
    return { number: undefined, exit: Promise.resolve({ code: null, signal: null }), silent: Promise.resolve(), reads() {} };
  }
  child.stdout.on('data', (bytes: Uint8Array) => prints('out', bytes));
  child.stderr.on('data', (bytes: Uint8Array) => prints('err', bytes));
  const [exit, silent] = [Promise.withResolvers<{ code: number | null; signal: NodeJS.Signals | null }>(), Promise.withResolvers<void>()];
  child.once('error', () => exit.resolve({ code: null, signal: null }));
  child.once('exit', (code, signal) => exit.resolve({ code, signal }));
  child.once('close', () => silent.resolve());
  return {
    number: child.pid, exit: exit.promise, silent: silent.promise,
    reads(goes) { for (const pipe of [child.stdout, child.stderr]) if (goes) pipe.resume(); else pipe.pause(); },
  };
}

/** What comes out of a program until its end. `false` when its pipe broke before. */
async function* outOf(pipe: AsyncIterable<unknown>): AsyncGenerator<Uint8Array, boolean> {
  const come = pipe[Symbol.asyncIterator]();
  let isAll = true;
  const next = () => come.next().catch(() => { /* However a pipe breaks, nothing more comes out of it, and that is said. */ isAll = false; return { done: true, value: undefined } as const; });
  try { for (let one = await next(); !one.done; one = await next()) yield one.value as Uint8Array; } finally { await come.return?.(); }
  return isAll;
}
/** Starts a program whose output is too large to hold, and gives it piece by piece. How it ended comes last, and only 0 says that this was all. Whoever stops reading ends it. */
export async function* prints(program: string, args: readonly string[], limit: number, variables: Readonly<Record<string, string>> = {}, those?: Together): AsyncGenerator<Uint8Array | { readonly code: number | null }> {
  const child = asks(program, args, variables, () => spawn(program, args, { env: { ...VARIABLES, ...variables }, stdio: ['ignore', 'pipe', 'ignore'], timeout: limit, killSignal: 'SIGKILL' }), those);
  if ('refused' in child) { yield { code: null }; return; }
  letsGoAtEnd(child);
  const ended = new Promise<number | null>((resolve) => { child.on('error', () => resolve(null)); child.once('close', resolve); });
  try {
    const isAll = yield* outOf(child.stdout);
    const code = await ended;
    yield { code: isAll ? code : null };
  } finally { child.kill('SIGKILL'); }
}

/** The words that start a program behind all others that want the processor, with all that it starts itself. What it does holds nobody up. */
export const behind = (program: string, args: readonly string[]): readonly [string, readonly string[]] => [BEHIND[0], [...BEHIND.slice(1), program, ...args]];
/**
 * Starts a program behind all others, with only the variables that every program needs, and gives it this input piece by piece as it reads. Each line that it
 * prints comes back. Last comes whether it was given all of the input: what it says of the whole counts only then. It hears the end of its input only when
 * that was all, or when this program is gone. Whoever stops reading ends it.
 */
export async function* tells(program: string, args: readonly string[], limit: number, input: AsyncIterable<Uint8Array>, those?: Together): AsyncGenerator<string | { readonly whole: boolean }> {
  const child = asks(program, args, {}, () => spawn(...behind(program, args) as [string, string[]], { cwd: '/', env: VARIABLES, stdio: ['pipe', 'pipe', 'ignore'], timeout: limit, killSignal: 'SIGKILL' }), those);
  if ('refused' in child) { yield { whole: false }; return; }
  letsGoAtEnd(child);
  const { stdin } = child;
  // Each piece says by itself whether it arrived. When the program knows enough before it has read all, the rest does not.
  for (const one of [child, stdin]) one.on('error', () => {});
  const arrives = (does: (done: (error?: Error | null) => void) => void) => new Promise<boolean>((resolve) => { does((error) => resolve(!error)); });
  let [isWhole, fault]: [boolean, { readonly error: unknown } | null] = [false, null];
  async function gives(): Promise<void> {
    for await (const piece of input) if (!await arrives((done) => stdin.write(piece, done))) return;
    isWhole = await arrives((done) => stdin.end(done));
  }
  gives().catch((error: unknown) => { /* Thrown below, when the program is gone. It would wait for the rest for ever. */ fault = { error }; child.kill('SIGKILL'); });
  try {
    let held = '';
    const text = new TextDecoder();
    for await (const part of outOf(child.stdout)) {
      const lines = (held + text.decode(part, { stream: true })).split('\n');
      held = lines.pop() ?? '';
      yield* lines;
    }
    if (fault) throw (fault as { readonly error: unknown }).error;
    yield { whole: isWhole };
  } finally { child.kill('SIGKILL'); stdin.destroy(); }
}

const [NOT_THERE, SIGNALLED] = [['ENOENT', 'ENOTDIR'], 128];
/**
 * Starts a program where this one was started, with its variables and those of `beside`, its input and its group of processes. The next piece of the
 * output comes when the last one was dealt with. What it leaves behind belongs to what somebody typed, so that is waited for too. `code` is what a shell would say, and nothing when the program could not start.
 */
export function startInPlace(program: string, args: readonly string[], folder: string, beside: Readonly<Record<string, string>>, prints: (from: 'out' | 'err', bytes: Uint8Array) => Promise<void>): { readonly ended: Promise<{ readonly code: number } | { readonly missing: boolean }>; signal(by: NodeJS.Signals): void } {
  const child = born(() => spawn(program, args, { cwd: folder, env: { ...process.env, ...beside }, stdio: ['inherit', 'pipe', 'pipe'] }));
  if ('refused' in child) return { ended: Promise.resolve({ missing: false }), signal() {} };
  const reads = async (from: 'out' | 'err', pipe: AsyncIterable<unknown>) => { for await (const piece of pipe) await prints(from, piece as Uint8Array); };
  const all = Promise.all([reads('out', child.stdout), reads('err', child.stderr)]);
  const ended = new Promise<{ readonly code: number } | { readonly missing: boolean }>((resolve, reject) => {
    child.once('error', (error) => resolve({ missing: NOT_THERE.includes((error as NodeJS.ErrnoException).code ?? '') }));
    child.once('close', (code, signal) => { all.then(() => resolve({ code: code ?? SIGNALLED + (signal === null ? 0 : constants.signals[signal]) }), reject); });
  });
  return { ended, signal(by) { child.kill(by); } };
}

/** More than anybody says who is asked for a line. */
const SAYS_MOST = 64_000;
/**
 * Asks a program of the person: with the variables of this one and in this folder, but with an empty input, without its errors, and in a group of
 * its own, which goes when it ends or when `end` is called. `out` is what it printed, and nothing when it ended with another code than 0.
 */
export function startAsked(program: string, args: readonly string[], folder: string): { readonly out: Promise<string | null>; end(): void } {
  const child = asks(program, args, {}, () => spawn(program, args, { cwd: folder, env: process.env, stdio: ['ignore', 'pipe', 'ignore'], detached: true }));
  if ('refused' in child) return { out: Promise.resolve(null), end() {} };
  letsGoAtEnd(child);
  const { promise, resolve } = Promise.withResolvers<string | null>();
  const number = child.pid;
  let [out, isGone] = ['', false];
  function endsAll() {
    if (isGone || number === undefined) return;
    isGone = true;
    try { process.kill(-number, 'SIGKILL'); } catch { /* Nobody is left in its group. */ }
  }
  const end = () => { endsAll(); child.stdout.destroy(); resolve(null); };
  child.stdout.setEncoding('utf8').on('data', (part: string) => { out += part; if (out.length > SAYS_MOST) end(); });
  child.once('error', end);
  // What it has left behind would hold its output open.
  child.once('exit', endsAll);
  child.once('close', (code) => resolve(code === 0 ? out : null));
  return { out: promise, end };
}

/** A program that stays, and answers each line with one line. Nothing comes when it has gone before it answered. */
export type Answers = { ask(line: string): Promise<string | undefined>; end(): void };
/** It ends by itself when whoever has started it is gone, because its input ends then. It has no limit here: whoever asks has a clock, and calls `end`. */
export function startAnswering(program: string, args: readonly string[]): Answers {
  if (isEmpty(program)) return { ask: () => Promise.resolve(undefined), end() {} };
  const child = spawn(program, args, { cwd: '/', env: VARIABLES, stdio: ['pipe', 'pipe', 'ignore'] });
  letsGoAtEnd(child);
  const waiting: ((line?: string) => void)[] = [];
  let [held, isGone] = ['', false];
  const gone = () => { isGone = true; for (const one of waiting.splice(0)) one(); };
  child.once('error', gone);
  child.once('close', gone);
  child.stdin.on('error', gone);
  child.stdout.setEncoding('utf8').on('data', (part: string) => {
    const lines = (held + part).split('\n');
    held = lines.pop() ?? '';
    for (const line of lines) waiting.shift()?.(line);
  });
  return {
    ask: (line) => new Promise((resolve) => { if (isGone) return resolve(undefined); waiting.push(resolve); child.stdin.write(`${line}\n`); }),
    end() { child.kill('SIGKILL'); gone(); },
  };
}
/**
 * The same for as long as anybody asks: it starts with the first question, and anew after it has gone. One that does not answer within so
 * many milliseconds is ended. `ring` does something later, and gives what calls it off.
 */
export function startAsking(program: string, args: readonly string[], within: number, ring: (after: number, what: () => void) => () => void): Answers['ask'] {
  let helper: Answers | undefined;
  return async (line) => {
    const mine = helper ??= startAnswering(program, args);
    const calm = ring(within, () => mine.end());
    const said = await mine.ask(line);
    calm();
    if (said === undefined && helper === mine) helper = undefined;
    return said;
  };
}
