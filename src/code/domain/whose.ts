import type { Address, Name, WholePath } from '../../shared/domain/texts.ts';
import { addressOf, canMean, means, namesIn, partsNamed } from './address.ts';
import type { Broken, Card } from './cards.ts';
import { below, holds, isIn, names } from './folders.ts';
import type { MayGo, Stays } from './found.ts';
import { says } from './strangers.ts';

/**
 * `remotes` are the addresses of the repository, the one that counts first, and `around` those of a repository in whose folder it lies.
 * `main` is the folder of the repository itself, another one than `top` for a further working copy, and `outside` are the folders of the repositories around either.
 */
export type Place = { readonly top: WholePath; readonly repository: null | { readonly remotes: readonly string[]; readonly around: readonly string[]; readonly main: WholePath; readonly outside: readonly WholePath[] } };
export type Whose = { readonly area: Card | null; readonly repository: Address | null; readonly may_go: MayGo; readonly stays: Stays | null; readonly asYou: boolean };
/** A card with its file, for the line that names it. */
export type Laid = { readonly file: WholePath; readonly card: Card | Broken };

const isBroken = (card: Card | Broken): card is Broken => 'broken' in card;
const addressesOf = (all: readonly string[]) => all.map(addressOf).filter((one) => one !== null);
const lower = (name: string) => name.toLowerCase();
/** In the place of a computer, and on a card of the person's own work alone: every one on which a card of this area lies and that no card of a client there names as its own. */
const EVERY = '*' as Name;
/**
 * The computers to which a card lets its jobs go. One of the person's own work that names none means every one. The computer itself stands
 * beside that, because a queue of before reads no more than names. A card of anybody else that names none keeps them where they were typed.
 */
function computersOf(card: Card, here: Name): readonly Name[] {
  const named = card.heavy_on?.filter((one) => one !== EVERY) ?? [];
  return meansEvery(card) ? [...named, EVERY, ...isNamed(named, here) ? [] : [here]] : named;
}
const meansEvery = ({ heavy_on, kind }: Card) => kind === 'own' && (heavy_on === null || heavy_on.includes(EVERY));
const isNamed = (computers: readonly Name[], name: Name) => computers.some((one) => lower(one) === lower(name));
/** Whether the card of a client that lies here names this computer. One that nobody can read may do so. */
const isOfClient = (cards: readonly Laid[], here: Name) => cards.some(({ card }) => isBroken(card) || (card.kind !== 'own' && (isNamed(card.heavy_on ?? [], here) || card.wrong.some(({ field }) => field === 'heavy_on'))));

/** Files that somebody took out of a repository often lie under its name. So `letters` in a path keeps what a card keeps as `…/letters`. */
const liesUnderNameOf = (path: WholePath, patterns: readonly string[]) => patterns.some((one) => { const last = one.split('/').at(-1) as string; return !last.includes('*') && path.toLowerCase().split('/').includes(last); });

const homesOf = ({ top, repository }: Place): readonly WholePath[] => [top, ...repository && repository.main !== top ? [repository.main] : []];
/** A repository around it that holds the folder of a card, such as one of the whole home, says nothing about what lies beside that folder. */
const claims = (card: Card, place: Place) => (place.repository ? addressesOf([...place.repository.remotes, ...place.repository.around]) : []).some((one) => card.repositories.some((pattern) => canMean(pattern, one)))
  || card.folders.some((one) => homesOf(place).some((home) => names(one, home) || holds(home, one)) || place.repository?.outside.some((outer) => names(one, outer)));

