// Whose a program is on a Mac. There the system gives each program a number that it never gives again, in the order in which they
// start, and tells of each the number of the one that has started it. When that one is gone, it sometimes names itself instead.
import type { Program, Seen } from './group.ts';

/** `start` is that number of the system. */
export type Told = Seen & {
  /** The `start` of whoever has started it, or `SYSTEM`. */
  readonly by: number;
  /** All that one service of the system has ever started. Nobody leaves it by itself. */
  readonly coalition: number;
  /** The group and the session of processes in which it stands. */
  readonly processes: number; readonly session: number;
  /** Its own file and the folder in which it works, as far as the system shows them, and what its variables name as the temporary folder. */
  readonly file: string; readonly folder: string; readonly tmpdir: string;
  /** Whether it stands at a terminal. */
  readonly terminal: boolean;
};
/** Everybody who runs, of other accounts too. */
export type Line = Pick<Told, 'start' | 'by'>;
export type OfAJob = {
  /** All that was once known to be of the job. A number of the system stays with its program, so nothing in it grows old. */
  readonly known: ReadonlySet<number>;
  /** What the worker has started, and what was the job's at the last look. */
  readonly noted: readonly Program[];
  /** The folders of the job, as the system names them, and its temporary folder by each of its names. */
  readonly folders: readonly string[]; readonly tmpdirs: readonly string[];
};

