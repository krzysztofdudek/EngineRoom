// Workers in the person's account on a Mac. The person's launchd starts each as a service of its own, named after its run, and gives it a
// coalition that nobody leaves. So a worker outlives whoever started it, and nobody stands in its group beside the job. A job in the person's own folder is
// another matter: see `macos-own.ts`.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { remove, write } from '../../../careful/files.ts';
import { isEmpty, start, startAsking } from '../../../careful/programs.ts';
import { doorAt, wireTo, type Wire } from '../../../careful/wires.ts';
import type { End } from '../../../passage/offers.ts';
import type { Clock } from '../../../shared/ports/clock.ts';
import type { Mark } from '../../../shared/domain/texts.ts';
import { servicesIn } from '../../domain/holds.ts';
import { fileFor, labelOf, runOf, serviceIn, type Service } from '../../domain/services.ts';
import { SPARED } from '../../domain/kin.ts';
import { doorOf } from '../../domain/waits.ts';
import type { Starts } from '../../ports/starts.ts';
import { ownOnMac } from './macos-own.ts';

/** `-I` and `-S` keep away whatever the person has set for their own Python. */
const [PYTHON, ALONE] = ['/usr/bin/python3', ['-I', '-S']];
const [ASKS, BEGINS] = ['macos.py', 'macos-begins.py'].map((name) => fileURLToPath(new URL(name, import.meta.url))) as [string, string];
/** How long the system may take to hear an order, and a worker to come to the door, in milliseconds. */
const [ORDER, COMES] = [10_000, 30_000];
/** What a worker needs of the variables of the person. Whatever else stands there may be a key, and the job could read it. */
const PASSES = /^(HOME|PATH|LANG|LANGUAGE|LC_[A-Z]+|TZ|USER|LOGNAME|SHELL)$/;

const asked = async <T>(does: () => Promise<T>): Promise<T | 'could not ask'> => { try { return await does(); } catch { return 'could not ask'; } };

export type PersonOnMac = {
  /** The number of this account, and its variables. */
  readonly number: number; readonly own: Readonly<Record<string, string>>;
  /** The words that start a worker. The first one is a whole path. */
  readonly worker: readonly string[];
  /** A folder of this program, where a door hangs for a moment. Two receivers with two folders never see each other's workers. */
  readonly folder: string;
  /** Where a worker writes what went wrong. */
  readonly log: string;
  /** A name that no other start has had. */
  readonly fresh: () => string;
  /** Makes a connection of the passage out of a wire. */
  readonly endOf: (wire: Wire) => End;
  readonly clock: Pick<Clock, 'ring'>;
  /** What the names of the services begin with. */
  readonly kind: string;
  readonly launchctl?: string;
  readonly spared?: string;
};
type Group = { readonly programs: number; readonly still: boolean; readonly worked: number; readonly held: number };
type There = { readonly run: Mark; readonly label: string; readonly coalition: number | null; /** Nothing when launchd has not started it yet. */ readonly group: Group | null };

