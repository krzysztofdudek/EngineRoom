import type { Kind, On } from '../../shared/domain/ways.ts';
import type { Address, CommandWord, CommitNumber, FileName, FolderName, Mark, Name, Sum, Variable, WholePath } from '../../shared/domain/texts.ts';

export type System = 'any' | 'linux' | 'macos';
export type Need = 'arm' | 'memory';
/** What the person typed beside the command, as far as it says what the command is. */
export type Asked = { readonly system?: System; readonly needs?: readonly Need[]; readonly minutes?: number; readonly here?: boolean };

/** What this computer does before a job can be handed in. `waits`: another project is looked through or packed first. */
export type Step = 'finds' | 'copies' | 'compares' | 'waits' | 'looks' | 'packs' | 'stamps';

/** `home`: this code never leaves the computer where the command was typed. */
export type MayGo = 'home' | { readonly computers: readonly Name[]; readonly rented: boolean };
/** Why code stays. Files and cards by their names, and never what stands in them. */
export type Stays =
  | { readonly why: 'no-card' | 'names-no-computer' | 'command-looks-like-password' | 'could-not-look' }
  /** A card keeps it. With a file: that one is also in a repository that a card keeps, or names one. */
  | { readonly why: 'stays'; readonly file?: FileName }
  /** So many of its files are also in a repository that a card keeps, out of those that can be compared: not the fonts, the licences and what has only a few words. `files` are the first of them. */
  | { readonly why: 'files-of-kept'; readonly shared: number; readonly of: number; readonly files: readonly FileName[] }
  /** It shares a commit with such a repository. */
  | { readonly why: 'history-of-kept' }
  /**
   * It lies in no repository, and may be a copy of one of these, which a card keeps and which do not lie here to be compared with. None
   * when nobody can read which ones the card keeps. `path` is what the command took along, and nothing for the folder of the job itself.
   */
  | { readonly why: 'not-compared'; readonly repositories: readonly Name[]; readonly path: WholePath | null }
  | { readonly why: 'no-repository'; readonly cards: number }
  | { readonly why: 'two-cards'; readonly cards: readonly Name[] }
  | { readonly why: 'broken-card'; readonly file: WholePath | null; readonly wrong: Wrong | null }
  | { readonly why: 'looks-like-password'; readonly file: FileName | null; readonly kind: SecretKind }
  /** Something that the command names beside its own code may not leave. */
  | { readonly why: 'taken-along-stays'; readonly path: WholePath };
/**
 * What speaks against rented computers beside the card. `no`: the project says that this command cannot work there. `unknown`: nobody can tell which settings are its own.
 * `packages`: packages that stand in no commit go along, and nobody can say whose those are. `client-file`: a repository of a client has a file of it.
 * `not-compared`: nobody could look for one. Whether the code may go there says `may_go` alone.
 */
export type ToRented = 'no' | 'unknown' | 'packages' | 'client-file' | 'not-compared' | 'default' | 'large';
export type SecretKind = 'private-key' | 'token' | 'password' | 'file-of-passwords' | 'key-file' | 'value-of-this-computer';

/** What is wrong with one field, or with the whole file when it names none. `job` counts from 1. */
export type Wrong = {
  readonly why: 'not-json' | 'said-twice' | 'unknown-form' | 'missing' | 'no-such-field' | 'wrong-value' | 'acts-outside' | 'looks-like-password' | 'version-of-path' | 'without-docker'
    | 'only-with-any' | 'docker-on-a-mac' | 'needs-a-shell' | 'ends-with-star' | 'ends-without-star';
  readonly field: Name | null; readonly job?: number; /** In the way of this system. */ readonly on?: Kind; readonly command?: Name | null; readonly line?: number; readonly wants?: Wants;
};
/** What a field takes, for the sentence about it. */
export type Wants =
  | 'text' | 'short-text' | 'texts' | 'object' | 'system' | 'needs' | 'files-inside' | 'folders-inside' | 'files-that-come' | 'branches' | 'variables'
  | 'volumes' | 'minutes' | 'cores' | 'yes-or-no' | 'exit-code' | 'rent' | 'shares' | 'jobs' | 'comma' | 'names' | 'addresses' | 'folders' | 'kind' | 'seen-outside' | 'ways';

