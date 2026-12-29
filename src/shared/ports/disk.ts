import type { Bytes, WholePath } from '../domain/texts.ts';

/** Files that lie where another part of the program or a person looks for them, by their whole path. */
export type Disk = {
  read(at: WholePath): Promise<Bytes | 'nothing'>;
  /** Whether nothing lies in this folder, or there is none. */
  isEmpty(at: WholePath): Promise<boolean>;
  /**
   * Unpacks a file with gzip to a place where nothing lies, and makes the folders above it. `length` is that of the unpacked file.
   * `taken`: something lies there, and stays. `other`: it broke off, or is not what it said, and nothing is left of it.
   */
  unpack(at: WholePath, file: { readonly length: number; readonly runs: boolean; readonly bytes: Bytes }): Promise<'there' | 'taken' | 'other' | 'no room'>;
  /** When it was laid there, or for a folder when something was last laid right into it. */
  changed(at: WholePath): Promise<number | 'nothing'>;
  /** Deletes what was laid into a folder before that moment, by age alone. What the system does not give up stays, and the rest goes. */
  tidy(folder: WholePath, before: number): Promise<'done' | 'could not ask'>;
};
