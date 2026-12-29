// The variables that a program of a job gets, and the words of its command.
import type { Job } from '../../passage/offers.ts';
import { withoutVolumes } from '../../shared/domain/volumes.ts';

export type Variables = Readonly<Record<string, string>>;
/** All that a job on a copy takes over from its worker. Whatever else stands there may be a key of the person who started it. */
const TAKEN = /^(PATH|LANG|LANGUAGE|LC_[A-Z]+|TZ|USER|LOGNAME|SHELL|XDG_RUNTIME_DIR|DOCKER_HOST)$/;
/** What only this program sets. One that stands there already belongs to a job around this one. */
const SET_HERE = ['LEASE_CORES', 'LEASE_BROUGHT', 'LEASE_RUN'];

export type Around = { readonly own: Variables; readonly home: string; readonly tmp: string };
export const broughtTo = (tmp: string): string => `${tmp}/brought`;

/** `processes` is known after `begin`, so a preparation runs without it. `docker` is the door that stands between the job and its Docker. */
export function variablesOf(job: Pick<Job, 'run' | 'copy' | 'code' | 'variables'>, { own, home, tmp }: Around, processes: number | null, docker?: string): Variables {
  const taken = Object.entries(own).filter(([name]) => !SET_HERE.includes(name) && (job.copy === null || TAKEN.test(name)));
  const said = withoutVolumes(job.variables).map((one) => {
    const at = one.indexOf('=');
    return [one.slice(0, at), one.slice(at + 1).replaceAll('$TMPDIR', () => tmp).replaceAll('$HOME', () => home)] as const;
  });
  return {
    ...Object.fromEntries([...taken, ...said]),
    HOME: home, TMPDIR: tmp,
    // A `lease` inside the job runs its command at once, or it would wait for the place that this job holds.
    LEASE_RUN: job.run,
    ...processes !== null && { LEASE_CORES: String(processes) },
    ...job.code?.brought && { LEASE_BROUGHT: broughtTo(tmp) },
    ...docker !== undefined && { DOCKER_HOST: `unix://${docker}`, TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE: '/var/run/docker.sock' },
  };
}

/** The words as they were typed, with the path of each file that the command took along. */
export const wordsOf = ({ command }: Pick<Job, 'command'>, tmp: string): readonly string[] =>
  command.map((word) => typeof word === 'string' ? word : `${word.before ?? ''}${broughtTo(tmp)}/${word.brought}`);
