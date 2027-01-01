import assert from 'node:assert/strict';
import { liveAtWork, type AskAtWork, type AtWork } from '../../sim/at-work.ts';
import { ofTheJob } from '../../sim/world.ts';
import type { Script } from '../../sim/worlds/one-job.ts';
import { notesIn } from '../../src/shared/domain/noted.ts';
import { sameOutput } from './whole.ts';

/** Nothing of any job is left on the invented computer, but for what the next job finds faster. */
export function clean({ system, shelf, left, waiting }: AtWork, where: string, killed = false) {
  assert.equal(left, false, `${where}: a worker is left`);
  assert.equal(waiting, 0, `${where}: somebody still waits at a door`);
  assert.deepEqual([...system.programs.values()].filter(({ job }) => job !== null).map(({ command }) => command), [], `${where}: programs are left`);
  assert.deepEqual([...system.containers.values()].filter(({ develops, runs: still }) => still || !develops), [], `${where}: containers are left`);
  // A worker that was killed could not delete anything. The next one does, an hour later.
  if (!killed) assert.deepEqual([[...shelf.runs.keys()], [...shelf.tmps.keys()]], [[], []], `${where}: folders are left`);
}

/** The result is whole, holds what the job did and nothing else, and nothing is left. */
export function whole(told: AtWork, script: Script, where: string) {
  assert.equal(told.result, 'whole', where);
  const { run } = told;
  sameOutput(ofTheJob(run.printed), ofTheJob(run.really.printed), where);
  const meant = script.noRoom ? [] : script.made.filter((made) => made.meant);
  assert.deepEqual([...run.files].sort(), meant.map(({ name, length, runs, packed }) => [name, { length, runs, packed, how: 'right' }] as const).sort(), where);
  clean(told, where);
}

/** Plays a world twice. The same number has to give the same record, or a failure could not be played again. */
export async function twiceAtWork(ask: () => AskAtWork): Promise<AtWork> {
  const [first, again] = [await liveAtWork(ask()), await liveAtWork(ask())];
  assert.equal(again.journal.join('\n'), first.journal.join('\n'), 'the second time gave the same record');
  assert.deepEqual(again.runs, first.runs, 'the second time ended the same');
  return first;
}

/** When the receiver had the result. */
export const endedAt = ({ journal }: AtWork) => Number(journal.at(-1)?.split(' ')[0]);

const linesOf = ({ run }: AtWork, which: string): readonly string[] => run.printed.filter(({ from }) => from === which).map(({ bytes }) => new TextDecoder().decode(bytes)).join('').split('\n').filter(Boolean);
/** The programs that the worker reported as still running, each with its command. */
export const named = (told: AtWork) => linesOf(told, 'programs').filter((line) => !line.startsWith('lease-notes '));
/** What its worker has noted of the job. */
export const noted = ({ run: { printed } }: AtWork) => notesIn('', Buffer.concat(printed.filter(({ from }) => from === 'programs').map(({ bytes }) => bytes))).noted;
/** The files that were wanted and stay behind. */
export const behind = (told: AtWork) => linesOf(told, 'files');
