// Workers in the person's account. The person's own systemd gives each a group below `engineroom.slice`, in a part for each receiver, named after its run, and the
// kernel says who is in it. So a worker outlives whoever started it, and nobody stands in its group beside the job.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { start, startOn } from '../../../careful/programs.ts';
import { remove } from '../../../careful/files.ts';
import { pairAt, wireTo, type Wire } from '../../../careful/wires.ts';
import type { End } from '../../../passage/offers.ts';
import { heldIn, stillIn, workedIn } from '../../../shared/domain/group.ts';
import { isMark, type Mark } from '../../../shared/domain/texts.ts';
import { unitOf } from '../../domain/group.ts';
import { doorOf } from '../../domain/waits.ts';
import type { Starts, Uses } from '../../ports/starts.ts';

const [RUN, TELL, APART] = ['/usr/bin/systemd-run', '/usr/bin/systemctl', '/usr/bin/setsid'];
/** How long the system may take to hear an order, in milliseconds. */
const ORDER = 10_000;
const GROUP = /^engineroom-([0-9a-z]+)-[0-9a-z]+\.scope$/;
/** What a worker needs of the variables of the person. Whatever else stands there may be a key, and the job could read it. */
const PASSES = /^(HOME|PATH|LANG|LANGUAGE|LC_[A-Z]+|TZ|USER|LOGNAME|SHELL|XDG_RUNTIME_DIR|DBUS_SESSION_BUS_ADDRESS)$/;

/** With it systemd leaves a group alone in which the kernel has ended one program for want of memory. Otherwise it ends the worker too, and nobody tells how the job ended. The property that says so has no name before systemd 253. */
const LIVES_ON = '--property=Delegate=yes';

/** The name of a file in which the kernel counts for one group without those within it. */
const ofItself = (file: string) => `${file}.local`;

const isNothing = (error: unknown) => ['ENOENT', 'ENODEV', 'ESRCH'].includes((error as NodeJS.ErrnoException).code ?? '');
async function unlessGone<T>(read: () => Promise<T>): Promise<T | undefined> {
  try { return await read(); } catch (error) { if (isNothing(error)) return undefined; throw error; }
}
const asked = async <T>(does: () => Promise<T>): Promise<T | 'could not ask'> => { try { return await does(); } catch { return 'could not ask'; } };

/** The part of a receiver, named after its folder. */
const partOf = (folder: string, above: string) => `${above}-${createHash('sha256').update(folder).digest('hex').slice(0, 12)}.slice`;
/** What gives a worker its group. */
const groupFor = (folder: string, name: Mark, fresh: string, above: string) => ['--user', '--scope', '--quiet', '--collect', `--slice=${partOf(folder, above)}`, `--unit=${unitOf(name, fresh)}`, LIVES_ON];
/** With nothing behind the sign the system holds a group to no number. */
const quotaOf = (cores: number | null) => `CPUQuota=${cores === null ? '' : `${Math.max(1, Math.round(cores * 100))}%`}`;

