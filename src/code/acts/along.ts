import { isCommandWord, isFileName, isWholePath, type FileName, type WholePath } from '../../shared/domain/texts.ts';
import { isTask } from '../domain/command.ts';
import { isIn } from '../domain/folders.ts';
import type { Card } from '../domain/cards.ts';
import type { MayGo, Refused, Stays, Word } from '../domain/found.ts';
import { folderOf, isOfMany, isOfSystem, hidesPath, isProgram, isTemporary, joined, movesFolder, nameOf, namesNothing, partsOf, pathsIn, relative, variableIn } from '../domain/paths.ts';
import { says } from '../domain/strangers.ts';
import { besides, both, whose, type Laid } from '../domain/whose.ts';
import type { Along } from '../ports/folder.ts';
import type { Around } from './code.ts';
import { wordsFor } from './kept.ts';

/** `areas` are the cards of the repositories from which something goes along. */
export type Went = { readonly words: readonly Word[]; readonly along: readonly Along[]; readonly ignored: readonly FileName[]; readonly plain: readonly Plain[]; readonly may_go: MayGo; readonly stays: Stays | null; readonly areas: readonly (Card | null)[] };
/** A file in the home of the person and in no repository, so no job gets it. `isOurs` looks whether nothing that the command names can be of another area. */
export type Outside = { readonly outside: Refused; isOurs(): Promise<boolean> };
/** A folder that a word names without a `/`, by its place in the repository and as it was typed. */
export type Plain = { readonly name: FileName; readonly typed: FileName };
export type At = { readonly top: WholePath; readonly folder: WholePath; readonly isRepository: boolean };

/** What goes along for one command. A script brings the folder it lies in, because it mostly needs what lies beside it. */
const LIGHT = { files: 2_000, bytes: 20_000_000 };
const SCRIPT_MOST = 1_000_000;

/**
 * Reads each word of a command as the person's own shell would find it, and says what has to go along: files that Git ignores,
 * and files from outside. Whatever lies in the home of the person and in no repository is refused.
 */