export function startsOnMac({ number, own, worker, folder, log, fresh, endOf, clock, kind, launchctl = '/bin/launchctl', spared = SPARED }: PersonOnMac): Starts {
  const domain = `gui/${number}`;
  const part = createHash('sha256').update(folder).digest('hex').slice(0, 12);
  const variables = Object.fromEntries(Object.entries(own).filter(([name]) => PASSES.test(name)));
  const ask = startAsking(PYTHON, [...ALONE, ASKS, spared], ORDER, clock.ring);
  const goes = (label: string) => start(launchctl, ['bootout', `${domain}/${label}`], ORDER);
  /** The coalition of each service. It never gets another one. */
  const known = new Map<string, number>();

  async function services(): Promise<readonly string[]> {
    const { code, out } = await start(launchctl, ['print', domain], ORDER);
    if (code !== 0) throw new Error(launchctl);
    return servicesIn(out);
  }
  /** Nothing when it has gone meanwhile. */
  async function service(label: string): Promise<Service | undefined> {
    const { code, out } = await start(launchctl, ['print', `${domain}/${label}`], ORDER);
    if (code === null) throw new Error(launchctl);
    return code === 0 ? serviceIn(out) : undefined;
  }
  async function groupsOf(coalitions: readonly number[]): Promise<Readonly<Record<string, Group>>> {
    if (!coalitions.length) return {};
    const said = await ask(`look ${coalitions.join(' ')}`);
    if (said === undefined) throw new Error(ASKS);
    return JSON.parse(said);
  }
  /** The services of all runs of which a program is left, or may still come. The others are taken away here, because launchd keeps them. */
  async function all(): Promise<readonly There[]> {
    const mine = (await services()).flatMap((label) => { const run = runOf(label, { kind, part }); return run ? [{ run, label }] : []; });
    for (const { label } of mine) {
      if (known.has(label)) continue;
      const coalition = (await service(label))?.coalition;
      if (coalition) known.set(label, coalition);
    }
    const groups = await groupsOf(mine.flatMap(({ label }) => known.get(label) ?? []));
    const out: There[] = [];
    for (const { run, label } of mine) {
      const coalition = known.get(label) ?? null;
      const group = coalition === null ? undefined : groups[coalition];
      if (group?.programs) { out.push({ run, label, coalition, group }); continue; }
      const its = await service(label);
      if (its && !its.isOver) { out.push({ run, label, coalition, group: null }); continue; }
      if (its) await goes(label);
      known.delete(label);
    }
    return out;
  }
  const of = async (run: Mark) => (await all()).filter((one) => one.run === run);
  const owns = ownOnMac({ python: [PYTHON, ...ALONE], folder, spared, within: ORDER, clock });
  /** The programs of a job in the person's own folder, together. */
  async function ownOf(job: Mark, early = false): Promise<readonly Pick<There, 'label' | 'group'>[]> {
    const its = (await owns.all(early)).find((one) => one.job === job);
    if (!its) return [];
    const said = await ask(`used ${its.programs.map(({ number }) => number).join(' ')}`);
    if (said === undefined) throw new Error(ASKS);
    const group: Group = JSON.parse(said);
    return [{ label: job, group: { ...group, worked: owns.worked(job, group.worked) } }];
  }

  return {
    ready: () => asked(async () => {
      await services();
      if (isEmpty(PYTHON)) return 'no' as const;
      const { code } = await start(PYTHON, [...ALONE, '-c', ''], ORDER);
      return code === null ? 'could not ask' as const : code === 0 ? 'yes' as const : 'no' as const;
    }),
    open: (run) => asked(async () => {
      if (isEmpty(PYTHON)) return 'could not ask';
      const name = fresh();
      const [door, file] = [`${folder}/${name}`, `${folder}/${name}.plist`];
      const label = labelOf({ kind, part, run, name });
      const came = Promise.withResolvers<Wire | undefined>();
      let first: Wire | undefined;
      const shuts = await doorAt(door, (wire) => { if (first) wire.destroy(); else { first = wire; came.resolve(wire); } });
      if (!shuts) return 'could not ask';
      const calm = clock.ring(COMES, () => came.resolve(undefined));
      try {
        await write(file, fileFor({ label, words: [PYTHON, ...ALONE, BEGINS, door, Object.keys(variables).join(' '), ...worker], variables, log }), 0o600);
        const { code } = await start(launchctl, ['bootstrap', domain, file], ORDER);
        const wire = code === 0 ? await came.promise : undefined;
        if (wire) return endOf(wire);
        await goes(label);
        return 'could not ask';
      } finally {
        calm();
        shuts();
        await Promise.all([remove(door), remove(file)]);
      }
    }),
    // Nothing here holds a program to a number of cores.
    knock: (job) => asked(async () => {
      if (!existsSync(doorOf(folder, job))) return 'nobody' as const;
      await services();
      const wire = (await owns.all()).some((one) => one.job === job) ? await wireTo(doorOf(folder, job)) : undefined;
      return wire ? endOf(wire) : 'nobody' as const;
    }),
    async waits(job) {
      const wire = await wireTo(doorOf(folder, job));
      wire?.destroy();
      return wire !== undefined;
    },
    runs: (run) => asked(async () => {
      const mine = [...await of(run), ...await ownOf(run, true)];
      return mine.some(({ group }) => group?.still) ? 'frozen' as const : mine.length ? 'yes' as const : 'no' as const;
    }),
    all: () => asked(async () => [...new Set([...(await all()).map(({ run }) => run), ...(await owns.all(true)).map(({ job }) => job)])]),
    end: (run) => asked(async () => {
      const mine = (await of(run)).flatMap(({ coalition }) => coalition ?? []);
      if (mine.length && await ask(`end ${mine.join(' ')}`) === undefined) return 'could not ask';
      await owns.end(run);
      return 'asked' as const;
    }),
    words: (job) => asked(async () => (await owns.all()).filter((one) => one.job === job).flatMap(({ programs }) => programs.map(({ words }) => words))),
    uses: (run) => asked(async () => [...await of(run), ...await ownOf(run)].flatMap(({ label, group }) => group ? [{ of: label, processor: group.worked, memory: group.held, still: null }] : [])),
  };
}
