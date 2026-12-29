// The part of the line that this world needs. It carries how far a run has come, and gives a job whose worker was lost another run.
import type { Watched } from '../../src/run/offers.ts';
import type { From, Over } from '../../src/passage/offers.ts';
import { isMark, type Mark } from '../../src/shared/domain/texts.ts';
import { given, type Script } from '../worlds/one-job.ts';

/** What is kept of one run. It outlives every receiver. */
export type Run = {
  readonly name: Mark;
  /** When it went into its place. */
  readonly since: number;
  /** How far it has come, as text, the way a line keeps what it does not read. Nothing yet for a run that is new. */
  state: string | null;
  /** The file with its output, piece by piece. */
  output: { readonly from: From; readonly bytes: Uint8Array }[];
  files: Map<string, { readonly length: number; readonly runs: boolean; readonly packed: number; readonly how: string }>;
  containers: Set<string>;
  /** What a receiver has to know beside `state`, and written together with it. */
  watch: Omit<Watched, 'progress' | 'since'>;
};
export type Disk = {
  /** The runs of the job, the last one last. */
  readonly runs: Run[];
  /** How the job ended. With `worker-gone` it was lost for good. */
  result: Over | null;
};

/** The only computer that can run the job does not get it a third time. */
const RUNS = ['m4k2x8s1', 'w7d3n5q2'].map((name) => given(isMark, name));

const newRun = (name: Mark, since: number): Run => ({ name, since, state: null, output: [], files: new Map(), containers: new Set(), watch: { inLine: false, began: null, over: null, ends: null } });
export const newDisk = (): Disk => ({ runs: [newRun(RUNS[0] as Mark, 0)], result: null });

/** The run that follows one whose worker is gone, or nothing when the job ends with it. */
export function another(disk: Disk, script: Script, begun: boolean, now: number): Run | undefined {
  const name = RUNS[disk.runs.length];
  const inOwnFolder = script.job.copy === null;
  return !name || now >= (script.withdrawnAt ?? Infinity) || (inOwnFolder && begun) ? undefined : newRun(name, now);
}
