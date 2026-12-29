import type { WholePath } from '../../shared/domain/texts.ts';

/** The file in which a program wants to read how its job ended. */
export type ResultFile = {
  /** Whole or not at all, and in the place of what stood there. */
  put(path: WholePath, text: string): Promise<'put' | 'could not ask'>;
};
