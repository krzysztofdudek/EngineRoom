import type { Installed } from '../../../src/words/ports/installed.ts';
import type { Name } from '../../../src/shared/domain/texts.ts';

type Is = Awaited<ReturnType<Installed['service']>>;
/** What an invented computer has laid. A test changes what is said here at any moment. */
export type Laid = {
  laid: Awaited<ReturnType<Installed['laid']>>; receiver: Is; queue: Is; keeps: boolean | 'could not ask';
  /** The version of each receiver that runs, by the number of its program. */
  readonly runs: Map<number, Name>;
};
export function inventedInstalled(said: Partial<Laid> = {}): Installed & { readonly is: Laid } {
  const is: Laid = { laid: 'absent', receiver: 'absent', queue: 'absent', keeps: false, runs: new Map(), ...said };
  return {
    is,
    laid: async () => is.laid,
    service: async (which) => is[which],
    keepsQueue: async () => is.keeps,
    versionOf: async (number) => is.runs.get(number) ?? null,
  };
}
