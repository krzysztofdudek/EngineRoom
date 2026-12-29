/** The number that both sides speak, the lower one. Nothing when they are more than one apart. */
export const spoken = (mine: number, theirs: number): number | undefined => theirs > 0 && Math.abs(mine - theirs) <= 1 ? Math.min(mine, theirs) : undefined;
