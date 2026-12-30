// A receiver with one job: the watch that ships, on an invented disk and with an invented line.
import { newRun, watch, type Holds, type Noted, type Opens, type Watched } from '../../src/run/offers.ts';
import { readKept, written, type End } from '../../src/passage/offers.ts';
import { clockOf } from '../ports/shared/clock.ts';
import type { Script } from '../worlds/one-job.ts';
import { inventedBytes, lookedAt } from './bytes.ts';
import type { Clock } from './clock.ts';
import { sizeOf, storeOf } from './disk.ts';
import type { Bytes } from '../../src/shared/domain/texts.ts';
import { heldBy, type Life } from './life.ts';
import { allOf } from './talking.ts';
import { another, type Disk, type Run } from './line.ts';

export type Beside = {
  readonly script: Script; readonly clock: Clock; readonly disk: Disk;
  /** The door of the system: each time somebody opens it, a new worker stands behind it. On a full disk it does not open. */
  open(): End | 'cannot open';
  /** The system says whether a program of the run is left. */
  runs(): boolean;
  /** Ends every program of the run, as `end-jobs` does. It can take a while, and it can fail. */
  endJobs(): Promise<void>;
  /** How much of this write finds room. */
  room(): 'all' | 'a part' | 'none';
  said(what: string): void;
};
const AGAIN = 1_000;
const NOTED: Readonly<Partial<Record<Noted, string>>> = {
  'cannot-open': 'cannot open', 'stood-still': 'has stood still', 'waits-no-longer': 'waits no longer', 'ended-as-silent': 'has the run ended', 'nobody-at-the-door': 'finds nobody at the door',
};

/** What the state of the line says of a run. */
function knownOf({ name, since, state, watch }: Run): Watched {
  if (state === null) return { ...newRun(since), ...watch };
  const progress = readKept(JSON.parse(state));
  if (!progress) throw new Error(`nobody can read how far ${name} has come: ${state}`);
  return { since, progress, ...watch };
}

export async function receiver(life: Life, beside: Beside): Promise<void> {
  while (await oneRun(life, beside, beside.disk.runs.at(-1) as Run));
}

/** Whether another run follows it. */
async function oneRun(life: Life, beside: Beside, run: Run): Promise<boolean> {
  const { script, clock, disk } = beside;
  const store = storeOf(run);
  let waited = 0;
  const holds: Holds = {
    output: (printed) => life.step(() => { const there = beside.room(); if (there === 'none') return 'not kept'; beside.said(`writes ${printed.bytes.length} bytes`); return store.output(printed, there === 'a part'); }),
    cut: (at) => life.step(() => { const more = sizeOf(run.output) - at; if (more) beside.said(more > 0 ? `cuts ${more} bytes` : `lacks ${-more} bytes`); return store.cut(at); }),
    keep: ({ progress, since: _, ...watch }) => life.step(() => {
      if (beside.room() !== 'all') return 'not kept';
      store.progress(written(progress));
      run.watch = watch;
      beside.said(`keeps ${progress.at} bytes, ${progress.files.came} files${watch.inLine && progress.begun === null ? ', in the line' : ''}${progress.over ? `, ${progress.over}` : ''}`);
      return 'kept';
    }),
    container: (number) => life.step(() => { beside.said('notes a container'); if (beside.room() !== 'all') return 'not kept'; run.containers.add(number); return 'kept'; }),
    async file({ bytes }, parts) {
      const all = await allOf(bytes);
      const looked = await Promise.all(parts.map(async ({ name, length, runs, at, size }) => {
        const its: Bytes = { size, async *pieces() { if (all === 'gone') yield all; else if (size) yield all.subarray(at, at + size); } };
        return { file: { name, length, runs, bytes: its }, how: await lookedAt(10 + script.made.findIndex((one) => one.name === name), its) };
      }));
      return life.step(() => { beside.said('notes a file'); return beside.room() === 'all' && looked.map(({ file, how }) => store.file(file, how)).every((how) => how === 'kept') ? 'kept' : 'not kept'; });
    },
    fetched: async ({ what }) => ({ do: 'go-on', bytes: what === 'code' ? { ...inventedBytes(1, script.code - (script.codeLacks ?? 0)), size: script.code } : inventedBytes(2, script.packages) }),
    async place() { waited += 1; return waited > script.waits ? { do: 'begin', processes: script.processes } : { do: 'wait' }; },
    wish: () => clock.now() >= (script.withdrawnAt ?? Infinity) ? 'withdrawn' : null,
    notes: (what) => { if (life.alive()) beside.said(NOTED[what] ?? `${what}, ${knownOf(run).progress.over ?? 'not over'}`); },
  };
  const watched = (end: End): End => ({
    ...end,
    line: (most) => end.line(most).then((heard) => { beside.said(`hears ${typeof heard === 'string' ? heard : heard.line}`); return heard; }),
    write(bytes) { beside.said(`says ${bytes.length} bytes`); return end.write(bytes); },
  });
  const opens: Opens = {
    async open() { const end = await life.step(() => beside.open()); return end === 'cannot open' ? 'could not ask' : watched(heldBy(life, end)); },
    runs: () => life.step(() => beside.runs() ? 'yes' : 'no'),
    end: () => beside.endJobs(),
  };
  const real = clockOf(clock);
  /** With a program its alarms are gone. */
  const mine = { ...real, ring(after: number, what: () => void) { const calm = real.ring(after, () => { if (life.alive()) what(); }); life.atEnd(calm); return calm; } };
  const over = await watch({ ...script.job, run: run.name }, knownOf(run), holds, opens, mine);
  beside.said(`ends the run: ${over.how}`);
  for (;;) {
    const next = over.how === 'lost' ? another(disk, script, over.begun, clock.now()) : undefined;
    if (!next) { disk.result = knownOf(run).progress.over; return false; }
    if (await life.step(() => { if (beside.room() !== 'all') return false; disk.runs.push(next); beside.said(`starts the job again as ${next.name}`); return true; })) return true;
    await life.step(() => clock.until(clock.now() + AGAIN));
  }
}
