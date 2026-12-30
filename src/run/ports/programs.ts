import type { Mark } from '../../shared/domain/texts.ts';
import type { Ends, Program } from '../domain/group.ts';
import type { Variables } from '../domain/variables.ts';

/** The words of a command, or the one text of a preparation, which a shell reads. */
export type Command = { readonly words: readonly string[] } | { readonly text: string };
export type Started = {
  /** What a shell would say of its end. */
  readonly exit: Promise<number>;
  /** Nobody can print any more: also what it has left behind has let go of the output. */
  readonly silent: Promise<void>;
  /** Whether what it prints is read. When not, it waits. */
  reads(goes: boolean): void;
};
/** One program of a job, with its command as the system shows it. */
export type Running = Program & { readonly command: string };

export type Programs = {
  /** Looks whose group this is, before anything is started, and begins the file for what the job prints. */
  begin(run: Mark, folders: { /** The folder of the copy. */ readonly copy: string | null; readonly tmp: string }): Promise<Ends>;
  /**
   * Starts a program with these variables and no others, and with an empty input. It steps back behind the person's programs, with all that
   * it starts. With `measures` it does not where that would make it slower.
   */
  start(what: Command, folder: string, variables: Variables, prints: (from: 'out' | 'err', bytes: Uint8Array) => void, measures?: boolean): Promise<Started>;
  /** What still runs of this job. The worker and what stands in front of it are never among them. */
  running(): Promise<readonly Running[] | 'could not ask'>;
  /** Whether the system shows a program of any run, also of one that another worker had. Asked when that worker is gone. */
  shows(run: Mark, tmp: string): Promise<'yes' | 'no' | 'could not ask'>;
  /** Asks a program to end, or forces it, and only while it is still the same one. */
  end(one: Program, how: 'ask' | 'force'): Promise<void>;
  /**
   * Takes away what the system itself runs or holds for the job, which no end of its programs ends: on a Mac its services and the
   * disks it has mounted. `something` means that there was some, and that whoever asked has to ask once more.
   */
  release(): Promise<'nothing' | 'something' | 'could not ask'>;
  /** Puts bytes at the end of the file, all of them or none. */
  write(bytes: Uint8Array): Promise<'kept' | 'no-room'>;
  read(at: number, size: number): Promise<Uint8Array>;
};
