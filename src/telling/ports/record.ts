import type { Braking, Lacking, Resorted } from '../../line/offers.ts';
import type { Ended } from '../domain/ended.ts';

export type Record = {
  /** Writes one job down. `kept` means that it is on the disk. The same job may come twice, and the later one counts. */
  add(ended: Ended): Promise<'kept' | 'not kept'>;
  /** Writes down what the brake would do, beside the jobs and as long as they stay. A program reads the file itself. */
  brake(change: Braking): Promise<'kept' | 'not kept'>;
  /** The same of the brake for memory, in the same place. */
  memory(change: Lacking): Promise<'kept' | 'not kept'>;
  /** Writes down that a job was ended as a last resort, in the same place. */
  lastResort(change: Resorted): Promise<'kept' | 'not kept'>;
  /** Those that ended at that moment or later, in no order. A line that a power cut tore is not among them. */
  since(at: number): Promise<readonly Ended[]>;
  /** Drops the days that were over before that moment. */
  forget(before: number): Promise<void>;
};