/** The words that a share has behind the command, with `{k}` and `{n}` for its number and how many there are. */
export type InShares = { readonly words: CommandWord; readonly most: number };
/** A program and the least version of it, `node>=24`. */
export type Program = { readonly name: Name; readonly least: Name | null };
/** A word that names a file which was taken along is `brought`, as in the passage. */
export type Word = CommandWord | { readonly before?: CommandWord; readonly brought: FileName };
export type Prepare = { readonly text: CommandWord; readonly again_for: readonly FileName[] };
export type MadeThere = { readonly prepare: Prepare; readonly keep: readonly FileName[] };
/** The part of a job of the passage that is the same on every computer. The whole path is for a job in the folder of the person. */
export type JobPart = {
  readonly prepare: Prepare | null; readonly keep: readonly FileName[]; readonly command: readonly Word[]; readonly folder: FolderName | WholePath;
  readonly variables: readonly Variable[]; readonly docker: boolean; readonly bring: readonly FileName[];
};
/** How the job is done on one system, where its project names a way for each. `programs` has neither Docker nor what stands for it. */
export type Way = { readonly programs: readonly Program[]; readonly docker: boolean; readonly copy: Mark | null; readonly job: JobPart };

export type Found = {
  /** `brook/tidebook`, or the name of the folder when it has no address. */
  readonly project: Name; readonly repository: Address | null;
  /** Whether the folder lies in a repository, also in one without an address. */
  readonly in_repository: boolean;
  /** The card whose work it is. Nothing when none or more than one claims it. */
  readonly area: Name | null;
  /** The areas of the repositories from which the command takes something along, when it is another one. */
  readonly also?: readonly Name[];
  /** Whether any of it is a client's, also of what the command takes along. Such code is deleted on every other computer right after the job. Code of which nobody says whose it is counts as one. */
  readonly of_client: boolean;
  /** Counts only until there is a picture. That one has a `may_go` of its own, which can be `home` because of a password. */
  readonly may_go: MayGo; readonly stays: Stays | null;
  readonly seen_outside: 'nothing' | 'counts' | 'all';
  /** `card`: the card says that such work always runs in the person's folder. `asked`: the person did. Both have no picture. */
  readonly runs: 'copy' | 'asked' | 'card';
  readonly system: System;
  /** Who names it. What the settings say holds whatever else is typed, but for their `any`. */
  readonly system_by: 'settings' | 'typed';
  readonly needs: { readonly programs: readonly Program[]; readonly arm: boolean; readonly memory: boolean; readonly docker: boolean };
  /** Nothing where the tuning decides. */
  readonly limits: { readonly minutes: number | null; readonly quiet_minutes: number | null; readonly cores?: number };
  /** The command as the settings of the project name it, and what they call it. */
  readonly kind: { readonly command: CommandWord | null; readonly name: Name | null };
  /** `repository`: `lease.json` in it. `computer`: the same file outside of it. */
  readonly settings: 'repository' | 'computer' | null;
  /** Only when `origin` is a folder: the address of the one other remote, under which the settings were looked for. `null`: no single one has an address, and settings stand there that can be meant. */
  readonly settings_at?: Address | null;
  /** Whether a green result of exactly this may be given again. */
  readonly remember: boolean;
  /** The exit code that counts as "found something" and not as red. */
  readonly gap: number | null;
  /** What a queue from before 0.9.5 goes by: `no` also for whatever it would send without knowing the rule that holds now. */
  readonly rent: 'no' | 'default' | 'large';
  readonly to_rented: ToRented;
  /** On a rented computer the packages are made by this, and those of the folder stay behind. Only there when the job takes these along. */
  readonly made_there?: MadeThere;
  /** It may be cut into shares. Not when the command as it was typed names one. */
  readonly shares?: InShares;
  /** The same command from the same folder has the same one, whatever the code is. */
  readonly same: Mark;
  /** The copy that such a job may use again. */
  readonly copy: Mark | null;
  /** What was typed, where the project names a way for each system: then only `on` says how it is done. */
  readonly job: JobPart;
  /** The ways on those systems that may run it. */
  readonly on?: On<Way>;
};

