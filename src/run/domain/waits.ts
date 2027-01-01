// A job in the person's own folder. Its command has started a worker for it, which waits at a door until the job has its place.
import { isMark, type Mark } from '../../shared/domain/texts.ts';
import type { Program } from './group.ts';
import type { Told, Worker } from './kin.ts';

const [WAITS, NOTE] = ['.waits', '.worker'];
/** The door of that worker. */
export const doorOf = (folder: string, job: Mark) => `${folder}/${job}${WAITS}`;
/** Where stands who that worker is, for a receiver that comes after both of them have gone. Only a Mac needs it. */
export const noteOf = (folder: string, job: Mark) => `${folder}/${job}${NOTE}`;
/** The jobs that have one of the two in this folder. */
export const jobsIn = (names: readonly string[]): readonly Mark[] =>
  [...new Set(names.flatMap((name) => [WAITS, NOTE].filter((end) => name.endsWith(end)).map((end) => name.slice(0, -end.length))))].filter(isMark);

/** The worker that waits at this door. It was started in a session of its own, with the door as the last of its words. */
export const isWaitingAt = (door: string) => ({ words, number, session }: Pick<Told, 'words' | 'number' | 'session'>): boolean => words.at(-1) === door && number === session;
/** The jobs for which such a worker is there, also before its door hangs. */
export const jobsWaiting = (folder: string, all: readonly Pick<Told, 'words' | 'number' | 'session'>[]): readonly Mark[] =>
  jobsIn(all.flatMap((one) => { const door = one.words.at(-1); return door?.startsWith(`${folder}/`) && isWaitingAt(door)(one) ? [door.slice(folder.length + 1)] : []; }));

/** The system counts its programs anew each time the computer starts, so a note holds for one `boot`. */
export type Note = { readonly boot: string; readonly worker: Worker; readonly leaders: readonly Program[] };
const isCount = (some: unknown): some is number => Number.isSafeInteger(some) && (some as number) >= 0;
const isProgram = (some: unknown): some is Program => typeof some === 'object' && some !== null && 'number' in some && 'start' in some && isCount(some.number) && isCount(some.start);
/** Nothing when it is of an earlier start of the computer, or no note at all. */
export function readNote(text: string | null, boot: string): Note | undefined {
  let some: unknown;
  try { some = JSON.parse(text ?? 'null'); } catch { /* Whoever wrote it was ended halfway, or it is no note. Then nobody is known, and nobody is ended. */ return undefined; }
  if (typeof some !== 'object' || some === null || !('boot' in some && 'worker' in some && 'leaders' in some)) return undefined;
  const { boot: its, worker, leaders } = some;
  if (its !== boot || !isProgram(worker) || !('coalition' in worker) || !isCount(worker.coalition) || !Array.isArray(leaders) || !leaders.every(isProgram)) return undefined;
  return { boot, worker: { number: worker.number, start: worker.start, coalition: worker.coalition }, leaders: leaders.map(({ number, start }) => ({ number, start })) };
}

/** Processor time that only grows. The system forgets what a program and its children have used once their parent is gone too. */
export type Worked = { readonly seen: number; readonly lost: number };
export const workedOn = ({ seen, lost }: Worked, now: number): Worked => ({ seen: now, lost: lost + Math.max(0, seen - now) });
