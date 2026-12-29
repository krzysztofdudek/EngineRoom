import { kindOf, wordsOf, type Kind } from './kind.ts';

/** One program, as the system knows it. Its number can be given to another one later, so the moment of its start belongs to it. */
export type Program = { readonly number: number; readonly start: number };
/** `own`: the processor time that it has used, in milliseconds. `gone`: that of its children which have ended. `job`: it is of a job, or of a command inside one. `apart`: it has a session of its own. `hidden`: the system does not show its environment, so `job` says nothing. `sessions`: what the agents above it call their sessions, as its environment names them. */
export type Seen = Program & { readonly parent: number; readonly words: readonly string[]; readonly folder: string; readonly own: number; readonly gone: number; readonly job: boolean; readonly apart?: boolean; readonly hidden?: boolean; readonly sessions?: readonly string[] };

/** So much processor time a test run, a build or a check may use beside the queue. */
export const MOST = 60_000;
/** So long the programs of a run have to end by themselves, and so long what one of them started to put something back. */
export const [ENDS_WITHIN, PUTS_BACK_WITHIN] = [5_000, 30_000];

/**
 * A program below an agent that is a run, or that `lease.json` may name as one. `before`: what stood on its clock when the guard first
 * saw it, for a guard that has just begun. `jobs`: the time of the children that had ended when a job was first seen in it, by the number of
 * the program: a job that ends adds its own time there, and that does not count. `told`: it was ended, or noted.
 */
export type Tree = Program & { readonly before: number; readonly used: number; readonly jobs: ReadonlyMap<number, number> | null; readonly told: boolean };
/** `shows`: a program above it or in it has shown that it is of no job. `sessions`: what the nearest agent above it calls its session, as a program above it or in it names it. */
export type Stands = { readonly tree: Tree; readonly top: Seen; readonly below: readonly Seen[]; readonly kind: Kind; readonly watches: boolean; readonly shows: boolean; readonly sessions: readonly string[] };

export const isSame = (a: Program, b: Program): boolean => a.number === b.number && a.start === b.start;
const NO_WAY_IN: readonly Kind[] = ['agent', 'ours', 'git', 'daemon', 'watches', 'one-file'];
const NOT_ITS_OWN: readonly Kind[] = ['ours', 'agent', 'daemon'];

type Among = { readonly children: ReadonlyMap<number, readonly Seen[]>; kind(one: Seen): Kind };
function among(all: readonly Seen[]): Among {
  const kinds = new Map(all.map((one) => [one, one.job ? 'ours' : kindOf(one.words)] as const));
  return { children: Map.groupBy(all, ({ parent }) => parent), kind: (one) => kinds.get(one) ?? 'other' };
}
/** What stands below a program, without the jobs, the agents, what stays behind for later, and all that is theirs. */
function below(top: Seen, { children, kind }: Among): { readonly all: readonly Seen[]; readonly hasJob: boolean } {
  const [all, met]: [Seen[], Set<number>] = [[], new Set([top.number])];
  let hasJob = false;
  for (const next = [top]; next.length;) for (const one of children.get((next.pop() as Seen).number) ?? []) {
    if (met.has(one.number)) continue;
    met.add(one.number);
    if (one.apart || NOT_ITS_OWN.includes(kind(one))) { hasJob = true; continue; }
    all.push(one);
    next.push(one);
  }
  return { all, hasJob };
}

