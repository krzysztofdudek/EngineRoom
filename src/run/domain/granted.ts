// What a job wants its Docker to make, and what of that it gets. The rule: through its Docker a job reaches no more of the computer
// than by itself. Docker takes a key in any case and the last of two that are the same, so what is passed on is written anew here.
import { isRecord, type Refusal } from './asked.ts';
import { DEVELOPS, isWithin, NO_LABELS, SHARED } from './boxes.ts';

type Fields = Readonly<Record<string, unknown>>;
/** Where a path really leads, and what this account may do there. */
export type Place = { readonly real: string; readonly may: 'write' | 'read' | 'nothing' };
export type Ground = {
  /** Docker has no more rights than this account. */
  readonly rootless: boolean;
  /** So many cores each container gets at most. `null`: nothing holds the job, or this Docker cannot hold a container. */
  readonly cores: number | null;
  /** The folders of the job, also when they lie in a closed one. */
  readonly open: readonly string[];
  /** Nobody gets these, nor a folder in which one of them lies. */
  readonly closed: readonly string[];
  /** Under these names a job means its Docker, and gets the door in place of it. */
  readonly sockets: readonly string[]; readonly door: string;
};
export type Asks = {
  place(path: string): Promise<Place>;
  /** Whether the job may use this one. */
  isIts(kind: 'containers' | 'networks', name: string): Promise<boolean | 'could not ask'>;
  /** What this volume is called at Docker, when the job may use it. One that is not there is made. */
  volume(name: string, like: Fields): Promise<{ readonly name: string } | Refusal>;
};
type Granted = { readonly body: Fields } | Refusal;
/** What a job hears of something that it wants to use, or nothing when it may. */
const unless = (is: boolean | 'could not ask', why: Refusal): Refusal | undefined => is === true ? undefined : is || why;
const isRefusal = (some: unknown): some is Refusal => typeof some === 'string';

const FIRST = ['Image', 'Labels', 'HostConfig', 'NetworkingConfig'] as const;
const HOST = ['Binds', 'Mounts', 'Privileged', 'CapAdd', 'Devices', 'DeviceCgroupRules', 'SecurityOpt', 'MaskedPaths', 'ReadonlyPaths', 'NetworkMode', 'PidMode', 'IpcMode', 'UTSMode', 'UsernsMode', 'CgroupParent', 'VolumeDriver', 'VolumesFrom', 'Links', 'NanoCpus', 'CpuQuota', 'CpuPeriod'] as const;
const MOUNT = ['Type', 'Source', 'Target', 'ReadOnly', 'VolumeOptions'] as const;
/** Networks that every Docker has, and that belong to nobody. */
export const OF_ALL: readonly string[] = ['', 'default', 'bridge', 'host', 'none'];
/** What Docker gives by itself, and what reaches nothing outside the container. */
const HARMLESS = ['AUDIT_WRITE', 'CHOWN', 'DAC_OVERRIDE', 'FOWNER', 'FSETID', 'IPC_LOCK', 'KILL', 'MKNOD', 'NET_ADMIN', 'NET_BIND_SERVICE', 'NET_BROADCAST', 'NET_RAW', 'SETFCAP', 'SETGID', 'SETPCAP', 'SETUID', 'SYS_CHROOT', 'SYS_NICE', 'SYS_PTRACE', 'SYS_RESOURCE'];
const DEVICES = /^\/dev\/(null|zero|full|random|urandom|tty|fuse|kvm|net\/tun|dri(\/[\w-]+)?|snd(\/[\w-]+)?)$/;
const VOLUME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;