export type Person = {
  /** The number of this account, and its variables. */
  readonly number: number; readonly own: Readonly<Record<string, string>>;
  /** The words that start a worker. */
  readonly worker: readonly string[];
  /** A folder of this program, where a door hangs for a moment. Two receivers with two folders never see each other's workers. */
  readonly folder: string;
  /** A name that no other start has had. */
  readonly fresh: () => string;
  /** Makes a connection of the passage out of a wire. */
  readonly endOf: (wire: Wire) => End;
  /** Where the kernel shows the groups, and the name above those of all receivers. */
  readonly groups?: string; readonly above?: string;
};
export function startsOn({ number, own, worker, folder, fresh, endOf, groups = '/sys/fs/cgroup', above = 'engineroom' }: Person): Starts {
  const mine = `${groups}/user.slice/user-${number}.slice/user@${number}.service`;
  const place = `${mine}/${above}.slice/${partOf(folder, above)}`;
  const variables = Object.fromEntries(Object.entries(own).filter(([name]) => PASSES.test(name)));
  /** The groups of all runs. Without the systemd of the person nobody knows anything, and that is something else than no run. */
  async function all(): Promise<readonly { readonly run: Mark; readonly name: string; readonly isFrozen: boolean }[]> {
    await readFile(`${mine}/cgroup.events`, 'utf8');
    const names = await unlessGone(() => readdir(`${place}`)) ?? [];
    const out = [];
    for (const name of names) {
      const run = GROUP.exec(name)?.[1];
      if (!run || !isMark(run)) continue;
      const said = await unlessGone(() => readFile(`${place}/${name}/cgroup.events`, 'utf8')) ?? '';
      if (/^populated 1$/m.test(said)) out.push({ run, name, isFrozen: /^frozen 1$/m.test(said) });
    }
    return out;
  }
  /**
   * All jobs together weigh a tenth of whatever else runs in this account, when both want the processor. The weight counts between
   * neighbours only, so it belongs to the group above all receivers. It is forgotten when the computer starts anew. A systemd that refuses it starts workers all the same.
   */
  let weighs: Promise<unknown> | undefined;
  const lightens = () => weighs ??= start(TELL, ['--user', 'set-property', '--runtime', `${above}.slice`, 'CPUWeight=10'], ORDER, variables);
  const withinAt = async (at: string) => (await unlessGone(() => readdir(at, { withFileTypes: true })) ?? []).flatMap((one) => one.isDirectory() ? [one.name] : []);
  /** A group within it that was held alone counts too. Each of them counts what was held above it as well, so they are never added up. */
  async function stillAt(at: string): Promise<number | null> {
    const said = await unlessGone(() => readFile(`${at}/${ofItself('cgroup.stat')}`, 'utf8'));
    const mine = said === undefined ? null : stillIn(said);
    if (mine === null) return null;
    return Math.max(mine, ...(await Promise.all((await withinAt(at)).map((name) => stillAt(`${at}/${name}`)))).map((one) => one ?? 0));
  }
  /** The words of all in a group and in those within it. */
  async function wordsAt(at: string): Promise<readonly (readonly string[])[]> {
    const members = (await unlessGone(() => readFile(`${at}/cgroup.procs`, 'utf8')) ?? '').split('\n').filter((number) => number && number !== '0');
    const said = await Promise.all(members.map((number) => unlessGone(() => readFile(`/proc/${number}/cmdline`, 'utf8'))));
    return [...said.flatMap((words) => words ? [words.split('\0').slice(0, -1)] : []), ...(await Promise.all((await withinAt(at)).map((name) => wordsAt(`${at}/${name}`)))).flat()];
  }
  const of = async (run: Mark) => (await all()).filter((one) => one.run === run).map(({ name }) => name);
  return {
    ready: () => asked(async () => { await all(); return 'yes' as const; }),
    async open(run, cores) {
      const name = fresh();
      const door = `${folder}/${name}`;
      const pair = await pairAt(door);
      await remove(door);
      if (!pair) return 'could not ask';
      const [here, there] = pair;
      await lightens();
      if (await startOn(there, RUN, [...groupFor(folder, run, name, above), ...cores === null ? [] : [`--property=${quotaOf(cores)}`], ...worker], variables)) return endOf(here);
      here.destroy();
      return 'could not ask';
    },
    knock: (job, cores) => asked(async () => {
      const names = await of(job);
      if (!names.length || !existsSync(doorOf(folder, job))) return 'nobody' as const;
      await lightens();
      for (const name of names) if ((await start(TELL, ['--user', 'set-property', '--runtime', name, quotaOf(cores)], ORDER, variables)).code !== 0) return 'could not ask' as const;
      const wire = await wireTo(doorOf(folder, job));
      return wire ? endOf(wire) : 'nobody' as const;
    }),
    async waits(job) {
      const wire = await wireTo(doorOf(folder, job));
      wire?.destroy();
      return wire !== undefined;
    },
    runs: (run) => asked(async () => {
      const mine = (await all()).filter((one) => one.run === run);
      return mine.some(({ isFrozen }) => isFrozen) ? 'frozen' as const : mine.length ? 'yes' as const : 'no' as const;
    }),
    all: () => asked(async () => [...new Set((await all()).map(({ run }) => run))]),
    end: (run) => asked(async () => {
      const names = await of(run);
      if (names.length) await start(TELL, ['--user', 'kill', '--signal=SIGKILL', ...names], ORDER, variables);
      await remove(doorOf(folder, run));
      return 'asked' as const;
    }),
    words: (job) => asked(async () => (await Promise.all((await of(job)).map((name) => wordsAt(`${place}/${name}`)))).flat()),
    uses: (run, containers) => asked(async () => {
      // Docker has a group for each container at one of two places, as it was set up.
      const names = await of(run);
      const all = [...names.map((name) => [name, `${place}/${name}`]), ...containers.flatMap((one) => [`system.slice/docker-${one}.scope`, `docker/${one}`].map((at) => [one, `${groups}/${at}`]))];
      return (await Promise.all(all.map(async ([name = '', at]): Promise<readonly Uses[]> => {
        const [time, current, holds] = await Promise.all(['cpu.stat', 'memory.current', 'memory.stat'].map((file) => unlessGone(() => readFile(`${at}/${file}`, 'utf8'))));
        return time === undefined || current === undefined || holds === undefined ? [] : [{ of: name, processor: workedIn(time), memory: heldIn(current, holds), still: names.includes(name) ? await stillAt(at ?? '') : null }];
      }))).flat();
    }),
  };
}

/**
 * What starts a worker that waits for the place of a job. Its door comes last of its words. It gets all of `own`, whatever stands there. `setsid` goes at once, so the
 * worker is no child of the command: whoever ends a command with all its children, as an agent does at a limit, would end it too.
 */
export const waitingOn = ({ number, own, worker, folder, fresh, above = 'engineroom' }: Omit<Person, 'endOf' | 'groups'>) => (job: Mark): { readonly program: string; readonly args: readonly string[]; readonly variables: Readonly<Record<string, string>> } =>
  ({ program: APART, args: ['--fork', RUN, ...groupFor(folder, job, fresh(), above), ...worker, doorOf(folder, job)], variables: { XDG_RUNTIME_DIR: `/run/user/${number}`, ...own } });
