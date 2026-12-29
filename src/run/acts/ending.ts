import type { Clock } from '../../shared/ports/clock.ts';
import type { Programs, Running } from '../ports/programs.ts';
import { rest } from './waits.ts';

/** So long all of them have to end by themselves, counted from the first question. Whoever starts itself anew when it is asked gets no more. */
const ASKED = 10_000;
/** After so long the job goes on without them. The receiver asks the system what is left. */
const MOST = 25_000;
const LOOKS = 200;

/** Asks each program of the job to end, forces those that do not, and says whether all of them have gone. */
export async function endAll(programs: Programs, clock: Clock): Promise<'gone' | 'left'> {
  const asked = new Set<string>();
  let first: number | undefined;
  const key = ({ number, start }: Running) => `${number} ${start}`;
  for (const from = clock.awake(); ; await rest(clock, LOOKS)) {
    const left = await programs.running();
    if (left !== 'could not ask') {
      if (!left.length && await programs.release() === 'nothing') return 'gone';
      first ??= clock.awake();
      const forces = clock.awake() - first >= ASKED;
      for (const one of left) if (forces || !asked.has(key(one))) { asked.add(key(one)); await programs.end(one, forces ? 'force' : 'ask'); }
    }
    if (clock.awake() - from >= MOST) { await programs.release(); return 'left'; }
  }
}
