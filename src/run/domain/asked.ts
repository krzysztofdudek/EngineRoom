// What a job may ask its Docker for. What does not stand here is refused, a new word of Docker too.

/** `not-its-own` belongs to somebody else, or is not there at all: a job does not learn which. `not-allowed` is said when a container shall use such a one. Of a volume the job hears the name, because a project often gives it a fixed one. `volume-stays`: its jobs share it, and none of them takes it away. */
export type Refusal = 'not-understood' | 'not-offered' | 'not-its-own' | 'not-allowed' | 'whole-disk' | 'whole-computer' | 'could not ask' | `volume-of-another ${string}` | `volume-stays ${string}`;
export type Kind = 'containers' | 'networks' | 'volumes';
/** What is done to one of them. Whoever `ends` one takes it from everybody who works with it. */
type Does = 'looks' | 'uses' | 'ends';
export type Asked =
  /** Nothing in it belongs to anybody, or it belongs to everybody, as images do. */
  | { readonly what: 'plain' }
  /** It would take from everybody what belongs to everybody. Nothing of it is the job's alone, so nothing goes. */
  | { readonly what: 'nothing' }
  | { readonly what: 'one'; readonly kind: Kind; readonly name: string; readonly does: Does }
  | { readonly what: 'lists'; readonly kind: Kind }
  | { readonly what: 'makes'; readonly kind: Kind | 'execs'; /** The container in which a program starts. */ readonly name: string }
  | { readonly what: 'exec'; readonly name: string }
  | { readonly what: 'connects'; readonly name: string }
  | { readonly what: 'updates'; readonly name: string }
  | { readonly what: 'commits' }
  | { readonly what: 'builds' }
  /** Everything of a kind at once. Docker is told to keep to this job. */
  | { readonly what: 'narrowed' }
  /** The news of all, of which the job hears its own. */
  | { readonly what: 'news' }
  /** A kind that no job has here. A program that looks for a name among all kinds goes on to the next one. */
  | { readonly what: 'none' };
export type Meant = {
  readonly asked: Asked;
  /** The path as it is passed on, in its parts, with that of the name. */
  readonly path: readonly string[]; readonly at: number;
  readonly query: URLSearchParams;
  /** Docker may make another connection out of this one. */
  readonly over: boolean;
};

const CONTAINER = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const IMAGE = /^[\w][\w.:@/-]*$/;
/** The way to an image in a question, or nothing when that is no name of one. */
export const wayToImage = (name: unknown): string | undefined => typeof name === 'string' && IMAGE.test(name) && name.split('/').every((part) => /[^.]/.test(part)) ? ['images', name, 'json'].join('/') : undefined;
/** One name of anything in a path, and `*` one that may hold a slash, as that of an image does. */
const [ONE, DEEP] = [':', '*'];

type Row = readonly [methods: string, path: string, asked: (name: string) => Asked, over?: 'over'];
const plain = (): Asked => ({ what: 'plain' });
const one = (kind: Kind, does: Does) => (name: string): Asked => ({ what: 'one', kind, name, does });
const lists = (kind: Kind) => (): Asked => ({ what: 'lists', kind });
const makes = (kind: Kind | 'execs') => (name: string): Asked => ({ what: 'makes', kind, name });
const nothing = (): Asked => ({ what: 'nothing' });
const narrowed = (): Asked => ({ what: 'narrowed' });
const [LOOKS, USES, ENDS] = (['looks', 'uses', 'ends'] as const).map((does) => one('containers', does)) as [Row[2], Row[2], Row[2]];

const ROWS: readonly Row[] = [
  ['GET HEAD', '_ping', plain], ['GET', 'version', plain], ['GET', 'info', plain], ['POST', 'auth', plain],
  ['GET', 'events', () => ({ what: 'news' })],
  ...['services/:', 'tasks/:', 'nodes/:', 'secrets/:', 'configs/:', 'plugins/*/json'].map((path): Row => ['GET', path, () => ({ what: 'none' })]),
  ['GET', 'containers/json', lists('containers')], ['POST', 'containers/create', makes('containers')], ['POST', 'containers/prune', narrowed],
  ...['json', 'top', 'logs', 'changes', 'stats', 'export'].map((word): Row => ['GET', `containers/:/${word}`, LOOKS]),
  ['GET HEAD', 'containers/:/archive', LOOKS], ['PUT', 'containers/:/archive', USES],
  ...['start', 'resize', 'wait'].map((word): Row => ['POST', `containers/:/${word}`, USES]),
  ['POST', 'containers/:/attach', USES, 'over'], ['POST', 'containers/:/exec', makes('execs')],
  ...['stop', 'restart', 'kill', 'pause', 'unpause', 'rename'].map((word): Row => ['POST', `containers/:/${word}`, ENDS]),
  ['POST', 'containers/:/update', (name) => ({ what: 'updates', name })], ['DELETE', 'containers/:', ENDS],
  ['GET', 'exec/:/json', (name) => ({ what: 'exec', name })], ['POST', 'exec/:/resize', (name) => ({ what: 'exec', name })], ['POST', 'exec/:/start', (name) => ({ what: 'exec', name }), 'over'],
  ['GET', 'networks', lists('networks')], ['POST', 'networks/create', makes('networks')], ['POST', 'networks/prune', narrowed],
  ['GET', 'networks/:', one('networks', 'looks')], ['DELETE', 'networks/:', one('networks', 'ends')],
  ...['connect', 'disconnect'].map((word): Row => ['POST', `networks/:/${word}`, (name) => ({ what: 'connects', name })]),
  ['GET', 'volumes', lists('volumes')], ['POST', 'volumes/create', makes('volumes')], ['POST', 'volumes/prune', narrowed],
  ['GET', 'volumes/:', one('volumes', 'looks')], ['DELETE', 'volumes/:', one('volumes', 'ends')],
  ['POST', 'commit', () => ({ what: 'commits' })],
  // Every job of an account shares its images. One may bring them, and none takes them from the others.
  ['GET', 'images/json', plain], ['GET', 'images/search', plain], ['GET', 'images/get', plain], ['POST', 'images/create', plain], ['POST', 'images/load', plain],
  ...['json', 'history', 'get', 'attestations'].map((word): Row => ['GET', `images/*/${word}`, plain]),
  ...['tag', 'push'].map((word): Row => ['POST', `images/*/${word}`, plain]), ['GET', 'distribution/*/json', plain],
  ['POST', 'images/prune', nothing], ['POST', 'build/prune', nothing],
  ['POST', 'build', () => ({ what: 'builds' })], ['POST', 'build/cancel', plain], ['POST', 'session', plain, 'over'], ['POST', 'grpc', plain, 'over'],
];

