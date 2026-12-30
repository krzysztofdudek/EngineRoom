import type { ServiceKey } from '../../shared/domain/texts.ts';

/** The key of the renting service, alone in a file that only this account can open. A person may write it, and so may the queue. */
export type ServiceKeyFile = {
  /**
   * What lies there at this moment. The key stands behind a function, so that no output of whatever holds it can show it. `no-key`: the
   * file holds none, is open to others or is no ordinary file.
   */
  read(): Promise<{ key(): ServiceKey } | 'absent' | 'no-key' | 'could not ask'>;
  /** Whole or not at all, in place of whatever stands there. After `kept` it is on the disk, also when the power goes. */
  write(key: ServiceKey): Promise<'kept' | 'no-room' | 'could not ask'>;
};