export async function goesAlong({ folder, here }: Around, words: readonly string[], at: At, cards: readonly Laid[] | 'could not ask', may: { readonly may_go: MayGo; readonly stays: Stays | null; readonly area: Card | null }): Promise<Went | Refused | Outside> {
  let { may_go, stays } = may;
  const along: Along[] = [];
  const areas: (Card | null)[] = [];
  const out: Word[] = [];
  const inside: FileName[] = [];
  const plain: Plain[] = [];
  const refuse = (refused: 'nobody-gets-it' | 'not-there' | 'large-file' | 'not-one-job' | 'cannot-read' | 'names-a-place', path: string): Refused => isWholePath(path) ? { refused, path } : { refused: 'could-not-ask', what: 'disk' };
  /** The file that no job gets, when only its place keeps it here. */
  let alone: WholePath | null = null;
  /** Nobody has looked whose this is that the command names. */
  let isUnclear = false;
  /** Folders of programs, and of links to what no job gets, of which nobody has asked yet whose they are. */
  const unasked: WholePath[] = [];
  const text = (word: string) => isCommandWord(word) ? word : undefined;

  /** Whether this may go along, and what it does to where the job may go. */
  async function judge(lies: WholePath, path: WholePath): Promise<Refused | undefined> {
    const where = await folder.where(lies);
    if (where === 'could not ask' || where === 'not there') return refuse('cannot-read', path);
    if (where.kind === 'no-files') return refuse('nobody-gets-it', path);
    if (where.kind === 'folder' && !isTemporary(lies, here)) alone = path;
    // A repository that holds the whole home says nothing about a file in it.
    if (where.kind === 'repository' ? isIn(here.home, where.top) : !isTemporary(lies, here)) return refuse('nobody-gets-it', path);
    const theirs = where.kind === 'repository' ? whose({ top: where.top, repository: where }, cards, here.name) : null;
    if (theirs) areas.push(theirs.area);
    const together = both(may_go, theirs ? theirs.may_go : besides(lies, cards, may.area), here.name);
    if (together === 'home' && may_go !== 'home') stays = { why: 'taken-along-stays', path };
    may_go = together;
    return undefined;
  }

  async function takes(path: WholePath, kind: 'file' | 'folder', bytes: number): Promise<FileName | Refused> {
    const had = along.findIndex((one) => isIn(path, one.path));
    if (had >= 0) { const { path: from, kind: how } = along[had] as Along; return named(`${had}${how === 'file' ? `/${nameOf(path)}` : path.slice(from.length)}`, path); }
    if (kind === 'folder' && isOfMany(path, here)) return refuse('not-one-job', path);
    const beside = folderOf(path) as WholePath;
    const refused = await judge(kind === 'folder' ? path : beside, path);
    if (refused) return refused;
    if (kind === 'file' && bytes > LIGHT.bytes) return refuse('large-file', path);
    if (kind === 'folder' && await folder.light(path, LIGHT) !== 'light') return refuse('large-file', path);
    const isScript = kind === 'file' && !along.length && isTemporary(path, here) && !isOfMany(beside, here) && await folder.light(beside, LIGHT) === 'light';
    along.push(isScript ? { path: beside, kind: 'folder' } : { path, kind });
    return named(`${along.length - 1}${kind === 'file' ? `/${nameOf(path)}` : ''}`, path);
  }
  const named = (name: string, path: string): FileName | Refused => isFileName(name) ? name : refuse('nobody-gets-it', path);

  /** A script that names a place on this computer would find nothing there on another one. */
  async function namesPlace(said: string, but: string | null): Promise<WholePath | undefined> {
    for (const path of pathsIn(said)) if (isWholePath(path) && !(but !== null && isIn(path, but)) && typeof await folder.lies(path) !== 'string') return path;
    return undefined;
  }

  /**
   * Whether all that the command names is of this area. A name in the repository is looked for once, because a link can lead to the code of
   * somebody else. A path outside of it behind the file leaves a doubt, and nobody looks for it.
   */
  async function isOurs(file: WholePath, place: number): Promise<boolean> {
    const others = cards === 'could not ask' ? null : wordsFor(cards, may.area?.name ?? null);
    if (!at.isRepository || may_go === 'home' || along.length || isUnclear || !others || says(file, others.all) || says(words.join(' '), others.all)) return false;
    const isFree = (path: string) => isWholePath(path) && besides(path, cards, may.area) !== 'home' && !says(path, others.all);
    if (!isFree(file) || !unasked.every(isFree)) return false;
    const names = new Set<WholePath>();
    for (const [its, word] of words.entries()) {
      if (hidesPath(word) || (its < place && movesFolder(word))) return false;
      const variable = variableIn(word);
      if (variable !== null && !/^[\w.%+-]*$/.test(variable)) return false;
      const path = variable ?? partsOf(word).path, whole = joined(at.folder, path);
      if (path === '' || namesNothing(path) || namesNothing(word)) continue;
      if (!isWholePath(whole) || !isFree(whole)) return false;
      if (path.startsWith('/') && isOfSystem(whole) && !isIn(whole, here.home) && !isTemporary(whole, here)) continue;
      // What stands before the file was looked at on the way to it, and the first word is a program.
      if (isIn(whole, at.top)) { if (its > 0) names.add(whole); } else if (its > place) return false;
    }
    for (const one of names) if (await folder.staysIn(at.top, one) !== 'yes') return false;
    for (const one of new Set(unasked)) { const where = await folder.where(one); if (typeof where === 'string' || where.kind !== 'folder') return false; }
    return true;
  }

  for (const [place, word] of words.entries()) {
    const { before, path } = partsOf(word);
    const keeps = text(word);
    if (keeps === undefined) return { refused: 'too-large' };
    const isWhole = path.startsWith('/') && !/^\/\s/.test(path);
    const whole = joined(at.folder, path);
    if (!isWholePath(whole) || path === '' || (!isWhole && word.startsWith('-') && before === '')) { out.push(keeps); continue; }
    if (whole === '/' && isWhole) { out.push(keeps); continue; }
    if (isWhole && isOfSystem(whole) && !isIn(whole, here.home) && !isIn(whole, at.top) && !isTemporary(whole, here)) { out.push(keeps); continue; }
    const lies = await folder.lies(whole);
    if (lies === 'could not ask') { if (isWhole || isIn(whole, at.top)) return refuse('cannot-read', whole); isUnclear = true; out.push(keeps); continue; }
    if (lies === 'not there' || lies === 'no path') {
      // What it writes there would stay on another computer.
      if (lies === 'not there' && (isWhole || path.startsWith('../')) && !isIn(whole, at.top)) return refuse('not-there', whole);
      const names = await namesPlace(word, null);
      if (names) return refuse('names-a-place', names);
      const own = isWhole && isIn(whole, at.top) ? text(`${before}${relative(at.folder, whole)}`) : keeps;
      out.push(own ?? keeps);
      continue;
    }
    // The Python of an environment is mostly a link to that of the system. Where the environment is made anew, it has its own.
    if (place === 0 && isIn(whole, at.top) && !isIn(lies.path, at.top) && isProgram(whole) && typeof await folder.lies(`${folderOf(folderOf(whole))}/pyvenv.cfg` as WholePath) !== 'string') {
      const name = whole.slice(at.top.length + 1);
      if (!isOfSystem(lies.path) && !isOfMany(lies.path, here)) isUnclear = true;
      if (isFileName(name)) inside.push(name);
      out.push(isWhole ? text(relative(at.folder, whole)) ?? keeps : keeps);
      continue;
    }
    if (isIn(lies.path, at.top)) {
      const name = lies.path.slice(at.top.length + 1);
      // `build` in `npm run build` is no folder, and nobody can tell it from one that is meant. `./build` is one.
      if (name !== '' && isFileName(name)) {
        if (lies.kind !== 'folder' || path.includes('/')) inside.push(name);
        else if (word === path && isFileName(word) && place > 0 && !isTask(words.slice(0, place))) plain.push({ name, typed: word });
      }
      out.push((isWhole ? text(place === 0 && !relative(at.folder, lies.path).includes('/') ? `./${relative(at.folder, lies.path)}` : `${before}${relative(at.folder, lies.path)}`) : undefined) ?? keeps);
      continue;
    }
    // A program of the person by its whole path. Jobs have a copy of it under its name.
    if (place === 0 && isWhole && isProgram(whole) && lies.kind === 'file' && !isTemporary(lies.path, here)) { unasked.push(folderOf(whole) as WholePath, ...isOfSystem(lies.path) ? [] : [folderOf(lies.path) as WholePath]); out.push(text(nameOf(whole)) ?? keeps); continue; }
    if (lies.kind === 'other') return refuse('nobody-gets-it', lies.path);
    const first = !along.length;
    const brought = await takes(lies.path, lies.kind, lies.bytes);
    if (typeof brought !== 'string') {
      const file = alone;
      if (file === null) return brought;
      if (whole !== lies.path) unasked.push(folderOf(whole) as WholePath);
      return { outside: brought, isOurs: () => isOurs(file, place) };
    }
    if (first && lies.kind === 'file' && lies.bytes <= SCRIPT_MOST) {
      const script = await folder.text(lies.path, SCRIPT_MOST);
      if (typeof script === 'string') return refuse('cannot-read', lies.path);
      const names = script.text.includes('\0') ? undefined : await namesPlace(script.text, (along[0] as Along).kind === 'folder' ? (along[0] as Along).path : lies.path);
      if (names) return refuse('names-a-place', names);
    }
    const option = before === '' ? undefined : text(before);
    out.push({ ...option !== undefined && { before: option }, brought });
  }
  // A name in a path or in the command says as much as one in a file. What the files say is seen in the picture.
  const [first] = along;
  if (first && may_go !== 'home' && cards !== 'could not ask') {
    const theirs = wordsFor(cards, may.area?.name ?? null);
    const named = theirs ? along.find(({ path }) => says(path, theirs.all)) ?? (says(words.join(' '), theirs.all) ? first : undefined) : first;
    if (named) { may_go = 'home'; stays = { why: 'taken-along-stays', path: named.path }; }
  }
  return { words: out, along, ignored: [...new Set(inside)], plain, may_go, stays, areas };
}
