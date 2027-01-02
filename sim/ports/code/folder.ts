import { hostOf, withHost } from '../../../src/code/domain/address.ts';
import { isCalled, isNamed } from '../../../src/code/domain/folders.ts';
import { hasPackages, packagesOf } from '../../../src/code/domain/packages.ts';
import { staysInside } from '../../../src/code/domain/paths.ts';
import { ALIKE_FROM } from '../../../src/code/domain/strangers.ts';
import { look, lookForValues } from '../../../src/code/offers.ts';
import type { Folder, Part, Repository, ToTake, Where } from '../../../src/code/ports/folder.ts';
import { isFileName, isFolderName, isSum, isWholePath, type CommitNumber, type FileName, type Mark, type WholePath } from '../../../src/shared/domain/texts.ts';
import { blobOf, commit, digits, filesBelow, folderAt, isIgnored, isNoPath, leadsTo, linesBack, mainOf, markOf, printedOf, repositoryOf, treeOf, type Files, type Person, type Thing } from '../../things/person.ts';
import { given } from '../../worlds/one-job.ts';

const LOOKS_MOST = 5;
const DEEPEST = 6;
const path = (text: string) => given(isWholePath, text);
const nameOf = (text: string) => text.slice(text.lastIndexOf('/') + 1);
const key = (store: Mark, picture: Mark) => `${store} ${picture}`;

