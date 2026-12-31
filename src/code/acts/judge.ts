import type { Held } from '../../shared/domain/held.ts';
import type { Mark, Name } from '../../shared/domain/texts.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { Printed } from '../domain/exported.ts';
import { isCopy, sharedWith } from '../domain/strangers.ts';
import { keepsProject, letsRent } from '../domain/whose.ts';
import { readProject } from '../forms/project.ts';
import type { Around, Here } from './code.ts';
import { cardsOf } from './find.ts';
import { keptHere, wordsFor, wordsKnown } from './kept.ts';
import { lookInTurn } from './look.ts';
import { RULES } from './take.ts';

/** `stays`: a card here keeps it. `nothing-to-compare`: one keeps a repository that does not lie here. `card-unread`: nobody can read all that one keeps. `nobody-can-judge`: it lies in no repository, and a card has no words. */
export type Judged = 'may leave' | 'stays' | 'nothing-to-compare' | 'card-unread' | 'nobody-can-judge' | 'looks-like-password' | 'could-not-look';
/** Code that has come up from another computer, looked at by the cards of this one before anybody else can have it. */
export type Judge = {
  /** Areas whose card lets work go to a rented computer. */
  readonly rented: readonly Name[];
  /** Whether the cards here let this job go to a rented computer, as they were read last. In doubt they do not. */
  letsRent(what: Parameters<typeof letsRent>[1]): boolean;
  /** The same with the cards as they lie there now, for the moment before something leaves. From then on `letsRent` goes by them too. */
  letsRentNow(what: Parameters<typeof letsRent>[1]): Promise<boolean>;
  /** A sum of what decides the answer. The files of the kept repositories are not in it, because they change with every commit there: what was looked through before could already be had. */
  readonly rules: Mark;
  /**
   * `printed` is what `git fast-export --reference-excluded-parents --signed-tags=strip --reencode=no` prints.
   * `project` is the one of the job, `brook/tidebook`, and `area` too. `loose` is what lies in no repository: the folder of such a job, and
   * always what its command took along, which gets a call of its own. A `project` without a slash that is not loose is a repository
   * without an address. `settings` is the text of `lease.json` in the commit,
   * and `held` its files as they are now.
   */
  looks(what: { readonly project: Name | null; readonly area: Name | null; readonly loose: boolean; readonly settings: string | null; readonly held: Held }, printed: Printed): Promise<Judged>;
};

export async function judge(around: Pick<Around, 'folder' | 'cards'> & { readonly clock: Clock; readonly here: Omit<Here, 'gives_cores'> }): Promise<Judge | 'could not ask'> {
  const { folder, here } = around;
  const [cards, values] = [await cardsOf(around), await around.cards.values()];
  if (cards === 'could not ask' || values === 'could not ask') return 'could not ask';
  const kept = await keptHere(folder, cards, here.home);
  if (kept === 'could not ask') return kept;
  let lets: typeof cards | 'could not ask' = cards;
  const isBroken = cards.some(({ card }) => 'broken' in card);
  return {
    rented: cards.flatMap(({ card }) => 'broken' in card || !card.rented ? [] : [card.name]),
    letsRent: (what) => letsRent(lets, what),
    async letsRentNow(what) { lets = await cardsOf(around); return letsRent(lets, what); },
    rules: folder.sum(JSON.stringify([RULES, values, cards, kept.isWhole])),
    async looks({ project, area, loose, settings, held }, printed) {
      if (isBroken) return 'could-not-look';
      // No address says that it is a clone of what somebody keeps, and the computer where it was typed has not looked for either of the two.
      const isNameless = !loose && !project?.includes('/');
      const words = loose ? wordsFor(cards, area) : isNameless ? wordsKnown(cards, area) : undefined;
      if (project !== null && keepsProject(cards, project)) return 'stays';
      if (words === null) return 'nobody-can-judge';
      if ((loose || isNameless) && !kept.isWhole) return kept.missing.length ? 'nothing-to-compare' : 'card-unread';
      const shared = sharedWith(kept.numbers, held);
      if (!shared) return 'could-not-look';
      if (loose ? shared.files.length || shared.hasCommit : isCopy(shared)) return 'stays';
      const read = settings === null ? null : readProject(settings);
      const not_secret = read && 'settings' in read ? read.settings.not_secret : [];
      const seen = await lookInTurn(around, printed, { secrets: { values, not_secret }, ...words && { words } });
      return !seen ? 'may leave' : seen.what === 'of-others' ? 'stays' : seen.what;
    },
  };
}
