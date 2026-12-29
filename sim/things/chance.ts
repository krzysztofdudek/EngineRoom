export type Chance = (below: number) => number;
/** Whole numbers below a limit from a seed, the same ones every time. */
export function chanceOf(seed: number): Chance {
  let state = seed % 2147483647 || 1;
  return (below) => {
    // The rest by 2147483647, without the division for it: a world throws these dice more often than it does anything else.
    const next = state * 48271;
    const high = Math.floor(next / 2147483648);
    const rest = next - high * 2147483648 + high;
    state = rest >= 2147483647 ? rest - 2147483647 : rest;
    return state % below;
  };
}

/**
 * How many of so many bytes a connection gives at once: all of them half of the time, and any number below that otherwise. So a message
 * comes whole, in two pieces, in three or in more, and most of what a world does is not to put one together again.
 */
export const piecesOf = (chance: Chance) => (most: number): number => chance(2) ? most : 1 + chance(most);
