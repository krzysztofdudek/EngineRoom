// Two computers for the contract of run/docker: an invented one, and this one with a Docker of its own in a namespace that is thrown away.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { basename, join } from 'node:path';
import type { TestContext } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type { dockerOf } from '../../sim/ports/run/docker.ts';
import { inventedClock } from '../../sim/things/clock.ts';
import type { Folders, Hands, Wants } from '../../sim/things/dock.ts';
import { emptyCopy, emptyShelf, lying } from '../../sim/things/shelf.ts';
import { inventedSystem } from '../../sim/things/system.ts';
import { given } from '../../sim/worlds/one-job.ts';
import type { dockerOn } from '../../src/run/adapters/docker/linux.ts';
import type { Docker, Shares } from '../../src/run/ports/docker.ts';
import { realClock } from '../../src/shared/adapters/clock/node.ts';
import { isMark, type ContainerNumber, type Mark } from '../../src/shared/domain/texts.ts';
import { NO_CONTAINER } from './real.ts';
import { endsWithMe } from './system.ts';

export type Job = {
  readonly docker: Docker; readonly at: Folders;
  /** Hangs the door, and gives what the job can do through it. One that has not `named` Docker looks for it by its variables. */
  opens(named?: boolean): Promise<Hands & { readonly path: string; readonly told: readonly ContainerNumber[] }>;
  /** The folder of its run goes, as at the end of every worker. */
  drops(): Promise<void>;
};
export type Computer = {
  /** One worker with a job on a copy, or in this folder of the person. */
  job(run: string, on: { readonly copy: string } | { readonly folder: string }, shares?: Shares): Promise<Job>;
  /** Somebody who talks to the same Docker without any door. */
  readonly others: Hands;
  copy(name: string): string; folder(name: string): string;
  /** Has Docker answer nobody any more. */
  silent(): Promise<void>;
  /** A container leaves something in a copy that this account cannot delete, and whether it still cannot. */
  leaves(copy: string): Promise<void>; isLeft(copy: string): Promise<boolean>;
};
const mark = (text: string): Mark => given(isMark, text);

export function invented(sideOf: typeof dockerOf): Computer {
  const [shelf, clock] = [emptyShelf(), inventedClock()];
  const system = inventedSystem(clock);
  const copy = (name: string) => `/srv/jobs/copies/${name}`;
  return {
    async job(run, on, shares = { volumes: [], stay: true }) {
      const docker = sideOf({ system, shelf, starts: 'yes' });
      const at: Folders = { copy: 'copy' in on ? copy(on.copy) : null, folder: 'folder' in on ? on.folder : null, tmp: `/tmp/j-${run}` };
      shelf.runs.set(mark(run), { tmp: at.tmp, by: {} });
      if ('copy' in on && !shelf.copies.has(mark(on.copy))) shelf.copies.set(mark(on.copy), emptyCopy(0));
      return {
        docker, at,
        async opens(named = true) {
          const told: ContainerNumber[] = [];
          const hung = await docker.door(mark(run), at, shares, (number) => { told.push(number); }, named ? undefined : {});
          if (typeof hung === 'string') throw new Error('no door');
          return { ...system.dock.hands(run), path: hung.path, told };
        },
        async drops() { shelf.runs.delete(mark(run)); },
      };
    },
    others: system.dock.hands(null), copy, folder: (name) => `/srv/person/${name}`,
    async silent() { system.dock.silent = true; },
    async leaves(name) { shelf.copies.get(mark(name))?.files.set('left', lying('x', { kind: 'of a container' })); },
    async isLeft(name) { return shelf.copies.get(mark(name))?.files.get('left')?.kind === 'of a container'; },
  };
}

