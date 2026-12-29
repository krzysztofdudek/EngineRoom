// Which programs are those of a job, when its worker has no group of its own to ask.
import type { Program, Seen } from './group.ts';

export type Looked = Seen & {
  /** The group of processes that a shell or `setsid` gives to a program and to what it starts. */
  readonly processes: number;
  /** Whose mark it carries. A program has it only from the one that has started it. */
  readonly marked: 'ours' | 'of another run' | 'no';
};

const key = ({ number, start }: Program) => `${number} ${start}`;

/** What descends from one program, itself left out. */
export function below(all: readonly Looked[], from: number): ReadonlySet<number> {
  const out = new Set([from]);
  for (let size = 0; size < out.size;) {
    size = out.size;
    for (const { number, parent } of all) if (out.has(parent)) out.add(number);
  }
  out.delete(from);
  return out;
}

/**
 * What the worker has started: what descends from it, what did when somebody last looked, whoever is in a group of processes of
 * one of those, and whoever carries the mark of the job. Never a program that was there before the worker, nor one from which the
 * worker descends. The folder in which a program works, and its variables, prove nothing: somebody may look into the copy of a red
 * test, or try that test again with the variables of the job.
 */
export function ownOf(all: readonly Looked[], worker: Program, noted: readonly Program[]): readonly Looked[] {
  const byNumber = new Map(all.map((one) => [one.number, one]));
  const before = new Set<number>([worker.number]);
  for (let at = byNumber.get(worker.number)?.parent; at !== undefined && !before.has(at); at = byNumber.get(at)?.parent) before.add(at);
  const descends = below(all, worker.number);
  const known = new Set(noted.map(key));
  const isKnown = (one: Looked) => descends.has(one.number) || known.has(key(one));
  /** The first program of a group may have ended. Its number then belongs to nobody, or to a stranger who leads no such group. */
  const led = new Set([...all.filter(isKnown), ...noted.filter(({ number }) => !byNumber.has(number))].map(({ number }) => number));
  return all.filter((one) => !before.has(one.number) && one.start >= worker.start
    && (isKnown(one) || one.marked === 'ours' || (one.marked === 'no' && led.has(one.processes))));
}
