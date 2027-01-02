// A line about a word that somebody has said by hand or that has ended, and about a setting that has another value. It lies in the same file as those about the brakes, so whoever
// reads that file tells them apart by `what`. A field keeps its name and its meaning, and new ones only come.
import type { Said } from '../../line/offers.ts';
import { CHANGED, type ChangedWhat, type SaidBy, type SaidFrom, type SaidWhat } from '../domain/codes.ts';
import type { Changed, Value } from '../domain/changed.ts';
import type { Instant, Name } from '../../shared/domain/texts.ts';
import { instant, orNull } from './status.ts';

export const FORM = 1;

/** `of`: a computer or a group, and `null` for all of them. `to` holds from `at` until `until`. */
export type SaidForm = { readonly form: number; readonly what: SaidWhat; readonly of: Name | null; readonly from: SaidFrom; readonly to: SaidFrom; readonly by: SaidBy; readonly at: Instant; readonly until: Instant | null; /** The computer where it was typed, when the line keeps that. */ readonly typed_on?: Name | null; /** With `avoid`, whose `of` is the computer. */ readonly project?: Name };
export const saidForm = ({ what, of, from, to, by, at, until, ...more }: Said): SaidForm => ({ form: FORM, what, of, from, to, by, at: instant(at), until: orNull(until), ...'project' in more && { project: more.project }, ...'typed_on' in more && { typed_on: more.typed_on } });
/** `setting`: the way to it. `from` and `to` are `null` when nobody has set it. `by`, `typed_on` and `through`, what the program calls itself that asked, are `null` for a change in the file, because a file does not say who has made it. */
export type ChangedForm = { readonly form: number; readonly what: ChangedWhat; readonly setting: Name; readonly from: Value | null; readonly to: Value | null; readonly by: SaidBy | null; readonly at: Instant; readonly until: Instant | null; readonly typed_on?: Name | null; readonly through?: Name | null };
export const changedForm = ({ name, from, to, at, until, word: { by, on, from: through } }: Changed): ChangedForm => ({ form: FORM, what: CHANGED, setting: name, from, to, by, at: instant(at), until: orNull(until), typed_on: on, through });