/** What the person has to know of a picture that is not all of their folder. */
export type Note =
  /** A repository inside this one: its files are in no picture, only the number of its commit. */
  | { readonly what: 'repository-inside' | 'stored-otherwise'; readonly names: readonly FileName[] }
  /** The clone holds only a part of the history, so the job gets none. */
  | { readonly what: 'no-history' }
  /** This file of the work, or of its history, is also in a repository of a client, so none of it goes to a rented computer. Without a name it is a commit. */
  | { readonly what: 'client-file'; readonly name: string | null }
  /** A folder of packages that stands in no commit goes along, and nobody can say whose those are. */
  | { readonly what: 'packages'; readonly folder: string }
  /** Nobody knows whether a client has it, because of what lies at this path: it cannot be read, there are too many folders or files below it, or its Git counts in another way. */
  | { readonly what: 'not-compared'; readonly why: 'cannot-read' | 'too-many' | 'too-many-files' | 'counts-otherwise'; readonly path: WholePath | null }
  /** Folders that Git ignores, as the command names them. Without a `/` nobody can tell them from a plain word, so they did not come along. */
  | { readonly what: 'ignored-folder'; readonly names: readonly FileName[] }
  /** Links that Git does not track and that lead out of the folder. A job could change through them what lies there. */
  | { readonly what: 'link-out'; readonly names: readonly FileName[] }
  | { readonly what: 'no-such-branch'; readonly names: readonly FolderName[] };

export type Picture = {
  readonly mark: Mark;
  readonly store: Mark; readonly work: CommitNumber; readonly head: CommitNumber; readonly brought: CommitNumber | null;
  readonly branches: readonly { readonly name: FolderName; readonly commit: CommitNumber }[];
  /** Git's own number for the files, as `git rev-parse <commit>^{tree}` gives it. What Git ignores and the command names is not in it. */
  readonly tree: CommitNumber;
  readonly packages: Sum | null;
  /** The last commit of the person and its branch, for the line that says which code it was. Nothing before the first commit. */
  readonly commit: CommitNumber | null; readonly branch: FolderName | null; readonly changed: number; readonly at: number;
  /** What the command took along beside the tree, each with its own number. */
  readonly along: readonly { readonly name: FileName; readonly number: CommitNumber }[];
  /** The one that counts. Whoever sends code to another computer asks this and nothing else. */
  readonly may_go: MayGo; readonly stays: Stays | null;
  /** Counts before that of `Found`. */
  readonly to_rented?: 'packages' | 'client-file' | 'not-compared';
  /** The same command on exactly the same code has the same one. */
  readonly exactly: Mark;
  readonly notes: readonly Note[];
};

/** Whose work it is that no job can do, when its card says so and nothing in the command speaks against it. */
export type KnownBy = Pick<Found, 'project' | 'seen_outside'> & { readonly area: Name };

/** Nothing ran. A path is one of this computer, so a refusal is said here and sent nowhere. */
export type Refused =
  | { readonly refused: 'settings-wrong'; readonly file: WholePath; readonly wrong: readonly Wrong[] }
  | { readonly refused: 'no-system' | 'command-in-a-container' | 'stays' | 'too-large' | 'no-room' | 'gone' | 'no-files' | 'no-command' | 'long-words' }
  /** It may not leave, and this computer cannot run it: it gives no cores to jobs, or has the wrong system. */
  | { readonly refused: 'runs-nowhere'; readonly project: Name; readonly stays: Stays; readonly here: 'runs-none' | 'another-system' }
  | { readonly refused: 'another-system'; readonly needs: System; readonly asked: System }
  | { readonly refused: 'acts-outside'; readonly words: Name }
  /** Neither in a temporary folder nor in a repository. */
  | { readonly refused: 'nobody-gets-it' | 'not-there' | 'large-file' | 'not-one-job' | 'cannot-read' | 'names-a-place' | /** Only for a typed word something goes along. */ 'way-takes-nothing'; readonly path: WholePath }
  /** What changed while the picture was taken, or stands in no commit of a repository inside this one. */
  | { readonly refused: 'still-changes' | 'changed-inside'; readonly names: readonly FileName[] }
  | { readonly refused: 'could-not-ask'; readonly what: 'git' | 'disk' };
