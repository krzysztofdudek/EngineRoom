import type { Ended } from '../domain/ended.ts';

export type Record = {
  /** Writes one job down. `kept` means that it is on the disk. The same job may come twice, and the later one counts. */
  add(ended: Ended): Promise<'kept' | 'not kept'>;
  /** Those that ended at that moment or later, in no order. A line that a power cut tore is not among them. */
  since(at: number): Promise<readonly Ended[]>;
  /** Drops the days that were over before that moment. */
  forget(before: number): Promise<void>;
};
