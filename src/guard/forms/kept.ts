import { isCommandWord, isWholePath, type CommandWord, type WholePath } from '../../shared/domain/texts.ts';

/** The number of what a receiver keeps of its guard. The same goes to the command that asks how it stands. */
export const FORM = 1;
/** `only-says`: it notes what it would have ended, and ends nothing. */
export type How = 'on' | 'only-says';
/** `system`: the line that hands it in has to name it. `cut`: the words were longer. */
export type Noted = {
  readonly at: number; readonly words: readonly CommandWord[]; readonly cut: boolean; readonly folder: WholePath | null; readonly seconds: number;
  readonly ended: boolean; readonly system: 'linux' | 'macos' | null;
};
export type Kept = { readonly form: typeof FORM; readonly how: How | null; readonly noted: readonly Noted[] };

const fieldsOf = (some: unknown) => typeof some === 'object' && some !== null ? some as Readonly<Record<string, unknown>> : {};
const isAmount = (some: unknown): some is number => typeof some === 'number' && Number.isFinite(some);
const codeOf = <T>(some: unknown, codes: readonly T[]) => codes.find((code) => code === some);
function notedOf(some: unknown): readonly Noted[] {
  const { at, words, cut, folder, seconds, ended, system } = fieldsOf(some);
  if (!isAmount(at) || !isAmount(seconds) || typeof cut !== 'boolean' || typeof ended !== 'boolean' || !Array.isArray(words) || !words.every((one) => typeof one === 'string' && isCommandWord(one))) return [];
  return [{ at, words: words as readonly CommandWord[], cut, folder: typeof folder === 'string' && isWholePath(folder) ? folder : null, seconds, ended, system: codeOf(system, ['linux', 'macos'] as const) ?? null }];
}
/** What was kept, or nothing when it is no such form or one of another number. */
export function readKept(some: unknown): Kept | undefined {
  const { form, how, noted } = fieldsOf(some);
  return form === FORM && Array.isArray(noted) ? { form, how: codeOf(how, ['on', 'only-says'] as const) ?? null, noted: noted.flatMap(notedOf) } : undefined;
}
