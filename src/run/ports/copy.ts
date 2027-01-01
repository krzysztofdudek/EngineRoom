import type { Code, Files } from '../../passage/offers.ts';
import type { LeftRun } from '../domain/boxes.ts';
import type { KeptFrom } from '../../shared/domain/noted.ts';
import type { Bytes, CommitNumber, FileName, Mark, Sum } from '../../shared/domain/texts.ts';

/** Why something could not be laid here. */
export type NotLaid = 'no-code' | 'no-room';
export type Taken = 'taken' | NotLaid;
export type ToLay = { readonly code: Code; readonly packages: Sum | null; readonly keep: readonly FileName[]; readonly tmp: string;
  /** A preparation follows, and makes the folders that stay right again. */
  readonly prepares?: boolean;
  /** The folders that stay go too. */
  readonly clean?: boolean;
};

/** `kept`: folders of `keep` in which something lies that the command of an earlier job has left. What a preparation made there does not count. */
export type Laid = { readonly folder: string; readonly kept?: KeptFrom };

export type Packed = { readonly files: readonly Files[]; readonly behind: readonly string[] };

/** Whether the system shows a program of a run, by its name and its temporary folder. In doubt it does. */
export type Shows = (run: Mark, tmp: string) => Promise<'yes' | 'no' | 'could not ask'>;

/** Hears of a copy that is to go. `isShut`: this account cannot delete what a container has left in it. A temporary folder is named only so. */
export type Goes = (folder: string, mayHaveContainers: boolean, isShut?: boolean) => Promise<unknown>;

/** Hears of a run whose worker is gone and which had a door to Docker, before anything of it goes. */
export type Ends = (left: LeftRun) => Promise<'done' | 'could not ask'>;

export type Copy = {
  /**
   * Makes the folder of a run and its temporary one, both closed to others, and names the second. `taken`: a run of this name was
   * here already, and nothing of it is touched. From here until the run is dropped, or its program is gone, the run belongs to this
   * worker, however long the computer sleeps and whatever it says or does not say. With `alone` the stores, the packages and the
   * copies of this worker lie in the folder of the run. Nobody else uses them, and they go with it.
   */
  begin(run: Mark, alone?: boolean): Promise<{ readonly tmp: string } | 'no-room' | 'taken'>;
  /** The newest commits of a repository that lie here, `most` of them. None when nothing does. */
  has(store: Mark, most: number): Promise<readonly CommitNumber[]>;
  /**
   * Keeps what the receiver sends for a run until it is taken, and does nothing else, because the line stands still meanwhile.
   * `gone`: it broke off, and nothing of it is here.
   */
  gather(run: Mark, bytes: Bytes): Promise<'whole' | 'gone' | 'no-room'>;
  /** Takes the commits of a job into the store of its repository. Nothing was sent when all of them lie there. */
  take(run: Mark, code: Code): Promise<Taken>;
  hasPackages(sum: Sum): Promise<boolean>;
  takePackages(run: Mark, sum: Sum): Promise<Taken>;
  /**
   * Names a copy that is this worker's from now on: this one, or one beside it when another worker has it. Two jobs of one folder that
   * run at once would else wait for each other with their cores in hand. The first that is free is taken, so the ones that are prepared
   * already are used again. On a disk that is short of room there is none beside this one. `none`: others have all that there may be.
   */
  picks(copy: Mark): Promise<Mark | 'none' | 'no-room'>;
  /**
   * Brings a copy to exactly one commit, and gives its folder. Only files that differ are written, so a build sees what has
   * really changed. What is neither in the commit nor in `keep` goes. Packages lie beside the files of the commit, and never in their place. What was brought along lies in the temporary folder.
   * A lay that breaks off leaves a copy that the next one does not trust. A copy that kept other folders is not prepared.
   * In a copy that nobody gave back, the folders that stay may be half changed. They go too, or the copy stays untrusted until the
   * preparation of this job has given it back.
   * From here until the run is dropped, or its program is gone, the copy belongs to this worker. Another one lays nothing
   * there, and nobody deletes the copy meanwhile.
   */
  lay(copy: Mark, what: ToLay): Promise<Laid | NotLaid>;
  /** A preparation or a command has the copy now. As long as it is not given back, no later job trusts the folders that stay, nor its packages. `job` is what the next lay names when it finds something of it. */
  hands(copy: Mark, job?: number | null): Promise<void>;
  /** It has ended by itself, a preparation without a fault, and nothing of it runs any more. */
  back(copy: Mark): Promise<void>;
  /** From now on containers can wait in this copy. Whoever deletes it is told so, also when that is a job that needs none. */
  mayHaveContainers(copy: Mark): Promise<'kept' | 'no-room'>;
  /** From now on this run can have containers, on a copy or in this folder of the person. Whoever clears after its worker hears so. */
  notesDoor(run: Mark, at: { readonly copy: Mark | null; readonly folder: string | null }): Promise<'kept' | 'no-room'>;
  /** The folder of a copy, whether it is there or not. */
  where(copy: Mark): string;
  /** The sum of each of these files of a copy, and nothing for one that is not there. */
  sums(copy: Mark, names: readonly FileName[]): Promise<readonly (string | null)[]>;
  /** What the copy was prepared with, as it was noted. */
  noted(copy: Mark): Promise<string | null>;
  /** Without a text the copy counts as not prepared. */
  note(copy: Mark, text: string | null): Promise<'kept' | 'no-room'>;
  /**
   * A preparation has ended without a fault, and the copy is not given back yet. What is new or another one directly in the folders
   * that stay, since this worker laid the copy, is from now on of a preparation. Gives what is still there of earlier commands.
   */
  made(copy: Mark, keep: readonly FileName[]): Promise<KeptFrom | null>;
  /**
   * Packs the files that `bring` means, each by itself. Ordinary files only: a link leads elsewhere on another computer. A copy
   * is missing for a job in the person's own folder. `behind` names what `bring` means and what cannot go out.
   */
  pack(run: Mark, from: { readonly copy: Mark | null; readonly tmp: string }, bring: readonly FileName[]): Promise<Packed | 'too-large' | 'no-room'>;
  /** Lays nothing any more, and ends what it has started for that. */
  stop(): void;
  /**
   * Deletes the folders of a run, also what a job has locked, and lets go of its copy. `goes` hears of a copy of its own as in
   * `tidy`, and `ends` whether its containers are gone. When one could not ask, only the names stay, for whoever clears next.
   */
  drop(run: Mark, goes?: Goes, ends?: Ends): Promise<void>;
  /** Deletes every run whose worker is gone and of which `shows` finds no program. `left`: something of one is still there. */
  clear(now: number, goes: Goes, shows: Shows, ends?: Ends): Promise<'cleared' | 'left' | 'could not ask'>;
  /**
   * Deletes every copy that nobody has worked on for a day, or for six hours when the disk is getting short, or that stands beside another when it is shorter still. Then, while all copies take more room than they may, those that were used longest ago, but neither the one that was used last nor `ended`, on which a job has just ended. What a copy takes is noted beside it, and some that have no note are measured each time. Only one tidying at a time does that and takes for room. Also one archive of packages, one store and one folder of a run that nobody needs any more. Before a copy goes, `goes` hears its folder and whether containers can wait in it. When it could not ask about them, the copy stays, but for no longer than a week. What fails at one of them ends the tidying of no other, and is thrown after the last.
   * A run goes only when its worker is gone, which the kernel says, and when `shows` finds no program of it. Neither silence nor age says so.
   */
  tidy(now: number, goes: Goes, shows: Shows, ends?: Ends, ended?: Mark | null): Promise<void>;
};
