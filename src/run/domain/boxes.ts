// Which containers belong to a job, and what becomes of each when the job ends.
import type { Mark } from '../../shared/domain/texts.ts';

/** Every container, network and volume of a job carries the first three, and `copy` is empty when the job has none. A container carries the number of its image too. */
export const LABELS = { run: 'engine-room.run', runs: 'engine-room.runs', copy: 'engine-room.copy', image: 'engine-room.image' } as const;
/** Stands on a volume that jobs share and that one of them made, so that everybody can see whose it is. Whatever carries it stays. */
export const SHARED = 'engine-room.shared';
/** The tool for development containers writes the folder of the project there. */
export const DEVELOPS = 'devcontainer.local_folder';
/** Docker writes it on a volume that nobody has given a name. */
const ANONYMOUS = 'com.docker.volume.anonymous';
/** What compose writes on its containers. The last one says that it made this one for a single command. */
const [PROJECT, SERVICE, NUMBER, ONE_OFF] = ['project', 'service', 'container-number', 'oneoff'].map((name) => `com.docker.compose.${name}`) as [string, string, string, string];

export type Labels = Readonly<Record<string, string>>;
export type Box = {
  readonly number: string; readonly labels: Labels;
  readonly called?: readonly string[];
  /** The folders of the computer that it holds. */
  readonly folders: readonly string[];
  /** The volumes that it holds, and the networks in which it stands. */
  readonly volumes: readonly string[]; readonly networks: readonly string[];
  readonly made: number; readonly runs: boolean;
};
export type Folders = {
  /** The copy of the job, or nothing when it works in the folder of the person. */
  readonly copy: string | null;
  /** That folder, or nothing when the job has a copy. */
  readonly folder: string | null;
  readonly tmp: string;
};
/** Whose a thing can be: the run, where the runs of its account lie, and the copy. */
export type Owner = Pick<Folders, 'copy'> & { readonly run: Mark; readonly runs: string };
export type Mine = Owner & Folders & {
  /** When this job began. */
  readonly began: number;
  /** What Docker has made for it, by the number, and a volume without a name by the one that it got. */
  readonly made: ReadonlySet<string>;
  /** The runs of this account that are not over, or nothing when nobody could see them. */
  readonly there: ReadonlySet<string> | null;
  /** Its worker is gone, and another one has the copy by now. What only the copy tells is not of this run any more. */
  readonly isTaken?: boolean;
  /** Nothing but its name is known. */
  readonly isNameOnly?: boolean;
  /** Volumes that its project shares. An earlier version can have written the name of a job on one of them. */
  readonly shares?: readonly string[];
};
/** `began` is the moment before the door of a run was hung. */
export type Door = Omit<Folders, 'tmp'> & Pick<Mine, 'began'>;
/**
 * A run whose worker is gone. `noted` is what its folder tells of it, and there only when all of its notes were read whole. By a
 * folder or a time that nobody is sure of a container would go that belongs to somebody else, so without it only the name of the run counts.
 */
export type LeftRun = { readonly run: Mark; readonly noted: Folders & Door | null; readonly isTaken: boolean };
/** What is known of a run without its notes. */
export const nameOnly = ({ run, runs }: Omit<Owner, 'copy'>): Omit<Mine, 'made' | 'there'> => ({ run, runs, copy: null, folder: null, tmp: '', began: Infinity, isNameOnly: true });

/** Within a folder that nobody knows lies nothing. */
export const isWithin = (path: string, folder: string): boolean => folder !== '' && (path === folder || path.startsWith(folder === '/' ? '/' : `${folder}/`));
const developsIn = ({ labels }: Pick<Box, 'labels'>, folder: string | null) => folder !== null && labels[DEVELOPS] !== undefined && isWithin(labels[DEVELOPS], folder);

/** The development container that waits in a copy for the next job. */
export const isOfCopy = (box: Pick<Box, 'labels'>, copy: string | null): boolean => developsIn(box, copy);

const nameOf = (copy: string) => copy.slice(copy.lastIndexOf('/') + 1);
/** What a volume of only this job is called at Docker, when the job must not get the one that others share. */
export const ownPrefix = (run: Mark): string => `engine-room-${run}-`;
/** What everything carries that this job makes. Where nothing stood, an image could say something else. */
export const labelsOf = ({ run, runs, copy }: Owner): Labels => ({ [LABELS.run]: run, [LABELS.runs]: runs, [LABELS.copy]: copy === null ? '' : nameOf(copy) });
/** An image would hand them on to the containers of whoever starts it, so it gets them empty. */
export const NO_LABELS: Labels = Object.fromEntries([...Object.values(LABELS), DEVELOPS].map((name) => [name, '']));
/** The copies of an account lie beside its runs. */
const copiesOf = (runs: string) => runs.replace(/[^/]*$/, 'copies');
/**
 * What the labels of a container say of itself. The door writes down of which image it makes one. Somebody can save a container of
 * a job past the door and start that: then the labels came along, and tell of the first container and the copy of that one.
 */
export function saidOf(labels: Labels, image: string): Labels {
  if (!labels[LABELS.run] || labels[LABELS.image] === image) return labels;
  const { [LABELS.copy]: copy, [LABELS.runs]: runs = '', [LABELS.run]: run } = labels;
  const from = copy ? [copiesOf(runs), `${runs}/${run}/own/copies`].map((all) => `${all}/${copy}`) : [];
  return Object.fromEntries(Object.entries(labels).filter(([name]) => name === DEVELOPS ? !from.some((one) => developsIn({ labels }, one)) : !(name in NO_LABELS)));
}