export type Said = { readonly status: number; readonly text: string; readonly json: any };
/** Asks a Docker, through a door or past it. */
export const asks = (socketPath: string) => (method: string, path: string, json?: unknown, headers: Record<string, string> = {}): Promise<Said> => new Promise((resolve, reject) => {
  const asked = request({ socketPath, method, path, agent: false, headers: { ...json !== undefined && { 'Content-Type': 'application/json' }, ...headers } }, (answer) => {
    let text = '';
    answer.setEncoding('utf8').on('data', (part: string) => { text += part; }).once('error', reject);
    answer.once('end', () => { let json: unknown; try { json = JSON.parse(text); } catch { json = undefined; } resolve({ status: answer.statusCode ?? 0, text, json }); });
  });
  asked.once('error', reject);
  asked.end(json === undefined ? undefined : Buffer.isBuffer(json) ? json : JSON.stringify(json));
});

const IMAGE = 'engine-room:small';
/** The programs of this computer, which a container of a test runs. */
const PROGRAMS = ['/usr', '/bin', '/lib', '/lib64'].filter((path) => existsSync(path)).map((path) => ({ Type: 'bind', Source: path, Target: path, ReadOnly: true }));
export const boxOf = (words: readonly string[], host: { Mounts?: readonly { readonly Source?: string; readonly [name: string]: unknown }[]; [name: string]: unknown } = {}, more: object = {}) => ({ Image: IMAGE, Cmd: words, ...more, HostConfig: { NetworkMode: 'none', ...host, Mounts: [...PROGRAMS, ...host.Mounts ?? []] } });
const STAYS = ['sleep', '1100'];
const OF_ALL = ['bridge', 'host', 'none'];

const how = ({ status, text }: Said) => { if (status >= 500) throw new Error(text); return status < 400 ? 'done' : 'refused'; };

/** Hands that go through this socket. */
export function handsAt(socket: string): Hands {
  const ask = asks(socket);
  return {
    async makes({ called, develops, folder, volume, network, joins, image, starts }: Wants) {
      if (network !== undefined && (await ask('GET', `/networks/${network}`)).status === 404 && (await ask('POST', '/networks/create', { Name: network })).status !== 201) return 'refused';
      const more = { StopSignal: 'SIGKILL', ...image !== undefined && { Image: `${image}:1` }, ...develops !== undefined && { Labels: { 'devcontainer.local_folder': develops } } };
      const host = { ...network !== undefined && { NetworkMode: network }, ...volume !== undefined && { Binds: [`${volume}:/v-${volume}`] }, ...joins !== undefined && { VolumesFrom: [joins] }, Mounts: [...folder === undefined ? [] : [{ Type: 'bind', Source: folder, Target: `/f-${basename(folder)}` }], ...starts === undefined ? [] : [{ Type: 'bind', Source: '/var/run/docker.sock', Target: '/var/run/docker.sock' }]] };
      const inner = `curl -sf -o /dev/null --unix-socket /var/run/docker.sock -H 'Content-Type: application/json' -d "$INNER" 'http://localhost/containers/create?name=${starts}' && curl -sf --unix-socket /var/run/docker.sock -X POST 'http://localhost/containers/${starts}/start'; exec sleep 1100`;
      const box = starts === undefined ? boxOf(STAYS, host, more) : boxOf(['sh', '-c', inner], host, { ...more, Env: [`INNER=${JSON.stringify(boxOf(STAYS))}`] });
      const made = await ask('POST', `/containers/create?name=${called}`, box);
      if (made.status !== 201) return 'refused';
      const began = await ask('POST', `/containers/${made.json.Id}/start`);
      if (began.status !== 204) throw new Error(`it does not start: ${began.text}`);
      if (starts !== undefined) for (let looks = 0; (await ask('GET', `/containers/${starts}/json`)).json?.State?.Running !== true; looks += 1) { if (looks > 500) throw new Error('the one inside never started'); await pause(10); }
      return 'done';
    },
    async sees() {
      const [boxes, networks, volumes] = [await ask('GET', '/containers/json?all=1'), await ask('GET', '/networks'), await ask('GET', '/volumes')].map(({ json }) => json);
      return [
        ...boxes.map(({ Names, State }: any) => `container ${Names[0].slice(1)}${State === 'exited' ? ', stopped' : State === 'paused' ? ', paused' : ''}`), ...networks.map(({ Name }: any) => Name).filter((name: string) => !OF_ALL.includes(name)).map((name: string) => `network ${name}`),
        ...(volumes.Volumes ?? []).map(({ Name }: any) => `volume ${Name}`),
      ].sort();
    },
    async removes(called) { return how(await ask('DELETE', `/containers/${called}?force=1`)); },
    async begins(called) { return how(await ask('POST', `/containers/${called}/start`)); },
    async stops(called) { return how(await ask('POST', `/containers/${called}/stop?t=1`)); },
    async pauses(called) { return how(await ask('POST', `/containers/${called}/pause`)); },
    async adds(kind, name) { return how(await ask('POST', `/${kind}/create`, { Name: name })); },
    async drops(kind, name) { return how(await ask('DELETE', `/${kind}/${name}`)); },
    async saves(called, image) { return how(await ask('POST', `/commit?container=${called}&repo=${image}&tag=1`)); },
    async builds(image) {
      const home = await mkdtemp('/tmp/jobs-');
      try {
        const child = spawn('docker', ['build', '-q', '-t', `${image}:1`, '-'], { env: { PATH: process.env.PATH, HOME: home, DOCKER_HOST: `unix://${socket}` }, stdio: ['pipe', 'ignore', 'pipe'] });
        let bad = '';
        child.stderr.setEncoding('utf8').on('data', (part: string) => { bad += part; });
        child.stdin.on('error', () => {}).end(`FROM ${IMAGE}\nLABEL built=${basename(home)}\n`);
        const code = await new Promise((resolve) => { child.once('close', resolve); });
        if (code !== 0) throw new Error(`it does not build: ${bad}`);
        return 'done';
      } finally { await rm(home, { recursive: true, force: true }); }
    },
  };
}

