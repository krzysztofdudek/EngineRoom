export type Clock = {
  /** The moment, in milliseconds since 1970. It can jump in both directions. */
  now(): number;
  /** Milliseconds that never go back, for how long something took. While the computer sleeps they stand still, and what was to ring rings when it wakes. */
  awake(): number;
  /** Does something after so many milliseconds, unless the function that comes back was called before. */
  ring(after: number, what: () => void): () => void;
};
