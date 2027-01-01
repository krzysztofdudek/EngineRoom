// The disk of an invented person, with repositories on it. Numbers have the length of those of Git, and the same files have the same one.
import { isCommitNumber, isMark, type CommitNumber, type Mark } from '../../src/shared/domain/texts.ts';
import { given } from '../worlds/one-job.ts';

/** A link `leads` somewhere, and nobody can read what is `shut`. */
export type Thing = { readonly text: string; readonly runs?: boolean; readonly leads?: string; readonly shut?: boolean };
export type Files = ReadonlyMap<string, Thing>;
export type Commit = { readonly files: Files; readonly parent: CommitNumber | null };
export type Repository = {
  head: CommitNumber | null; branch: string | null; readonly branches: Map<string, CommitNumber>; remotes: readonly (readonly [name: string, url: string])[];
  /** Files that Git knows although a `.gitignore` names them. */
  readonly staged: Set<string>;
  /** For a further working copy: the folder of the repository itself, whose addresses and branches it has. */
  readonly main?: string;
};
export type Kept = { readonly refs: ReadonlyMap<string, CommitNumber>; readonly at: number };
export type Person = {
  /** Every file by its whole path. */
  readonly files: Map<string, Thing>;
  /** By the folder in which each lies. */
  readonly repositories: Map<string, Repository>;
  readonly commits: Map<CommitNumber, Commit>;
  /** What `ssh` makes of a host. */
  readonly hosts: Map<string, string>;
  /** Git will not say whose these folders are. */
  readonly unsure: Set<string>;
  readonly pictures: Map<string, Kept>;
  readonly clean: Map<string, Set<CommitNumber>>;
  readonly bundles: Map<string, readonly CommitNumber[]>;
  readonly packed: Map<string, Files>;
  /** What was packed under which rules. */
  readonly looked: Set<string>;
  /** Happens between two looks at a folder. */
  meanwhile: (() => void) | null;
  /** Somebody looks through a project or packs one. */
  hasTurn: boolean;
  room: boolean;
};
export const personOf = (): Person => ({ files: new Map(), repositories: new Map(), commits: new Map(), hosts: new Map(), unsure: new Set(), pictures: new Map(), clean: new Map(), bundles: new Map(), packed: new Map(), looked: new Set(), meanwhile: null, hasTurn: false, room: true });

/** The same text gives the same digits. */
export function digits(text: string, length: number): string {
  let out = '';
  for (let seed = 1; out.length < length; seed += 1) {
    let hash = 0x811c9dc5 ^ Math.imul(seed, 0x9e3779b1);
    for (let at = 0; at < text.length; at += 1) hash = Math.imul(hash ^ text.charCodeAt(at), 0x01000193);
    hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
    out += ((hash ^ (hash >>> 13)) >>> 0).toString(16).padStart(8, '0');
  }
  return out.slice(0, length);
}
export const markOf = (text: string): Mark => given(isMark, digits(text, 24));
export const numberOf = (what: string): CommitNumber => given(isCommitNumber, digits(what, 40));
/** A file has the same one wherever it lies, whether it can be run or not. */
export const blobOf = ({ leads, text }: Thing): CommitNumber => numberOf(`blob ${leads ?? text}`);
export const treeOf = (files: Files): CommitNumber => numberOf(`tree ${JSON.stringify([...files].toSorted(([a], [b]) => a < b ? -1 : 1))}`);
export function commit(person: Person, files: Files, parent: CommitNumber | null, said = ''): CommitNumber {
  const number = numberOf(`commit ${treeOf(files)} ${parent} ${said}`);
  person.commits.set(number, { files, parent });
  return number;
}
export const linesBack = (person: Person, from: readonly CommitNumber[]): ReadonlySet<CommitNumber> => {
  const out = new Set<CommitNumber>();
  for (const one of from) for (let at: CommitNumber | null = one; at && !out.has(at); at = person.commits.get(at)?.parent ?? null) if (person.commits.has(at)) out.add(at);
  return out;
};