/** Whose code this is, and where it may go. Every doubt ends with `home`. */
export function whose(place: Place, cards: readonly Laid[] | 'could not ask', here: Name): Whose {
  const { top, repository } = place;
  const [first] = repository?.remotes ?? [];
  const address = first === undefined ? null : addressOf(first);
  const home = (stays: Stays, area: Card | null = null): Whose => ({ area, repository: address, may_go: 'home', stays, asYou: false });
  if (cards === 'could not ask') return home({ why: 'could-not-look' });

  const good = cards.map(({ card }) => card).filter((card): card is Card => !isBroken(card));
  const claiming = good.filter((card) => claims(card, place));
  const isOf = (card: Card) => address !== null ? card.repositories.some((pattern) => means(pattern, address))
    : repository?.remotes.length ? false : homesOf(place).every((home) => card.folders.some((one) => names(one, home)));
  const owner = !repository && good.length === 1 && cards.length === 1 ? good[0] : claiming.length === 1 ? claiming.find(isOf) : undefined;

  const broken = cards.find(({ card }) => isBroken(card));
  if (broken && isBroken(broken.card)) return home({ why: 'broken-card', file: broken.file, wrong: broken.card.broken }, owner);
  if (claiming.length > 1) return home({ why: 'two-cards', cards: claiming.map(({ name }) => name) });
  if (!repository && good.length !== 1) return home({ why: 'no-repository', cards: good.length }, owner);
  if (!owner) return home({ why: 'no-card' });
  const unread = owner.wrong.find(({ field }) => field === 'stays');
  if (unread) return home({ why: 'broken-card', file: cards.find(({ card }) => card === owner)?.file ?? null, wrong: unread }, owner);

  // A folder of the same area that keeps its own code, such as one that holds all others, says nothing about what lies in it.
  const own = addressesOf(repository?.remotes ?? []);
  const single = good.flatMap(({ stays }) => stays).filter((pattern) => pattern !== '*');
  const kept = owner.stays.includes('*' as Name) || own.some((one) => single.some((pattern) => canMean(pattern, one))) || (address === null && homesOf(place).some((home) => liesUnderNameOf(home, single)));
  const asYou = address !== null && owner.as_you.some((pattern) => means(pattern, address) || means(`*/${pattern}`, address));
  if (kept) return { ...home({ why: 'stays' }, owner), asYou };
  const computers = computersOf(owner, here);
  const rented = owner.rented && (repository !== null || owner.folders.some((one) => names(one, top)));
  if (!rented && !computers.some((one) => lower(one) !== lower(here))) return { ...home({ why: 'names-no-computer' }, owner), asYou };
  return { area: owner, repository: address, may_go: { computers, rented }, stays: null, asYou };
}

/** `brook/letters` for each repository that a card keeps by its whole name. What lies in no repository and says such a name may be a copy of it. */
export const keptNames = (cards: readonly Laid[] | 'could not ask'): readonly string[] => cards === 'could not ask' ? [] : cards.flatMap(({ card }) => isBroken(card) ? [] : card.stays)
  .flatMap(namesIn);
/** `deep-sea`, `deep_sea` and `DeepSea` are one name to whoever reads it. Of one with a star, each piece counts, and one letter says nothing. */
const pieces = (part: string): readonly string[] => part.split('*').map(bare).filter((one) => one.length > 1);
const bare = (text: string) => text.replace(/[^\p{L}\d/]/gu, '');
/** What a card keeps, by each name in it. Where stars leave none, all that the card names may be kept. */
const partsKept = ({ stays, repositories, folders }: Card): readonly string[] => stays.flatMap((pattern) => {
  const parts = partsNamed(pattern);
  return parts.some((one) => pieces(one).length) ? parts : [...repositories.flatMap(partsNamed), ...folders.map((one) => one.split('/').findLast((name) => name !== '' && !/^\*+$/.test(name)) ?? '')];
});
/**
 * Whether the name of a project or of its folder says one of what the card of another area keeps, also a common one such as `tools`. The
 * owner of the project says nothing when the card of its own area names that one too.
 */
export function saysKept(name: string, cards: readonly Laid[], project: string, area: Card): boolean {
  const named = area.repositories.flatMap(partsNamed);
  const own = project.toLowerCase().split('/').slice(0, -1).filter((one) => named.includes(one));
  const kept = cards.flatMap(({ card }) => isBroken(card) || card === area ? [] : partsKept(card)).filter((one) => !own.includes(one.toLowerCase()));
  return says(bare(name), kept.flatMap(pieces));
}
/** The same question where only `brook/letters` is known, or the name of a folder. */
export function keepsProject(cards: readonly Laid[], project: string): boolean {
  return cards.some(({ card }) => !isBroken(card) && card.stays.some((pattern) => pattern === '*' ? card.repositories.some((one) => canMean(one, project)) : canMean(pattern, project)));
}

/**
 * Where something from a temporary folder may go: with the work for which it was typed. A folder that another card claims, or that has the
 * name of what a card keeps, stays. What lies in it is looked through when there is a picture.
 */
export function besides(path: WholePath, cards: readonly Laid[] | 'could not ask', area: Card | null, here: Name): MayGo {
  if (cards === 'could not ask' || !area) return 'home';
  if (cards.some(({ card }) => isBroken(card) || liesUnderNameOf(path, card.stays) || (card !== area && claims(card, { top: path, repository: null })))) return 'home';
  return { computers: computersOf(area, here), rented: area.rented && area.folders.some((one) => names(one, path)) };
}

