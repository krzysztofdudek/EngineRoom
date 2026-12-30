import { nameOf, PICTURE, RUN, wasOf } from '../../sim/things/typing.ts';
import type { Over, State } from '../../src/talk/offers.ts';

type Of<W extends State['what']> = Extract<State, { what: W }>;
export const waits = (number: string, more: Partial<Of<'waits'>> = {}): Of<'waits'> =>
  ({ what: 'waits', number: nameOf(number), place: 1, after: null, lone: false, system: 'any', usual_seconds: null, minutes: 30, reasons: [], renting: null, never_rented: null, stays: null, ...more });
export const begun = (number: string, more: Partial<Of<'begun'>> = {}): Of<'begun'> =>
  ({ what: 'begun', number: nameOf(number), on: nameOf('Anvil'), run: RUN, again: false, folder: 'copy', code: wasOf(PICTURE), fewer: null, smaller: null, ...more });
export const over = (number: string, more: Partial<Over> = {}): { readonly ends: Over } => ({ ends: {
  what: 'over', number: nameOf(number), how: 'ran', on: nameOf('Anvil'), exit: 0, elsewhere: true, minutes: null, quiet_minutes: null, by: null, result_of: null, files: null, why: null,
  stays: null, reasons: [], missing: null, had_company: null, still_seconds: null, lacks: null, ...more,
} });
export const WORDS = ['cpu', '--', 'npm', 'test'];
