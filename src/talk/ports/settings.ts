/** `computer.json` as it lies on the disk. A file that cannot be read is not an absent one. */
export type SettingsFile = {
  read(): Promise<{ readonly text: string } | 'absent' | 'could not ask'>;
  /** Whole or not at all. A file that is a link stays one. */
  write(text: string): Promise<'kept' | 'could not ask'>;
};