/** What nothing may say that leaves with the work of this area and lies in no repository. Nothing when a card has no words: then nobody can tell. */
export function wordsOfOthers(cards: readonly Laid[], area: Name | null): readonly string[] | null {
  const words = cards.flatMap(({ card }): readonly (Name | null)[] => isBroken(card) ? [null] : card.name === area ? [] : card.words ?? [null]);
  return words.includes(null) ? null : words as readonly Name[];
}

/** A repository on this computer, with every folder in which its files lie. `called` are the same folders as a link leads to them. */
export type Lying = { readonly main: WholePath; readonly folders: readonly WholePath[]; readonly called: readonly WholePath[]; readonly remotes: readonly string[] };
const placeOf = ({ main, folders, called, remotes }: Lying): Place => ({ top: main, repository: { remotes, around: [], main, outside: [...folders, ...called] } });
/** Of a repository around the folder of a client only what lies in that folder is the client's: `only`, as Git takes a path with stars. */
export type Client = Lying & { readonly only?: readonly string[] };
const clientCards = (cards: readonly Laid[]) => cards.map(({ card }) => card).filter((card): card is Card => !isBroken(card) && card.kind !== 'own');
/** Those that the card of a client claims, by an address or by any folder in which their files lie, and whatever lies in the folder of one of these. */
export function clientsOf(cards: readonly Laid[], lying: readonly Lying[]): readonly Client[] {
  const clients = clientCards(cards);
  const patterns = clients.flatMap(({ folders }) => folders);
  const placesOf = ({ main, folders, called }: Lying) => [main, ...folders, ...called];
  const mine = new Set(lying.filter((one) => addressesOf(one.remotes).some((address) => clients.some(({ repositories }) => repositories.some((pattern) => canMean(pattern, address))))
    || placesOf(one).some((place) => patterns.some((pattern) => names(pattern, place)))));
  for (let before = -1; before < mine.size;) {
    before = mine.size;
    const theirs = [...mine].flatMap(({ folders }) => folders);
    for (const one of lying) if (one.folders.some((folder) => theirs.some((their) => isIn(folder, their)))) mine.add(one);
  }
  return lying.flatMap((one): readonly Client[] => {
    if (mine.has(one)) return [one];
    const only = [...new Set([...one.folders, ...one.called].flatMap((folder) => patterns.filter((pattern) => holds(folder, pattern)).map((pattern) => below(folder, pattern))))];
    return only.length ? [{ ...one, only }] : [];
  });
}
/** What a card names: from which folder on somebody has to look, and which of those below it are meant. A folder `above` can hold one that is. */
export type Named = { readonly root: WholePath; lies(folder: WholePath): 'in' | 'above' | 'beside' };
export function placesOfClients(cards: readonly Laid[]): readonly Named[] {
  return [...new Set(clientCards(cards).flatMap(({ folders }) => folders))].map((pattern) => ({ root: beforeStar(pattern), lies: (folder) => names(pattern, folder) ? 'in' : holds(folder, pattern) ? 'above' : 'beside' }));
}
const beforeStar = (pattern: WholePath) => (pattern.replace(/\/[^/]*\*.*$/, '') || '/') as WholePath;
/**
 * The repositories on this computer that a card keeps. `isWhole` is false when some are `missing`, because a card names them and they do
 * not lie here, or when nobody can read which ones it keeps: then a copy cannot be known by its files. A star at the end names no single one.
 */
export function keptOf(cards: readonly Laid[], lying: readonly Lying[]): { readonly kept: readonly Lying[]; readonly isWhole: boolean; readonly missing: readonly Name[] } {
  const good = cards.map(({ card }) => card).filter((card): card is Card => !isBroken(card));
  const isMeant = (pattern: Name, { main, remotes }: Lying) => { const all = addressesOf(remotes); return all.some((one) => canMean(pattern, one)) || (!all.length && liesUnderNameOf(main, [pattern])); };
  const keeps = (card: Card, one: Lying) => card.stays.some((pattern) => pattern === '*' ? claims(card, placeOf(one)) : isMeant(pattern, one));
  const missing = [...new Set(good.flatMap(({ stays }) => stays))].filter((pattern) => !/(^|\/)\*+$/.test(pattern) && !lying.some((one) => isMeant(pattern, one)));
  return {
    kept: lying.filter((one) => good.some((card) => keeps(card, one))),
    isWhole: good.length === cards.length && !good.some(({ wrong }) => wrong.some(({ field }) => field === 'stays')) && !missing.length,
    missing,
  };
}
/** Where repositories may lie: below the home of the person, and in the folders that a card names. */
export const rootsOf = (cards: readonly Laid[], home: WholePath): readonly WholePath[] => [...new Set([home, ...cards.flatMap(({ card }) => isBroken(card) ? [] : card.folders.map((one) => { const root = beforeStar(one); return root === '/' ? home : root; }))])];

