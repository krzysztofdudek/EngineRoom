// The Docker of whoever runs jobs here.
import { access, constants, lstat, readdir, readFile, realpath } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { remove } from '../../../careful/files.ts';
import { start } from '../../../careful/programs.ts';
import { coresIn } from '../../../shared/domain/group.ts';
import { inRun } from '../../../shared/domain/run-folder.ts';
import type { Clock } from '../../../shared/ports/clock.ts';
import { isRecord } from '../../domain/asked.ts';
import { besideCopy, DEVELOPS, fateOf, goesWithCopy, goWith, LABELS, nameOnly, saidOf, type Box, type Fate, type Labels, type Mine, type Named } from '../../domain/boxes.ts';
import { hasTakenOver, OF_ALL, type Ground, type Place } from '../../domain/granted.ts';
import type { Variables } from '../../domain/variables.ts';
import type { Docker } from '../../ports/docker.ts';
import { hangs, type Door } from './door.ts';
import { engineAt, jsonIn, numberOfImage, type Engine, type Said } from './engine.ts';

const COULD_NOT = 'could not ask';
const ANSWERS_MOST = 5_000;
const [ASK_MOST, REMOVE_MOST, HELPER_MOST, TAKE_BACK_MOST] = [20_000, 30_000, 30_000, 120_000];
/** The receiver ends a run for good a minute after its limit, and the result has to go out before. The first part waits for what Docker is just making. */
const [CLEAR_MOST, MAKING_MOST] = [40_000, 20_000];
/** A container gets so many seconds to end by itself. */
const TIDIES = 5;
type Beside = Readonly<Record<'networks' | 'volumes', readonly Named[]>>;
/** What one look has missed, the next one finds. */
const [LOOKS, LOOKS_AGAIN] = [6, 500];
const AT_ONCE = 8;
/** Usual places of a socket, where nobody says another one. */
const USUAL = ['/var/run/docker.sock', '/run/docker.sock'];
/** An image with nothing in it. Its containers run the programs of this computer, so nobody has to fetch one. */
const [EMPTY, TAG] = ['engine-room', 'small'];
const NO_FILES = new Uint8Array(1_024);
const PROGRAMS = ['/usr', '/bin', '/lib', '/lib64', '/nix/store'];
const CLOSED = ['/proc', '/run/containerd'];
/** With all rights a container could change the kernel there, or read the secrets of everybody. */
const CLOSED_WITH_RIGHTS = ['/sys', '/etc/shadow'];

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';
const isThere = async (path: string) => { try { await lstat(path); return true; } catch (error) { if (['ENOENT', 'ENOTDIR', 'EACCES'].includes(codeOf(error))) return false; throw error; } };
/** Where a path leads, also when its end is not there yet, and what this account may do with the last thing on it that is. */
async function placeOf(path: string): Promise<Place> {
  let real: string;
  try { real = await realpath(path); } catch (error) {
    if (!codeOf(error)) throw error;
    if (['ENOENT', 'ENOTDIR'].includes(codeOf(error)) && path !== '/') { const above = await placeOf(dirname(path)); return { ...above, real: `${above.real === '/' ? '' : above.real}/${basename(path)}` }; }
    // Such as a folder of another container whose file system has died.
    return { real: path, may: 'nothing' };
  }
  for (const [may, right] of [['write', constants.W_OK | constants.R_OK], ['read', constants.R_OK]] as const) {
    try { await access(real, right); return { real, may }; } catch (error) { if (!codeOf(error)) throw error; }
  }
  return { real, may: 'nothing' };
}
/** A path that nobody knows stays unknown: Node takes it for the folder in which this program stands. */
const realOf = async (path: string) => path && (await placeOf(path)).real;
/** The same for a folder that a dead job had. It can have put a link in its place, and all that this leads to belongs to others. */
const placed = async (path: string) => `${await realOf(dirname(path))}/${basename(path)}`;

