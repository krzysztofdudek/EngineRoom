// A queue and two computers on this one: each has a home, a key and a receiver of its own, and they meet at an address that only
// this computer has. Every program is the one that ships.
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { connect, createServer, type Socket } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import type { TestContext } from 'node:test';
import { promisify } from 'node:util';
import { onlyGood, SLOW } from './good.ts';
import { laysNode } from './shipped.ts';
import { until } from './starts.ts';
import { beganHere, endsWithMe, IS_MAC, SHORT, takesAway, TRIAL } from './system.ts';

const run = promisify(execFile);
const HOST = '127.0.0.1';
const KEEPS = /^(PATH|LANG|LC_[A-Z]+|TZ|USER|LOGNAME|SHELL|XDG_RUNTIME_DIR|DBUS_SESSION_BUS_ADDRESS)$/;
const freePort = () => new Promise<number>((done, fails) => {
  const door = createServer().once('error', fails);
  door.listen(0, HOST, () => { const at = door.address(); door.close(() => done(typeof at === 'object' && at ? at.port : 0)); });
});

/** Their longest limits and pauses are half a minute. With this they are over in seconds, and still far longer than what they wait for takes. */
const FASTER = 5;

/** A road to that port on which every piece takes so many milliseconds, each way. */
async function longRoad(t: TestContext, to: number, ms: number): Promise<number> {
  const all = new Set<Socket>();
  const carries = (from: Socket, into: Socket) => {
    const later = (does: () => void) => setTimeout(() => { if (!into.destroyed) does(); }, ms);
    all.add(from);
    from.on('data', (bytes) => later(() => into.write(bytes))).on('end', () => later(() => into.end())).on('error', () => into.destroy()).on('close', () => { all.delete(from); later(() => into.destroy()); });
  };
  const door = createServer((near) => { const far = connect(to, HOST); carries(near, far); carries(far, near); });
  await new Promise<void>((done, fails) => { door.once('error', fails).listen(0, HOST, done); });
  t.after(() => { door.close(); for (const one of all) one.destroy(); });
  const at = door.address();
  return typeof at === 'object' && at ? at.port : 0;
}

export type Program = { readonly child: ChildProcess; readonly out: () => string; readonly err: () => string; /** When this has come on its output. */ says(text: string): Promise<void>; readonly ended: Promise<number | string>; /** Ends it as a full memory does. A worker that it left may still hold its output. */ kill(): Promise<void>; /** Ends it as its service does when a new version comes. */ goes(): Promise<void> };
/** `of`: what stands before each complaint. */
function follows(child: ChildProcess, of: string): Program {
  const said = { out: '', err: '' };
  const waits = new Set<() => void>();
  const ended = new Promise<number | string>((done) => { child.once('close', (code, signal) => { done(code ?? signal ?? 'nothing'); for (const one of waits) one(); }); });
  for (const from of ['out', 'err'] as const) child[`std${from}`]?.setEncoding('utf8').on('data', (part: string) => { said[from] += part; for (const one of [...waits]) one(); });
  const gone = new Promise<void>((done) => { child.once('exit', () => done()); });
  return { child, out: () => said.out, err: () => said.err, ended, kill: () => { child.kill('SIGKILL'); return gone; }, goes: () => { child.kill('SIGTERM'); return gone; }, says: (text) => new Promise((done, fails) => {
    const looks = () => {
      if (said.out.includes(text)) { waits.delete(looks); done(); }
      else if (child.exitCode !== null || child.signalCode !== null) { waits.delete(looks); fails(new Error(`${of} ended before it said "${text}": ${said.out}${said.err}`)); }
    };
    waits.add(looks);
    looks();
  }) };
}

