import { isName, isWholePath, type Name, type WholePath } from '../../shared/domain/texts.ts';
import { patternOf } from './address.ts';
import type { Wrong } from './found.ts';

export type Card = {
  readonly name: Name; readonly kind: 'own' | 'client';
  readonly repositories: readonly Name[]; readonly folders: readonly WholePath[];
  /** What this area says and no other does. Nothing when the card has no list: then nobody can look for them. */
  readonly words: readonly Name[] | null;
  /** Nothing when the card does not say it: then only the computer where the command was typed. */
  readonly heavy_on: readonly Name[] | null;
  /** Never on the card of a client, whatever stands there. */
  readonly rented: boolean;
  readonly stays: readonly Name[]; readonly as_you: readonly Name[]; readonly seen_outside: 'nothing' | 'counts' | 'all';
  /** Fields that hold something else than they should. The strictest reading holds in their place. */
  readonly wrong: readonly Wrong[];
};
/** Nobody can tell what this one claims, so it counts as a card that may claim anything. */
export type Broken = { readonly name: Name | null; readonly broken: Wrong };

export function asPattern(json: unknown): Name | undefined {
  const pattern = typeof json === 'string' ? patternOf(json) : null;
  return pattern !== null && isName(pattern) ? pattern : undefined;
}
export function asFolder(json: unknown, home: WholePath): WholePath | undefined {
  if (typeof json !== 'string') return undefined;
  const path = json === '~' || json.startsWith('~/') ? `${home}${json.slice(1)}` : json;
  return isWholePath(path) && path.split('/').some((name) => name !== '' && !/^\*+$/.test(name)) ? path : undefined;
}
/** One letter stands in every file, and would keep them all. */
export const asWord = (json: unknown): Name | undefined => typeof json === 'string' && json.trim().length > 1 && isName(json.trim()) ? json.trim() as Name : undefined;
