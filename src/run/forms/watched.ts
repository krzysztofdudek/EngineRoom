import { readKept as readProgress, written as writtenProgress } from '../../passage/offers.ts';
import type { Kept as Progress } from '../../passage/offers.ts';
import { WHY } from '../domain/watch.ts';
import type { Watched } from '../domain/watch.ts';

/** The number of a run as its receiver keeps it. The one of an earlier program is read by the next, which takes the run up again. */
export const FORM = 1;
export type Kept = { readonly form: number; readonly progress: Progress } & Omit<Watched, 'progress'>;

export const written = ({ progress, ...run }: Watched): Kept => ({ form: FORM, progress: writtenProgress(progress), ...run });

const isMoment = (some: unknown): some is number => typeof some === 'number' && Number.isFinite(some);
const oneOf = <T>(some: unknown, codes: readonly T[]) => codes.find((code) => code === some);
const fieldsOf = (some: unknown) => typeof some === 'object' && some !== null ? some as Readonly<Record<string, unknown>> : undefined;

/** What was kept, or nothing when it is no such form or one of another number. */
export function readKept(some: unknown): Watched | undefined {
  const { form, progress: said, since, inLine, began, over, ends } = fieldsOf(some) ?? {};
  const [progress, how, why] = [readProgress(said), fieldsOf(over), fieldsOf(ends)];
  if (form !== FORM || !progress || !isMoment(since) || typeof inLine !== 'boolean' || (began !== null && !isMoment(began))) return undefined;
  const [by, ground] = [oneOf(how?.by, ['itself', 'cut'] as const), oneOf(why?.why, WHY)];
  const isOver = by && isMoment(how?.at) ? { by, at: how.at } : null;
  const isEnding = ground && isMoment(why?.at) ? { why: ground, at: why.at } : null;
  if ((over !== null && !isOver) || (ends !== null && !isEnding)) return undefined;
  return { progress, since, inLine, began, over: isOver, ends: isEnding };
}
