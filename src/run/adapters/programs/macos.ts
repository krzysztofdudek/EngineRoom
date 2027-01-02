// The programs of a job on a Mac. The system tells of each who has started it and in which coalition it stands, and only by a
// call of its library. So a small program in Python stays beside the worker and asks: it comes with Apple's command line tools,
// as Git does. It starts nothing, because a job may have used up all that this account can start.
import { realpathSync } from 'node:fs';
import { constants } from 'node:os';
import { fileURLToPath } from 'node:url';
import { appendTo, changedAt, isNoRoom, type Appends } from '../../../careful/files.ts';
import { start as startOne, startAsking, startJob } from '../../../careful/programs.ts';
import { inRun } from '../../../shared/domain/run-folder.ts';
import type { Clock } from '../../../shared/ports/clock.ts';
import { endsOf, mayStillRun, type Ends, type Program } from '../../domain/group.ts';
import { imagesIn, imagesOf, isServiceOf, mountedIn, servicesIn, type Image } from '../../domain/holds.ts';
import { kinOf, letGo, mayBeOurs, SPARED, writesInto, type Line, type Told } from '../../domain/kin.ts';
import type { Programs, Running } from '../../ports/programs.ts';

/** `-I` and `-S` keep away whatever the person has set for their own Python. */
const [PYTHON, ALONE, ASKS] = ['/usr/bin/python3', ['-I', '-S'], fileURLToPath(new URL('macos.py', import.meta.url))];
/** So long it may take to answer. A Mac that is out of breath needs seconds for it. */
const ANSWERS = 10_000;
/** When the job is looked at while it runs, in milliseconds after a start. What starts and lets go at once is gone from the line soon. */
const LOOKS = [50, 150, 300, 600, 1_000];
const LOOKS_EVERY = 2_000;
/** A program that has only just begun has no file open yet. So long, and so often, the last look waits for the first one, once for each such program. */
const [OPENS, OPENS_LOOKS] = [250, 4];
const HOLDS_MOST = 20_000;
const [HDIUTIL, MOUNT, UMOUNT] = ['/usr/bin/hdiutil', '/sbin/mount', '/sbin/umount'];
/** The `sh` of a Mac says 126 of a program that is not there when it should `exec` it, and 127, as every other shell, when it should start it. */
const BEGINS = 'cd "$1" && shift && case $1 in */*) [ -e "$1" ] || { "$1"; exit; };; esac && exec "$@"';
/**
 * It holds the job, and all that the job ever starts, to a class behind the person's programs, also a program that asks for a higher one.
 * `nice` changes only the number that the system shows, and the background class makes a job several times slower.
 */
const STEPS_BACK = ['/usr/sbin/taskpolicy', '-c', 'utility'] as const;
const SHELL = '/bin/sh';
/** What a shell says when a program could not even begin. */
const DID_NOT_START = 126;

type Look = { readonly all: readonly Told[]; readonly everybody: readonly (Line & { readonly number: number; readonly coalition: number })[]; readonly me: Told };
const textOf = (bytes: string) => Buffer.from(bytes, 'latin1').toString();
/** What was started to take something of the job away from the system. */
type Takes = readonly [program: string, args: readonly string[]];

