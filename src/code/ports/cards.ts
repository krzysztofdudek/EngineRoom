import type { Address, WholePath } from '../../shared/domain/texts.ts';

/** A file without a text is there and cannot be read. */
export type Written = { readonly file: WholePath; readonly text: string | null };
export type Cards = {
  /** Every card on this computer. None is an answer, and a folder that does not open is not. They lie in two folders, and one name with two texts has none. */
  cards(): Promise<readonly Written[] | 'could not ask'>;
  /** The settings of a project that may not get a file. */
  settings(repository: Address): Promise<Written | 'not there' | 'could not ask'>;
  /** The address of every project whose settings stand there. */
  projects(): Promise<readonly Address[] | 'could not ask'>;
  /** The values in the files of which nothing may leave. They are only compared, and go nowhere. */
  values(): Promise<readonly string[] | 'could not ask'>;
};
