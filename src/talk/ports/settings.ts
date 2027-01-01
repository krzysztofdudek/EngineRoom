/** A file of settings as it lies on the disk, such as `computer.json`. A file that cannot be read is not an absent one. */
export type SettingsFile = {
  read(): Promise<{ readonly text: string } | 'absent' | 'could not ask'>;
  /** Whole or not at all. A file that is a link stays one. */
  write(text: string): Promise<'kept' | 'could not ask'>;
  /** The same where no file lies yet. One that is there stays as it is. */
  make(text: string): Promise<'kept' | 'could not ask'>;
};