/** What two pieces of code in one job may do together: only what both cards allow. */
export function both(one: MayGo, other: MayGo, here: Name): MayGo {
  if (one === 'home' || other === 'home') return 'home';
  // Every computer of one area and some that the card of another one names are no same ones: whether the first card lies on those nobody here knows.
  const computers = one.computers.filter((name) => isNamed(other.computers, name));
  const rented = one.rented && other.rented;
  return rented || computers.some((name) => lower(name) !== lower(here)) ? { computers, rented } : 'home';
}
/** The same without the rented computers, for a command that cannot work there, and where nobody can tell which settings hold. */
export const unrented = <T extends Pick<Whose, 'may_go' | 'stays'>>(whose: T, here: Name): T => {
  if (whose.may_go === 'home') return whose;
  const may_go = both(whose.may_go, { ...whose.may_go, rented: false }, here);
  return { ...whose, may_go, stays: may_go === 'home' ? { why: 'names-no-computer' } : null };
};
/**
 * Whether the cards of this computer let a job of others go to a rented one, for the computer that keeps the queue. It knows a project only as
 * `brook/tidebook`, so any other card that can mean that name shuts it out, and so does a card that cannot be read. `also` are the areas of what its command takes along.
 */
export function letsRent(cards: readonly Laid[] | 'could not ask', { project, area, client, also = [] }: { readonly project: Name | null; readonly area: Name | null; readonly client: boolean; readonly also?: readonly Name[] }): boolean {
  if (cards === 'could not ask' || client || project === null || area === null) return false;
  const good = cards.map(({ card }) => card).filter((card): card is Card => !isBroken(card));
  const [owner, ...more] = good.filter(({ name }) => name === area);
  const lets = also.every((one) => { const all = good.filter(({ name }) => name === one); return all.length === 1 && all[0]?.rented && all[0].kind === 'own'; });
  if (good.length !== cards.length || !lets || !owner?.rented || more.length || owner.wrong.some(({ field }) => field === 'stays') || keepsProject(cards, project)) return false;
  const claiming = good.filter(({ repositories }) => repositories.some((pattern) => canMean(pattern, project)));
  // One without an address is known by its folder, and only the computer where it was typed can look at that.
  return claiming.every((card) => card === owner) && (claiming.length > 0 || !project.includes('/'));
}
const SEEN = ['nothing', 'counts', 'all'] as const;
/** What the cards of all the code in one job say of it together. Nothing stands for code of which nobody says whose it is. */
export const together = (areas: readonly (Card | null)[]): { readonly of_client: boolean; readonly seen_outside: Card['seen_outside'] } => ({
  of_client: areas.some((one) => one?.kind !== 'own'),
  seen_outside: SEEN[Math.min(...areas.map((one) => SEEN.indexOf(one?.seen_outside ?? 'nothing')))] ?? 'nothing',
});

/** Whether this card lets any job at all go to another computer. */
const letsGo = (card: Card, here: Name) => !card.stays.some((one) => one === '*') && (card.rented || computersOf(card, here).some((one) => lower(one) !== lower(here)));
/** Those of them whose jobs no card lets go anywhere else. */
export function areasOnlyHere(cards: readonly Laid[] | 'could not ask', here: Name): readonly Name[] {
  const goes = new Set(cards === 'could not ask' ? [] : cards.flatMap(({ card }) => !isBroken(card) && letsGo(card, here) ? [card.name] : []));
  return areasHere(cards, here).filter((area) => !goes.has(area));
}
/** Whether what a person types here about no job may leave: only when each card is good and lets jobs go. Nobody says for which area it was typed. */
export const mayTell = (cards: readonly Laid[] | 'could not ask', here: Name): boolean => cards !== 'could not ask' && cards.length > 0 && cards.every(({ card }) => !isBroken(card) && letsGo(card, here));

/** The areas whose jobs this computer may see. Where no card names it, that is the one whose card names no computer at all. The person's own work without a name means every computer but those of a client. */
export function areasHere(cards: readonly Laid[] | 'could not ask', here: Name): readonly Name[] {
  if (cards === 'could not ask') return [];
  const good = cards.map(({ card }) => card).filter((card): card is Card => !isBroken(card));
  const ofClient = isOfClient(cards, here);
  const naming = good.filter((card) => isNamed(card.heavy_on ?? [], here) || (meansEvery(card) && !ofClient));
  const [silent, ...more] = good.filter(({ heavy_on, kind }) => heavy_on === null && kind !== 'own');
  return naming.length ? naming.map(({ name }) => name) : silent && !more.length ? [silent.name] : [];
}
