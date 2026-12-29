// What the sentences offer to whoever prints them.
import type { Says } from './says.ts';

export type Stream = 'out' | 'err';
export type Showing = {
  /** What may be printed now of this piece and of what waited. */
  pass(stream: Stream, piece: Uint8Array): readonly { readonly stream: Stream; readonly bytes: Uint8Array }[];
  /** What still waits, before this program says something or when nothing more comes. */
  rest(): readonly { readonly stream: Stream; readonly bytes: Uint8Array }[];
  /** What stands before a line of this program, so that it begins at the left edge and can be read. */
  clears(): string;
  said(line: string): void;
};

/** What a job said that matters only when something went wrong. */
export type Held = 'prepare' | 'programs' | 'files';
export type Speaks = {
  say(what: Says): string;
  showing(): Showing;
  heldLines(what: Held, pieces: readonly Uint8Array[]): Uint8Array;
};
