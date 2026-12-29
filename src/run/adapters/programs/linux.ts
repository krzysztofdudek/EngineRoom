// The programs of a job on Linux. Who is whose stands in /proc, and which group a worker stands in is said by the kernel.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { constants } from 'node:os';
import { appendTo, changedAt, isNoRoom, type Appends } from '../../../careful/files.ts';
import { startJob } from '../../../careful/programs.ts';
import { inRun } from '../../../shared/domain/run-folder.ts';
import type { Clock } from '../../../shared/ports/clock.ts';
import { endsOf, mayStillRun, unitOf, type Ends, type Program, type Seen } from '../../domain/group.ts';
import { ownOf, type Looked } from '../../domain/own.ts';
import type { Programs, Running } from '../../ports/programs.ts';

/** When the job is looked at while it runs, in milliseconds after a start. What starts and lets go at once is gone from the tree soon. */
const LOOKS = [50, 150, 300, 600, 1_000];
const LOOKS_EVERY = 2_000;
/** A program that has ended, and whose parent has not asked how. */
const HAS_ENDED = /^[ZX]$/;
/**
 * Every program hands its limits on to what it starts, and the system shows them of each, also of one that hides the rest, such as
 * `ssh-agent`. The limit for locked files is without effect since Linux 2.4, so a number of the job's own can stand there. `dash`
 * calls it `-w`, `bash` calls it `-x`.
 *
 * Before that: when memory runs out, the kernel ends whoever has the highest score. So a program of a job goes before the worker and
 * before what the person has open.
 */
const MARKS = '{ echo 800 >/proc/self/oom_score_adj; } 2>/dev/null; ulimit -S -w "$1" 2>/dev/null || ulimit -S -x "$1" 2>/dev/null; cd "$2" && shift 2 && exec "$@"';
const MARK = /^Max file locks\s+(\d+)\s/m;
/** The temporary folder belongs to it, because no two of them are there at once. The name of a run alone could come twice. */
export const markOf = (run: string, tmp: string) => String(createHash('sha256').update(`${run} ${tmp}`).digest().readUIntBE(0, 6) + 1);
/** What a shell says when a program could not even begin. */
const DID_NOT_START = 126;

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';
/** What the system tells of one program. It can end at any moment, and some it shows to nobody. */
function told<T>(ask: () => T): T | 'gone' | 'could not ask' {
  try { return ask(); } catch (error) {
    if (['ENOENT', 'ESRCH'].includes(codeOf(error))) return 'gone';
    if (['EACCES', 'EPERM'].includes(codeOf(error))) return 'could not ask';
    throw error;
  }
}
const isTold = <T>(answer: T | 'gone' | 'could not ask'): answer is T => answer !== 'gone' && answer !== 'could not ask';

type InTree = Program & { readonly parent: number; readonly processes: number };
/** The name of a program may hold spaces and brackets, so the fields count from the last one. */
function inTree(number: number): InTree | 'gone' | 'could not ask' {
  const stat = told(() => readFileSync(`/proc/${number}/stat`, 'utf8'));
  if (!isTold(stat)) return stat;
  const [state = '', parent, processes, ...more] = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  return HAS_ENDED.test(state) ? 'gone' : { number, start: Number(more[16]), parent: Number(parent), processes: Number(processes) };
}
function seen(number: number): Seen | 'gone' | 'could not ask' {
  const [one, words] = [inTree(number), told(() => readFileSync(`/proc/${number}/cmdline`, 'utf8'))];
  return isTold(one) && isTold(words) ? { number, start: one.start, parent: one.parent, words: words.split('\0').slice(0, -1) } : isTold(one) ? words as 'gone' : one;
}

/** The group of this program: the numbers of all in it and in the groups below it. Zero is somebody that this program cannot see. */
function inGroup(): readonly number[] | 'could not ask' {
  const mine = told(() => /^0::(\/.*)$/m.exec(readFileSync('/proc/self/cgroup', 'utf8'))?.[1]);
  if (!isTold(mine) || mine === undefined) return 'could not ask';
  const out: number[] = [];
  function looks(folder: string): boolean {
    const members = told(() => readFileSync(`${folder}/cgroup.procs`, 'utf8'));
    const below = told(() => readdirSync(folder, { withFileTypes: true }));
    if (members === 'gone' || below === 'gone') return true;
    if (members === 'could not ask' || below === 'could not ask') return false;
    out.push(...members.split('\n').filter(Boolean).map(Number));
    return below.filter((one) => one.isDirectory()).every((one) => looks(`${folder}/${one.name}`));
  }
  return looks(`/sys/fs/cgroup${mine}`) && out.includes(process.pid) ? out : 'could not ask';
}

