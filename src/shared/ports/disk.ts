import type { Bytes, WholePath } from '../domain/texts.ts';

/** Files that lie where another part of the program or a person looks for them, by their whole path. */
export type Disk = {
  read(at: WholePath): Promise<Bytes | 'nothing'>;
  /** Whether nothing lies in this folder, or there is none. */
  isEmpty(at: WholePath): Promise<boolean>;
  /**
   * Unpacks a file with gzip to a place where nothing lies, and makes the folders above it. `length` is that of the unpacked file.
   * `taken`: something lies there, and stays. `other`: it broke off, or is not what it said. Unless it is `there`, nothing is left of it.
   */
  unpack(at: WholePath, file: { readonly length: number; readonly runs: boolean; readonly bytes: Bytes }): Promise<'there' | 'taken' | 'other' | 'no room' | 'could not ask'>;
  /** Moves a folder in one step to a place beside it where nothing lies, or only an empty folder. `taken`: something lies there, and both stay. */
  move(from: WholePath, to: WholePath): Promise<'done' | 'taken' | 'could not ask'>;
  /** Deletes a folder with all in it. */
  drop(at: WholePath): Promise<'done' | 'could not ask'>;
  /** When it was laid there, or for a folder when something was last laid right into it. */
  changed(at: WholePath): Promise<number | 'nothing'>;
  /** The folders that lie right in a folder, each with the moment as `changed` gives it. None where there is no folder. */
  folders(at: WholePath): Promise<readonly { readonly name: string; readonly changed: number }[] | 'could not ask'>;
  /** The bytes that a folder with all in it takes on the disk. It can take a while. */
  takes(at: WholePath): Promise<number | 'could not ask'>;
  /** Deletes what was laid into a folder before that moment, by age alone. What the system does not give up stays, and the rest goes. */
  tidy(folder: WholePath, before: number): Promise<'done' | 'could not ask'>;
};