export function folderOn(person: Person): Folder {
  const isOut = ([name, { leads }]: readonly [string, Thing]) => leads !== undefined && !staysInside(name, leads);
  const isInside = (thing: Thing | undefined, name: string) => thing?.leads !== undefined && staysInside(name, thing.leads);
  const allIn = (top: string, folders: readonly string[]) => folders.flatMap((name): readonly (readonly [string, Thing])[] => isInside(person.files.get(`${top}/${name}`), name) ? [[name, person.files.get(`${top}/${name}`) as Thing]] : [...filesBelow(person, leadsTo(person, `${top}/${name}`) ?? '')].filter(([one]) => !one.startsWith('.cache/')).map(([one, thing]) => [`${name}/${one}`, thing] as const));
  const packedIn = (top: string, folders: readonly string[]): Files => new Map(allIn(top, folders).filter((one) => !isOut(one)));
  /** What Git knows is code, also when it is a link. */
  const isNewOut = (top: string) => (one: readonly [string, Thing]) => { const its = person.repositories.get(top); return isOut(one) && !its?.staged.has(one[0]) && (!its?.head || person.commits.get(its.head)?.files.get(one[0])?.leads === undefined); };
  const sumOf = (all: Files) => given(isSum, digits(JSON.stringify([...all].toSorted(([a], [b]) => a < b ? -1 : 1)), 64));
  const remotesOf = (top: string) => {
    const all = person.repositories.get(top)?.remotes ?? [];
    const urls = all.map(([, url]) => url);
    const origin = all.find(([name]) => name === 'origin')?.[1] ?? (urls.length > 1 ? '' : urls[0]);
    return [...origin === undefined ? [] : [origin], ...urls.filter((url) => url !== origin)].map((url) => { const host = hostOf(url); return host === null ? url : withHost(url, person.hosts.get(host) ?? host); });
  };
  const begun = new Set<string>();
  let isOver = false;
  function where(at: WholePath): Where | 'could not ask' | 'not there' {
    if (isOver) return 'could not ask';
    const real = leadsTo(person, at);
    if (real === null) return 'not there';
    if ([...person.unsure].some((one) => real === one || real.startsWith(`${one}/`))) return 'could not ask';
    const top = repositoryOf(person, real);
    if (top === null) return { kind: 'folder', top: path(real) };
    if (real === `${top}/.git` || real.startsWith(`${top}/.git/`)) return { kind: 'no-files' };
    const [around, outside]: [string[], Set<string>] = [[], new Set()];
    const main = mainOf(person, top);
    const goes = (from: string): void => {
      const outer = repositoryOf(person, from.slice(0, from.lastIndexOf('/')) || '/');
      if (outer === null || outside.has(outer)) return;
      around.push(...remotesOf(outer));
      const its = mainOf(person, outer);
      outside.add(outer).add(its);
      for (const way of new Set([outer, its])) goes(way);
    };
    for (const way of new Set([top, main])) goes(way);
    return { kind: 'repository', top: path(top), main: path(main), inside: given(isFolderName, real.slice(top.length + 1)), remotes: remotesOf(top), around, outside: [...outside].map(path) };
  }
  function take({ mark, store, from, ignored, along, history, at }: ToTake): ReturnType<Folder['take']> extends Promise<infer T> ? T : never {
    if (!person.room) return 'no-room';
    const top = from.top;
    const repository = person.repositories.get(top);
    const look = () => {
      const files = filesBelow(person, top, (name) => !repository || !isIgnored(person, top, name));
      const full = new Map(files);
      for (const one of ignored) for (const [name, thing] of filesBelow(person, top, (name) => name === one || name.startsWith(`${one}/`))) full.set(name, thing);
      const brought = new Map<string, Thing>(along.flatMap(({ path: whole, kind }, place): readonly (readonly [string, Thing])[] => kind === 'file' ? [[`${place}/${nameOf(whole)}`, person.files.get(whole) as Thing]] : [...filesBelow(person, whole)].map(([name, thing]) => [`${place}/${name}`, thing] as const)));
      return { files, full, brought, head: repository?.head ?? null };
    };
    let last = look();
    let changed: FileName[] | null = [];
    for (let looks = 1; looks < LOOKS_MOST && changed; looks += 1) {
      person.meanwhile?.();
      const next = look();
      const names = [...new Set([...last.full.keys(), ...next.full.keys()])].filter((name) => JSON.stringify(last.full.get(name)) !== JSON.stringify(next.full.get(name))).filter(isFileName);
      changed = names.length || last.head !== next.head || treeOf(last.brought) !== treeOf(next.brought) ? names : null;
      last = next;
    }
    if (changed) return { not: 'still-changes', names: changed };
    const out: string[] = [];
    const without = (files: Map<string, Thing>, leaves: (one: readonly [string, Thing]) => boolean, called = (name: string) => name) => { for (const one of [...files]) if (leaves(one)) { files.delete(one[0]); out.push(called(one[0])); } };
    without(last.files, isNewOut(top));
    without(last.full, isNewOut(top));
    for (const [place, { path: whole }] of along.entries()) without(last.brought, ([name, thing]) => name.startsWith(`${place}/`) && isOut([name.slice(`${place}/`.length), thing]), (name) => `${nameOf(whole)}/${name.slice(`${place}/`.length)}`);
    for (const [name, { shut }] of [...last.full, ...last.brought]) if (shut) return { not: 'cannot-read', path: path(`${top}/${name}`) };
    const { files, full, brought, head } = last;
    const work = commit(person, full, head, head ? `${at}` : '');
    const carried = along.length ? commit(person, brought, null) : null;
    const branches = history.flatMap((name) => { const one = repository?.branches.get(name); return one ? [{ name, commit: one }] : []; });
    const missing = history.filter((name) => !repository?.branches.has(name));
    begun.add(key(store, mark));
    person.pictures.set(key(store, mark), { at, refs: new Map([['work', work], ['head', head ?? work], ...carried ? [['brought', carried] as const] : [], ...branches.map((one, place) => [`branch-${place}`, one.commit] as const)]) });
    const before: Files = head ? person.commits.get(head)?.files ?? new Map() : new Map();
    const differs = [...new Set([...before.keys(), ...files.keys()])].filter((name) => JSON.stringify(before.get(name)) !== JSON.stringify(files.get(name)));
    const committed = head ? person.commits.get(head)?.files : undefined;
    const packages = [...[...full.keys()].filter((name) => !committed?.has(name)), ...along.map((one) => one.path), ...[...brought.keys()].map((name) => name.replace(/^\d+\//, ''))].map(packagesOf).find((one) => one !== null) ?? null;
    const inside = [...person.repositories.keys()].filter((one) => one !== top && one.startsWith(`${top}/`)).map((one) => one.slice(top.length + 1)).filter(isFileName);
    const numbered = (of: Files, name: string): CommitNumber => { const one = of.get(name); return one ? blobOf(one) : treeOf(new Map([...of].filter(([file]) => file.startsWith(`${name}/`)))); };
    return {
      work, head: head ?? work, brought: carried, branches, tree: treeOf(files), commit: head, branch: repository?.branch ? given(isFolderName, repository.branch) : null, changed: repository ? differs.length : 0,
      numbers: [...ignored.filter((name) => [...full.keys()].some((file) => file === name || file.startsWith(`${name}/`))).map((name) => ({ name, number: numbered(full, name) })), ...along.map(({ path: whole, kind }, place) => ({ name: given(isFileName, nameOf(whole)), number: numbered(brought, kind === 'file' ? `${place}/${nameOf(whole)}` : `${place}`) }))],
      notes: [...out.length ? [{ what: 'link-out', names: [...new Set(out)].filter(isFileName) } as const] : [], ...missing.length ? [{ what: 'no-such-branch', names: missing } as const] : [], ...repository && inside.length ? [{ what: 'repository-inside', names: inside } as const] : []], packages,
    };
  }
  const partOf = (store: Mark, picture: Mark, part?: Part) => [...person.pictures.get(key(store, picture))?.refs ?? []].filter(([name]) => !part || (name === 'brought') === (part === 'brought')).map(([, one]) => one);
  return {
    sum: markOf,
    where: async (at) => where(at),
    async staysIn(top, names, folders) {
      const isInNone = (at: string) => { const its = where(path(at)); return typeof its !== 'string' && its.kind === 'folder'; };
      const stays = (name: string) => {
        for (let at = name; at === top || at.startsWith(`${top}/`); at = at.slice(0, at.lastIndexOf('/'))) {
          if (nameOf(at).length > 255) return false;
          const real = isNoPath(person, at) ? null : leadsTo(person, at);
          if (real !== null) return real === top || real.startsWith(`${top}/`);
          const above = leadsTo(person, at.slice(0, at.lastIndexOf('/')));
          if (above !== null && person.files.get(`${above}/${nameOf(at)}`)?.leads !== undefined) return false;
        }
        return false;
      };
      return names.every(stays) && folders.every(isInNone);
    },
    async lies(at) {
      if (isNoPath(person, at)) return 'no path';
      const real = leadsTo(person, at);
      if (real === null) return 'not there';
      const thing = person.files.get(real);
      return { path: path(real), kind: thing ? 'file' : 'folder', bytes: thing?.text.length ?? 0 };
    },
    async text(at, most) {
      const real = leadsTo(person, at);
      const thing = real === null ? undefined : person.files.get(real);
      if (real === null) return 'not there';
      if (!thing || thing.shut) return 'could not ask';
      return thing.text.length > most ? 'too large' : { text: thing.text };
    },
    ignored: async ({ top }: Repository, names) => names.filter((name) => isIgnored(person, top, name)),
    async light(at, most) {
      if ([...person.repositories.keys()].some((top) => top === at || top.startsWith(`${at}/`))) return 'holds a repository';
      const all = [...filesBelow(person, at).values()];
      return all.length > most.files || all.reduce((sum, { text }) => sum + text.length, 0) > most.bytes ? 'too large' : 'light';
    },
    take: async (what) => !isOver && folderAt(person, what.from.top) ? take(what) : 'could not ask',
    async stamp({ from: { top } }) {
      const files = filesBelow(person, top, (name) => !person.repositories.has(top) || !isIgnored(person, top, name));
      return !person.room || !folderAt(person, top) || [...files.values()].some(({ shut }) => shut) ? 'could not ask' : treeOf(new Map([...files].filter((one) => !isNewOut(top)(one))));
    },
    async repositories(below, closely = []) {
      const isNear = (top: string) => below.some((root) => { const names = top === root ? [] : top.startsWith(`${root}/`) ? top.slice(root.length + 1).split('/') : null; return names !== null && names.length <= DEEPEST && !names.some((name) => name.startsWith('.')); });
      const all = [...Map.groupBy([...person.repositories.keys()].filter(isNear), (top) => mainOf(person, top))];
      const unread = all.find(([main]) => person.unsure.has(main))?.[0];
      return { lying: all.map(([main, folders]) => ({ main: path(main), folders: folders.map(path), called: [], remotes: person.unsure.has(main) ? [] : remotesOf(main) })), missed: unread === undefined ? [] : [{ why: 'cannot-read', path: path(unread), expected: closely.some(({ lies }) => lies(path(unread)) === 'in') }] };
    },
    async numbers(of) {
      const isOnly = (only: readonly string[] | undefined, name: string) => !only || isNamed(only, name);
      const whole = of.filter(({ only }) => !only).map(({ main }) => main as string);
      const tops = [...new Set([...of.flatMap(({ main, folders }) => [main, ...folders]), ...[...person.repositories.keys()].filter((top) => whole.includes(mainOf(person, top)))])];
      const commits = linesBack(person, tops.flatMap((top) => [person.repositories.get(top)?.head, ...person.repositories.get(top)?.branches.values() ?? []]).filter((one) => one != null));
      const only = of.find((one) => one.only)?.only;
      const all = [...only ? [] : tops.flatMap((top) => [...filesBelow(person, top, (name) => !isIgnored(person, top, name)).values()]), ...[...commits].flatMap((one) => [...person.commits.get(one)?.files ?? []].filter(([name]) => isOnly(only, name)).map(([, thing]) => thing))];
      return all.some(({ shut }) => shut) ? 'could not ask' : { files: new Set(all.filter(({ text }) => text.length > ALIKE_FROM).map(blobOf)), commits: only ? new Set() : commits };
    },
    async loose({ root, lies }, but) {
      const isMeant = (name: string) => { const file = `${root}/${name}`; return lies(path(file.slice(0, file.lastIndexOf('/')) || '/')) === 'in' && !but.some((one) => file.startsWith(`${one}/`) && one.startsWith(`${root}`)) && !/(^|\/)\.git\//.test(name) && packagesOf(name) === null; };
      const all = [...filesBelow(person, root, isMeant)];
      const shut = all.find(([, one]) => one.shut)?.[0];
      return shut !== undefined ? { missed: { why: 'cannot-read', path: path(`${root}/${shut}`) } } : { files: new Set(all.map(([, one]) => one).filter(({ text }) => text.length > ALIKE_FROM).map(blobOf)), commits: new Set() };
    },
    async written(_, number, most) {
      const one = [...person.commits.values()].flatMap(({ files }) => [...files.values()]).find((thing) => blobOf(thing) === number);
      return one ? { bytes: one.text.length, text: one.text.length > most ? null : one.text } : 'could not ask';
    },
    async held(store, picture, part) {
      const now = person.commits.get(person.pictures.get(key(store, picture))?.refs.get(part) as CommitNumber);
      return now ? { files: [...now.files].map(([name, thing]) => ({ name, number: blobOf(thing), bytes: (thing.leads ?? thing.text).length })), commits: [...linesBack(person, partOf(store, picture, part))] } : 'could not ask';
    },
    async ever(store, picture, part, but = []) {
      const commits = [...linesBack(person, partOf(store, picture, part))];
      return commits.length ? { files: commits.flatMap((one) => [...person.commits.get(one)?.files ?? []].map(([name, thing]) => ({ name, number: blobOf(thing) }))).filter(({ name }) => !isCalled(but, name)), commits } : 'could not ask';
    },
    async *leaving(store, picture, rules, part) {
      const mine = partOf(store, picture, part);
      if (!mine.length) { yield 'could not ask'; return; }
      yield* printedOf(person, mine, part === 'brought' ? [] : [...person.clean.get(key(store, rules)) ?? []]);
    },
    async turn() {
      if (person.hasTurn) return 'held';
      person.hasTurn = true;
      return { free() { person.hasTurn = false; } };
    },
    look,
    async passed(store, rules, through) { person.clean.set(key(store, rules), new Set([...person.clean.get(key(store, rules)) ?? [], ...through])); },
    async clean(store, picture, rules) {
      const clean = person.clean.get(key(store, rules)) ?? new Set();
      for (const [name, one] of person.pictures.get(key(store, picture))?.refs ?? []) if (name === 'head' || name.startsWith('branch-')) clean.add(one);
      person.clean.set(key(store, rules), clean);
    },
    async bundle(store, picture, has) {
      const kept = person.pictures.get(key(store, picture));
      if (!kept) return 'gone';
      if (!person.room) return 'no-room';
      const known = linesBack(person, has);
      const sent = [...linesBack(person, [...kept.refs.values()])].filter((one) => !known.has(one));
      const file = path(`/srv/person/pictures/${picture}.bundle`);
      person.bundles.set(file, sent);
      return { file, bytes: sent.length * 100 };
    },
    async packages({ top }) {
      const folders = [...new Set([...person.files.keys()].filter((file) => file.startsWith(`${top}/`)).map((file) => /^((?:[^/]+\/)*?node_modules)\//.exec(file.slice(top.length + 1))?.[1]).filter((name) => name !== undefined))].filter((name) => isIgnored(person, top, name) && hasPackages([...filesBelow(person, `${top}/${name}`).keys()])).filter(isFileName);
      const own = (file: string) => { const real = leadsTo(person, file); const its = real && nameOf(real) === 'node_modules' && repositoryOf(person, real); return its && mainOf(person, its) === mainOf(person, top) && hasPackages([...filesBelow(person, real).keys()]) ? its === top ? 'here' : 'beside' : false; };
      const links = [...person.files].filter(([file, { leads }]) => leads !== undefined && file.startsWith(`${top}/`) && nameOf(file) === 'node_modules' && own(file)).map(([file, thing]) => ({ name: given(isFileName, file.slice(top.length + 1)), isIn: isInside(thing, file.slice(top.length + 1)), own: own(file) }));
      folders.push(...links.filter(({ name, isIn, own }) => isIn ? isIgnored(person, top, name) : own === 'beside').map(({ name }) => name));
      const all = allIn(top, folders);
      const out = [...links.filter(({ isIn, own }) => !isIn && own === 'here').map(({ name }): string => name), ...all.filter(isOut).map(([name]) => name)].filter(isFileName);
      return { folders, out, moves: !out.length && !all.some(([name, { text, runs }]) => name.endsWith('.node') || (runs && text.startsWith('\x7fELF'))) };
    },
    async known(store, { top }, folders, rules) {
      const sum = sumOf(packedIn(top, folders));
      return person.looked.has(`${store} ${rules} ${sum}`) ? { sum } : null;
    },
    async pack(store, { top }, folders, rules, values) {
      if (!person.room) return 'no-room';
      const all = packedIn(top, folders);
      for (const [name, { text }] of all) if (lookForValues(values)(new TextEncoder().encode(text))) return { found: name };
      const sum = sumOf(all);
      person.packed.set(`${store} ${sum}`, all);
      person.looked.add(`${store} ${rules} ${sum}`);
      return { sum };
    },
    async packed(store, sum) { return person.packed.has(`${store} ${sum}`) ? { file: path(`/srv/person/pictures/${sum}.packages`), bytes: 100 } : 'gone'; },
    async stops() { isOver = true; for (const one of begun) person.pictures.delete(one); },
    async drop(store, picture) { person.pictures.delete(key(store, picture)); },
    async tidy(before, stay) { for (const [name, { at }] of person.pictures) if (at < before && !stay.some(({ store, mark }) => name === key(store, mark))) person.pictures.delete(name); },
  };
}