/** `home` is where the copies lie and the folders of the runs. */
export function programsOn(home: string, clock: Clock): Programs {
  const me = inTree(process.pid);
  let ends: Ends = 'only its own';
  let mark = '';
  let file: Appends | undefined;
  let noted: readonly Program[] = [];
  let watched = 0;

  /** Every program of this account and of this job, with what makes it one of the job. */
  function everybody(): readonly Looked[] {
    const account = process.getuid?.();
    const out: Looked[] = [];
    for (const name of readdirSync('/proc')) {
      const number = Number(name);
      if (!Number.isInteger(number)) continue;
      const owner = told(() => statSync(`/proc/${number}`).uid);
      const one = owner === account ? inTree(number) : 'gone';
      if (!isTold(one)) continue;
      const limits = told(() => readFileSync(`/proc/${number}/limits`, 'latin1'));
      const has = isTold(limits) ? MARK.exec(limits)?.[1] : undefined;
      const words = told(() => readFileSync(`/proc/${number}/cmdline`, 'latin1'));
      out.push({ ...one, words: isTold(words) ? words.split('\0').slice(0, -1) : [], marked: has === undefined ? 'no' : has === mark ? 'ours' : 'of another run' });
    }
    return out;
  }
  function ofTheJob(): readonly Looked[] | 'could not ask' {
    if (!isTold(me)) return 'could not ask';
    const all = everybody();
    const worker = all.find(({ number, start }) => number === me.number && start === me.start);
    if (!worker) return 'could not ask';
    const own = ownOf(all, me, noted);
    noted = own.map(({ number, start }) => ({ number, start }));
    if (ends === 'only its own') return own;
    const members = inGroup();
    if (members === 'could not ask') return members;
    // It stood there alone, so everybody who came later came for the job.
    return all.filter((one) => own.includes(one) || (members.includes(one.number) && one.number !== me.number && one.number !== worker.parent && one.start >= me.start));
  }
  /** Looks now and then who is there, for as long as somebody is. */
  function watches(turn: number, looks: number): void {
    clock.ring(LOOKS[looks] === undefined ? LOOKS_EVERY : LOOKS[looks] - (LOOKS[looks - 1] ?? 0), () => {
      if (turn !== watched) return;
      const left = ofTheJob();
      if (left === 'could not ask' || left.length) watches(turn, looks + 1);
    });
  }

  return {
    async begin(run, { tmp }) {
      mark = markOf(run, tmp);
      file = await appendTo(inRun(`${home}/runs`, run, 'output'));
      const members = inGroup();
      const looked = members === 'could not ask' ? members : members.map((number) => number === 0 ? 'could not ask' as const : seen(number)).filter((one) => one !== 'gone').map((one) => one === 'could not ask' ? 'unknown' as const : one);
      ends = endsOf(looked, process.pid);
      return ends;
    },
    async start(what, folder, variables, prints) {
      const words = 'text' in what ? ['bash', '-c', what.text] : what.words;
      const { exit, silent, reads } = startJob('/bin/sh', ['-c', MARKS, 'sh', mark, folder, ...words], variables, prints);
      if (ends === 'only its own') watches(watched += 1, 0);
      return { exit: exit.then(({ code, signal }) => code ?? (signal ? 128 + constants.signals[signal] : DID_NOT_START)), silent, reads };
    },
    async running() {
      const left = ofTheJob();
      return left === 'could not ask' ? left : left.map(({ number, start, words }): Running => ({ number, start, command: Buffer.from(words.join(' '), 'latin1').toString() }));
    },
    async shows(run, tmp) {
      const [theirs, group, account] = [markOf(run, tmp), `/${unitOf(run, '')}`, process.getuid?.()];
      for (const name of readdirSync('/proc')) {
        const number = Number(name);
        if (!Number.isInteger(number) || told(() => statSync(`/proc/${number}`).uid) !== account || !isTold(inTree(number))) continue;
        const [limits, stands] = ['limits', 'cgroup'].map((what) => told(() => readFileSync(`/proc/${number}/${what}`, 'latin1')));
        if (limits === 'could not ask' || stands === 'could not ask') return 'could not ask';
        if (MARK.exec(limits as string)?.[1] === theirs || stands?.includes(group)) return 'yes';
      }
      return tmp === '' && mayStillRun(await changedAt(inRun(`${home}/runs`, run, 'output')), clock.now()) ? 'could not ask' : 'no';
    },
    async end({ number, start }, how) {
      const now = inTree(number);
      if (!isTold(now) || now.start !== start) return;
      told(() => process.kill(number, how === 'ask' ? 'SIGTERM' : 'SIGKILL'));
    },
    // The door to the systemd of the account is closed for a worker, and nobody mounts anything without an administrator.
    release: async () => 'nothing',
    async write(bytes) {
      try { await file?.write(bytes); return 'kept'; } catch (error) { if (isNoRoom(error)) return 'no-room'; throw error; }
    },
    read: async (at, size) => await file?.read(at, size) ?? new Uint8Array(0),
  };
}