export type Own = { readonly folder: string; readonly socket: string; /** Until it goes on, it answers nobody. */ stops(): Promise<void>; goesOn(): void; /** Takes everything out of it. */ empties(): Promise<void>; ends(): Promise<void> };
/** Why no Docker of its own can start here, or nothing. */
export const NO_DOCKER: string | false = ['dockerd', 'containerd', 'runc'].every((name) => ['/usr/bin', '/usr/sbin'].some((folder) => existsSync(join(folder, name)))) && existsSync('/usr/bin/python3') ? NO_CONTAINER : 'no parts of a Docker here';

/** Starts one, with rights of its own in its namespace or without. */
export async function throwaway(rootless: boolean): Promise<Own> {
  const folder = await realpath(await mkdtemp('/tmp/jobs-'));
  const socket = join(folder, 'docker.sock');
  const words = ['--user', '--map-root-user', '--mount', '--net', '--pid', '--fork', '--kill-child', '--mount-proc', '--cgroup', fileURLToPath(new URL('dock/start.sh', import.meta.url)), folder, ...rootless ? ['--rootless'] : []];
  let said = '';
  const child: ChildProcess = spawn('unshare', words, { stdio: ['ignore', 'pipe', 'pipe'] });
  for (const stream of [child.stdout, child.stderr]) stream?.setEncoding('utf8').on('data', (part: string) => { said = `${said}${part}`.slice(-4_000); });
  const over = new Promise((resolve) => { child.once('close', resolve); });
  const kills = () => { child.kill('SIGKILL'); };
  process.once('exit', kills);
  const ask = asks(socket);
  const ends = async () => { kills(); await over; process.off('exit', kills); await rm(folder, { recursive: true, force: true }); };
  for (let looks = 0; (await ask('GET', '/_ping').catch(() => undefined))?.status !== 200; looks += 1) {
    if (child.exitCode !== null || looks > 1_000) { await ends(); throw new Error(`no Docker of its own: ${said}`); }
    await pause(10);
  }
  if ((await ask('POST', '/images/create?fromSrc=-&repo=engine-room&tag=small', Buffer.alloc(1_024), { 'Content-Type': 'application/x-tar' })).status !== 200) throw new Error('no image');
  const first = () => Number(readFileSync(`/proc/${child.pid}/task/${child.pid}/children`, 'utf8').trim().split(' ')[0]);
  return {
    folder, socket, ends,
    // The signal comes back before all of its threads stand still, and one that still goes can answer.
    async stops() {
      process.kill(first(), 'SIGSTOP');
      const all = `/proc/${first()}/task`;
      const stands = (thread: string) => { try { return /^\S+ \(.*\) [Tt] /s.test(readFileSync(`${all}/${thread}/stat`, 'utf8')); } catch { return false; } };
      while (!readdirSync(all).every(stands)) await pause(1);
    },
    goesOn() { process.kill(first(), 'SIGCONT'); },
    async empties() {
      for (const { Id } of (await ask('GET', '/containers/json?all=1')).json) await ask('DELETE', `/containers/${Id}?force=1&v=1`);
      await ask('POST', '/networks/prune');
      await ask('POST', ['', 'volumes', `prune?filters=${encodeURIComponent('{"all":["true"]}')}`].join('/'));
    },
  };
}

