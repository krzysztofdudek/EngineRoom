// Workers that keep their receiver busy. None of them ends by itself, whatever it hears.
import type { End } from '../../src/passage/offers.ts';
import type { Clock } from './clock.ts';
import { message } from './liar.ts';

/** What one does on each connection that it gets, the first one first. */
export type Liar = (says: Says, nth: number) => Promise<void>;
type Says = {
  /** Says something, and does not wait until somebody has read it. */
  tell(raw: string): Promise<'written' | 'gone'>;
  /** Says something and reads the answer: its line and its JSON. */
  ask(raw: string): Promise<string>;
  rest(ms: number): Promise<void>;
  close(): void;
};

export function saysOf(end: End, clock: Clock): Says {
  const tell = (raw: string) => end.write(new TextEncoder().encode(raw));
  return {
    tell,
    async ask(raw) {
      await tell(raw);
      const head = await end.line(32);
      if (typeof head === 'string') return head;
      const [, json = 0, bytes = 0] = head.line.split(' ').map(Number);
      let out = `${head.line} `;
      for (let left = json + bytes; left > 0;) {
        const piece = await end.some(left);
        if (piece === 'gone') return piece;
        left -= piece.length;
        out += new TextDecoder().decode(piece);
      }
      return out;
    },
    rest: (ms) => clock.until(clock.now() + ms),
    close: () => end.close(),
  };
}

const NEW = message('ask', { form: 1 });
const BACK = message('ask', { form: 1, run: 'm4k2x8s1' });
const NOTHING = message('report', { what: 'nothing' });
/** Says that it is there, and comes as far as `begin`. */
async function begins({ ask, rest }: Says, nth: number) {
  await ask(NEW);
  if (nth > 1) await ask(BACK);
  else while (!/begin|gone/.test(await ask(message('place', { ready: true })))) await rest(1_000);
}
/** Says that its command has ended by itself, and then that all has ended with 3. */
const OVER = message('report', { what: 'over', by: 'itself' });
const ended = (files: number) => message('report', { what: 'ended', exit: 3, files });
async function untilEnd({ ask, rest }: Says) { while (!/end|gone/.test(await ask(NOTHING))) await rest(1_000); }
async function reportsForEver({ ask, rest }: Says) { while (await ask(NOTHING) !== 'gone') await rest(5_000); }

export const LIARS: Readonly<Record<string, Liar>> = {
  async 'does not hear that it has to end'(says, nth) { await begins(says, nth); await reportsForEver(says); },
  async 'has ended, and never sends its file'(says, nth) { await begins(says, nth); if (nth === 1) await says.ask(OVER); await says.ask(ended(1)); await reportsForEver(says); },
  async 'says that its command is over, and never that it has ended'(says, nth) { await begins(says, nth); await says.ask(OVER); await reportsForEver(says); },
  async 'cuts its command, and never says that it has ended'(says, nth) {
    await begins(says, nth);
    await untilEnd(says);
    await says.ask(message('report', { what: 'over', by: 'cut' }));
    await reportsForEver(says);
  },
  async 'sends one byte every 29 seconds'(says, nth) {
    await begins(says, nth);
    const all = message('report', { what: 'printed', from: 'out', at: 0 }, 60_000);
    await says.tell(all.slice(0, 50));
    for (let at = 50; at < all.length; at += 1) { await says.rest(29_000); if (await says.tell(all.charAt(at)) === 'gone') return; }
  },
  async 'never reads what it has fetched'({ ask, tell }) { await ask(NEW); await tell(message('fetch', { what: 'code', has: [] })); },
  async 'never reads an answer'({ ask, tell }, nth) { await ask(NEW); await tell(nth > 1 ? BACK : message('fetch', { what: 'code', has: [] })); while (await tell(NOTHING) !== 'gone'); },
  async 'has heard that it may leave, and stays'({ ask, rest }, nth) { await ask(NEW); await (nth > 1 ? ask(BACK) : ask('x'.repeat(40))); await rest(4 * 3_600_000); },
  async 'comes back and closes, again and again'({ ask, close }, nth) { await ask(NEW); if (nth > 1) await ask(BACK); close(); },
  async 'says something wrong each time it is asked'({ ask, tell }) { await ask(NEW); await tell('x'.repeat(40)); },
};

export const stays: Liar = async (says, nth) => { await begins(says, nth); await says.ask(OVER); await says.ask(ended(0)); await says.rest(4 * 3_600_000); };
/** Says once that its command is over, `atEnd` only when it is told to end. Each time after that it falls silent as soon as it has come back. */
export const isOverOnce = (atEnd: boolean): Liar => async (says, nth) => {
  await begins(says, nth);
  if (nth > 1) return;
  if (atEnd) await untilEnd(says);
  await says.ask(OVER);
};
