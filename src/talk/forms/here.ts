import { amount, count, oneOf, orNull, orUnsaid, record, text, withLater, yesOrNo } from '../domain/fields.ts';
import { isName, type Name } from '../../shared/domain/texts.ts';
import { readGuardOrder, readOrder, readRentOrder, readSettingOrder, type GuardOrder, type Order, type RentOrder, type SettingOrder } from '../domain/asked.ts';
import { readHandIn, type HandIn } from '../domain/handed.ts';
import type { Trouble } from '../domain/key.ts';
import { readFrom, readKeptFor, readOver, readOwn, readPiece, readRefusal, readRepeats, readState, readTrouble, readWhich, readWhom, type From, type KeptFor, type OwnJob, type Which } from '../domain/told.ts';

/** The number of the talk between a command and its receiver. */
export const FORM = 1;
export const LARGEST = { printed: 1_000_000, status: 100_000_000, form: 100_000_000 } as const;

export const readHead = record<{ readonly form: number }>({ form: count });
/** What a command says, by the word of the message. */
export const QUESTIONS = {
  'hand-in': record<{ readonly job: HandIn }>({ job: readHandIn }),
  follow: record<{ readonly which: Which; readonly from: From | null }>({ which: readWhich, from: orNull(readFrom) }),
  order: record<{ readonly order: Order }>({ order: readOrder }),
  /** Asks for what was typed, to run what was red in it once more. */
  red: record<{ readonly which: Which }>({ which: readWhich }),
  /** Asks how renting stands, after the order when there is one. */
  rent: record<{ readonly order: RentOrder | null }>({ order: orNull(readRentOrder) }),
  /** Asks what can be set, or sets one of it. A receiver from before 0.18 does not know the word and closes the door. */
  settings: record<{ readonly order: SettingOrder | null }>({ order: orNull(readSettingOrder) }),
  guard: record<{ readonly how: GuardOrder }>({ how: readGuardOrder }),
  /** A command of this session has failed: whether the guard has just ended it. A receiver that does not know the word closes the door. */
  'guard-ended': record<{ readonly session: Name }>({ session: text(isName) }),
  status: record<{ readonly form: number }>({ form: count }),
  report: record<{ readonly since: number }>({ since: amount }),
  /** The receiver of the service asks the one that has the line. The connection stays until that one is gone. */
  'make-way': record<{ readonly form: number }>({ form: count }),
} as const;
/** What a receiver says. `status` and `form` bring a form of `telling` as its bytes, which nobody reads here. */
export const ANSWERS = {
  kept: record<{ readonly what: 'kept'; readonly number: Name | null }>({ what: oneOf('kept'), number: orNull(text(isName)) }),
  repeats: readRepeats,
  state: readState,
  printed: readPiece,
  over: readOver,
  /** An order alone says `whom`, `later` and `instead`. */
  done: withLater(record<{ readonly whom: readonly (Name | null)[] | null; readonly later: boolean | null }>({ whom: readWhom, later: orUnsaid(yesOrNo) }), { instead: orNull(text(isName)) }),
  status: record<{ readonly own: readonly OwnJob[]; readonly trouble: Trouble | null; readonly waits_to_change: boolean; readonly kept_for?: readonly KeptFor[] }>({ own: readOwn, kept_for: readKeptFor, trouble: orNull(readTrouble), waits_to_change: (some) => some === undefined ? false : yesOrNo(some) }),
  form: record<{ readonly form: number }>({ form: count }),
  refused: readRefusal,
} as const;
