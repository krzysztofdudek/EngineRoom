// The Docker volumes that the jobs of a project share and that stay. Their names travel among the variables of a job, and that a
// computer has to know of them stands among the programs that the job needs. A version before this one passes over a field that it
// does not know, and the job would run as if its project named no volumes. Variables and programs it hands on as they are.
import type { Name, Variable, VolumeName } from './texts.ts';
import { isVolumeName } from './texts.ts';

const CALLED = 'LEASE_VOLUMES=';
/** No computer has a program of this name. One that knows volumes says that it has it, and an older one looks for it and finds none. */
export const KNOWS_VOLUMES = 'engine-room-with-volumes' as Name;

const isOther = (one: Variable) => !one.startsWith(CALLED);
/** Whoever writes this variable into the settings by hand has named no volumes. */
export const withVolumes = (variables: readonly Variable[], volumes: readonly VolumeName[]): readonly Variable[] =>
  [...variables.filter(isOther), ...volumes.length ? [`${CALLED}${volumes.join(',')}` as Variable] : []];
export const withoutVolumes = (variables: readonly Variable[]): readonly Variable[] => variables.filter(isOther);
export const volumesIn = (variables: readonly Variable[]): readonly VolumeName[] =>
  variables.filter((one) => !isOther(one)).flatMap((one) => one.slice(CALLED.length).split(',')).filter(isVolumeName);