/** Docker reads a key without looking at the case of its letters, and two letters of other alphabets count as `s` and `k`. */
const folded = (key: string) => key.toUpperCase().toLowerCase();
/** The same fields, those that are judged under one name each. Nothing when one of them stands there twice. */
function fieldsOf<T extends string>(some: unknown, names: readonly T[]): (Fields & Partial<Record<T, unknown>>) | undefined {
  if (some === null || some === undefined) return {} as Fields & Partial<Record<T, unknown>>;
  if (!isRecord(some)) return undefined;
  const known = new Map<string, string>(names.map((name) => [folded(name), name]));
  const out = new Map<string, unknown>();
  for (const [key, value] of Object.entries(some)) {
    const name = known.get(folded(key)) ?? key;
    if (out.has(name)) return undefined;
    out.set(name, value);
  }
  return Object.fromEntries(out) as Fields & Partial<Record<T, unknown>>;
}
const isTexts = (some: unknown): some is readonly string[] => Array.isArray(some) && some.every((one) => typeof one === 'string');
const isNone = (some: unknown) => some === null || some === undefined;
const isEmpty = (some: unknown) => isNone(some) || (Array.isArray(some) && some.length === 0);
const textsOf = (some: unknown): readonly string[] | undefined => isNone(some) ? [] : isTexts(some) ? some : undefined;
const textOf = (some: unknown): string | undefined => isNone(some) ? '' : typeof some === 'string' ? some : undefined;

/** Docker takes `..` away before it follows a link, and the system does so after it. */
function cleaned(path: string): string {
  const out: string[] = [];
  for (const part of path.split('/')) if (part === '..') out.pop(); else if (part && part !== '.') out.push(part);
  return `/${out.join('/')}`;
}
/** The path that Docker gets for a folder of the computer. */
async function bound(said: string, readsOnly: boolean, ground: Ground, asks: Asks): Promise<string | { readonly why: Refusal }> {
  const path = cleaned(said);
  const { real, may } = await asks.place(path);
  if (real === ground.door || [real, path].some((one) => ground.sockets.includes(one))) return ground.door;
  if (ground.open.some((one) => isWithin(real, one))) return path;
  if (ground.closed.some((one) => isWithin(real, one) || isWithin(one, real))) return { why: 'whole-disk' };
  // A Docker with all rights would do there what this account may not.
  return ground.rootless || may === 'write' || (may === 'read' && readsOnly) ? path : { why: 'whole-disk' };
}

/** Memory, or a disk elsewhere. */
const isNoFolder = (type: string, device: string) => type === 'tmpfs' ? !device.startsWith('/') : ['nfs', 'nfs4', 'cifs'].includes(type) && !/^\/(?!\/)/.test(device);
/** The settings of a volume. One can stand for a folder of the computer, or for a whole disk. */
async function volumeOf(driver: unknown, options: unknown, ground: Ground, asks: Asks): Promise<{ readonly options: Fields } | Refusal> {
  if (!['', 'local', null, undefined].includes(driver as string)) return 'not-offered';
  const given = options ?? {};
  if (!isRecord(given) || !Object.values(given).every((one) => typeof one === 'string')) return 'not-understood';
  const { type = '', device = '', o = '', size, ...more } = given as Readonly<Record<string, string>>;
  if (Object.keys(more).length) return 'not-offered';
  if (!Object.keys(given).length || isNoFolder(type, device)) return { options: given };
  const says = o.split(',');
  if (!['', 'none', 'bind'].includes(type) || !device.startsWith('/') || !(says.includes('bind') || says.includes('rbind'))) return 'whole-disk';
  const to = await bound(device, says.includes('ro'), ground, asks);
  return typeof to === 'string' ? { options: { type, o, device: to, ...size !== undefined && { size } } } : to.why;
}

