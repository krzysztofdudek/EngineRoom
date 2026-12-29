// An invented way from one computer to another, or from a command to its receiver, that can break anywhere.
import type { End } from '../../src/passage/offers.ts';
import { invented } from '../ports/passage/end.ts';
import type { Clock } from './clock.ts';

/** What becomes of one connection. Bytes are counted from its beginning, `up` from whoever knocks. */
export type Way =
  | 'whole'
  /** Nobody opens. */
  | 'nobody'
  /** Whoever knocks is let in, and everything it says is lost. Nobody ever answers, and nothing closes. */
  | 'never'
  /** Ends for both after so many bytes in that direction. What came before still arrives. */
  | { readonly cut: 'up' | 'down'; readonly after: number }
  /** Every piece takes so many milliseconds. */
  | { readonly slow: number }
  /** What was said up to the first answer comes a second time, so many milliseconds later, on a connection of its own. Nobody hears the answer to it. */
  | { readonly again: number };
/** Says for the first, the second, … knock what becomes of it. */
export type Ways = (nth: number) => Way;

const PIECE = 65_536;

/** Knocks at a door behind such a way. `cut` says how many of so many bytes come at once. */
export function knockThrough(way: Way, clock: Clock, comes: (end: End) => void, cut?: (most: number) => number): End | undefined {
  if (way === 'nobody') return undefined;
  const [near, mine] = invented(cut);
  if (way === 'never') { void drained(mine); return near; }
  if (way === 'whole') { comes(mine); return near; }
  const [theirs, far] = invented(cut);
  const said: Uint8Array[] = [];
  let answered = false;
  const shut = () => { mine.close(); theirs.close(); };
  async function carry(from: End, to: End, direction: 'up' | 'down'): Promise<void> {
    let left = typeof way === 'object' && 'cut' in way && way.cut === direction ? way.after : Infinity;
    while (left > 0) {
      const piece = await from.some(Math.min(PIECE, left));
      if (piece === 'gone') break;
      left -= piece.length;
      if (typeof way === 'object' && 'slow' in way) await clock.until(clock.now() + way.slow);
      if (direction === 'down') answered = true; else if (!answered) said.push(piece);
      if (await to.write(piece) === 'gone') break;
    }
    shut();
  }
  comes(far);
  void carry(mine, theirs, 'up');
  void carry(theirs, mine, 'down');
  if (typeof way === 'object' && 'again' in way) clock.ring(clock.now() + way.again, () => {
    const [late, there] = invented(cut);
    comes(there);
    void (async () => { for (const piece of said) if (await late.write(piece) === 'gone') return; await drained(late); })();
  });
  return near;
}
async function drained(end: End): Promise<void> { while (await end.some(PIECE) !== 'gone'); }
