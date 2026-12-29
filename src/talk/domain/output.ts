/**
 * What is new of a piece that begins at `at`, when `kept` bytes are there: how many of its first bytes to leave out, or `gap` when
 * bytes between are missing. Then nothing of it is kept, and the other side goes on from `kept`.
 */
export const follows = (kept: number, at: number, size: number): { readonly skip: number } | 'gap' => at > kept ? 'gap' : { skip: Math.min(kept - at, size) };