type HostFields = Fields & Partial<Record<(typeof HOST)[number], unknown>>;
/** What would give a container more of the computer than the job has. A Docker without rights of its own cannot give much. */
function risksOf(host: HostFields, rootless: boolean): Refusal | undefined {
  const [caps, options] = [textsOf(host.CapAdd), textsOf(host.SecurityOpt)];
  const [network, pid, ipc, uts, users, parent, driver] = [host.NetworkMode, host.PidMode, host.IpcMode, host.UTSMode, host.UsernsMode, host.CgroupParent, host.VolumeDriver].map(textOf);
  const devices = host.Devices ?? [];
  if (!caps || !options || [network, pid, ipc, uts, users, parent, driver].includes(undefined) || !['boolean', 'undefined'].includes(typeof (host.Privileged ?? undefined)) || !Array.isArray(devices)) return 'not-understood';
  if (pid === 'host' || uts === 'host' || users === 'host' || parent) return 'whole-computer';
  if (!['', 'local'].includes(driver as string)) return 'not-offered';
  if (rootless) return undefined;
  // The memory that programs share lies in files there, and a container could read those of everybody.
  if (host.Privileged || ipc === 'host' || !isEmpty(host.DeviceCgroupRules) || !isNone(host.MaskedPaths) || !isNone(host.ReadonlyPaths) || options.some((one) => /^systempaths[=:]/i.test(one))) return 'whole-computer';
  const added = caps.map((one) => one.toUpperCase().replace(/^CAP_/, ''));
  if (added.some((one) => !HARMLESS.includes(one)) || (network === 'host' && added.includes('NET_ADMIN'))) return 'whole-computer';
  // The name of a device can stand there in any case too.
  const isSafe = (one: unknown) => { const path = fieldsOf(one, ['PathOnHost'])?.PathOnHost; return typeof path === 'string' && DEVICES.test(path); };
  return devices.every(isSafe) ? undefined : 'whole-computer';
}

/** The folders and volumes of a container, with the door wherever it wants the socket of its Docker. */
async function mounted(host: HostFields, ground: Ground, asks: Asks): Promise<{ readonly binds: readonly string[]; readonly mounts: readonly unknown[] } | Refusal> {
  const [said, wanted] = [textsOf(host.Binds), host.Mounts ?? []];
  if (!said || !Array.isArray(wanted)) return 'not-understood';
  const [binds, mounts]: [string[], unknown[]] = [[], []];
  for (const one of said) {
    const [source = '', to, how = '', ...more] = one.split(':');
    if (to === undefined) { binds.push(one); continue; }
    if (more.length) return 'not-understood';
    if (source.startsWith('/')) {
      const from = await bound(source, how.split(',').includes('ro'), ground, asks);
      if (typeof from !== 'string') return from.why;
      binds.push([from, to, ...how ? [how] : []].join(':'));
    } else {
      if (!VOLUME.test(source)) return 'not-understood';
      const volume = await asks.volume(source, {});
      if (isRefusal(volume)) return volume;
      binds.push([volume.name, to, ...how ? [how] : []].join(':'));
    }
  }
  for (const one of wanted) {
    const mount = fieldsOf(one, MOUNT);
    const source = mount && textOf(mount.Source);
    if (!mount || source === undefined) return 'not-understood';
    if (mount.Type === 'bind') {
      if (!source.startsWith('/')) return 'not-understood';
      const from = await bound(source, mount.ReadOnly === true, ground, asks);
      if (typeof from !== 'string') return from.why;
      mounts.push({ ...mount, Source: from });
    } else if (mount.Type === 'volume') {
      const like = fieldsOf(mount.VolumeOptions, ['DriverConfig', 'Labels']);
      const driver = like && fieldsOf(like.DriverConfig, ['Name', 'Options']);
      if (!driver || (source && !VOLUME.test(source))) return 'not-understood';
      const how = await volumeOf(driver.Name, driver.Options, ground, asks);
      if (isRefusal(how)) return how;
      const volume = source ? await asks.volume(source, { DriverOpts: how.options, Labels: like.Labels ?? {} }) : undefined;
      if (isRefusal(volume)) return volume;
      mounts.push({ ...mount, ...volume && { Source: volume.name }, VolumeOptions: { ...like, DriverConfig: Object.keys(how.options).length ? { Name: 'local', Options: how.options } : null } });
    } else if (mount.Type === 'tmpfs' || mount.Type === 'image') mounts.push(mount);
    else return 'not-offered';
  }
  return { binds, mounts };
}

