import type { ContainerNumber, Mark, VolumeName } from '../../shared/domain/texts.ts';
import type { Folders, LeftRun } from '../domain/boxes.ts';
import type { Variables } from '../domain/variables.ts';

/** The volumes that the project of a job names. */
export type Shares = {
  readonly volumes: readonly VolumeName[];
  /** They are those that every job here gets, and they stay. Else the job gets some of its own under these names, which go with it. */
  readonly stay: boolean;
};
export type Docker = {
  /** Whether there is one that this account may use. It says nothing of whether a container starts. */
  answers(): Promise<boolean>;
  /** Whether a small container starts here. It carries the name of the run, so that none stays when the worker is killed. */
  starts(run: Mark): Promise<'yes' | 'no' | 'could not ask'>;
  /**
   * Hangs a door between a job and its Docker, and names the file that it is. Through it the job sees and touches only what it has
   * made, what earlier jobs have left in its copy, the volumes that it shares, and the development container of the folder in which it works. What it makes is
   * noted, and each container is told once. The job has its copy by then. The door of a copy hangs at the same place each time,
   * because a development container that holds it is started again by the next job.
   *
   * `said` are the variables of a command in the folder of the person, or of a job on a copy that has not named Docker. With them
   * whoever types it chooses the Docker, and it waits only a moment for one. `no door`: it does not answer in time, no door can hang
   * there, or they have chosen one that is not there. The command runs all the same, and nobody clears up.
   *
   * In the folder of the person, and with `said`, it refuses and hides nothing, and only notes what the job makes. Every volume with a
   * name stays then, and what takes the place of a container that was there before. In the folder of the person every network stays too.
   */
  door(run: Mark, folders: Folders, shares: Shares, made: (number: ContainerNumber) => void, said?: Variables): Promise<{ readonly path: string } | 'could not ask' | 'no door'>;
  /** Whether a word goes through the door of this job to Docker and back at this moment. Without a door it does not. */
  carries(): Promise<boolean>;
  /**
   * Closes the door, and removes the containers, networks and volumes that the job has made, also past the door when they hold a
   * folder of the job, but for the volumes that stay. What earlier jobs on this copy have left goes too. In doubt a thing stays. A development container of a copy
   * is only stopped, so that the next run starts fast, and keeps what it holds. What a command in the folder of a person has made for a
   * whole project goes when no other command works there any more.
   */
  clear(): Promise<'cleared' | 'could not ask'>;
  /**
   * Does the same for a run whose worker is gone, whatever its containers do: one that somebody holds still goes as well. Of a copy
   * that another worker has by now the development container is left to that one.
   */
  ends(left: LeftRun): Promise<'done' | 'could not ask'>;
  /** Gives the files that a container has left in a folder back to this account. */
  takeBack(folder: string): Promise<'done' | 'could not ask'>;
  /** Removes everything that the jobs of a copy have left, when that copy goes. */
  forget(folder: string): Promise<'done' | 'could not ask'>;
};