/** `home` is where the copies lie and the folders of the runs. */
export function programsOnMac(home: string, clock: Clock, launchctl = '/bin/launchctl', spared = SPARED): Programs {
  let ends: Ends = 'only its own';
  let [folders, tmpdirs] = [[] as readonly string[], [] as readonly string[]];
  let file: Appends | undefined;
  const known = new Set<number>();
  let noted: readonly Program[] = [];
  let watched = 0;
  /** Those that only lack a file open for writing, at the last look, and those for which somebody has waited. */
  let lacking: readonly number[] = [];
  const waitedFor = new Set<number>();
  /** What was there before the job, and services that were found to be somebody else's. */
  const others = new Set<string>();
  let images: readonly Image[] = [];
  /** Where something that the system holds is surely the job's. */
  let surely: readonly string[] = [];

  const ask = startAsking(PYTHON, [...ALONE, ASKS, spared], ANSWERS, clock.ring);
  async function look(): Promise<Look | 'could not ask'> {
    const said = await ask('look');
    if (said === undefined) return 'could not ask';
    const { everybody, own } = JSON.parse(said) as { readonly everybody: readonly (readonly [number, number, number, number])[]; readonly own: readonly Told[] };
    const all = own.map((one) => ({ ...one, words: one.words.map(textOf), file: textOf(one.file), folder: textOf(one.folder), tmpdir: textOf(one.tmpdir) }));
    const me = all.find(({ number }) => number === process.pid);
    return me ? { all, everybody: everybody.map(([start, by, number, coalition]) => ({ start, by, number, coalition })), me } : 'could not ask';
  }
  /** Those of them that write into one of these folders. Nobody is asked about when there are none, as at nearly every look. */
  async function writing(some: readonly Told[], into: readonly string[]): Promise<readonly number[] | 'could not ask'> {
    if (!some.length || !into.length) return [];
    const said = await ask(`writes ${some.map(({ start, number }) => `${start} ${number}`).join(' ')}`);
    if (said === undefined) return 'could not ask';
    return (JSON.parse(said) as readonly (readonly [number, readonly string[]])[]).flatMap(([start, files]) => writesInto(files.map(textOf), into) ? [start] : []);
  }
  async function ofTheJob(): Promise<readonly Told[] | 'could not ask'> {
    const before = noted;
    const now = await look();
    if (now === 'could not ask') return now;
    const { all, everybody, me } = now;
    const may = ends === 'only its own' ? mayBeOurs(all, everybody, me, { known, tmpdirs }) : [];
    const writes = await writing(may, tmpdirs);
    if (writes === 'could not ask') return writes;
    lacking = may.flatMap(({ start }) => writes.includes(start) ? [] : [start]);
    for (const start of writes) known.add(start);
    const kin = kinOf(all, everybody, me, { known, noted, folders, tmpdirs });
    // It stood there alone, so everybody who came later came for the job.
    const own = ends === 'only its own' ? kin : all.filter((one) => kin.includes(one) || (one.coalition === me.coalition && one.start > me.start));
    for (const { start } of own) known.add(start);
    // Something can have been started while the system answered.
    noted = [...own.map(({ number, start }) => ({ number, start })), ...noted.filter((one) => !before.includes(one))];
    return own;
  }
  /** Looks now and then who is there, for as long as somebody is. */
  function watches(turn: number, looks: number): void {
    clock.ring(LOOKS[looks] === undefined ? LOOKS_EVERY : LOOKS[looks] - (LOOKS[looks - 1] ?? 0), () => {
      if (turn === watched) void ofTheJob().then((left) => { if (turn === watched && (left === 'could not ask' || left.length)) watches(turn, looks + 1); });
    });
  }

  /** The services of this account, each by its whole name. The part of whoever sits at the screen is there only while somebody does. */
  async function services(): Promise<readonly string[] | 'could not ask'> {
    const out: string[] = [];
    for (const domain of [`user/${process.getuid?.()}`, `gui/${process.getuid?.()}`]) {
      const { code, out: said } = await startOne(launchctl, ['print', domain], HOLDS_MOST);
      if (code === 0) out.push(...servicesIn(said).map((label) => `${domain}/${label}`)); else if (domain.startsWith('user/')) return 'could not ask';
    }
    return out;
  }
  async function opened(): Promise<readonly Image[] | 'could not ask'> {
    const { code, out } = await startOne(HDIUTIL, ['info'], HOLDS_MOST);
    return code === 0 ? imagesIn(out) : 'could not ask';
  }
  async function held(): Promise<readonly Takes[] | 'could not ask'> {
    const [all, now, mounted] = [await services(), await opened(), await startOne(MOUNT, [], HOLDS_MOST)];
    if (all === 'could not ask' || now === 'could not ask' || mounted.code !== 0) return 'could not ask';
    const out: Takes[] = [];
    for (const name of all) {
      if (others.has(name)) continue;
      const { code, out: said } = await startOne(launchctl, ['print', name], HOLDS_MOST);
      if (code === 0 && isServiceOf(surely, said)) out.push([launchctl, ['bootout', name]]); else others.add(name);
    }
    const mine = imagesOf(surely, now, images);
    // A disk that somebody has mounted by hand is not given up, not even by force, before it is taken from its place.
    const places = new Set([...mountedIn(surely, mounted.out), ...mine.flatMap((one) => one.places)]);
    return [...out, ...[...places].map((place): Takes => [UMOUNT, ['-f', place]]), ...mine.map(({ disk }): Takes => [HDIUTIL, ['detach', '-force', disk]])];
  }

  return {
    async begin(run, { copy, tmp }) {
      [folders, tmpdirs] = [[realpathSync(tmp), ...copy === null ? [] : [`${realpathSync(home)}${copy.slice(home.length)}`]], [...new Set([tmp, realpathSync(tmp)])]];
      file = await appendTo(inRun(`${home}/runs`, run, 'output'));
      const [now, all, there] = await Promise.all([look(), services(), opened()]);
      // The temporary folder is new. In a copy something may lie since long before.
      surely = all === 'could not ask' || there === 'could not ask' ? folders.slice(0, 1) : folders;
      if (all !== 'could not ask') for (const one of all) others.add(one);
      if (there !== 'could not ask') images = there;
      if (now === 'could not ask') return ends;
      const members = now.everybody.filter(({ coalition }) => coalition === now.me.coalition);
      ends = now.me.coalition === 0 ? ends : endsOf(members.filter(({ by, start }) => by !== now.me.start || start === now.me.start).map(({ start }) => now.all.find((one) => one.start === start) ?? 'unknown'), process.pid);
      return ends;
    },
    async start(what, folder, variables, prints, measures = false) {
      const words = 'text' in what ? ['bash', '-c', what.text] : what.words;
      const [program, ...args] = measures ? [SHELL] as const : [...STEPS_BACK, SHELL] as const;
      const { number, exit, silent, reads } = startJob(program, [...args, '-c', BEGINS, 'sh', folder, ...words], variables, prints);
      if (number !== undefined) noted = [...noted, { number, start: 0 }];
      if (ends === 'only its own') watches(watched += 1, 0);
      return { exit: exit.then(({ code, signal }) => code ?? (signal ? 128 + constants.signals[signal] : DID_NOT_START)), silent, reads };
    },
    async running() {
      let left = await ofTheJob();
      for (let looks = 0; looks < OPENS_LOOKS && !left.length && lacking.some((start) => !waitedFor.has(start)); looks += 1) {
        await new Promise<void>((resolve) => { clock.ring(OPENS, resolve); });
        left = await ofTheJob();
      }
      if (!left.length) for (const start of lacking) waitedFor.add(start);
      return left === 'could not ask' ? left : left.map(({ number, start, words }): Running => ({ number, start, command: words.join(' ') }));
    },
    async shows(run, tmp) {
      const now = await look();
      if (now === 'could not ask') return now;
      const names = tmp === '' ? [] : [...new Set([tmp, tmp.replace(/^\/private/, '')])];
      if (now.all.some((one) => names.includes(one.tmpdir) || names.some((name) => [one.folder, one.file].some((path) => path === name || path.startsWith(`${name}/`))))) return 'yes';
      const writes = await writing(names.length ? letGo(now.all, now.everybody) : [], names);
      return typeof writes === 'string' ? writes : writes.length ? 'yes'
        : tmp === '' && mayStillRun(await changedAt(inRun(`${home}/runs`, run, 'output')), clock.now()) ? 'could not ask' : 'no';
    },
    async end({ number, start }, how) {
      if (known.has(start)) await ask(`end ${start} ${number} ${constants.signals[how === 'ask' ? 'SIGTERM' : 'SIGKILL']}`);
    },
    async release() {
      const all = await held();
      if (all === 'could not ask') return all;
      for (const [program, args] of all) await startOne(program, args, HOLDS_MOST);
      return all.length ? 'something' : 'nothing';
    },
    async write(bytes) {
      try { await file?.write(bytes); return 'kept'; } catch (error) { if (isNoRoom(error)) return 'no-room'; throw error; }
    },
    read: async (at, size) => await file?.read(at, size) ?? new Uint8Array(0),
  };
}
