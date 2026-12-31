import type { RunEnd, Used } from '../../line/offers.ts';
import { isContainerNumber, isFileName, type ContainerNumber, type FileName } from '../../shared/domain/texts.ts';
import type { Lies } from '../../shared/domain/together.ts';
import { amount, count, listOf, orNull, record, text, withLater, yesOrNo } from '../domain/fields.ts';
import { readWork, type Work } from '../domain/handed.ts';
import { readUsed } from '../../line/offers.ts';
import { readRunEnd, readStart, type Start } from '../domain/said.ts';
import { readFiles, type Files } from '../domain/told.ts';

/** The number of a run as the computer keeps it that has taken it, from its place until a day after its end. */
export const FORM = 1;
/** Without `lies` it lies by itself. */
export type Brought = { readonly name: FileName; readonly length: number; readonly runs: boolean; readonly lies?: Lies };
export type Taken = {
  readonly start: Start;
  /** Nothing until the queue has said it, and for a job that was typed here. */
  readonly work: Work | null;
  /** Somebody has told it to end. */
  readonly ends: boolean;
  readonly containers: readonly ContainerNumber[];
  readonly files: readonly Brought[];
  /** All of it is there once nothing of the run is left. */
  readonly over: { readonly end: RunEnd; readonly used: Used | null; readonly printed: number; readonly files: Files | null } | null;
  /** Whoever decides has its output and its files, and since when that one knows how it ended. */
  readonly up: boolean; readonly told_at: number | null;
  /** Its output and its files have gone from here, because the queue had said that it has them. */
  readonly let_go?: boolean;
};
export const newTaken = (start: Start): Taken => ({ start, work: null, ends: false, containers: [], files: [], over: null, up: false, told_at: null });

export const readTaken = withLater(record<Omit<Taken, 'let_go'> & { readonly form: typeof FORM }>({
  form: (some) => some === FORM ? FORM : undefined, start: readStart, work: orNull(readWork), ends: yesOrNo, containers: listOf(text(isContainerNumber)),
  files: listOf(withLater(record<Omit<Brought, 'lies'>>({ name: text(isFileName), length: count, runs: yesOrNo }), { lies: record<Lies>({ first: count, all: count, at: count, size: count }) })),
  over: orNull(record<NonNullable<Taken['over']>>({ end: readRunEnd, used: orNull(readUsed), printed: count, files: orNull(readFiles) })),
  up: yesOrNo, told_at: orNull(amount),
}), { let_go: yesOrNo });
export const writtenTaken = (taken: Taken): Taken & { readonly form: typeof FORM } => ({ form: FORM, ...taken });