/** Docker takes a number of cores, or a time in each period, and refuses both at once. Whoever wants no limit gets that of the job. */
function heldTo({ NanoCpus, CpuQuota, CpuPeriod }: Fields, cores: number | null): Fields {
  if (cores === null) return {};
  const [nano, quota, period] = [Number(NanoCpus) || 0, Number(CpuQuota) || 0, Number(CpuPeriod) || 0];
  const least = (wants: number, may: number) => wants > 0 ? Math.min(wants, may) : may;
  if (quota || period) return { CpuQuota: least(quota, Math.floor(cores * (period || 100_000))) };
  return { NanoCpus: least(nano, Math.round(Math.max(0.01, cores) * 1e9)) };
}

const labelled = (labels: unknown, mine: Fields): Fields | undefined => isNone(labels) ? mine : isRecord(labels) ? { ...labels, ...mine } : undefined;

export async function containerFor(wants: unknown, labels: Fields, ground: Ground, asks: Asks): Promise<Granted> {
  // An older Docker also takes what belongs into `HostConfig` when it stands outside of it.
  const first = isRecord(wants) ? fieldsOf(wants, [...FIRST, ...HOST]) : undefined;
  if (!first || HOST.some((name) => Object.hasOwn(first, name))) return 'not-understood';
  const [host, networking, mine] = [fieldsOf(first.HostConfig, HOST), fieldsOf(first.NetworkingConfig, ['EndpointsConfig']), labelled(first.Labels, labels)];
  const ends = networking?.EndpointsConfig ?? {};
  if (!host || !networking || !isRecord(ends) || !mine) return 'not-understood';
  const risk = risksOf(host, ground.rootless);
  if (risk) return risk;

  const [from, links] = [textsOf(host.VolumesFrom), textsOf(host.Links)];
  if (!from || !links) return 'not-understood';
  const modes = [host.NetworkMode, host.PidMode, host.IpcMode].map((mode) => textOf(mode) ?? '');
  const containers = [...modes.filter((mode) => mode.startsWith('container:')).map((mode) => mode.slice('container:'.length)), ...[...from, ...links].map((one) => one.split(':')[0] ?? '')];
  for (const name of containers) { const why = unless(await asks.isIts('containers', name), 'not-its-own'); if (why) return why; }
  const points = Object.entries(ends).map(([name, end]) => [name, fieldsOf(end, ['NetworkID'])] as const);
  if (points.some(([, end]) => !end)) return 'not-understood';
  const [network = ''] = modes;
  const networks = [...network.startsWith('container:') ? [] : [network], ...points.flatMap(([name, end]) => [name, textOf(end?.NetworkID) ?? '\0'])];
  for (const name of networks) { const why = OF_ALL.includes(name) ? undefined : unless(await asks.isIts('networks', name), 'not-its-own'); if (why) return why; }

  const lies = await mounted(host, ground, asks);
  if (isRefusal(lies)) return lies;
  return { body: {
    ...first, Labels: { [DEVELOPS]: '', ...mine },
    HostConfig: { ...host, ...heldTo(host, ground.cores), ...!isNone(host.Binds) && { Binds: lies.binds }, ...!isNone(host.Mounts) && { Mounts: lies.mounts } },
    ...first.NetworkingConfig ? { NetworkingConfig: { ...networking, EndpointsConfig: Object.fromEntries(points) } } : {},
  } };
}

export function networkFor(wants: unknown, labels: Fields): Granted {
  const first = isRecord(wants) ? fieldsOf(wants, ['Labels', 'Driver', 'Scope', 'ConfigFrom']) : undefined;
  const mine = first && labelled(first.Labels, labels);
  if (!mine) return 'not-understood';
  // Any other kind takes a network card of the computer.
  return ['', 'default', 'bridge', undefined, null].includes(first.Driver as string) && !(isRecord(first.ConfigFrom) && Object.values(first.ConfigFrom).some(Boolean)) ? { body: { ...first, Labels: mine } } : 'not-offered';
}