/** Whether a job on this copy has made it. Only one at a time has a copy, so whatever an earlier one has left is this one's. */
const isLeftIn = (labels: Labels, { runs, copy }: Pick<Owner, 'runs' | 'copy'>) => copy !== null && labels[LABELS.runs] === runs && labels[LABELS.copy] === nameOf(copy);
const isOfRun = (labels: Labels, { runs, run }: Omit<Owner, 'copy'>) => labels[LABELS.runs] === runs && labels[LABELS.run] === run;
/** Whether this job has made it, or an earlier one on its copy. */
export const isMade = (labels: Labels, owner: Owner): boolean => isOfRun(labels, owner) || isLeftIn(labels, owner);

/** Past the door nothing is noted. Whoever has begun since the job did and holds a folder of it came from it. In the folder of the person others may begin one meanwhile. */
const isHidden = (box: Box, { began, tmp, copy }: Mine) => box.made >= began && box.folders.some((one) => isWithin(one, tmp) || (copy !== null && isWithin(one, copy)));
/** A worker that was killed has left it, and no copy waits for it. */
const isForgotten = (labels: Labels, { runs, there }: Mine) => labels[LABELS.runs] === runs && !labels[LABELS.copy] && there !== null && !there.has(labels[LABELS.run] ?? '');

const isService = (labels: Labels) => Boolean(labels[PROJECT]) && labels[ONE_OFF]?.toLowerCase() !== 'true';
/** Where a container stands for whoever uses it: its names, and for compose its project, service and number. Another one can take its place. */
export const placesOf = ({ called = [], labels }: Pick<Box, 'called' | 'labels'>): readonly string[] =>
  [...called.map((name) => name.replace(/^\//, '')), ...isService(labels) ? [JSON.stringify([PROJECT, SERVICE, NUMBER].map((name) => labels[name]))] : []];
/** Whether some job has made it, whichever. */
export const isOfJobs = ({ labels }: Pick<Box, 'labels'>): boolean => Boolean(labels[LABELS.run]);

const withoutTaken = (mine: Mine): Mine => mine.isTaken ? { ...mine, copy: null } : mine;

export type Fate = 'stays' | 'stops' | 'goes';
/** In doubt it stays: a container too many costs some memory, and one too few is somebody's work. */
export function fateOf(box: Box, whose: Mine): Fate {
  // A development container may be that of a person, and nobody knows their folder here.
  if (whose.isNameOnly) return isOfRun(box.labels, whose) && !box.labels[DEVELOPS] ? 'goes' : 'stays';
  if (isOfCopy(box, whose.copy)) return whose.isTaken ? 'stays' : 'stops';
  const mine = withoutTaken(whose);
  // In the folder of the person it is theirs, whichever project they develop in it.
  if (mine.folder !== null && box.labels[DEVELOPS]) return 'stays';
  return mine.made.has(box.number) || isMade(box.labels, mine) || isHidden(box, mine)
    // A development container there belongs to whoever works in its folder.
    || (!box.labels[DEVELOPS] && isForgotten(box.labels, mine)) ? 'goes' : 'stays';
}

/** A network by its number, or a volume by its name. */
export type Named = { readonly name: string; readonly labels: Labels };
type Beside = 'networks' | 'volumes';
/** A job can write any label on a volume without a name, and nobody finds that one again. */
const staysShared = ({ labels }: Named) => SHARED in labels && !(ANONYMOUS in labels);
/** A network or a volume with a name in the folder of a person is theirs, also when a command there has made it. An earlier version wrote the name of a run on it. */
const isPersons = ({ labels }: Named) => labels[LABELS.copy] === '' && !(ANONYMOUS in labels);
const heldBy = (kind: Beside, boxes: readonly Box[]): ReadonlySet<string> => new Set(boxes.flatMap((box) => box[kind]));
/**
 * The networks and volumes that go with a job. What a container that stays holds stays with it, and `gone` are those that went.
 * Somebody else can have the name of a volume by now, so a name proves nothing. A network that nobody uses holds no work of anybody,
 * and a Docker has room for few.
 */
export function goWith(kind: Beside, all: readonly Named[], stay: readonly Box[], gone: readonly Box[], whose: Mine): readonly string[] {
  const mine = withoutTaken(whose);
  const held = heldBy(kind, stay);
  const wasMade = ({ name, labels }: Named) => mine.made.has(name) && (kind === 'networks' || ANONYMOUS in labels);
  const wentWith = ({ name, labels }: Named) => labels[LABELS.runs] === mine.runs && gone.some((box) => box[kind].includes(name) && box.labels[LABELS.run] === labels[LABELS.run]);
  const goes = (one: Named) => mine.isNameOnly ? isOfRun(one.labels, mine) : isMade(one.labels, mine) || wasMade(one) || wentWith(one);
  const isShared = (one: Named) => isPersons(one) || (kind === 'volumes' && (mine.shares?.some((name) => name === one.name) === true || staysShared(one)));
  return all.filter((one) => !held.has(one.name) && !isShared(one) && goes(one)).map(({ name }) => name);
}

/** Whether a container goes with a copy that is deleted. */
export const goesWithCopy = (box: Box, from: Pick<Owner, 'runs' | 'copy'>): boolean => isOfCopy(box, from.copy) || isLeftIn(box.labels, from);
/** The networks and volumes that go with a copy, when nobody else holds them. */
export function besideCopy(kind: Beside, all: readonly Named[], stay: readonly Box[], from: Pick<Owner, 'runs' | 'copy'>): readonly string[] {
  const held = heldBy(kind, stay);
  return all.filter((one) => !held.has(one.name) && !(kind === 'volumes' && staysShared(one)) && isLeftIn(one.labels, from)).map(({ name }) => name);
}
