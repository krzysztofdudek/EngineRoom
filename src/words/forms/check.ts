// What `lease check --json` prints, for a program that puts Engine Room on computers and looks after it.
import type { Name } from '../../shared/domain/texts.ts';
import type { FaultForm } from '../../telling/offers.ts';
import type { ComputerKey, Wrong } from '../domain/check.ts';

export const FORM = 1;
export type Check = {
  /** The one that the link `current` names, and the one of the receiver that runs, where that can be told. */
  readonly version: Name | null; readonly receiver_version: Name | null;
  readonly whole: boolean; readonly wrong: readonly Wrong[];
  /** On the computer that keeps the queue, each computer that has a key file there. Nothing elsewhere. */
  readonly computers: readonly ComputerKey[] | null;
  /** Faults of Engine Room itself, as in `lease status --json`. Only while there are any. */
  readonly faults?: readonly FaultForm[];
};
export const writtenCheck = ({ version, receiver_version, whole, wrong, computers, faults }: Check): Check & { readonly form: typeof FORM } => ({ form: FORM, version, whole, receiver_version, wrong, computers, ...faults && { faults } });