const isIn = (path: string, folder: string) => path === folder || path.startsWith(folder === '/' ? '/' : `${folder}/`);
export const folderAt = (person: Person, path: string) => [...person.files.keys(), ...person.repositories.keys()].some((one) => one !== path && isIn(one, path)) || person.repositories.has(path);
/** Follows links, also those of the folders on the way. */
export function leadsTo(person: Person, path: string, deep = 0): string | null {
  const parts = path.split('/').filter((name) => name !== '' && name !== '.');
  let at = '';
  for (const [place, part] of parts.entries()) {
    if (part === '..') { at = at.slice(0, Math.max(0, at.lastIndexOf('/'))); continue; }
    at = `${at}/${part}`;
    const leads = person.files.get(at)?.leads;
    if (leads === undefined) continue;
    if (deep > 9) return null;
    return leadsTo(person, [leads.startsWith('/') ? leads : `${at.slice(0, at.lastIndexOf('/'))}/${leads}`, ...parts.slice(place + 1)].join('/'), deep + 1);
  }
  return at === '' ? '/' : person.files.has(at) || folderAt(person, at) || person.repositories.has(at.replace(/\/\.git$/, '')) ? at : null;
}
/** A name longer than a disk takes, a way through a file, or one round in links. */
export function isNoPath(person: Person, path: string): boolean {
  const parts = path.split('/').filter((name) => name !== '');
  if (parts.some((name) => name.length > 255)) return true;
  return parts.some((_, place) => {
    const at = `/${parts.slice(0, place + 1).join('/')}`;
    if (person.files.get(at)?.leads !== undefined) { const seen = new Set<string>(); for (let one: string | undefined = at; one !== undefined;) { if (seen.has(one)) return true; seen.add(one); const leads: string | undefined = person.files.get(one)?.leads; one = leads?.startsWith('/') ? leads : leads && `${one.slice(0, one.lastIndexOf('/'))}/${leads}`; } }
    return place < parts.length - 1 && person.files.has(leadsTo(person, at) ?? '');
  });
}
export const mainOf = (person: Person, top: string): string => person.repositories.get(top)?.main ?? top;
export const repositoryOf = (person: Person, path: string): string | null => [...person.repositories.keys()].filter((top) => isIn(path, top)).toSorted((a, b) => b.length - a.length)[0] ?? null;

/** Each line of a `.gitignore` in the root names files or folders, wherever they lie. */
export function isIgnored(person: Person, top: string, name: string): boolean {
  const said = (person.files.get(`${top}/.gitignore`)?.text ?? '').split('\n').filter((line) => line !== '');
  return !person.repositories.get(top)?.staged.has(name) && name.split('/').some((one) => said.includes(one));
}
export function filesBelow(person: Person, folder: string, takes: (name: string) => boolean = () => true): Map<string, Thing> {
  const out = new Map<string, Thing>();
  for (const [path, thing] of person.files) {
    const name = path.slice(folder.length + 1);
    if (path !== folder && isIn(path, folder) && ![...person.repositories.keys()].some((top) => top !== folder && isIn(top, folder) && isIn(path, top)) && takes(name)) out.set(name, thing);
  }
  return out;
}

/** What Git would print of what is new in these commits, the oldest first: each file once for each text that it had, and where it lies. */
export function* printedOf(person: Person, mine: readonly CommitNumber[], clean: readonly CommitNumber[]): Generator<Uint8Array> {
  const encoder = new TextEncoder();
  const known = linesBack(person, clean);
  const marks = new Map<CommitNumber, number>();
  let mark = 0;
  for (const one of [...linesBack(person, mine)].toReversed()) {
    if (known.has(one)) continue;
    const { files, parent } = person.commits.get(one) as Commit;
    const before = parent && person.commits.get(parent)?.files;
    const lies: string[] = [];
    for (const [name, thing] of files) {
      if (before && JSON.stringify(before.get(name)) === JSON.stringify(thing)) continue;
      const text = encoder.encode(thing.leads ?? thing.text);
      lies.push(`M 100644 :${mark += 1} ${/["\\\n]/.test(name) ? JSON.stringify(name) : name}\n`);
      yield encoder.encode(`blob\nmark :${mark}\noriginal-oid ${blobOf(thing)}\ndata ${text.length}\n`);
      yield text;
      yield encoder.encode('\n');
    }
    marks.set(one, mark += 1);
    const from = parent === null ? '' : `from ${marks.has(parent) ? `:${marks.get(parent)}` : parent}\n`;
    yield encoder.encode(`commit refs/heads/main\nmark :${mark}\noriginal-oid ${one}\ndata 0\n${from}${lies.join('')}\n`);
  }
}
