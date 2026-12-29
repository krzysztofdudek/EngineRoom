export type Cut = 'SIGHUP' | 'SIGINT' | 'SIGTERM';
export type Terminal = {
  /** Writes to the output or to the error output, whole and in the order in which it was asked. Waits while the reader is slow. When nobody reads any more it is passed over. */
  write(stream: 'out' | 'err', bytes: Uint8Array): Promise<void>;
  /** Asks a person for a line, and shows nothing of what is typed. `nobody`: there is no keyboard, and nothing was asked. */
  asks(question: Uint8Array): Promise<{ readonly typed: string } | 'nobody' | 'SIGINT'>;
  /** Tells when somebody cuts this program, which then ends by itself. What comes back stops the telling. */
  cut(what: (by: Cut) => void): () => void;
};