/** The parts of a path, with whatever a name holds in the place of `*`. */
function matches(pattern: string, path: readonly string[]): { readonly name: string; readonly at: number; readonly path: readonly string[] } | undefined {
  const wanted = pattern.split('/');
  const deep = wanted.indexOf(DEEP);
  const parts = deep < 0 ? path : path.length < wanted.length ? [] : [...path.slice(0, deep), path.slice(deep, path.length - (wanted.length - deep - 1)).join('/'), ...path.slice(path.length - (wanted.length - deep - 1))];
  if (parts.length !== wanted.length) return undefined;
  const at = wanted.findIndex((part) => part === ONE || part === DEEP);
  const name = parts[at] ?? '';
  if (!wanted.every((part, index) => index === at || part === parts[index]) || (at >= 0 && !(deep < 0 ? CONTAINER : IMAGE).test(name))) return undefined;
  return { name, at, path: parts };
}

export function meantBy(method: string, target: string): Meant | Refusal {
  const cut = target.indexOf('?');
  const [road, question] = cut < 0 ? [target, ''] : [target.slice(0, cut), target.slice(cut + 1)];
  let path: readonly string[];
  try { path = decodeURIComponent(road).slice(1).split('/'); } catch { /* A broken sign in a path is nothing that a program means. */ return 'not-understood'; }
  if (path.some((part) => part === '' || part === '.' || part === '..')) return 'not-understood';
  const version = /^v1\.\d{1,3}$/.test(path[0] ?? '') ? path.slice(0, 1) : [];
  for (const [methods, pattern, asked, over] of ROWS) {
    if (!methods.split(' ').includes(method)) continue;
    const found = matches(pattern, path.slice(version.length));
    if (!found) continue;
    const query = new URLSearchParams(question);
    // A state of a container that was saved lies wherever the question says.
    if (query.has('checkpoint') || query.has('checkpoint-dir')) return 'not-offered';
    return { asked: asked(found.name), path: [...version, ...found.path], at: version.length + found.at, query, over: over === 'over' };
  }
  return 'not-offered';
}

/** The same question with another name in it, so that Docker looks for exactly what was judged. */
export function targetOf({ path, at, query }: Pick<Meant, 'path' | 'at' | 'query'>, name?: string): string {
  const parts = path.map((part, index) => (index === at && name !== undefined ? name : part).split('/').map(encodeURIComponent).join('/').replaceAll('%3A', ':').replaceAll('%40', '@'));
  return `/${parts.join('/')}${query.size ? `?${query}` : ''}`;
}

/** Keeps a question about all of a kind to those that carry this label. */
export function narrowedTo(query: URLSearchParams, label: string): URLSearchParams | 'not-understood' {
  const said = query.getAll('filters');
  if (said.length > 1) return 'not-understood';
  let filters: unknown;
  try { filters = JSON.parse(said[0] || '{}'); } catch { /* Docker would not understand it either. */ return 'not-understood'; }
  if (!isRecord(filters)) return 'not-understood';
  const mine = filters.label ?? [];
  const labels = Array.isArray(mine) ? mine : isRecord(mine) ? Object.entries(mine).filter(([, is]) => is === true).map(([name]) => name) : undefined;
  if (!labels?.every((one) => typeof one === 'string')) return 'not-understood';
  // Docker knows two ways to write them, and takes only one at a time.
  const others = Object.entries(filters).filter(([name]) => name !== 'label').map(([name, some]) => [name, isRecord(some) ? Object.keys(some).filter((one) => some[one] === true) : some]);
  const out = new URLSearchParams(query);
  out.set('filters', JSON.stringify({ ...Object.fromEntries(others), label: [...labels, label] }));
  return out;
}

/** The same question with other names in it, where it asks for volumes by their name. */
export function askedFor(query: URLSearchParams, field: 'name' | 'volume', real: (name: string) => string): URLSearchParams {
  let filters: unknown;
  try { filters = JSON.parse(query.get('filters') ?? ''); } catch { /* Docker says itself what is wrong with it. */ return query; }
  if (!isRecord(filters) || filters[field] === undefined) return query;
  const named = (one: unknown) => typeof one === 'string' ? one.replace(/^(\^?)([\w.-]+)(\$?)$/, (_, from: string, name: string, to: string) => `${from}${real(name)}${to}`) : one;
  const some = filters[field];
  const out = new URLSearchParams(query);
  out.set('filters', JSON.stringify({ ...filters, [field]: Array.isArray(some) ? some.map(named) : isRecord(some) ? Object.fromEntries(Object.entries(some).map(([name, is]) => [named(name), is])) : some }));
  return out;
}

export const isRecord = (some: unknown): some is Readonly<Record<string, unknown>> => typeof some === 'object' && some !== null && !Array.isArray(some);
