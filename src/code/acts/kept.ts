import type { Name, WholePath } from '../../shared/domain/texts.ts';
import { clientsOf, keptNames, keptOf, rootsOf, wordsOfOthers, type Laid } from '../domain/whose.ts';
import type { Numbers } from '../domain/strangers.ts';
import type { Folder } from '../ports/folder.ts';
import type { Forbidden } from '../domain/looked.ts';

const NONE: Numbers = { files: new Set(), commits: new Set() };
/** What the cards of this computer keep, by the files that lie here. */
export type Kept = { readonly numbers: Numbers; readonly isWhole: boolean; readonly missing: readonly Name[] };
export async function keptHere(folder: Folder, cards: readonly Laid[], home: WholePath): Promise<Kept | 'could not ask'> {
  if (!cards.some(({ card }) => !('broken' in card) && card.stays.length)) return { numbers: NONE, isWhole: true, missing: [] };
  const { kept, ...rest } = keptOf(cards, await folder.repositories(rootsOf(cards, home)));
  const numbers = kept.length ? await folder.numbers(kept) : NONE;
  return numbers === 'could not ask' ? numbers : { numbers, ...rest };
}

/** The same for all that is a client's here, whether its card keeps it or not. */
export async function clientsHere(folder: Folder, cards: readonly Laid[], home: WholePath): Promise<Numbers | 'could not ask'> {
  if (!cards.some(({ card }) => !('broken' in card) && card.kind !== 'own')) return NONE;
  const clients = clientsOf(cards, await folder.repositories(rootsOf(cards, home)));
  return clients.length ? folder.numbers(clients) : NONE;
}

/** What nothing may say that lies in no repository. Nothing when nobody can tell: a card has no words for its area. */
export function wordsFor(cards: readonly Laid[], area: Name | null): NonNullable<Forbidden['words']> | null {
  const words = wordsOfOthers(cards, area);
  return words && { all: [...words, ...keptNames(cards)], packed: words.length > 0 };
}
/** The same for a repository without an address, as far as the cards say. One without words hides nothing here: the card of the repository names its folder. */
export function wordsKnown(cards: readonly Laid[], area: Name | null): NonNullable<Forbidden['words']> {
  const words = cards.flatMap((one) => wordsOfOthers([one], area) ?? []);
  return { all: [...words, ...keptNames(cards)], packed: words.length > 0 };
}
