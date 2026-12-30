import type { Docker } from '../../../src/run/ports/docker.ts';
import { copyAt, type Lying, type Shelf } from '../../things/shelf.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
import type { System } from '../../things/system.ts';

/** What one worker has of the Docker of its account. A computer without one says `no`. */
export function dockerOf({ system: { dock }, shelf, starts }: { system: Pick<System, 'dock'>; shelf: Shelf; starts: 'yes' | 'no' | 'could not ask' }): Docker {
  let mine: string | undefined;
  let hangs = false;
  const isOver = (job: string) => ![...shelf.runs.keys()].some((run) => run === job);
  const says = () => starts === 'yes' && !dock.silent;
  return {
    answers: async () => says(),
    starts: async () => starts === 'yes' && dock.silent ? 'could not ask' : starts,
    async door(run, folders, shares, made, said) {
      if (said?.DOCKER_HOST?.startsWith('tcp:')) return 'no door';
      if (!says()) return 'could not ask';
      mine = run;
      hangs = true;
      dock.opens(run, folders, shares, made, isOver, folders.copy === null || said !== undefined);
      return { path: folders.copy === null || folders.copy.startsWith('/srv/jobs/runs/') ? `/srv/jobs/runs/${run}/docker` : `${folders.copy}.docker` };
    },
    carries: async () => hangs && says(),
    async clear() {
      hangs = false;
      if (!says()) return 'could not ask';
      if (mine !== undefined) dock.clears(mine, isOver);
      return 'cleared';
    },
    async ends({ run, noted, isTaken }) {
      if (!says()) return 'could not ask';
      dock.ends(run, noted === null ? 'name only' : { folders: noted, began: noted.began, isTaken }, isOver);
      return 'done';
    },
    async takeBack(folder) {
      if (!says()) return 'could not ask';
      const files = copyAt(shelf, folder.split('/').at(-1) as Mark)?.files ?? new Map<string, Lying>();
      for (const [name, { kind, ...file }] of files) files.set(name, kind === 'of a container' ? file : { ...file, ...kind && { kind } });
      return 'done';
    },
    async forget(folder) {
      if (!says()) return 'could not ask';
      dock.forgets(folder);
      return 'done';
    },
  };
}
