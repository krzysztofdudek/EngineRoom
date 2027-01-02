import type { CommitNumber, FileName, FolderName, Mark, Sum, WholePath } from '../../shared/domain/texts.ts';
import type { Held } from '../../shared/domain/held.ts';
import type { Printed } from '../domain/exported.ts';
import type { Note } from '../domain/found.ts';
import type { Forbidden, Seen } from '../domain/looked.ts';
import type { Ever, Numbers } from '../domain/strangers.ts';
import type { Client, Lying, Named } from '../domain/whose.ts';

/** `main` is the folder of the repository itself, the same for each of its working copies. `remotes` are addresses as Git would use them, `origin` first. `around` are those of the repositories in whose folders either of the two lies, and `outside` the folders of these. */
export type Repository = { readonly kind: 'repository'; readonly top: WholePath; readonly main: WholePath; readonly inside: FolderName; readonly remotes: readonly string[]; readonly around: readonly string[]; readonly outside: readonly WholePath[] };
export type Where = Repository | { readonly kind: 'folder'; readonly top: WholePath } | { readonly kind: 'no-files' };

export type Lies = { readonly path: WholePath; readonly kind: 'file' | 'folder' | 'other'; readonly bytes: number };
/** One file or one folder from outside the repository. It lies in the picture below the number of its place in the list. */
export type Along = { readonly path: WholePath; readonly kind: 'file' | 'folder' };
export type ToTake = {
  readonly mark: Mark; readonly store: Mark; readonly from: Exclude<Where, { readonly kind: 'no-files' }>;
  /** Files that Git ignores and the command names. */
  readonly ignored: readonly FileName[]; readonly along: readonly Along[]; readonly history: readonly FolderName[]; readonly at: number;
  /**
   * Waits for the turn that it is given, and gives it on. To bring the whole history of a repository here for the first time is much work, and of several
   * commands at once only one has to do it. Without this each of them does.
   */
  readonly first?: (asks: () => Promise<Turn | 'held'>) => Promise<Turn>;
};
export type Taken = {
  readonly work: CommitNumber; readonly head: CommitNumber; readonly brought: CommitNumber | null;
  readonly branches: readonly { readonly name: FolderName; readonly commit: CommitNumber }[];
  readonly tree: CommitNumber; readonly commit: CommitNumber | null; readonly branch: FolderName | null; readonly changed: number;
  readonly numbers: readonly { readonly name: FileName; readonly number: CommitNumber }[]; readonly notes: readonly Note[];
  /** The first folder of packages in it that stands in no commit. */
  readonly packages: string | null;
};
/** What a look at this computer did not see. */
export type Missed = { readonly why: 'too-many' | 'too-many-files' | 'cannot-read'; readonly path: WholePath };
/** `expected`: it lies in a folder to look through `closely`. */
export type Unseen = Missed & { readonly expected: boolean };
export type NotTaken = { readonly not: 'still-changes' | 'changed-inside'; readonly names: readonly FileName[] } | { readonly not: 'cannot-read'; readonly path: WholePath };

/** What the command took along lies beside the work in a picture, and is of no repository of the job. */
export type Part = 'work' | 'brought';

/** A picture that a job still needs, and the packages that go with it. */
export type Stays = { readonly store: Mark; readonly mark: Mark; readonly packages: Sum | null };

/** It is free again when whoever holds it lets go or is gone. */
export type Turn = { free(): void };