export async function twoHomes(t: TestContext, { files, heavyOn, kind = 'own', own = {}, may = [], faster = FASTER }: { /** So many times as fast passes every limit and every pause of the programs. */ readonly faster?: number; /** What a job here may say besides what a good one says. */ readonly may?: readonly RegExp[]; readonly files: Readonly<Record<string, string>>; readonly heavyOn: readonly string[]; /** Whose the project is. */ readonly kind?: 'own' | 'client'; /** What every program has beside the usual variables. */ readonly own?: Readonly<Record<string, string>> }) {
  const root = await realpath(await mkdtemp(join(SHORT, 'er-')));
  const ends = await endsWithMe(root);
  const started: { readonly what: string; readonly child: ChildProcess; readonly program: Program }[] = [];
  const node = laysNode(`${root}/node`, faster);
  const homeOf = (name: string) => `${root}/${name.toLowerCase()}`;
  const doors = new Set<string>();
  const variables = (home: string) => ({ ...Object.fromEntries(Object.entries(process.env).filter(([name]) => KEEPS.test(name))), HOME: home, TMPDIR: `${root}/tmp`, ...own });
  const port = await freePort();
  const lies = async (path: string, what: string | Uint8Array, mode = 0o600) => { await mkdir(dirname(path), { recursive: true, mode: 0o700 }); await writeFile(path, what, { mode }); };
  let isOver = false;
  function starts(what: string, home: string, args: readonly string[], cwd = '/'): Program {
    if (isOver) throw new Error(`the test is over, so no ${what} starts`);
    const child = spawn(node, args, { cwd, env: variables(home), stdio: ['ignore', 'pipe', 'pipe'] });
    const program = follows(child, what);
    started.push({ what, child, program });
    return program;
  }
  const codeOf = (name: string) => resolve(`src/programs/${name}.ts`);

  /** The receiver of a home, whoever has started it. */
  async function receiverOf(home: string): Promise<number | null> {
    const said = await readFile(`${home}/.oma/engine-room/data/here.json`, 'utf8').catch(() => '{}');
    const { number, began } = JSON.parse(said) as { number?: number; began?: number };
    return number !== undefined && began !== undefined && await beganHere(number) === began ? number : null;
  }

  t.after(async () => {
    isOver = true;
    for (const { what, child, program } of started) if (child.exitCode === null && child.signalCode === null) console.log(`ends what is left: ${what} ${child.pid}, which said: ${JSON.stringify([program.out(), program.err()])}`);
    await ends();
    // Whoever watches over the folder ends programs, and launchd keeps a service without one.
    if (IS_MAC) for (const one of doors) await takesAway(one);
  });

  await mkdir(`${root}/tmp`);
  // The computer under the tests is busy and its temporary disk small, and neither says anything about a kill.
  await lies(`${root}/q/.oma/engine-room/config/computers.json`, JSON.stringify({ form: 1, all: { limits: { outsideMinutes: 0, leaveCores: 0 }, older: { guestDiskGb: 0 } } }));
  const queue = async () => { const its = starts('queue', `${root}/q`, [codeOf('queue'), `${root}/q/.oma/engine-room/data/queue`, HOST, String(port)]); await its.says('"answers"'); return its; };
  return {
    root, queue,
    /** A command where the queue is kept. No `computer.json` lies there. */
    typesAtQueue: (...words: readonly string[]) => starts('command', `${root}/q`, [codeOf('command'), ...words]),
    async computer(name: string, cores: number, more: Readonly<Record<string, unknown>> = {}, { slow = 0 }: { /** So many milliseconds lie between it and the queue. */ readonly slow?: number } = {}) {
      const home = homeOf(name);
      const key = randomBytes(32);
      doors.add(`${home}/.oma/engine-room/data/doors`);
      await lies(`${root}/q/.oma/engine-room/config/keys/${name}`, key);
      await lies(`${home}/.oma/engine-room/config/key`, key);
      await lies(`${home}/.oma/engine-room/config/computer.json`, JSON.stringify({ name, cores, ...more, server: { address: `${HOST}:${slow ? await longRoad(t, port, slow) : port}`, key_file: `${home}/.oma/engine-room/config/key` } }));
      await lies(`${home}/.oma/areas/own.json`, JSON.stringify({ area: 1, name: 'Own work', kind, recognise: { repositories: ['example.com/brook/*'] }, heavy_on: heavyOn }));
      const project = `${home}/tidebook`;
      for (const [path, text] of Object.entries(files)) await lies(`${project}/${path}`, text, 0o700);
      const git = (...args: readonly string[]) => run('git', ['-C', project, '-c', 'user.name=Alice', '-c', 'user.email=alice@example.com', ...args]);
      await git('init', '-q', '-b', 'main');
      await git('remote', 'add', 'origin', 'https://example.com/brook/tidebook.git');
      await git('add', '-A');
      await git('commit', '-q', '-m', 'Tides');
      return {
        types(...words: readonly string[]): Program {
          const its = starts('command', home, [codeOf('command'), ...words], project);
          return { ...its, ended: its.ended.then((exit) => { onlyGood(its.err(), [...may, ...SLOW]); return exit; }) };
        },
        /** Until its door hangs. A command would start one too. */
        async receiver() {
          const its = starts('receiver', home, [codeOf('receiver'), TRIAL]);
          await until(async () => { if (its.child.exitCode !== null) throw new Error(`the receiver of ${name} ended: ${its.out()}${its.err()}`); return await receiverOf(home) === its.child.pid && await access(`${home}/.oma/engine-room/data/here`).then(() => true, () => false); });
          return its;
        },
        receiverNow: () => receiverOf(home),
      };
    },
  };
}
