import type { Mark } from './texts.ts';

/**
 * Every name in the folder of a run at work. Several parts write into that folder, and none of them takes a name that does not
 * stand here, or one that another part has: `door` is the socket at which the worker hears its receiver, `docker` the one at which
 * the job finds its Docker, and `asks-docker` the note that it can have containers.
 */
export const IN_RUN = ['door', 'docker', 'asks-docker', 'tmp', 'git', 'own', 'came', 'packages', 'files', 'output', 'store', 'used'] as const;
export type InRun = typeof IN_RUN[number];
/** `runs` is the folder in which those of all runs lie. */
export const inRun = (runs: string, run: Mark, name: InRun): string => `${runs}/${run}/${name}`;