type Socket = { readonly socket: string | null; /** No door can hang at the one that is meant, or nobody knows which one that is. */ readonly isUnknown?: boolean };
/** The socket of the Docker that this account uses, or nothing when it has none. In their own folder a person means the one that they have chosen, and never another. */
async function socketOf(own: Variables, isPersons: boolean): Promise<Socket> {
  const from = (said: string | undefined) => said?.startsWith('unix://') ? said.slice('unix://'.length) : null;
  const chosen = (socket: string | null): Socket => ({ socket, isUnknown: socket === null });
  if (own.DOCKER_HOST) return chosen(from(own.DOCKER_HOST));
  const known = Object.fromEntries(['PATH', 'HOME', 'DOCKER_CONFIG', 'DOCKER_CONTEXT'].flatMap((name) => own[name] === undefined ? [] : [[name, own[name]]]));
  const { code, out, bad } = await start('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], ASK_MOST, known);
  const said = code === 0 ? from(out.trim()) : null;
  if (said && await isThere(said)) return { socket: said };
  // Docker itself says what is wrong with a context, to whoever uses it.
  if (isPersons && (code !== null || own.DOCKER_CONTEXT || !bad.includes('ENOENT'))) return code === 0 && said ? { socket: null } : chosen(null);
  for (const usual of USUAL) if (await isThere(usual)) return { socket: usual };
  return { socket: null };
}

const recordsIn = (some: unknown): readonly Readonly<Record<string, unknown>>[] => Array.isArray(some) ? some.filter(isRecord) : [];
const labelsOf = (some: unknown): Labels => isRecord(some) ? some as Labels : {};
/** A container as Docker lists it. */
async function boxOf(one: Readonly<Record<string, unknown>>): Promise<Box> {
  const mounts = recordsIn(one.Mounts);
  const labels = labelsOf(one.Labels);
  const folders = mounts.filter(({ Type }) => Type === 'bind').map(({ Source }) => String(Source));
  const networks = isRecord(one.NetworkSettings) && isRecord(one.NetworkSettings.Networks) ? Object.values(one.NetworkSettings.Networks).filter(isRecord).map(({ NetworkID }) => String(NetworkID)) : [];
  return {
    number: String(one.Id), made: Number(one.Created) * 1_000, runs: !['exited', 'created', 'dead'].includes(String(one.State)),
    labels: saidOf(labels[DEVELOPS] ? { ...labels, [DEVELOPS]: await realOf(labels[DEVELOPS]) } : labels, String(one.ImageID)),
    folders: await Promise.all(folders.map(realOf)), networks, called: Array.isArray(one.Names) ? one.Names.map(String) : [],
    volumes: mounts.filter(({ Type }) => Type === 'volume').map(({ Name }) => String(Name)),
  };
}
const isDone = (said: Said | 'could not ask'): said is Said => said !== COULD_NOT && (said.status < 300 || said.status === 304 || said.status === 404);

/** The system has set them for this worker with all that it starts. Containers stand elsewhere, so each gets the same. */
async function ownCores(): Promise<number | null> {
  const said = async (path: string) => { try { return await readFile(path, 'utf8'); } catch (error) { if (codeOf(error)) return ''; throw error; } };
  return coresIn(await said(`/sys/fs/cgroup${/^0::(\/.*)$/m.exec(await said('/proc/self/cgroup'))?.[1] ?? ''}/cpu.max`));
}

/** `home` is where the copies lie and the folders of the runs. */
export function dockerOn(home: string, clock: Clock, own: Variables): Docker {
  let known: Promise<Engine | null> | undefined;
  /** One that was not there may be there now. */
  const engine = () => known ??= socketOf(own, false).then(({ socket }) => { if (socket !== null) return engineAt(socket, clock); known = undefined; return null; });
  let door: Door | undefined;
  /** Knocks at the door of this job from its side, as its programs do. */
  let through: Engine | undefined;
  let mine: Omit<Mine, 'made' | 'there'> | undefined;
  /** The small containers of this worker carry it too. */
  let labels: Labels = {};

  async function listed(from: Engine, target: string, limit = ASK_MOST): Promise<unknown> {
    const said = await from.ask({ method: 'GET', target, limit });
    return said === COULD_NOT || said.status !== 200 ? COULD_NOT : jsonIn(said.bytes);
  }
  async function boxesIn(from: Engine, limit = ASK_MOST): Promise<readonly Box[] | 'could not ask'> {
    const all = await listed(from, '/containers/json?all=1', limit);
    if (!Array.isArray(all)) return COULD_NOT;
    return Promise.all(recordsIn(all).map(boxOf));
  }
  async function isRootless(from: Engine, limit = ASK_MOST): Promise<{ readonly rootless: boolean; readonly holds: boolean; readonly data: string } | 'could not ask'> {
    const info = await listed(from, '/info', limit);
    if (!isRecord(info) || !Array.isArray(info.SecurityOptions)) return COULD_NOT;
    return { rootless: info.SecurityOptions.some((one) => String(one).split(',').includes('name=rootless')), holds: info.CpuCfsQuota === true, data: String(info.DockerRootDir ?? '/var/lib/docker') };
  }
  /** Does it to all of them, a few at a time, and says whether Docker has done each. */
  async function each<T>(all: readonly T[], does: (one: T) => Promise<Said | 'could not ask'>, until: number): Promise<boolean> {
    const left = [...all];
    let isGood = true;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (left.length && clock.awake() < until) { const one = left.shift() as T; if (!isDone(await does(one))) isGood = false; }
    }));
    return isGood && !left.length;
  }
  const left = (until: number, most: number) => Math.max(1, Math.min(most, until - clock.awake()));
  const removes = (from: Engine, number: string, limit: number, withVolumes = false) => from.ask({ method: 'DELETE', target: `/containers/${number}?force=1${withVolumes ? '&v=1' : ''}`, limit });
  /** Volumes without a name go with their container, and stay when it has taken them over from another one. */
  async function removesAll(from: Engine, { number }: Box, until: number) {
    const said = await from.ask({ method: 'GET', target: `/containers/${number}/json`, limit: left(until, ASK_MOST) });
    return removes(from, number, left(until, REMOVE_MOST), !hasTakenOver(said === COULD_NOT ? said : jsonIn(said.bytes)));
  }
  async function stops(from: Engine, { number }: Box, until: number) {
    // One that begins again by itself would do so with the next start of Docker.
    const calm = await from.ask({ method: 'POST', target: `/containers/${number}/update`, json: { RestartPolicy: { Name: 'no' } }, limit: left(until, ASK_MOST) });
    return calm === COULD_NOT ? calm : from.ask({ method: 'POST', target: `/containers/${number}/stop?t=${TIDIES}`, limit: left(until, REMOVE_MOST) });
  }
  /** The networks but for those of every Docker, and the volumes. */
  async function besideIn(from: Engine, until = Infinity): Promise<Beside | 'could not ask'> {
    const [networks, volumes] = [await listed(from, '/networks', left(until, ASK_MOST)), await listed(from, '/volumes', left(until, ASK_MOST))];
    if (!Array.isArray(networks) || !isRecord(volumes)) return COULD_NOT;
    return {
      networks: recordsIn(networks).filter(({ Name }) => !OF_ALL.includes(String(Name))).map(({ Id, Labels }) => ({ name: String(Id), labels: labelsOf(Labels) })),
      volumes: recordsIn(volumes.Volumes).map(({ Name, Labels }) => ({ name: String(Name), labels: labelsOf(Labels) })),
    };
  }
  /** Removes the networks and volumes that `go` picks. */
  async function clearsBeside(from: Engine, all: Beside, go: (kind: 'networks' | 'volumes', all: readonly Named[]) => readonly string[], until: number): Promise<boolean> {
    const isGood = await each(go('networks', all.networks), (name) => from.ask({ method: 'DELETE', target: `/networks/${name}`, limit: left(until, ASK_MOST) }), until);
    return await each(go('volumes', all.volumes), (name) => from.ask({ method: 'DELETE', target: `/volumes/${encodeURIComponent(name)}`, limit: left(until, ASK_MOST) }), until) && isGood;
  }
  /** The folder of a run goes with its worker, or an hour after one that was killed. */
  async function runsIn(runs: string): Promise<ReadonlySet<string> | null> {
    try { return new Set(await readdir(runs)); } catch (error) { if (codeOf(error)) return null; throw error; }
  }

  /** Runs one program of this computer in a container, which reaches only the folder that it is given. */
  async function helps(from: Engine, words: readonly string[], folder: string | null, limit: number): Promise<number | 'no' | 'could not ask'> {
    const image = () => numberOfImage(from, `${EMPTY}:${TAG}`, ASK_MOST);
    let its = await image();
    if (its === undefined) { await from.ask({ method: 'POST', target: `/images/create?fromSrc=-&repo=${EMPTY}&tag=${TAG}`, headers: [['content-type', 'application/x-tar']], bytes: NO_FILES, limit }); its = await image(); }
    const programs = (await Promise.all(PROGRAMS.map(async (path) => await isThere(path) ? [path] : []))).flat();
    const said = await from.ask({ method: 'POST', target: '/containers/create', limit, json: {
      Image: `${EMPTY}:${TAG}`, Cmd: words, User: '0:0', Labels: { ...labels, [LABELS.image]: its ?? '' },
      HostConfig: {
        NetworkMode: 'none', UsernsMode: 'host', SecurityOpt: ['label=disable'],
        Mounts: [...programs.map((path) => ({ Type: 'bind', Source: path, Target: path, ReadOnly: true })), ...folder === null ? [] : [{ Type: 'bind', Source: folder, Target: '/d' }]],
      },
    } });
    if (said === COULD_NOT) return said;
    const one = said.status === 201 ? jsonIn(said.bytes) : 'no';
    if (!isRecord(one)) return 'no';
    const number = String(one.Id);
    try {
      const began = await from.ask({ method: 'POST', target: `/containers/${number}/start`, limit });
      if (began === COULD_NOT || began.status >= 300) return began === COULD_NOT ? began : 'no';
      const ended = await from.ask({ method: 'POST', target: `/containers/${number}/wait`, limit });
      const how = ended === COULD_NOT ? ended : jsonIn(ended.bytes);
      return isRecord(how) && typeof how.StatusCode === 'number' ? how.StatusCode : COULD_NOT;
    } finally { await removes(from, number, REMOVE_MOST); }
  }

  const isUp = async (from: Engine | null) => { const said = from ? await from.ask({ method: 'GET', target: '/_ping', limit: ANSWERS_MOST }) : COULD_NOT; return said !== COULD_NOT && said.status === 200; };
  const runsOf = async () => `${await realOf(home)}/runs`;
  /** A copy has its door at one place for all of its jobs, because a container that waits in it holds that place. */
  const besideOf = (copy: string) => `${copy}.docker`;

  /** Takes away what goes with a job, stops what waits in its copy, and says whether nothing of it is left. */
  async function tidies(from: Engine, job: Omit<Mine, 'made' | 'there'>, made: ReadonlySet<string>, until: number): Promise<boolean> {
    const gone: Box[] = [];
    for (let look = 0; look < LOOKS && clock.awake() < until; look += 1) {
      const boxes = await boxesIn(from, left(until, ASK_MOST));
      if (boxes === COULD_NOT) return false;
      // In this order: a run that has begun since the first look has made none of these.
      const whose: Mine = { ...job, made, there: await runsIn(job.runs) };
      const fates = boxes.map((box) => [box, fateOf(box, whose)] as const);
      const of = (fate: Fate) => fates.filter(([box, one]) => one === fate && (fate !== 'stops' || box.runs)).map(([box]) => box);
      const [go, stop] = [of('goes'), of('stops')];
      if (!go.length && !stop.length) {
        const lists = await besideIn(from, until);
        return lists !== COULD_NOT && clearsBeside(from, lists, (kind, all) => goWith(kind, all, boxes, gone, whose), until);
      }
      gone.push(...go);
      await each(go, (box) => removesAll(from, box, until), until);
      await each(stop, (box) => stops(from, box, until), until);
      // Docker may still take one away by itself, and says so of nobody.
      if (look) await new Promise<void>((resolve) => { clock.ring(LOOKS_AGAIN, resolve); });
    }
    return false;
  }

  return {
    async answers() {
      if (await isUp(await engine())) return true;
      // The person may use another one from now on, and that has another socket.
      known = undefined;
      return false;
    },
    async starts(run) {
      const from = await engine();
      if (!from) return 'no';
      labels = { [LABELS.run]: run, [LABELS.runs]: await runsOf() };
      const how = await helps(from, ['true'], null, HELPER_MOST);
      return how === 0 ? 'yes' : how === COULD_NOT ? how : 'no';
    },
    async door(run, folders, shares, made, said) {
      const isPersons = folders.copy === null;
      const mayGoWithout = isPersons || said !== undefined;
      if (mayGoWithout) {
        const { socket: at, isUnknown } = await socketOf({ ...isPersons && own, ...said }, true);
        if (isUnknown) return 'no door';
        known = at === null ? undefined : Promise.resolve(engineAt(at, clock));
        if (at === null) return COULD_NOT;
      }
      const from = await engine();
      // Whoever has not named Docker waits only a moment for one that does not answer, because the command may not need it.
      const asked = clock.awake();
      if (!from || (mayGoWithout && !await isUp(from))) return mayGoWithout && clock.awake() - asked >= ANSWERS_MOST ? 'no door' : COULD_NOT;
      const none = mayGoWithout ? 'no door' : COULD_NOT;
      const [root, socket, runs] = [await realOf(home), await realOf(from.socket), await runsOf()];
      const [copy, folder, tmp] = [folders.copy && await realOf(folders.copy), folders.folder && await realOf(folders.folder), await realOf(folders.tmp)];
      // A worker that was killed had no end, so the next one on the copy makes up for it. What cannot go now is only in the way.
      const kept = shares.stay ? { shares: shares.volumes } : {};
      const clears = (most: number) => tidies(from, { run, runs, copy, folder, tmp, began: Infinity, ...kept }, new Set(), clock.awake() + most);
      if (!mayGoWithout) await clears(CLEAR_MOST);
      // Whoever has answered the first question is only slow, and gets its time for the others.
      const info = await isRootless(from, mayGoWithout ? ANSWERS_MOST : ASK_MOST);
      if (mayGoWithout && info !== COULD_NOT) await clears(ANSWERS_MOST);
      const boxes = info === COULD_NOT ? info : await boxesIn(from);
      const beside = boxes === COULD_NOT ? boxes : await besideIn(from);
      const began = Math.floor(clock.now() / 1_000) * 1_000;
      if (info === COULD_NOT || boxes === COULD_NOT || beside === COULD_NOT) return none;
      const isAlone = folders.copy === null || folders.copy.startsWith(`${home}/runs/`);
      const path = isAlone || folders.copy === null ? inRun(`${home}/runs`, run, 'docker') : besideOf(folders.copy);
      // It has left its door too, or Docker has made a folder there for a container that was started without one.
      try { await remove(path); } catch (error) { if (codeOf(error)) return none; throw error; }
      const ground: Ground = {
        rootless: info.rootless, cores: info.holds ? await ownCores() : null, door: await realOf(path), sockets: [...new Set([from.socket, socket, ...USUAL])],
        open: [copy, folder, tmp].filter((one) => one !== null),
        closed: [socket, await realOf(info.data), ...['runs', 'copies', 'stores', 'packages'].map((name) => `${root}/${name}`), ...own.XDG_RUNTIME_DIR ? [await realOf(own.XDG_RUNTIME_DIR)] : [], ...CLOSED, ...info.rootless ? [] : CLOSED_WITH_RIGHTS],
      };
      door = await hangs({ engine: from, path, run, runs, folders: { copy, folder, tmp }, ground, boxes, ...beside, place: placeOf, shares, onlyNotes: mayGoWithout, made });
      if (!door) return none;
      mine = { run, runs, copy, folder, tmp, began, ...kept };
      through = engineAt(path, clock);
      return { path };
    },
    carries: () => isUp(through ?? null),
    async clear() {
      const from = await engine();
      if (!from) return COULD_NOT;
      if (!door || !mine) return 'cleared';
      const until = clock.awake() + CLEAR_MOST;
      const isShut = Promise.withResolvers<boolean>();
      const quiet = clock.ring(MAKING_MOST, () => isShut.resolve(false));
      void door.shut().then(() => isShut.resolve(true));
      // What it still makes carries the labels of this job, and the next one on the copy finds it.
      const isDoneMaking = await isShut.promise;
      quiet();
      return await tidies(from, mine, door.made, until) && isDoneMaking ? 'cleared' : COULD_NOT;
    },
    async ends({ run, noted, isTaken }) {
      const from = await engine();
      if (!from) return COULD_NOT;
      const its = { run, runs: await runsOf() };
      const left = noted === null ? nameOnly(its)
        : { ...its, copy: noted.copy && await placed(noted.copy), folder: noted.folder && await realOf(noted.folder), tmp: await placed(noted.tmp), began: noted.began, isTaken };
      return await tidies(from, left, new Set(), clock.awake() + CLEAR_MOST) ? 'done' : COULD_NOT;
    },
    async takeBack(folder) {
      const from = await engine();
      const info = from ? await isRootless(from) : COULD_NOT;
      if (!from || info === COULD_NOT) return COULD_NOT;
      // A job can have put a link in the place of its copy, and would get whatever that leads to.
      const real = await realOf(folder);
      if (real !== `${await realOf(dirname(folder))}/${basename(folder)}` || !(await isThere(real)) || !(await lstat(real)).isDirectory()) return COULD_NOT;
      // Without rights of its own Docker knows this account as number 0.
      const whose = info.rootless ? '0:0' : `${process.getuid?.()}:${process.getgid?.()}`;
      for (const words of [['chown', '-R', '-h', whose, '/d'], ['chmod', '-R', 'u+rwX', '/d']]) if (await helps(from, words, real, TAKE_BACK_MOST) !== 0) return COULD_NOT;
      return 'done';
    },
    async forget(folder) {
      await remove(besideOf(folder));
      const from = await engine();
      const boxes = from ? await boxesIn(from) : COULD_NOT;
      if (!from || boxes === COULD_NOT) return COULD_NOT;
      const [of, until] = [{ copy: await realOf(folder), runs: await runsOf() }, clock.awake() + CLEAR_MOST];
      const [go, stay] = [boxes.filter((box) => goesWithCopy(box, of)), boxes.filter((box) => !goesWithCopy(box, of))];
      if (!await each(go, (box) => removesAll(from, box, until), until)) return COULD_NOT;
      const beside = await besideIn(from, until);
      return beside !== COULD_NOT && await clearsBeside(from, beside, (kind, all) => besideCopy(kind, all, stay, of), until) ? 'done' : COULD_NOT;
    },
  };
}
