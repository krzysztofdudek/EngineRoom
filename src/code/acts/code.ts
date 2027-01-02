import { fault } from '../../shared/domain/fault.ts';
import type { CommitNumber, Mark, Name, Sum, WholePath } from '../../shared/domain/texts.ts';
import type { Chance } from '../../shared/ports/chance.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { Asked, Found, KnownBy, Picture, Refused, Step } from '../domain/found.ts';
import { areasHere, areasOnlyHere, mayTell } from '../domain/whose.ts';
import type { Cards } from '../ports/cards.ts';
import type { Folder } from '../ports/folder.ts';
import { cardsOf, find, type Takes } from './find.ts';
import { newMark, take } from './take.ts';

/** `several`: this computer is in a queue with others, so a command has to say its system. `gives_cores`: it runs jobs at all. */
export type Here = { readonly name: Name; readonly system: 'linux' | 'macos'; readonly several: boolean; readonly gives_cores: boolean; readonly home: WholePath; readonly temporary: readonly WholePath[] };
export type Around = { readonly folder: Folder; readonly cards: Cards; readonly clock: Clock; readonly chance: Chance; readonly here: Here };

/** What the later words need of a picture, so that a receiver which got only a part of one can ask them too. */
export type Kept = Pick<Picture, 'mark' | 'store' | 'may_go'>;

export type Code = {
  /** What a typed command is, before anything leaves. Never changes the folder. */
  find(folder: WholePath, words: readonly string[], asked: Asked): Promise<Found | Refused>;
  /** Whose work this refusal of `find` is about, when others may know that. Only for a file that no job gets, and nothing in any doubt. Looks where the names in the command lead, for a second at most. */
  knownBy(refused: Refused): Promise<KnownBy | null>;
  /**
   * The picture of the folder at this moment, for what `find` of this same program gave out as a `copy`. It is kept under `~/.oma/engine-room/cache` until it is dropped.
   * The first look through a project takes a while, and one is looked through at a time: `waits` is called when this one has waited some seconds for its turn.
   * `at` hears what it does, each time that something else begins.
   */
  picture(found: Found, waits?: () => void, at?: (step: Step) => void): Promise<Picture | Refused>;
  /**
   * What is missing on the other side, as a file on this disk; no bytes when nothing is. `away` is for whatever takes it off this
   * computer, the queue too, and is refused with `stays` when `may_go` of the picture is `home`. `here` is for a worker on this computer.
   */
  bundle(picture: Kept, has: readonly CommitNumber[], goes: 'here' | 'away'): Promise<{ readonly file: WholePath; readonly bytes: number } | Refused>;
  /** The packages of the folder, when the picture has some. The same holds for them as for `bundle`. */
  packages(picture: Pick<Picture, 'store' | 'may_go'> & { readonly packages: Sum }, goes: 'here' | 'away'): Promise<{ readonly file: WholePath; readonly bytes: number } | Refused>;
  /** The areas whose jobs this computer may see, by the cards on it, and those among them whose jobs never leave it. They say nothing of what it runs. `tells`: words that are typed here about no job may leave it. */
  areas(): Promise<{ readonly all: readonly Name[]; readonly only_here: readonly Name[]; readonly tells: boolean }>;
  drop(picture: Pick<Kept, 'mark' | 'store'>): Promise<void>;
  /** Gives up all that this program has begun here, with every picture that it has taken. For whoever ends without a job, and only then. */
  stops(): Promise<void>;
  /**
   * The same mark while the files of a repository are the same, new ones included and ignored ones left out. For a job in the folder of
   * the person, which has no picture. Two of them say nothing about each other when either is `could not ask`.
   */
  stamp(folder: WholePath): Promise<Mark | 'could not ask'>;
  /** Deletes what is older than three days, but for the pictures of jobs that still wait or run. */
  tidy(open: Parameters<Folder['tidy']>[1]): Promise<void>;
};

const KEPT_FOR = 3 * 24 * 3_600_000;
/** The most that `fetch` of the passage may bring. */
const LARGEST = 2_000_000_000;

export function codeOf(around: Around): Code {
  const { folder, clock } = around;
  /** What only `picture` needs. It holds paths of this computer, so it stands in nothing that is handed on. */
  const takes = new WeakMap<Found, Takes>();
  /** Kept beside a refusal, so that no line and no message about it can say it. */
  const known = new WeakMap<Refused, () => Promise<KnownBy | null>>();
  return {
    async find(at, words, asked) {
      const got = await find(around, at, words, asked);
      if ('refused' in got) return got;
      if ('no_job' in got) { known.set(got.no_job, got.known); return got.no_job; }
      if (got.takes) takes.set(got.found, got.takes);
      return got.found;
    },
    knownBy: async (refused) => await known.get(refused)?.() ?? null,
    async picture(found, waits = () => {}, at = () => {}) {
      const what = takes.get(found);
      if (!what) throw fault('a picture is only taken of what this program has found, and never of what runs in the folder');
      let isSaid = false;
      return take(around, found, what, { waits() { at('waits'); if (!isSaid) waits(); isSaid = true; }, at });
    },
    async bundle({ store, mark, may_go }, has, goes) {
      if (goes === 'away' && may_go === 'home') return { refused: 'stays' };
      const made = await folder.bundle(store, mark, has);
      if (made === 'could not ask') return { refused: 'could-not-ask', what: 'git' };
      if (typeof made === 'string') return { refused: made };
      return made.bytes > LARGEST ? { refused: 'too-large' } : made;
    },
    async packages({ store, packages, may_go }, goes) {
      if (goes === 'away' && may_go === 'home') return { refused: 'stays' };
      const made = await folder.packed(store, packages);
      if (made === 'could not ask') return { refused: 'could-not-ask', what: 'disk' };
      if (made === 'gone') return { refused: made };
      return made.bytes > LARGEST ? { refused: 'too-large' } : made;
    },
    async areas() { const cards = await cardsOf(around); return { all: areasHere(cards, around.here.name), only_here: areasOnlyHere(cards, around.here.name), tells: mayTell(cards, around.here.name) }; },
    drop: ({ store, mark }) => folder.drop(store, mark),
    stops: () => folder.stops(),
    async stamp(at) {
      const from = await folder.where(at);
      if (typeof from === 'string' || from.kind !== 'repository') return 'could not ask';
      const tree = await folder.stamp({ mark: newMark(around), store: folder.sum(from.main), from });
      return tree === 'could not ask' ? 'could not ask' : folder.sum(JSON.stringify([from.top, tree]));
    },
    tidy: (open) => folder.tidy(clock.now() - KEPT_FOR, open),
  };
}
