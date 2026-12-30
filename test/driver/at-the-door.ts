// Plays the receiver for the worker that ships: opens a socket, has a worker started on each connection as systemd does it, and
// answers with the same code as the real one will.
import { spawn } from 'node:child_process';
import { mkdtemp, open, readdir, readFile, realpath, rm } from 'node:fs/promises';
import { connect, createServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { TestContext } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { gunzipSync } from 'node:zlib';
import { given, JOB } from '../../sim/worlds/one-job.ts';
import { endOf } from '../../src/passage/adapters/end/wire.ts';
import { answer, NEW, type End, type Heard, type Job, type Keeps, type Progress } from '../../src/passage/offers.ts';
import { isCommandWord, isFileName, isFolderName, isVariable, type Bytes, type Mark } from '../../src/shared/domain/texts.ts';
import { onDisk } from './copies.ts';
import { startsOnMac } from '../../src/run/adapters/starts/macos.ts';
import { nodeWith } from './shipped.ts';
import { exitOnMac, startsHere, workerOnMac } from './starts.ts';
import { endsAll, endsWithMe, IS_MAC, numberOf, smallDisk } from './system.ts';
import { copiesIn } from '../../src/run/adapters/copy/git.ts';

export type Started = {
  /** The receiver's end of the connection, and the number of the worker. */
  readonly end: End; number(): Promise<number>; readonly ended: Promise<number | null>;
};
export type Room = {
  readonly home: string;
  /** What the receiver has kept so far. */
  readonly kept: { progress: Progress; output: { from: string; text: string }[]; files: Record<string, string>; containers: string[] };
  readonly job: Job;
  /** Opens the door of the system: a new worker stands behind it. `beside`: one that is there still, on whose small disk this one works too. */
  opens(beside?: Started): Promise<Started>;
  /** Answers on this connection until it is over. With a run of its own it is another job in the same folder, of which nothing is kept here. */
  answers(one: Started, more?: Partial<Keeps>, run?: Mark): Promise<Heard>;
  neighbour(): boolean;
  until(is: () => boolean | Promise<boolean>): Promise<void>;
};
export type With = {
  /** The program that the system starts on each connection, by its path in this repository. */
  readonly program: string;
  /** The system gives the worker a group of its own. Otherwise it stands in that of this test, beside others. */
  readonly alone: boolean;
  readonly prepare?: string; readonly command: readonly string[]; readonly bring?: readonly string[]; readonly variables?: readonly string[];
  /** The job may use Docker, and this is the socket of the one that its account has. */
  readonly docker?: string;
  /** The whole folder of the jobs lies on a disk of so many kilobytes. */
  readonly small?: number;
  /** So many times as fast pass the limits and pauses of the program. */
  readonly faster?: number;
};
const textOf = async (bytes: Bytes): Promise<Buffer> => { const out: Uint8Array[] = []; for await (const piece of bytes.pieces()) { if (piece === 'gone') throw new Error('it broke off'); out.push(piece); } return Buffer.concat(out); };

export async function receiving(t: TestContext, { program, alone, prepare, command, bring = [], variables = [], docker, small, faster = 1 }: With): Promise<Room> {
  const { other: code, bundle } = await onDisk(t, copiesIn);
  const node = nodeWith(faster);
  const home = await realpath(await mkdtemp(join(tmpdir(), 'jobs-')));
  const ends = await endsWithMe(home);
  /** A file, because a worker shall hold no connection of this test but the one. */
  const bad = await open(join(home, 'bad'), 'a+');
  const beside = spawn('sleep', ['1009'], { stdio: 'ignore' });
  const children = new Set([beside]);
  const goesOn = (one: typeof beside) => one.exitCode === null && one.signalCode === null;
  const aways: (() => Promise<void>)[] = [];
  const came: ((socket: Socket) => void)[] = [];
  const door = createServer({ pauseOnConnect: true }, (socket) => came.shift()?.(socket));
  await new Promise<void>((resolve) => { door.listen(join(home, 'system'), resolve); });
  t.after(async () => {
    door.close();
    const runs = await Promise.all((await readdir(join(home, 'jobs', 'runs')).catch(() => [])).map((run) => readFile(join(home, 'jobs', 'runs', run, 'tmp'), 'utf8').catch(() => '')));
    for (const one of children) if (goesOn(one)) { if (one !== beside) console.log(`ends what is left: ${one.pid} ${one.spawnargs.join(' ')}`); one.kill('SIGKILL'); await new Promise((resolve) => { one.once('close', resolve); }); }
    // Only a red test comes here: its worker could not finish, and what its job has started carries the folder of the run.
    for (const tmp of runs.filter(Boolean)) { await endsAll(tmp); await rm(tmp, { recursive: true, force: true }); }
    const said = await readFile(join(home, 'bad'), 'utf8');
    if (said) console.log(`the worker complained: ${said}`);
    await bad.close();
    for (const away of aways) await away();
    await ends();
  });
  const word = (one: string) => given(isCommandWord, one);
  /** `brought:` stands where the name of a file that came along begins, with or without something in front of it. */
  const wordOf = (one: string): Job['command'][number] => {
    const [before = '', brought] = one.split('brought:');
    return brought === undefined ? word(one) : { ...before && { before: word(before) }, brought: given(isFileName, brought) };
  };
  const job: Job = {
    ...JOB, seconds: 20, code, docker: docker !== undefined, folder: given(isFolderName, 'src'), command: command.map(wordOf), bring: bring.map((one) => given(isFileName, one)),
    variables: variables.map((one) => given(isVariable, one)), prepare: prepare === undefined ? null : { text: word(prepare), again_for: [given(isFileName, 'package-lock.json')] },
  };
  const kept: Room['kept'] = { progress: NEW, output: [], files: {}, containers: [] };
  const keeps: Keeps = {
    async output({ from, bytes }) { kept.output.push({ from, text: Buffer.from(bytes).toString('latin1') }); return 'kept'; },
    cut: async (at) => kept.output.reduce((sum, { text }) => sum + text.length, 0) === at ? 'kept' : 'lacks',
    async progress({ form, ...progress }) { void form; kept.progress = progress; return 'kept'; },
    async container(number) { kept.containers.push(number); return 'kept'; },
    async file({ bytes }, parts) {
      const its = await textOf(bytes);
      for (const { name, runs, at, size } of parts) kept.files[`${name}${runs ? '*' : ''}`] = gunzipSync(its.subarray(at, at + size)).toString();
      return 'kept';
    },
    fetched: async (said) => ({ do: 'go-on', bytes: said.what === 'code' && said.has.includes(code.work) ? { size: 0, async *pieces() {} } : bundle(code) }),
    place: async () => ({ do: 'begin', processes: 3 }),
    goesOn: () => 'go-on',
  };
  return {
    home, kept, job, neighbour: () => goesOn(beside),
    async opens(beside) {
      if (alone && IS_MAC) {
        const end = await (await startsHere(t, startsOnMac, [...node, resolve(program), join(home, 'jobs')])).again().open(job.run, null);
        if (end === 'could not ask') throw new Error('launchd starts no worker');
        return { end, ended: exitOnMac(job.run), number: () => workerOnMac(job.run) };
      }
      const stands = Promise.withResolvers<Socket>();
      came.push(stands.resolve);
      const mine = connect(join(home, 'system'));
      const theirs = await stands.promise;
      const jobs = join(home, 'jobs');
      const worker = [...node, resolve(program), jobs];
      if (small !== undefined && IS_MAC && !aways.length) aways.push(await smallDisk(jobs, small));
      const words = small !== undefined && !IS_MAC && beside ? ['nsenter', '-t', String(await beside.number()), '-U', '-m', '--preserve-credentials', ...worker]
        : small !== undefined && !IS_MAC ? ['unshare', '-rm', 'sh', '-c', `mkdir -p "$1" && mount -t tmpfs -o size=${small}k none "$1" && shift && exec "$@"`, 'sh', jobs, ...worker]
        : alone ? ['systemd-run', '--user', '--scope', '--quiet', '--collect', '/bin/sh', '-c', '"$0" "$@"; exit $?', ...worker] : worker;
      const child = spawn(words[0] as string, words.slice(1), { stdio: [theirs, 'ignore', bad.fd], env: { ...process.env, SECRET_OF_THE_PERSON: 'never seen', ...docker !== undefined && { DOCKER_HOST: `unix://${docker}` } } });
      children.add(child);
      const ended = new Promise<number | null>((resolve) => { child.once('close', resolve); });
      child.once('spawn', () => theirs.destroy());
      return {
        end: endOf(mine), ended,
        /** The program that was started, or what a shell in front of it has started. */
        async number() {
          for (;;) { const found = await numberOf(child.pid as number, worker.join(' ')); if (found !== undefined) return found; await pause(20); }
        },
      };
    },
    answers: (one, more = {}, run = undefined) => run ? answer(one.end, { ...job, run }, NEW, { ...keeps, output: async () => 'kept', progress: async () => 'kept', ...more }) : answer(one.end, job, kept.progress, { ...keeps, ...more }),
    async until(is) { while (!await is()) await pause(20); },
  };
}
