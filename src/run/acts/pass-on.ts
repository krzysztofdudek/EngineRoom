import type { End } from '../../passage/offers.ts';

const PIECE = 65_536;

/** Stands between a receiver and the worker that is at work already. It only copies bytes, both ways, until one of them is gone. */
export async function passOn(one: End, other: End): Promise<void> {
  const copy = async (from: End, to: End) => {
    for (;;) {
      const piece = await from.some(PIECE);
      if (piece === 'gone' || await to.write(piece) === 'gone') { from.close(); to.close(); return; }
    }
  };
  await Promise.all([copy(one, other), copy(other, one)]);
}
