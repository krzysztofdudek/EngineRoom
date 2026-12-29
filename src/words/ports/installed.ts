import type { Name } from '../../shared/domain/texts.ts';

/** What the installer has laid for this account, and what the system says of it. Nothing here starts or changes anything. */
export type Installed = {
  /** The version that the link `current` names. `incomplete`: what it names, or what starts it, is not all there. */
  laid(): Promise<{ readonly version: Name } | 'absent' | 'incomplete' | 'could not ask'>;
  /** The service of this home. `absent`: none is laid for it. */
  service(which: 'receiver' | 'queue'): Promise<'runs' | 'stopped' | 'absent' | 'could not ask'>;
  /** Whether a queue is or was kept here. */
  keepsQueue(): Promise<boolean | 'could not ask'>;
  /** The version of the receiver that has this number. Nothing when nobody can tell. */
  versionOf(number: number): Promise<Name | null>;
};
