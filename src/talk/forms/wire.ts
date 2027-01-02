import { isMark, isName, type Mark, type Name } from '../../shared/domain/texts.ts';
import { readAllPrinted, readCodeDown, readCodeUp, readFileDown, readFileUp, readKept, readOrder, readOutputDown, readOutputUp, readRentOrder, readSettingAsked, type Order, type RentOrder, type SettingAsked } from '../domain/asked.ts';
import { amount, count, oneOf, orNull, orUnsaid, record, text, withLater, yesOrNo } from '../domain/fields.ts';
import { readHandUp, readWork, type HandUp } from '../domain/handed.ts';
import { readPlace, type Place } from '../domain/latest.ts';
import { readLook, readBeside, readSaidThere, readTells, type SaidThere, type Look, type ToComputer, type Beside, type HowFar } from '../domain/said.ts';
import { readPiece, readRefusal, readWhom } from '../domain/told.ts';

/** The number of the talk between a receiver and the queue. */
export const FORM = 1;
/** Behind a question, and behind an answer. */
export const LARGEST = {
  up: { 'code-up': 2_000_000_000, 'output-up': 1_000_000, 'file-up': 500_000_000 },
  down: { code: 2_000_000_000, printed: 1_000_000, file: 500_000_000, form: 100_000_000 },
} as const;

/** `computer` is the one that asks. Until there are keys, nothing proves it. No question has a field of these names. */
export const readHead = record<{ readonly form: number; readonly computer: Name }>({ form: count, computer: text(isName) });
const empty = record<{ readonly form: number }>({ form: count });
/** What a receiver says, by the word of the message. */
export const QUESTIONS = {
  /** `seen` is the `now` of the last answer. While it is still the same, there is nothing new. */
  look: record<{ readonly place: Place; readonly seen: Place | null; readonly look: Look }>({ place: readPlace, seen: orNull(readPlace), look: readLook }),
  'hand-in': record<{ readonly job: HandUp }>({ job: readHandUp }),
  work: record<{ readonly mark: Mark }>({ mark: text(isMark) }),
  'code-up': readCodeUp,
  'code-down': readCodeDown,
  'output-up': readOutputUp,
  'output-down': readOutputDown,
  'file-up': readFileUp,
  'file-down': readFileDown,
  order: record<{ readonly place: Place; readonly order: Order }>({ place: readPlace, order: readOrder }),
  /** An order has a place among the orders. */
  rent: record<{ readonly place: Place | null; readonly order: RentOrder | null }>({ place: orNull(readPlace), order: orNull(readRentOrder) }),
  /** A queue from before 0.18 does not know this word and closes the connection. */
  settings: record<{ readonly place: Place | null; readonly order: SettingAsked | null }>({ place: orNull(readPlace), order: orNull(readSettingAsked) }),
  status: empty,
  report: record<{ readonly since: number }>({ since: amount }),
} as const;
/** What the queue says. */
export const ANSWERS = {
  look: withLater(record<{ readonly now: Place; readonly tells: readonly ToComputer[]; readonly beside: Beside } & Omit<HowFar, keyof SaidThere>>({ now: readPlace, tells: readTells, beside: readBeside, changes: orUnsaid(count), highest: orUnsaid(count), nobody_after: orUnsaid(count) }), readSaidThere),
  kept: readKept,
  work: readWork,
  /** An order alone says `whom` and `instead`, and only whoever could send several files at once hears that it may. */
  done: withLater(record<{ readonly whom: readonly (Name | null)[] | null }>({ whom: readWhom }), { several: yesOrNo, instead: orNull(text(isName)) }),
  code: empty,
  have: record<{ readonly at: number }>({ at: count }),
  printed: readPiece,
  end: readAllPrinted,
  nothing: record<{ readonly what: 'nothing yet' }>({ what: oneOf('nothing yet') }),
  file: readFileUp,
  form: empty,
  refused: readRefusal,
} as const;
