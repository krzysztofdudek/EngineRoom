// The door between a job and its Docker. It reads each request, writes it anew and passes on what is allowed, so Docker never
// hears a word that was not judged. A connection becomes another one only when Docker itself says that it has.
import { doorAt, type Wire } from '../../../careful/wires.ts';
import { isContainerNumber, type ContainerNumber, type Mark } from '../../../shared/domain/texts.ts';
import { askedFor, isRecord, meantBy, narrowedTo, targetOf, type Meant, type Refusal } from '../../domain/asked.ts';
import { isMade, isOfCopy, isOfJobs, LABELS, labelsOf, ownPrefix, placesOf, type Box, type Folders, type Labels, type Named } from '../../domain/boxes.ts';
import { buildIn, connectedBy, containerFor, execFor, hasTakenOver, imageFor, isFolder, limitsFor, networkFor, OF_ALL, sharedFor, volumeFor, type Asks, type Ground, type Place } from '../../domain/granted.ts';
import { notedBox, withLabels } from '../../domain/noted.ts';
import { headOf, passedOf, requestOf, type Headers, type Request } from '../../domain/talk.ts';
import type { Shares } from '../../ports/docker.ts';
import { headFrom, jsonIn, numberOfImage, type Engine, type Said } from './engine.ts';
import { gathered, linesOf, readsOf, send, write, type Reads } from './reads.ts';

const HEAD_MOST = 64_000;
/** The largest question that is judged by what stands in it. */
const JSON_MOST = 4_000_000;
/** What is refused is read to its end, up to here, so that the program hears why. */
const REFUSED_MOST = 100_000_000;
/** More connections than any program needs at once. */
const DOORS_MOST = 500;
const ASK_MOST = 60_000;
/** Docker may have to fetch something first. */
const MAKE_MOST = 600_000;
const COULD_NOT = 'could not ask';
const STATUS: Readonly<Record<string, number>> = { 'not-understood': 400, 'not-its-own': 404, 'could not ask': 502 };
const [REFUSED, IN_USE] = [403, 409];
/** A volume without a name of its own gets such a one from Docker. */
const NO_NAME = /^[0-9a-f]{64}$/;
const RAW = /^application\/vnd\.docker\.(raw|multiplexed)-stream/;
const AS_JSON: Headers = [['content-type', 'application/json']];
const BECOMES = ['tcp', 'h2c'];
const versionOf = ({ path: [first = ''] }: Meant) => /^v1\.\d+$/.test(first) ? `/${first}` : '';

/** What a job may see here, by its number. Of the volumes only those that carry no label of the job, by their name. */
type Own = { readonly containers: Set<string>; readonly networks: Set<string>; readonly volumes: Set<string> };
export type Behind = {
  readonly engine: Engine; readonly path: string; readonly run: Mark; readonly runs: string; readonly folders: Folders; readonly ground: Ground;
  /** What stands there already, without the networks that every Docker has. */
  readonly boxes: readonly Box[]; readonly networks: readonly Named[]; readonly volumes: readonly Named[];
  place(path: string): Promise<Place>;
  readonly shares: Shares;
  /** It refuses and hides nothing, and only notes what is made. */
  readonly onlyNotes: boolean;
  made(number: ContainerNumber): void;
};
export type Door = {
  /** What Docker has made through it: containers and networks by their number, and volumes without a name. */
  readonly made: ReadonlySet<string>;
  /** Lets nobody in any more, ends every connection, and waits for what Docker is making at this moment. */
  shut(): Promise<void>;
};
type Passed = { readonly target: string; readonly body?: Uint8Array; /** The answer is the news of all, and the job hears its own. */ readonly news?: boolean };
type Turn = Passed | Said | Refusal;