/** Everything below the agents that may have to end, the outer ones first. What has lost its parents is of nobody, and is left alone. */
export function standing(seen: readonly Seen[], trees: readonly Tree[], isFirst: boolean): readonly Stands[] {
  const them = among(seen);
  const [out, met]: [Stands[], Set<number>] = [[], new Set()];
  const byNumber = new Map(seen.map((one) => [one.number, one]));
  /** Below another agent, what this one and everything above it name is the session of that other one. With none above it, what it names is its own. */
  function ofOthers(agent: Seen): ReadonlySet<string> {
    const [all, above]: [Set<string>, Set<Seen>] = [new Set(), new Set()];
    for (let next: Seen | undefined = agent; next && !above.has(next); next = byNumber.get(next.parent)) { above.add(next); for (const its of next.sessions ?? []) all.add(its); }
    return [...above].some((one) => one !== agent && them.kind(one) === 'agent') ? all : new Set();
  }
  function stands(top: Seen, kind: Kind, shows: boolean, sessions: readonly string[], others: ReadonlySet<string>): Stands {
    const { all, hasJob } = below(top, them);
    const [mine, was] = [[top, ...all], trees.find((one) => isSame(one, top))];
    const jobs = was?.jobs ?? (hasJob ? new Map(mine.map(({ number, gone }) => [number, gone])) : null);
    const now = mine.reduce((sum, { number, own, gone }) => sum + own + (jobs ? jobs.get(number) ?? 0 : gone), 0);
    const before = was?.before ?? (isFirst ? now : 0);
    const tree = { number: top.number, start: top.start, before, used: Math.max(was?.used ?? 0, now - before), jobs, told: was?.told ?? false };
    return { tree, top, below: all, kind, watches: all.some((one) => them.kind(one) === 'watches'), shows: shows || mine.some((one) => !one.hidden), sessions: [...new Set([...sessions, ...mine.flatMap((one) => one.sessions ?? [])])].filter((its) => !others.has(its)) };
  }
  function looks(one: Seen, shows: boolean, sessions: readonly string[], others: ReadonlySet<string>): void {
    const kind = them.kind(one);
    if (met.has(one.number) || NO_WAY_IN.includes(kind)) return;
    met.add(one.number);
    out.push(stands(one, kind, shows, sessions, others));
    if (kind === 'passes') for (const next of them.children.get(one.number) ?? []) if (!next.apart) looks(next, shows || !one.hidden, [...sessions, ...one.sessions ?? []], others);
  }
  for (const one of seen) if (them.kind(one) === 'agent') for (const next of them.children.get(one.number) ?? []) looks(next, false, [], ofOthers(one));
  return out;
}

/** The programs of a run that was asked to end, and when. */
export type Ending = { readonly at: number; readonly asked: readonly Seen[] };
/** What of it has to be ended by force now. What it has started since then may put something back, so that and whoever waits for it get longer. `null`: nothing of it is left. */
export function forced({ at, asked }: Ending, seen: readonly Seen[], clock: number): readonly Seen[] | null {
  const them = among(seen);
  const askedAs = (one: Seen) => asked.find((its) => isSame(its, one));
  const wasAsked = (one: Seen) => askedAs(one) !== undefined;
  /** It runs something else by now than what was judged. */
  const isOther = (one: Seen) => askedAs(one)?.words.join('\0') !== one.words.join('\0') && wasAsked(one);
  const left = seen.filter((one) => wasAsked(one) && !isOther(one) && !NOT_ITS_OWN.includes(them.kind(one)));
  if (!left.length) return null;
  if (clock - at >= PUTS_BACK_WITHIN) return [...new Set(left.flatMap((one) => [one, ...below(one, them).all]))].filter((one) => !isOther(one));
  return clock - at < ENDS_WITHIN ? [] : left.filter((one) => below(one, them).all.every(wasAsked));
}

/** Longer words are cut for whoever reads them, and then nobody can hand them in as they stand. */
const SHOWN = 2_000;
/** What somebody would type for a program in the folder in which it runs. */
export function typedAs({ words, folder }: Pick<Seen, 'words' | 'folder'>): { readonly words: readonly string[]; readonly cut: boolean } {
  const all = wordsOf(words).filter((word, at, { length }) => word !== '' || at < length - 1).map((word, at) => word.startsWith(`${folder}/`) ? word.slice(folder.length + 1) : at === 0 && word.startsWith('/') ? word.slice(word.lastIndexOf('/') + 1) : word);
  const out: string[] = [];
  for (let [at, room] = [0, SHOWN]; at < all.length; at += 1) { room -= (all[at] as string).length + 1; if (room < 0) return { words: out, cut: true }; out.push(all[at] as string); }
  return { words: out, cut: false };
}
