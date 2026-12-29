import type { Size } from '../../line/offers.ts';
import type { Mark, Name } from '../../shared/domain/texts.ts';
import type { Listed, NotDone, Offer } from '../domain/state.ts';
import type { Millionths } from '../domain/money.ts';

export type Wanted = {
  readonly called: Mark; readonly size: Size;
  /** At this moment it goes away by itself, whoever speaks to it or does not. */
  readonly goes_at: number;
  /** For a new one, the name and the key with which it comes to the queue. `null`: it is there and gets another moment to go. */
  readonly comes_as: { readonly name: Name; readonly key: () => Uint8Array } | null;
};
/** The renting service. It can be slow, and each word may fail without anybody knowing whether it was heard. */
export type Renting = {
  readonly offer: Offer;
  /** A second time under the same name it rents nothing. `not-there`: there is none that could stay longer. `no-large`: this account can rent the usual size alone. */
  rent(one: Wanted): Promise<'done' | 'not-there' | 'no-large' | NotDone>;
  /** Those that the queue has rented, and nobody else's. The list can be some minutes old. */
  list(): Promise<readonly Listed[] | NotDone>;
  /** After `done` it costs nothing more. */
  end(called: Mark): Promise<'done' | 'not-there' | NotDone>;
  /** What this month has cost, as the service counts it. `ends_at`: when it bills. */
  spent(): Promise<{ readonly spent: Millionths; readonly ends_at: number | null } | NotDone>;
};