export type Folder = {
  /** A short sum of a text: the same text has the same one, and no two texts have one together. */
  sum(text: string): Mark;
  /** `could not ask` also when a repository is there and Git will not say which. It never becomes "in no repository". */
  where(path: WholePath): Promise<Where | 'could not ask' | 'not there'>;
  /** Where a path really leads, through every link, and what stands there. `no path`: nothing can ever stand there, because it is longer than the system takes, or goes through a file or round in links. */
  lies(path: WholePath): Promise<Lies | 'could not ask' | 'not there' | 'no path'>;
  /**
   * Whether all these names stay in this folder, which is named without a link, also when nothing lies there, and whether these other folders lie in no
   * repository. `false` also when a link leads to nothing, for any error, and after a second. What hangs then keeps nobody from ending.
   */
  staysIn(top: WholePath, names: readonly WholePath[], folders: readonly WholePath[]): Promise<boolean>;
  text(path: WholePath, most: number): Promise<{ readonly text: string } | 'not there' | 'too large' | 'could not ask'>;
  /** Those of these names that Git ignores. */
  ignored(from: Repository, names: readonly FileName[]): Promise<readonly FileName[] | 'could not ask'>;
  /** Whether a folder is small enough to go along, and holds no repository. */
  light(path: WholePath, most: { readonly files: number; readonly bytes: number }): Promise<'light' | 'too large' | 'holds a repository' | 'could not ask'>;
  /**
   * Takes the picture and changes nothing in the folder, its index included. The files are those of one moment: what changes
   * meanwhile is taken again, and a folder that does not come to rest is refused. A link that Git does not track and that leads out of its
   * folder is left out and named in a note.
   */
  take(what: ToTake): Promise<Taken | NotTaken | 'no-room' | 'could not ask'>;
  /** Git's number for the files as they lie there now, looked at once and not kept. What `take` holds for the folder and its index holds here too. */
  stamp(what: Pick<ToTake, 'mark' | 'store' | 'from'>): Promise<CommitNumber | 'could not ask'>;
  /**
   * Everything in a picture and its history, but for what was found clean before under the same rules, as Git prints it with the numbers of its
   * commits, the oldest first. `work` is the picture without what the command took along, and `brought` that alone, clean or not.
   */
  leaving(store: Mark, picture: Mark, rules: Mark, part?: Part): Printed;
  /** The one turn of this computer for work that would hold everything else up, such as `look` and `pack`. */
  turn(): Promise<Turn | 'held'>;
  /**
   * Looks through what Git prints, in a program of its own that comes after all others, until something is found that may not leave. `passed` hears
   * now and then up to which commits all was looked through and nothing was found.
   */
  look(printed: Printed, forbidden: Forbidden, passed?: (through: readonly CommitNumber[]) => Promise<void>): Promise<Seen | null>;
  /**
   * The repositories below these folders, but not those that lie deep down or in a hidden folder. A link to a folder is followed once. One that Git cannot read
   * has only the addresses that stand in its settings. `missed` is all that nobody could look at: a folder that does not open, such a repository, or what is left of too many folders.
   * The folders `closely` come first and have a count of their own.
   */
  repositories(below: readonly WholePath[], closely?: readonly Named[]): Promise<{ readonly lying: readonly Lying[]; readonly missed: readonly Unseen[] }>;
  /** Git's numbers of all files that these ever held, with those that are in no commit yet, in each of their working copies, and of their commits. Files of a few words are left out: many projects have the same. */
  numbers(of: readonly Client[]): Promise<Numbers | 'could not ask'>;
  /** The same of the files that lie in this place, but in none of the folders `but`. */
  loose(place: Named, but: readonly WholePath[]): Promise<Numbers | { readonly missed: Missed } | 'could not ask'>;
  /** The files of a picture, and never those that only its history has. */
  held(store: Mark, picture: Mark, part: Part): Promise<Held | 'could not ask'>;
  /** The same with all that its history has. Each content has one of its names, and never one that ends with a name of `but`, in which a star stands for any signs. */
  ever(store: Mark, picture: Mark, part: Part, but?: readonly string[]): Promise<Ever | 'could not ask'>;
  /** What a file of a picture says, by its number, unless it is longer than `most`. */
  written(store: Mark, number: string, most: number): Promise<{ readonly bytes: number; readonly text: string | null } | 'could not ask'>;
  /** Notes that all of it was looked through under these rules. */
  clean(store: Mark, picture: Mark, rules: Mark): Promise<void>;
  /** Notes that these commits and all before them were looked through under these rules, so that a look which is cut goes on from there. */
  passed(store: Mark, rules: Mark, through: readonly CommitNumber[]): Promise<void>;
  /** What the other side lacks, as a file. No bytes when it lacks nothing. A commit that is not known here is passed over. */
  bundle(store: Mark, picture: Mark, has: readonly CommitNumber[]): Promise<{ readonly file: WholePath; readonly bytes: number } | 'gone' | 'no-room' | 'could not ask'>;
  /** The folders of packages that Git ignores, `node_modules` wherever it lies, unless only something hidden lies in it. A link to those of another working copy of the same repository counts as the folder, and one to those of this copy goes as a link when it stays inside. `moves`: nothing in them was built for one system, and no link leads out. `out` are the links that do, and that are never packed. */
  packages(from: Repository): Promise<{ readonly folders: readonly FileName[]; readonly moves: boolean; readonly out: readonly FileName[] } | 'could not ask'>;
  /**
   * Packs them, in a program of its own that comes after all others. The same files have the same sum, wherever they lie. A file that holds one of
   * the `values` is named, and then nothing is kept. `rules` says by which rules that was.
   */
  pack(store: Mark, from: Repository, folders: readonly FileName[], rules: Mark, values: readonly string[], at: number): Promise<{ readonly sum: Sum } | { readonly found: string } | 'still changes' | 'no-room' | 'could not ask'>;
  /** The sum of these files, when they were packed before under the same rules and nothing has changed since. */
  known(store: Mark, from: Repository, folders: readonly FileName[], rules: Mark, at: number): Promise<{ readonly sum: Sum } | null | 'could not ask'>;
  packed(store: Mark, sum: Sum): Promise<{ readonly file: WholePath; readonly bytes: number } | 'gone' | 'could not ask'>;
  drop(store: Mark, picture: Mark): Promise<void>;
  /** For whoever ends before a job was handed in: ends all programs that were started here with what they have started, and forgets each picture that was taken here, whole or not. After that nothing here can be asked. */
  stops(): Promise<void>;
  /** Deletes pictures and packages that are older than this moment, but for those that `stay`. What Git does not give up stays until the next time. */
  tidy(before: number, stay: readonly Stays[]): Promise<void>;
};