/** This computer, with folders of its own for the jobs of one test. */
export async function onThis(t: TestContext, own: Own, sideOf: typeof dockerOn): Promise<Computer & { readonly home: string }> {
  const home = await realpath(await mkdtemp('/tmp/jobs-'));
  const tmps: string[] = [];
  /** How much faster than any real one its clock goes. */
  let faster = 1;
  const clock = { ...realClock, ring: (after: number, what: () => void) => realClock.ring(after / faster, what) };
  const jobs: Docker[] = [];
  // A Docker on a busy computer can hold up what comes before the removing until the test is cut, so somebody outside it removes too.
  const ends = await endsWithMe(home);
  let isOver = false;
  t.after(async () => {
    isOver = true;
    if (faster > 1) own.goesOn();
    for (const docker of jobs) await docker.clear();
    await own.empties();
    for (const path of tmps) await rm(path, { recursive: true, force: true });
    await ends();
  });
  const copy = (name: string) => join(home, 'copies', name);
  await mkdir(join(home, 'person'), { recursive: true });
  return {
    home, copy, folder: (name) => join(home, 'person', name), others: handsAt(own.socket),
    async job(run, on, shares = { volumes: [], stay: true }) {
      const docker = sideOf(home, clock, { DOCKER_HOST: `unix://${own.socket}` });
      jobs.push(docker);
      const tmp = await realpath(await mkdtemp('/tmp/j-'));
      if (isOver) { await rm(tmp, { recursive: true }); throw new Error('the test is over, so it has no job any more'); }
      tmps.push(tmp);
      // Where test/driver/ends-rest.ts looks for the temporary folders of what it removes.
      await mkdir(join(home, 'jobs', 'runs', basename(tmp)), { recursive: true });
      await writeFile(join(home, 'jobs', 'runs', basename(tmp), 'tmp'), tmp);
      const at: Folders = { copy: 'copy' in on ? copy(on.copy) : null, folder: 'folder' in on ? on.folder : null, tmp };
      await mkdir(at.copy ?? at.folder as string, { recursive: true });
      await mkdir(join(home, 'runs', run), { recursive: true });
      return {
        docker, at,
        async opens(named = true) {
          const told: ContainerNumber[] = [];
          const hung = await docker.door(mark(run), at, shares, (number) => { told.push(number); }, named ? undefined : { DOCKER_HOST: `unix://${own.socket}` });
          if (typeof hung === 'string') throw new Error('no door');
          return { ...handsAt(hung.path), path: hung.path, told };
        },
        drops: () => rm(join(home, 'runs', run), { recursive: true }),
      };
    },
    async silent() { faster = 200; await own.stops(); },
    async leaves(name) {
      const [ask, at] = [asks(own.socket), copy(name)];
      await mkdir(at, { recursive: true });
      const { json: { Id } } = await ask('POST', '/containers/create', boxOf(['sh', '-c', 'mkdir -p /f/left/in && echo x > /f/left/in/x && chmod 0 /f/left/in/x /f/left/in /f/left'], { Mounts: [{ Type: 'bind', Source: at, Target: '/f' }] }));
      await ask('POST', `/containers/${Id}/start`);
      await ask('POST', `/containers/${Id}/wait`);
      await ask('DELETE', `/containers/${Id}`);
    },
    async isLeft(name) { return readFile(join(copy(name), 'left', 'in', 'x')).then(() => false, () => true); },
  };
}
