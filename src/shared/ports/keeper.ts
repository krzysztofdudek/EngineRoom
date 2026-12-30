/** A state is a set of rows, each a text under a name. What the names and the texts mean is for whoever keeps them. */
export type Rows = ReadonlyMap<string, string>;
export type Change = { readonly puts: Rows; readonly drops: readonly string[] };
export type Kept = {
  /** What lay there. */
  readonly rows: Rows;
  /** `new`: there was none. `damaged`: it could not be read, so it lies aside under another name, and an empty one begins. */
  readonly was: 'there' | 'new' | 'damaged';
  /**
   * Keeps all of a change or nothing of it. After `kept` it is on the disk, also when the power goes. `no-room`: the disk is full, and
   * what lay there is as it was. `another-holder`: somebody else has begun to keep this state, so whoever hears it ends.
   */
  keep(change: Change): Promise<'kept' | 'no-room' | 'another-holder'>;
  /** Has nothing that was dropped until now stay readable in the file. `false`: it may still, for example because the disk lacks the room to write the file anew. */
  wipe(): Promise<boolean>;
  /** All that lies there now, for whoever wants to look at it. Nobody else opens the file. */
  copy(): Promise<Rows>;
  close(): Promise<void>;
};
export type Keeper = {
  /**
   * Takes the state for this program alone, until it closes it or is gone, however it ended. `held`: another program has it.
   * `newer`: a later version has written it, and this one cannot read it. Then it stays as it is. `could not ask`: the system gives
   * nobody the file.
   */
  open(): Promise<Kept | 'held' | 'no-room' | 'newer' | 'could not ask'>;
};
