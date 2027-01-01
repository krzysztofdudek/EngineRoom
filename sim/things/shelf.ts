// What lies on an invented computer for its jobs. It outlives every worker.
import type { Bytes, CommitNumber, FileName, Mark, Sum } from '../../src/shared/domain/texts.ts';

/**
 * `packed` gives the bytes that go out for it. A `link` leads to somewhere else, files `of a container` can only be deleted by who
 * made them, and one that is `shut` lies there and cannot be read.
 */
export type Lying = { readonly text: string; readonly length: number; readonly runs: boolean; readonly kind?: 'link' | 'of a container' | 'shut'; packed(): Bytes };
export type Folder = Map<string, Lying>;
export type Commit = { readonly files: ReadonlyMap<string, Lying>; readonly needs: readonly CommitNumber[] };
/** What comes with `fetch`. */
export type Bundle = ReadonlyMap<CommitNumber, Commit>;
/** `names` are the places that an archive names outermost, when they are others than the folders of packages in it. */
export type Packages = { readonly files: Folder; readonly names?: readonly string[] };
export type LyingCopy = {
  files: Folder; note: string | null; used: number;
  /** The last job that had it. */
  by?: number | null;
  /** What a preparation has made directly in the folders that stay. */
  made?: ReadonlySet<string>;
  /** What it takes on the disk, when a test says another number than its files have. */
  weight?: number;
  /** What it took when somebody measured it, and after which use that was. */
  size?: { readonly bytes: number; readonly after: number }; head: CommitNumber | null; branches: ReadonlyMap<string, CommitNumber>;
  /** What jobs have left in its Git: names of their own, settings, a merge that was never finished. */
  git: Set<string>;
  /** A folder in it that a job has closed. Nobody deletes anything there before it is open again. */
  closed: boolean;
  /** What the last lay has noted when it was done. Nothing while one is on its way, and after one that broke off. */
  laid: { readonly packages: Sum | null; /** Where the packages lie, each place in one piece. */ readonly places: string; readonly keep: readonly string[] } | null;
  /** The same, while a command has the copy. It stays here when the command was cut. */
  open: LyingCopy['laid'];
  /** A job on it had Docker. */
  containers: boolean;
};
export const emptyCopy = (used: number): LyingCopy => ({ files: new Map(), note: null, used, head: null, branches: new Map(), git: new Set(), closed: false, laid: null, open: null, containers: false });

export type Shelf = {
  readonly stores: Map<Mark, { readonly commits: Map<CommitNumber, Commit>; used: number; /** Git cannot say what it holds. */ damaged: boolean }>;
  readonly copies: Map<Mark, LyingCopy>;
  readonly packages: Map<Sum, Packages & { used: number }>;
  /** The copies that a program holds. The kernel frees them when it is gone. */
  readonly held: Map<Mark, { readonly by: object; readonly free: PromiseWithResolvers<void> }>;
  /** Held while one tidying takes copies for room. */
  fits?: boolean;
  /** The copies whose lock was made already. A new one needs room on the disk, and none goes. */
  readonly locks: Set<Mark>;
  /** Who holds each run. The kernel says so, and frees it when that program is gone. */
  readonly runs: Map<Mark, { readonly tmp: string; by: object | null; /** What lies in its own folder and goes with it. */ readonly own?: Pick<Shelf, 'stores' | 'copies' | 'packages'>; /** It had a door to Docker, since then and there. */ door?: { readonly began: number; readonly copy: Mark | null; readonly at: string | null; readonly folder: string | null } }>;
  /** The temporary folders by their paths, each with what lies in it. */
  readonly tmps: Map<string, Folder>;
};
/** A copy wherever it lies. */
export const copyAt = ({ copies, runs }: Shelf, copy: Mark): LyingCopy | undefined => copies.get(copy) ?? [...runs.values()].map(({ own }) => own?.copies.get(copy)).find((one) => one);
export const emptyShelf = (): Shelf => ({ stores: new Map(), copies: new Map(), packages: new Map(), held: new Map(), locks: new Set(), runs: new Map(), tmps: new Map() });

/** What the kernel does when this program is gone, or lets go of all that it holds, or of this one copy. */
export function frees({ held, runs }: Shelf, program: object, only?: Mark): void {
  for (const [copy, { by, free }] of held) if (by === program && (only ?? copy) === copy) { held.delete(copy); free.resolve(); }
  if (!only) for (const one of runs.values()) if (one.by === program) one.by = null;
}

const encoder = new TextEncoder();
export function lying(text: string, more: Partial<Omit<Lying, 'text'>> = {}): Lying {
  const bytes = encoder.encode(text);
  return { text, length: bytes.length, runs: false, packed: () => ({ size: bytes.length, async *pieces() { yield bytes; } }), ...more };
}
/** Whether a file is one of these or lies in a folder that is. */
export const isIn = (names: readonly (string | FileName)[], file: string): boolean => names.some((name) => file === name || file.startsWith(`${name}/`));
