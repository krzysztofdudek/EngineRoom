import { fileURLToPath } from 'node:url';
import { startAsking } from '../../../careful/programs.ts';
import type { Clock } from '../../../shared/ports/clock.ts';
import { SESSIONS } from '../../../shared/domain/sessions.ts';
import type { Seen } from '../../domain/judge.ts';
import type { Heavy } from '../../ports/heavy.ts';

const ASKS = fileURLToPath(new URL('macos.py', import.meta.url));
/** A Mac that is out of breath needs seconds for it. */
const ANSWERS = 10_000;

export function heavyOnMac({ ring }: Pick<Clock, 'ring'>): Heavy {
  const ask = startAsking('/usr/bin/python3', ['-I', '-S', ASKS], ANSWERS, ring);
  const texts = (said: string) => Buffer.from(said, 'latin1').toString();
  return {
    async look() {
      const said = JSON.parse(await ask(JSON.stringify({ what: 'look', sessions: SESSIONS })) ?? 'null') as readonly Seen[] | null;
      return said?.map((one) => ({ ...one, words: one.words.map(texts), folder: texts(one.folder) })) ?? 'could not ask';
    },
    async end({ number, start, words }, how) { await ask(JSON.stringify({ what: 'end', number, start, how, words: words.map((one) => Buffer.from(one).toString('latin1')) })); },
    // A Mac lets nobody write into the output of another program.
    says: async () => false,
  };
}
