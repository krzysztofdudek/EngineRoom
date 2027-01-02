import type { Name, WholePath } from '../../shared/domain/texts.ts';
import { clientsOf, keptNames, keptOf, placesOfClients, rootsOf, wordsOfOthers, type Client, type Laid, type Lying, type Named } from '../domain/whose.ts';
import { isIn } from '../domain/folders.ts';
import type { Numbers } from '../domain/strangers.ts';
import type { Folder, Missed } from '../ports/folder.ts';
import type { Forbidden } from '../domain/looked.ts';

const NONE: Numbers = { files: new Set(), commits: new Set() };
/** What the cards of this computer keep, by the files that lie here. */
export type Kept = { readonly numbers: Numbers; readonly isWhole: boolean; readonly missing: readonly Name[] };
export async function keptHere(folder: Folder, cards: readonly Laid[], home: WholePath): Promise<Kept | 'could not ask'> {
  if (!cards.some(({ card }) => !('broken' in card) && card.stays.length)) return { numbers: NONE, isWhole: true, missing: [] };
  const { kept, ...rest } = keptOf(cards, (await folder.repositories(rootsOf(cards, home))).lying);
  const numbers = kept.length ? await folder.numbers(kept) : NONE;
  return numbers === 'could not ask' ? numbers : { numbers, ...rest };
}

const foldersOf = (clients: readonly Client[]) => clients.flatMap(({ folders, only }) => only ? [] : folders);
/** All that is a client's here, one after the other, whether its card keeps it or not, and last what nobody could look at. */
export async function* clientsHere(folder: Folder, cards: readonly Laid[], home: WholePath): AsyncGenerator<{ readonly numbers: Numbers; readonly path: WholePath } | Missed> {
  if (!cards.some(({ card }) => !('broken' in card) && card.kind !== 'own')) return;
  const places = placesOfClients(cards);
  const looks = async (closely: readonly Named[]) => { const { lying, missed } = await folder.repositories(rootsOf(cards, home), closely); return { closely, lying, missed, clients: clientsOf(cards, lying) }; };
  let look = await looks(places);
  // Who has a repository here by its address alone is known only after a look. When that had too many folders, theirs come first in a second one.
  while (look.missed.some(({ why, expected }) => why === 'too-many' && !expected)) {
    const { closely } = look;
    const more = foldersOf(look.clients).filter((one) => !closely.some(({ lies }) => lies(one) === 'in'));
    if (!more.length) break;
    look = await looks([...closely, ...more.map((root): Named => ({ root, lies: (at) => isIn(at, root) ? 'in' : 'beside' }))]);
  }
  const { lying, missed, clients } = look;
  // A repository of hers around their folder that Git cannot read says nothing of it. What lies there is read as it is.
  const shut = new Set(missed.map(({ path }) => path));
  const isShut = ({ main, folders }: Lying) => shut.has(folders[0] ?? main);
  for (const one of clients) {
    if (one.only && isShut(one)) continue;
    const [path, numbers] = [one.folders[0] ?? one.main, await folder.numbers([one])];
    yield numbers === 'could not ask' ? { why: 'cannot-read', path } : { numbers, path };
  }
  const known = lying.filter((one) => !isShut(one)).flatMap(({ main, folders }) => [main, ...folders]);
  for (const place of places) {
    const numbers = await folder.loose(place, known);
    yield numbers === 'could not ask' ? { why: 'cannot-read', path: place.root } : 'missed' in numbers ? numbers.missed : { numbers, path: place.root };
  }
  // A home nearly always has a folder that does not open, or very many. That is a doubt only where a client is expected.
  const theirs = foldersOf(clients);
  for (const { why, path, expected } of missed) if (expected || theirs.some((one) => isIn(path, one))) { yield { why, path }; return; }
}

/** What nothing may say that lies in no repository. Nothing when nobody can tell: a card has no words for its area. */
export function wordsFor(cards: readonly Laid[], area: Name | null): NonNullable<Forbidden['words']> | null {
  const words = wordsOfOthers(cards, area);
  return words && { all: [...words, ...keptNames(cards)], packed: words.length > 0 };
}
/** What a command may not say when others hear only whose work it is. A card without words hides nothing here, because nothing of the command leaves. Nothing when nobody can read the words of one, or what it keeps. */
export const wordsSaid = (cards: readonly Laid[], area: Name | null): readonly string[] | null =>
  cards.some(({ card }) => 'broken' in card || (card.name !== area && card.wrong.some(({ field }) => field === 'recognise.words' || field === 'stays'))) ? null : wordsKnown(cards, area).all;
/** The same for a repository without an address, as far as the cards say. One without words hides nothing here: the card of the repository names its folder. */
export function wordsKnown(cards: readonly Laid[], area: Name | null): NonNullable<Forbidden['words']> {
  const words = cards.flatMap((one) => wordsOfOthers([one], area) ?? []);
  return { all: [...words, ...keptNames(cards)], packed: words.length > 0 };
}
