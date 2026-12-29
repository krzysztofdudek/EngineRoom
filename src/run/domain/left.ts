import { isWholePath } from '../../shared/domain/texts.ts';
import { isRecord } from './asked.ts';
import type { Door } from './boxes.ts';

/** What a run notes before its door to Docker hangs, for whoever clears after its worker. */
export const doorNote = ({ began, copy, folder }: Door): string => JSON.stringify({ began, copy, folder });

/** The same, read again. Nothing unless all of it is there and can be true: a job shares the account, and a disk can lose the half of it. */
export function doorIn(note: string, now: number, isCopy: (path: string) => boolean): Door | null {
  let said: unknown;
  try { said = JSON.parse(note); } catch { /* cut off, or something else */ return null; }
  if (!isRecord(said)) return null;
  const { began, copy, folder } = said;
  if (typeof began !== 'number' || !Number.isSafeInteger(began) || began <= 0 || began > now) return null;
  if (typeof copy === 'string') return folder === null && isCopy(copy) ? { began, copy, folder } : null;
  return copy === null && typeof folder === 'string' && isWholePath(folder) ? { began, copy, folder } : null;
}