export async function hangs({ engine, path, run, runs, folders, ground, boxes, networks, volumes, place, shares, onlyNotes, made: tellsOf }: Behind): Promise<Door | undefined> {
  const own: Own = { containers: new Set(), networks: new Set(), volumes: new Set() };
  /** Volumes that every job here gets that names them, by what Docker calls them. */
  const stays: ReadonlySet<string> = new Set(shares.stay ? shares.volumes : []);
  const prefix = ownPrefix(run);
  const renamed: ReadonlySet<string> = new Set(shares.stay ? [] : shares.volumes);
  const realOf = (name: string) => renamed.has(name) ? `${prefix}${name}` : name;
  /** An answer in which the job finds the names that it knows. A number in it can be larger than any that JSON brings through here whole. */
  const asTyped = (said: Said | 'could not ask'): Said | 'could not ask' => said === COULD_NOT || !renamed.size ? said : { ...said, bytes: Buffer.from(Buffer.from(said.bytes).toString('latin1').replaceAll(prefix, ''), 'latin1') };
  /** The names of volumes that were the job's at any time, for the news of them. */
  const wereIts = new Set<string>();
  const [made, execs] = [new Set<string>(), new Set<string>()];
  const told = new Set<string>();
  const making = new Set<Promise<unknown>>();
  const owner = { run, runs, copy: folders.copy };
  const labels = labelsOf(owner);
  const isIts = (some: unknown) => isRecord(some) && isMade(some as Labels, owner);
  for (const box of boxes) if (isOfCopy(box, folders.copy)) {
    own.containers.add(box.number);
    for (const name of box.networks) if (networks.some((one) => one.name === name)) own.networks.add(name);
    for (const name of box.volumes) own.volumes.add(name);
  } else if (isIts(box.labels)) own.containers.add(box.number);
  for (const { name, labels: some } of networks) if (isIts(some)) own.networks.add(name);
  for (const { name, labels: some } of volumes) if (isIts(some) || own.volumes.has(name)) wereIts.add(name);

  const asks = (target: string, version: string) => engine.ask({ method: 'GET', target: `${version}/${target}`, limit: ASK_MOST });
  const tells = (number: string) => { if (isContainerNumber(number) && !told.has(number)) { told.add(number); tellsOf(number); } };
  /** The number of a container or a network, when the job may see it. Without an answer nobody can say that it is not there. */
  async function numberOf(kind: 'containers' | 'networks', name: string, version: string): Promise<string | undefined> {
    if (own[kind].has(name)) return name;
    const said = await asks(`${kind}/${encodeURIComponent(name)}${kind === 'containers' ? '/json' : ''}`, version);
    if (said !== COULD_NOT && said.status === 404) return undefined;
    const one = said !== COULD_NOT && said.status === 200 ? jsonIn(said.bytes) : COULD_NOT;
    if (!isRecord(one) || typeof one.Id !== 'string') return COULD_NOT;
    const number = one.Id;
    return own[kind].has(number) ? number : undefined;
  }
  /** Has Docker make something. It is waited for also when the program has gone, because it will be there all the same. */
  async function makes(target: string, headers: Headers, json: unknown, keeps: (one: Readonly<Record<string, unknown>>, said: Said) => Promise<void> | void): Promise<Said | 'could not ask'> {
    const work = (async () => {
      const said = await engine.ask({ method: 'POST', target, headers, json, limit: MAKE_MOST });
      const one = said !== COULD_NOT && said.status >= 200 && said.status < 300 ? jsonIn(said.bytes) : undefined;
      if (said !== COULD_NOT && isRecord(one)) await keeps(one, said);
      return said;
    })();
    making.add(work);
    try { return await work; } finally { making.delete(work); }
  }
  const wanted = async (json: unknown) => {
    const first = await volumeFor(json, labels, ground, { place });
    return typeof first !== 'string' && stays.has(String(first.body.Name)) ? sharedFor(json, ground, { place }) : first;
  };
  const keepsVolume = (one: Readonly<Record<string, unknown>>) => { if (typeof one.Name === 'string' && isIts(one.Labels)) wereIts.add(one.Name); };
  /**
   * Whose a volume of this name is now. Docker hands one that is there over without a word, whoever made it. `shared`: the job may
   * use it and not take it away. The development container of its copy can hold one that the settings named before and name no more.
   */
  async function whose(name: string, version: string): Promise<'its' | 'shared' | 'free' | 'theirs' | 'could not ask'> {
    const said = await asks(`volumes/${encodeURIComponent(name)}`, version);
    if (said !== COULD_NOT && said.status === 404) return 'free';
    const one = said !== COULD_NOT && said.status === 200 ? jsonIn(said.bytes) : COULD_NOT;
    return !isRecord(one) ? COULD_NOT : stays.has(name) ? isFolder(one.Options) ? 'theirs' : 'shared' : isIts(one.Labels) || (own.volumes.has(name) && NO_NAME.test(name)) ? 'its' : own.volumes.has(name) ? 'shared' : 'theirs';
  }
  async function joins(number: string, version: string): Promise<boolean> {
    const said = await asks(`containers/${number}/json`, version);
    return hasTakenOver(said === COULD_NOT ? said : jsonIn(said.bytes));
  }
  /** Nothing when Docker did not say it. Then nobody can tell which volume a container has only now. */
  async function namesOfVolumes(version: string): Promise<ReadonlySet<string> | undefined> {
    const said = await asks('volumes', version);
    const all = said !== COULD_NOT && said.status === 200 ? jsonIn(said.bytes) : undefined;
    return isRecord(all) ? new Set(Array.isArray(all.Volumes) ? all.Volumes.flatMap((one) => isRecord(one) ? [String(one.Name)] : []) : []) : undefined;
  }
  /** Has Docker make a container of this image, and notes it with the volumes without a name that it gets. `before` are those that were there. */
  async function makesBox(target: string, headers: Headers, body: Readonly<Record<string, unknown>>, version: string, before: ReadonlySet<string> | undefined): Promise<Said | 'could not ask'> {
    const image = await numberOfImage(engine, body.Image, ASK_MOST, version);
    if (image === COULD_NOT) return image;
    return makes(target, headers, { ...body, Labels: { ...body.Labels as Labels, [LABELS.image]: image ?? '' } }, async (one) => {
      const number = String(one.Id);
      own.containers.add(number);
      made.add(number);
      tells(number);
      // A volume without a name gets one only now.
      const said = await asks(`containers/${number}/json`, version);
      const box = said !== COULD_NOT && said.status === 200 ? jsonIn(said.bytes) : undefined;
      for (const mount of isRecord(box) && Array.isArray(box.Mounts) ? box.Mounts : []) {
        const name = isRecord(mount) && mount.Type === 'volume' ? String(mount.Name) : '';
        if (NO_NAME.test(name) && before?.has(name) === false && !stays.has(name)) for (const all of [own.volumes, wereIts, made]) all.add(name);
      }
    });
  }
  const asksIn = (version: string): Asks => ({
    place,
    async isIts(kind, name) { const number = await numberOf(kind, name, version); return number === COULD_NOT ? COULD_NOT : number !== undefined; },
    async volume(name, like) {
      const real = realOf(name);
      let is = await whose(real, version);
      if (is === 'free') {
        const wants = await wanted({ ...like, Name: real });
        if (typeof wants === 'string') return wants;
        await makes([version, 'volumes', 'create'].join('/'), [], wants.body, keepsVolume);
        is = await whose(real, version);
      }
      return is === COULD_NOT ? is : is === 'its' || is === 'shared' ? { name: real } : `volume-of-another ${name}`;
    },
  });

  /** Only what is the job's own of a list, and of a network only the containers that are. */
  function shown(kind: 'containers' | 'networks' | 'volumes', some: unknown): unknown {
    const mine = (one: unknown) => isRecord(one) && (kind === 'volumes' ? stays.has(String(one.Name)) || own.volumes.has(String(one.Name)) || isIts(one.Labels) : own[kind].has(String(one.Id)) || (kind === 'networks' && OF_ALL.includes(String(one.Name))));
    const less = (one: unknown) => isRecord(one) && kind === 'networks' && isRecord(one.Containers) ? { ...one, Containers: Object.fromEntries(Object.entries(one.Containers).filter(([number]) => own.containers.has(number))) } : one;
    if (Array.isArray(some)) return some.filter(mine).map(less);
    if (kind === 'volumes' && isRecord(some) && Array.isArray(some.Volumes)) return { ...some, Volumes: some.Volumes.filter(mine) };
    return less(some);
  }
  async function looked(meant: Meant, kind: 'containers' | 'networks' | 'volumes', name?: string): Promise<Said | 'could not ask'> {
    const query = new URLSearchParams(kind === 'networks' ? meant.query : askedFor(meant.query, kind === 'volumes' ? 'name' : 'volume', realOf));
    // Docker would count those of others too. With a number it shows also what has stopped.
    const most = kind === 'containers' ? Number(query.get('limit')) : 0;
    query.delete('limit');
    if (most > 0) query.set('all', '1');
    const said = await engine.ask({ method: 'GET', target: targetOf({ ...meant, query }, name), limit: ASK_MOST });
    if (said === COULD_NOT || said.status !== 200) return said;
    const some = jsonIn(said.bytes);
    const all = shown(kind, some);
    return some === COULD_NOT ? COULD_NOT : asTyped({ ...said, bytes: Buffer.from(JSON.stringify(most > 0 && Array.isArray(all) ? all.slice(0, most) : all)) });
  }
  /** Whether a line of the news is about something of the job. Docker tells of a thing before it says that it has made it. */
  async function isNews(line: string): Promise<boolean> {
    // One of the ways in which Docker writes them begins each with this sign.
    const one = jsonIn(Buffer.from(line.replace(/^\x1e/, ''), 'latin1'));
    const actor = isRecord(one) && isRecord(one.Actor) ? one.Actor : undefined;
    if (!isRecord(one) || !actor) return false;
    const [id, held] = [String(actor.ID), isRecord(actor.Attributes) ? String(actor.Attributes.container ?? '') : ''];
    const is = () => one.Type === 'image' || (one.Type === 'container' ? own.containers.has(id) : own.containers.has(held) || (one.Type === 'network' ? own.networks.has(id) : one.Type === 'volume' && (wereIts.has(id) || (stays.has(id) && !held))));
    if (!is()) await Promise.allSettled([...making]);
    return is();
  }
  async function* newsIn(pieces: AsyncIterable<Uint8Array | 'gone'>): AsyncGenerator<Uint8Array | 'gone'> {
    for await (const line of linesOf(pieces, JSON_MOST)) if (line === 'gone') yield line; else if (await isNews(line)) yield Buffer.from(`${renamed.size ? line.replaceAll(prefix, '') : line}\n`, 'latin1');
  }

  /** What was there before the command. Where the door only notes, whatever takes such a place is as much the person's as what stood in it. */
  const places = new Set(boxes.filter((box) => !isOfJobs(box)).flatMap(placesOf));
  const makesNetwork = (target: string, headers: Headers, body: unknown) => makes(target, headers, body, (one) => { own.networks.add(String(one.Id)); made.add(String(one.Id)); });
  /** The door of a command in the folder of a person, and of a job on a copy that has not named Docker. */
  async function noted(meant: Meant | Refusal, { target, headers }: Request, json: () => Promise<unknown>): Promise<Turn> {
    const asked = typeof meant === 'object' ? meant.asked : undefined;
    if (typeof meant !== 'object' || !asked) return { target };
    // The older way to build leaves the container of a step that failed.
    if (asked.what === 'builds') { const query = new URLSearchParams(meant.query); query.set('forcerm', '1'); return { target: targetOf({ ...meant, query }) }; }
    // It may be the development container of the copy, which is stopped at the end.
    if (folders.copy !== null && asked.what === 'one' && asked.kind === 'containers' && meant.path.at(-1) === 'start') tells(await numberOf('containers', asked.name, versionOf(meant)) ?? '');
    // In the folder of a person a network is theirs too, and nothing ever takes one away there.
    if (asked.what !== 'makes' || asked.kind === 'execs' || (asked.kind === 'networks' && folders.copy === null)) return { target };
    const wants = await json();
    if (!isRecord(wants)) return 'not-understood';
    if (asked.kind === 'containers' && placesOf({ called: meant.query.getAll('name'), labels: isRecord(wants.Labels) ? wants.Labels as Labels : {} }).some((one) => places.has(one))) return makes(target, headers, wants, (one) => tells(String(one.Id)));
    if (asked.kind === 'containers') return makesBox(target, headers, notedBox(wants, labels, ground), versionOf(meant), await namesOfVolumes(versionOf(meant)));
    if (asked.kind === 'networks') return makesNetwork(target, headers, withLabels(wants, labels));
    // A volume with a name is the person's from the moment that it is there.
    return makes(target, headers, wants.Name ? wants : withLabels(wants, labels), () => {});
  }

  async function judged(meant: Meant, headers: Headers, json: () => Promise<unknown>): Promise<Turn> {
    const { asked, path, query } = meant;
    const version = versionOf(meant);
    const passes = (name?: string, body?: unknown): Passed => ({ target: targetOf(meant, name), ...body !== undefined && { body: Buffer.from(JSON.stringify(body)) } });
    const may = async (name: string) => await numberOf('containers', name, version) ?? 'not-its-own';
    const isNone = (number: string): number is 'not-its-own' | 'could not ask' => number === 'not-its-own' || number === COULD_NOT;
    switch (asked.what) {
      case 'plain': return passes();
      case 'nothing': return { status: 200, headers: AS_JSON, bytes: Buffer.from(JSON.stringify({ SpaceReclaimed: 0 })) };
      case 'none': return 'not-its-own';
      case 'news': return { target: targetOf({ ...meant, query: askedFor(query, 'volume', realOf) }), news: true };
      case 'lists': return looked(meant, asked.kind);
      case 'narrowed': {
        const narrow = narrowedTo(query, `${LABELS.run}=${run}`);
        return narrow === 'not-understood' ? narrow : { target: targetOf({ ...meant, query: narrow }) };
      }
      case 'exec': return execs.has(asked.name) ? passes() : 'not-its-own';
      case 'one': {
        if (asked.kind === 'volumes') {
          const real = realOf(asked.name);
          const is = await whose(real, version);
          if (is !== 'its' && is !== 'shared') return is === COULD_NOT ? is : 'not-its-own';
          if (asked.does === 'looks') return asTyped(await engine.ask({ method: 'GET', target: targetOf(meant, real), limit: ASK_MOST }));
          if (is === 'shared') return `volume-stays ${asked.name}`;
          const said = await engine.ask({ method: 'DELETE', target: targetOf(meant, real), limit: ASK_MOST });
          // From now on anybody can have a volume of this name.
          if (said !== COULD_NOT && said.status < 300) own.volumes.delete(real);
          return asTyped(said);
        }
        if (asked.kind === 'networks') {
          const number = OF_ALL.includes(asked.name) && asked.does === 'looks' ? asked.name : await numberOf('networks', asked.name, version) ?? 'not-its-own';
          return isNone(number) ? number : asked.does === 'looks' ? looked(meant, 'networks', number) : passes(number);
        }
        const number = await may(asked.name);
        if (isNone(number)) return number;
        if (path.at(-1) === 'start') tells(number);
        if (renamed.size && path.at(-1) === 'json') return asTyped(await engine.ask({ method: 'GET', target: targetOf(meant, number), limit: ASK_MOST }));
        // Volumes without a name go with it, and must not when they came from the container of somebody else.
        if (!query.has('v') || !await joins(number, version)) return passes(number);
        const known = new URLSearchParams(query);
        known.delete('v');
        return { target: targetOf({ ...meant, query: known }, number) };
      }
      case 'updates': {
        const number = await may(asked.name);
        const wants = isNone(number) ? number : limitsFor(await json(), ground);
        return typeof wants === 'string' ? wants : passes(number, wants.body);
      }
      case 'connects': {
        const [wants, network] = [connectedBy(await json()), OF_ALL.includes(asked.name) ? asked.name : await numberOf('networks', asked.name, version) ?? 'not-its-own'];
        if (typeof wants === 'string') return wants;
        const number = await may(wants.container);
        return isNone(network) ? network : isNone(number) ? number : passes(network, { ...wants.body, Container: number });
      }
      case 'commits': {
        const names = query.getAll('container');
        const number = names.length === 1 ? await may(names[0] as string) : 'not-its-own';
        if (isNone(number)) return number;
        const wants = imageFor(await json());
        const known = new URLSearchParams(query);
        known.set('container', number);
        return typeof wants === 'string' ? wants : { ...passes(undefined, wants.body), target: targetOf({ ...meant, query: known }) };
      }
      case 'builds': {
        const wants = buildIn(query);
        if (typeof wants === 'string') return wants;
        const number = wants.container !== null ? await may(wants.container) : OF_ALL.includes(wants.network) ? '' : await numberOf('networks', wants.network, version) ?? 'not-its-own';
        if (isNone(number)) return number;
        // The older way to build leaves the container of a step that failed, and nobody would know whose it is.
        const known = new URLSearchParams(query);
        known.set('forcerm', '1');
        return { target: targetOf({ ...meant, query: known }) };
      }
      case 'makes': {
        const target = targetOf(meant);
        if (asked.kind === 'execs') {
          const number = await may(asked.name);
          const wants = isNone(number) ? number : execFor(await json(), ground.rootless);
          return typeof wants === 'string' ? wants : makes(targetOf(meant, number), headers, wants.body, (one) => { execs.add(String(one.Id)); });
        }
        if (asked.kind === 'networks') {
          const wants = networkFor(await json(), labels);
          return typeof wants === 'string' ? wants : makesNetwork(target, headers, wants.body);
        }
        if (asked.kind === 'volumes') {
          const wants = await wanted(await json());
          if (typeof wants === 'string') return wants;
          const name = String(wants.body.Name ?? '');
          const real = realOf(name);
          const is = name ? await whose(real, version) : 'free';
          return is === COULD_NOT ? is : is === 'theirs' ? `volume-of-another ${name}` : asTyped(await makes(target, headers, { ...wants.body, ...name && { Name: real } }, keepsVolume));
        }
        const wants = await containerFor(await json(), labels, ground, asksIn(version));
        // Told that something is not there, a program would fetch the image of the container.
        if (typeof wants === 'string') return wants === 'not-its-own' ? 'not-allowed' : wants;
        // Volumes that it takes over from another container were there before it, also those without a name.
        const takesOver = isRecord(wants.body.HostConfig) && wants.body.HostConfig.VolumesFrom;
        return makesBox(target, headers, wants.body, version, takesOver ? await namesOfVolumes(version) : new Set());
      }
    }
  }

  const answers = (status: number, headers: Headers, stays: boolean, size: number) => headOf(`HTTP/1.1 ${status} ${status < 300 ? 'OK' : 'Refused'}`, [...passedOf(headers), ['content-length', String(size)], ...stays ? [] : [['connection', 'close'] as const]]);
  async function says(wire: Wire, what: Said | Refusal, stays: boolean, method = 'GET'): Promise<boolean> {
    const said = typeof what === 'object' ? what : { status: STATUS[what] ?? (what.startsWith('volume-stays ') ? IN_USE : REFUSED), headers: AS_JSON, bytes: Buffer.from(JSON.stringify({ message: `engine-room: ${what}` })) };
    const none = said.status === 204 || said.status === 304;
    if (none) return await write(wire, headOf(`HTTP/1.1 ${said.status} OK`, passedOf(said.headers))) === 'written' && stays;
    return await write(wire, Buffer.concat([Buffer.from(answers(said.status, said.headers, stays, said.bytes.length), 'latin1'), ...method === 'HEAD' ? [] : [said.bytes]])) === 'written' && stays;
  }
  /** Carries what one side says to the other until it has said all. */
  async function carries(from: Reads, source: Wire, to: Wire): Promise<void> {
    if (await send(to, from.body('open'), 'open') === 'gone') { source.destroy(); to.destroy(); } else to.end();
  }

  /** Passes a request on, and says whether another one can follow on this wire. */
  async function goesOn(wire: Wire, reads: Reads, request: Request, { target, body, news }: Passed, over: boolean): Promise<boolean> {
    const there = await engine.opens();
    if (!there) return says(wire, COULD_NOT, false);
    open.add(there);
    there.once('close', () => { open.delete(there); });
    const [back, length] = [readsOf(there), body ? { bytes: body.length } : request.length];
    const upgrade = over && request.upgrade !== null && BECOMES.includes(request.upgrade.toLowerCase()) ? request.upgrade : null;
    const framing: Headers = length === 'chunked' ? [['transfer-encoding', 'chunked']] : [['content-length', String(length.bytes)]];
    const connection: Headers = upgrade === null ? [['connection', 'close']] : [['connection', 'Upgrade'], ['upgrade', upgrade]];
    let [isSent, isOver] = [false, false];
    let unwatched = () => {};
    try {
      void write(there, headOf(`${request.method} ${target} HTTP/1.1`, [['host', 'docker'], ...passedOf(request.headers), ...body && !request.headers.some(([name]) => name === 'content-type') ? AS_JSON : [], ...framing, ...connection]));
      const pieces = body ? (async function* () { yield body; })() : reads.body(request.length);
      const sent = send(there, pieces, length).then((how) => {
        isSent = how === 'whole';
        // Docker goes on with what it does for a program that is not there any more, until its wire breaks.
        if (!isSent && wire.destroyed) there.destroy();
        else if (isSent && !isOver) unwatched = reads.watch(() => { if (!over || wire.destroyed) there.destroy(); });
      });
      const answer = await headFrom(back, request.method);
      if (answer === COULD_NOT) return await says(wire, COULD_NOT, false, request.method);
      const type = answer.headers.find(([name]) => name === 'content-type')?.[1] ?? '';
      if (over && (upgrade !== null ? answer.status === 101 : answer.status === 200 && answer.length === 'open' && RAW.test(type))) {
        await sent;
        isOver = true;
        unwatched();
        if (!isSent) return false;
        await write(wire, headOf(`HTTP/1.1 ${answer.status} ${upgrade === null ? 'OK' : 'UPGRADED'}`, [...passedOf(answer.headers), ...connection.slice(0, upgrade === null ? 0 : 2)]));
        await Promise.all([carries(reads, wire, there), carries(back, there, wire)]);
        return false;
      }
      if (answer.status === 101) return await says(wire, COULD_NOT, false);
      // From here on Docker only hands over what it has. Whoever has said all may still read, and to whoever is gone the next write fails.
      if (typeof answer.length === 'object') { isOver = true; unwatched(); }
      if (news && answer.status === 200) {
        await write(wire, headOf('HTTP/1.1 200 OK', [...passedOf(answer.headers), ['transfer-encoding', 'chunked'], ['connection', 'close']]));
        await send(wire, newsIn(back.body(answer.length)), 'chunked');
        return false;
      }
      const isLast = answer.length === 'open' || !request.stays || !isSent;
      const how: Headers = answer.length === 'open' ? [] : answer.length === 'chunked' ? [['transfer-encoding', 'chunked']] : answer.status === 204 || answer.status === 304 ? [] : request.method === 'HEAD' ? answer.headers.filter(([name]) => name === 'content-length') : [['content-length', String(answer.length.bytes)]];
      await write(wire, headOf(`HTTP/1.1 ${answer.status} OK`, [...passedOf(answer.headers), ...how, ...isLast ? [['connection', 'close'] as const] : []]));
      return await send(wire, back.body(answer.length), answer.length) === 'whole' && isSent && !isLast;
    } finally { isOver = true; unwatched(); there.destroy(); }
  }

  async function talks(wire: Wire): Promise<void> {
    const reads = readsOf(wire);
    for (let stays = true; stays;) {
      const head = await reads.head(HEAD_MOST);
      if (head === 'gone') break;
      const request = head === 'too-large' ? 'not-understood' : requestOf(head);
      if (request === 'not-understood') { await says(wire, request, false); break; }
      const meant = meantBy(request.method, request.target);
      /** How far the body was read here: not at all, to its end, or it broke off or was too long. */
      let read = 'no' as 'no' | 'whole' | 'broken';
      const goAhead = async () => { if (request.waits) await write(wire, 'HTTP/1.1 100 Continue\r\n\r\n'); };
      const json = async () => {
        await goAhead();
        const bytes = await gathered(reads.body(request.length), JSON_MOST);
        read = typeof bytes === 'string' ? 'broken' : 'whole';
        return typeof bytes === 'string' ? COULD_NOT : bytes.length ? jsonIn(bytes) : undefined;
      };
      const turn = onlyNotes ? await noted(meant, request, json) : typeof meant === 'string' ? meant : await judged(meant, request.headers, json);
      if (typeof turn === 'object' && 'target' in turn) {
        if (read === 'no') await goAhead();
        stays = await goesOn(wire, reads, request, turn, typeof meant === 'object' ? meant.over : request.upgrade !== null);
      } else {
        // Behind a body that was not read to its end nobody knows where the next request begins.
        const isAtEnd = read === 'whole' || (read === 'no' && !request.waits && typeof await gathered(reads.body(request.length), REFUSED_MOST) === 'object');
        stays = await says(wire, turn, request.stays && isAtEnd, request.method) && !wire.destroyed;
      }
    }
    wire.end();
    // Whoever has asked reads the last answer first.
    if (wire.readableEnded) wire.destroy();
  }

  const open = new Set<Wire>();
  const shut = await doorAt(path, (wire) => {
    if (open.size >= DOORS_MOST) { wire.destroy(); return; }
    open.add(wire);
    wire.once('close', () => { open.delete(wire); });
    void talks(wire);
  }, true);
  return shut && {
    made,
    async shut() {
      shut();
      for (const wire of open) wire.destroy();
      await Promise.allSettled([...making]);
    },
  };
}
