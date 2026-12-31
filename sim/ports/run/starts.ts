import type { End } from '../../../src/passage/offers.ts';
import type { Starts, Uses } from '../../../src/run/ports/starts.ts';
import type { ContainerNumber, Mark } from '../../../src/shared/domain/texts.ts';
import { invented } from '../passage/end.ts';

/** The groups that an invented system keeps, and what ends each of them. They outlive whoever has started them. */
export type Groups = Map<Mark, Set<() => void>>;
/** The worker of a run: it gets its end of the connection, and the group is there until it says so. */
export type Behind = (run: Mark, end: End, group: { atEnd(what: () => void): void; readonly gone: () => void }) => void;

/** The worker that a command has started for a job. It hangs its door itself. */
export type Waiting = (job: Mark, hang: (comes: (end: End) => void) => () => void, group: Parameters<Behind>[2]) => void;

/** `silent`: the system gives no answer to any question, and starts nothing. `lacks`: something that it needs is missing. `frozen`: it holds the programs of every run still. */
export function startsOf(groups: Groups, behind: Behind, { silent = () => false, lacks = () => false, frozen = () => false, uses = () => [{ of: 'worker', processor: 20, memory: 1_000_000, still: null }], words = () => [['node', 'worker.ts']], waiting = () => {} }: { readonly silent?: () => boolean; readonly lacks?: () => boolean; readonly frozen?: (run: Mark) => boolean; readonly uses?: (containers: readonly ContainerNumber[], run: Mark) => readonly Uses[] | 'could not ask'; readonly words?: () => readonly (readonly string[])[] | 'could not ask'; readonly waiting?: Waiting } = {}): Starts & { /** What a command does for a job. */ starts(job: Mark): void } {
  const asked = async <T>(answer: () => T): Promise<T | 'could not ask'> => silent() ? 'could not ask' : answer();
  const doors = new Map<Mark, (end: End) => void>();
  function groupFor(run: Mark): Parameters<Behind>[2] {
    const all = groups.get(run) ?? new Set();
    groups.set(run, all);
    const last: (() => void)[] = [];
    const gone = () => { if (!all.delete(gone)) return; if (!all.size) groups.delete(run); for (const what of last) what(); };
    all.add(gone);
    return { atEnd: (what) => { last.push(what); }, gone };
  }
  function knocked(job: Mark): End | undefined {
    const comes = doors.get(job);
    if (!comes) return undefined;
    const [mine, theirs] = invented();
    comes(theirs);
    return mine;
  }
  return {
    ready: () => asked(() => lacks() ? 'no' : 'yes'),
    open: (run) => asked(() => {
      const [mine, theirs] = invented();
      const group = groupFor(run);
      group.atEnd(() => theirs.close());
      behind(run, theirs, group);
      return mine;
    }),
    starts(job) {
      const group = groupFor(job);
      const shuts = (comes: (end: End) => void) => () => { if (doors.get(job) === comes) doors.delete(job); };
      group.atEnd(() => doors.delete(job));
      waiting(job, (comes) => { doors.set(job, comes); return shuts(comes); }, group);
    },
    knock: (job) => asked(() => knocked(job) ?? 'nobody'),
    async waits(job) { const end = silent() ? undefined : knocked(job); end?.close(); return end !== undefined; },
    runs: (run) => asked(() => !groups.has(run) ? 'no' : frozen(run) ? 'frozen' : 'yes'),
    all: () => asked(() => [...groups.keys()]),
    end: (run) => asked(() => { for (const gone of [...groups.get(run) ?? []]) gone(); return 'asked' as const; }),
    uses: (run, containers) => asked(() => groups.has(run) ? uses(containers, run) : []),
    words: (job) => asked(() => groups.has(job) ? words() : []),
  };
}