const withoutLabels = <L>(labels: L, names: readonly string[]) => isRecord(labels) ? Object.fromEntries(Object.entries(labels).filter(([name]) => !names.includes(name))) : labels;
export async function volumeFor(wants: unknown, labels: Fields, ground: Ground, asks: Pick<Asks, 'place'>): Promise<Granted> {
  const first = isRecord(wants) ? fieldsOf(wants, ['Labels', 'Name', 'Driver', 'DriverOpts', 'ClusterVolumeSpec']) : undefined;
  const mine = first && labelled(withoutLabels(first.Labels, [SHARED]), labels);
  const name = first && textOf(first.Name);
  if (!mine || name === undefined || (name && !VOLUME.test(name))) return 'not-understood';
  if (first.ClusterVolumeSpec) return 'not-offered';
  const how = await volumeOf(first.Driver, first.DriverOpts, ground, asks as Asks);
  return isRefusal(how) ? how : { body: { ...first, DriverOpts: how.options, Labels: mine } };
}

/**
 * Whether a volume, as Docker describes it or is told to make it, can be a folder or a disk of the computer under another name. An overlay
 * names its folders among its options, and other kinds may do so too, so only what is known to be none is none.
 */
export const isFolder = (options: unknown): boolean => isRecord(options) && Object.keys(options).some((one) => one !== 'size') && !isNoFolder(String(options.type ?? ''), String(options.device ?? ''));
/** One that jobs share and that stays. It says of no job that it is theirs, and stands for no folder, because that could go with a job. */
export async function sharedFor(wants: unknown, ground: Ground, asks: Pick<Asks, 'place'>): Promise<Granted> {
  const got = await volumeFor(wants, {}, ground, asks);
  if (isRefusal(got)) return got;
  const { DriverOpts: options, Labels: labels } = got.body as { readonly DriverOpts: Fields; readonly Labels: Fields };
  if (isFolder(options)) return 'not-offered';
  return { body: { ...got.body, Labels: { ...withoutLabels(labels, Object.keys(NO_LABELS)), [SHARED]: 'true' } } };
}

/** An image that is made of a container. What it takes along of the labels would make every container of it a job's. */
export function imageFor(wants: unknown): Granted {
  const first = fieldsOf(wants, ['Labels']);
  const labels = first && labelled(first.Labels, NO_LABELS);
  return labels ? { body: { ...first, Labels: labels } } : 'not-understood';
}

/** Whether a container, as Docker describes it, has taken over the volumes of another one. Docker would delete those with it that have no name. */
export const hasTakenOver = (box: unknown): boolean => !isRecord(box) || !isRecord(box.HostConfig) || !isEmpty(box.HostConfig.VolumesFrom);

/** The program that starts beside those of a container. */
export function execFor(wants: unknown, rootless: boolean): Granted {
  const first = isRecord(wants) ? fieldsOf(wants, ['Privileged']) : undefined;
  if (!first) return 'not-understood';
  return first.Privileged && !rootless ? 'whole-computer' : { body: first };
}
/** Other limits for a container that runs. */
export function limitsFor(wants: unknown, { rootless, cores }: Pick<Ground, 'rootless' | 'cores'>): Granted {
  const first = isRecord(wants) ? fieldsOf(wants, HOST) : undefined;
  if (!first) return 'not-understood';
  const risk = risksOf(first, rootless);
  return risk ?? { body: first.NanoCpus || first.CpuQuota || first.CpuPeriod ? { ...first, ...heldTo(first, cores) } : first };
}
/** The container that is brought into a network or taken out of it. */
export function connectedBy(wants: unknown): { readonly body: Fields; readonly container: string } | Refusal {
  const first = isRecord(wants) ? fieldsOf(wants, ['Container']) : undefined;
  return typeof first?.Container === 'string' && first.Container ? { body: first, container: first.Container } : 'not-understood';
}
/** The network of a build stands in its question. */
export function buildIn(query: URLSearchParams): { readonly container: string | null; readonly network: string } | Refusal {
  const [networks, parents] = [query.getAll('networkmode'), query.getAll('cgroupparent')];
  if (networks.length > 1) return 'not-understood';
  if (parents.some(Boolean)) return 'whole-computer';
  const [network = ''] = networks;
  return network.startsWith('container:') ? { container: network.slice('container:'.length), network: '' } : { container: null, network };
}