/** The first program of all. It starts the services, each in a coalition of its own, and takes over whoever has lost its parent. */
export const SYSTEM = 1;
/** It may stand at a window that asks for a password, and its end there can close the keychain of the person. So nobody ends it, and nobody waits for it. */
export const SPARED = '/usr/bin/security';
const isBelow = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`);

/**
 * Follows a program up to the first one that decides. Whoever lives has its place in this line, so only a line that ends at somebody
 * who has gone unseen, or at the system in the place of that one, leaves it open.
 */
function lineOf(one: Line, worker: Program, ours: ReadonlySet<number>, all: ReadonlyMap<number, Line>): 'of the job' | 'of somebody else' | 'unknown' {
  for (let at: Line | undefined = one; at; at = all.get(at.by)) {
    if (at.start <= worker.start) return 'of somebody else';
    if (at.by === worker.start || ours.has(at.start) || ours.has(at.by)) return 'of the job';
    if (at.by !== SYSTEM && at.by < worker.start) return 'of somebody else';
    if (at.by === SYSTEM) return 'unknown';
  }
  return 'unknown';
}

/**
 * The programs of a job. Whoever descends from the worker is one, and whoever descends from somebody that was there before the worker
 * is none, whatever else speaks for it. Between the two the line is broken, and then one sign is enough: the temporary folder of the
 * job in its variables, a file or a folder of the job in which it works, a group or a session that a program of the job has led.
 * At a terminal somebody may only stand in that folder, so there it proves nothing. What `writesInto` has shown comes in among the known.
 */
export function kinOf(all: readonly Told[], everybody: readonly Line[], worker: Program, { known, noted, folders, tmpdirs }: OfAJob): readonly Told[] {
  const me = all.find(({ number, start }) => number === worker.number && start === worker.start);
  return me ? reached(all, everybody, me, { known, noted, folders, tmpdirs }) : [];
}
function reached(all: readonly Told[], everybody: readonly Line[], me: Worker, { known, noted, folders, tmpdirs }: OfAJob): readonly Told[] {
  const [lines, byNumber] = [new Map(everybody.map((one) => [one.start, one])), new Map(all.map((one) => [one.number, one]))];
  const ours = new Set(known);
  /** The number of a leader that has gone still belongs to its group, until somebody else has it. */
  const led = (number: number) => { const leader = byNumber.get(number); return leader ? ours.has(leader.start) : noted.some((one) => one.number === number); };
  const hasSign = (one: Told) => one.coalition === me.coalition
    && (tmpdirs.includes(one.tmpdir) || folders.some((folder) => (!one.terminal && isBelow(one.folder, folder)) || isBelow(one.file, folder)) || led(one.processes) || led(one.session));
  for (;;) {
    const own = all.filter((one) => { const line = lineOf(one, me, ours, lines); return line === 'of the job' || (line === 'unknown' && hasSign(one)); });
    if (own.every(({ start }) => ours.has(start))) return own;
    for (const { start } of own) ours.add(start);
  }
}

/**
 * A program that somebody has started and let go of, who has gone since. The system hides the variables of its own programs and of many others, so of these
 * only their open files can still tell. One that shows another temporary folder, stands at a terminal or still has whoever started it is somebody's.
 */
const isLetGo = (one: Told, lines: ReadonlyMap<number, Line>) => !one.terminal && one.tmpdir === '' && (one.by === SYSTEM || !lines.has(one.by));
export function letGo(all: readonly Told[], everybody: readonly Line[]): readonly Told[] {
  const lines = new Map(everybody.map((one) => [one.start, one]));
  return all.filter((one) => isLetGo(one, lines));
}
/** Whether a word names one of these folders or something in it, also behind the name of an option. */
const names = (words: readonly string[], folders: readonly string[]) => words.some((word) => folders.some((folder) => {
  for (let at = word.indexOf(folder); at >= 0; at = word.indexOf(folder, at + 1)) if (!/[\w./-]/.test(word[at - 1] ?? '') && !/[\w.-]/.test(word[at + folder.length] ?? '')) return true;
  return false;
}));
/**
 * Those of them that may be of this job: younger than its worker, in its coalition, with a temporary folder of the run in their own words, and nobody knows yet
 * whose they are. The words have to name it, because a browser of somebody else can be told by a test of the job to save a file there.
 */
export function mayBeOurs(all: readonly Told[], everybody: readonly Line[], worker: Worker, { known, tmpdirs }: Pick<OfAJob, 'known' | 'tmpdirs'>): readonly Told[] {
  const lines = new Map(everybody.map((one) => [one.start, one]));
  return all.filter((one) => one.coalition === worker.coalition && !known.has(one.start) && names(one.words, tmpdirs) && isLetGo(one, lines) && lineOf(one, worker, known, lines) === 'unknown');
}
/** What Vim holds open beside a file that somebody looks at in it. */
const BESIDE_A_TEXT = /\/\.[^/]*\.sw[a-p]$/;
/**
 * Whether one of these files, all open for writing, lies in a temporary folder of the run. To look into it takes only reading, and so a command that names
 * the folder is not enough, and a file open for reading says nothing.
 */
export const writesInto = (files: readonly string[], tmpdirs: readonly string[]): boolean => files.some((file) => !BESIDE_A_TEXT.test(file) && tmpdirs.some((folder) => isBelow(file, folder)));

/** A worker that somebody has seen, also after it has gone. */
export type Worker = Program & Pick<Told, 'coalition'>;
/**
 * The same as somebody sees it who is not the worker: the worker, as long as it lives, and what it has started. Here only the line counts, and the
 * groups and sessions that a program of the job has led. A folder proves nothing, because the person works in the same one.
 */
export function leftOf(all: readonly Told[], everybody: readonly Line[], worker: Worker, known: readonly Program[]): readonly Told[] {
  const its = reached(all, everybody, worker, { known: new Set(known.map(({ start }) => start)), noted: [worker, ...known], folders: [], tmpdirs: [] });
  return [...all.filter(({ start }) => start === worker.start), ...its];
}
/** Those that lead a group or a session in which one of these still stands. By them it is found again when everybody between it and the worker has gone. */
export const leadersOf = (left: readonly Told[], known: readonly Program[]): readonly Program[] => {
  const led = new Set(left.flatMap(({ processes, session }) => [processes, session]));
  const all = new Map([...known, ...left].filter(({ number }) => led.has(number)).map(({ number, start }) => [number, { number, start }]));
  return [...all.values()].toSorted((a, b) => a.start - b.start);
};
/** When the program with this number is of the job too, all but itself and what it has started. A command in a job can start the receiver. */
export function apartFrom(left: readonly Told[], all: readonly Told[], everybody: readonly Line[], number: number): readonly Told[] {
  const me = left.find((one) => one.number === number);
  if (!me) return left;
  const its = reached(all, everybody, me, { known: new Set(), noted: [], folders: [], tmpdirs: [] });
  return left.filter((one) => one !== me && !its.includes(one));
}
