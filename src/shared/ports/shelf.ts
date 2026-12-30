import type { Bytes } from '../domain/texts.ts';

/** Where a piece of output comes from, as in the passage. */
export type From = 'out' | 'err' | 'prepare' | 'programs' | 'files';
export type Piece = { readonly from: From; readonly at: number; readonly bytes: Uint8Array };

/**
 * What lies beside a state on the disk because it is too large for it: code, files, and output that grows. A name has parts with a
 * slash between them, of small letters, digits, dots and lines, and whoever uses it makes it up himself. Whatever is `kept` is
 * there after a power cut, and all of it.
 */
export type Shelf = {
  /** Lays one thing there, whole or not at all, in place of what was there. `gone`: the bytes broke off. */
  put(name: string, bytes: Bytes): Promise<'kept' | 'gone' | 'no room'>;
  /** All of a thing, or only a part of it. `nothing` also when it is shorter than that. When it is taken away before it is read, it ends with `gone`. */
  get(name: string, part?: { readonly at: number; readonly size: number }): Promise<Bytes | 'nothing'>;
  /** Adds one piece to an output, whole or not at all, and says how many bytes of output are there. */
  add(name: string, from: From, bytes: Uint8Array): Promise<{ readonly at: number } | 'no room'>;
  /** Leaves the first `at` bytes of an output, and what is added next follows them. `lacks` when fewer are there, and then it stays as it is. */
  cut(name: string, at: number): Promise<'kept' | 'lacks' | 'no room'>;
  /** How many bytes of an output are there, none when it has not begun. */
  length(name: string): Promise<number>;
  /** What was printed from this byte on, all from one side and not all at once. */
  piece(name: string, at: number): Promise<Piece | 'nothing'>;
  /** What lies in a folder, by the last part of its name, with the moment when it was laid there or last added to. */
  list(folder: string): Promise<readonly { readonly name: string; readonly changed: number }[]>;
  /** How many bytes are free for this account where it lies. `null`: the system did not say it. */
  free(): Promise<number | null>;
  /** Takes a thing away, or a folder with all that is in it. */
  drop(name: string): Promise<void>;
};
