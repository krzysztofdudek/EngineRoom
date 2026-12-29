// The invented Docker of a computer. It remembers who has typed what, and never reads a label: so it can be wrong about something
// only in another way than the code that it judges. test/whole/run/two-dockers.test.ts compares it with a real one.
import { isContainerNumber, type ContainerNumber } from '../../src/shared/domain/texts.ts';

export type Box = {
  /** The run that has typed it, through its door. A stranger has none. */
  readonly job: string; readonly develops: boolean; runs: boolean;
  readonly called?: string;
  /** The project that is developed in it. Where nothing is said, it is the copy of its job. */
  readonly project?: string;
  /** Its image was made past every door of a container of this copy. Then nobody can tell who has said that it develops this one. */
  readonly from?: string;
  /** Of which image it is, when that has a name. */
  readonly image?: Image;
  readonly folders?: readonly string[]; readonly volumes?: readonly string[]; readonly networks?: readonly string[];
  readonly made?: number;
  /** Somebody holds it still. */
  still?: boolean;
};
type Kind = 'networks' | 'volumes';
type Image = Pick<Box, 'project' | 'from'> & { /** One was built under its name since. */ gone?: true };
/** Something that a job, or somebody else, has Docker make. */
export type Wants = {
  readonly called: string; readonly develops?: string; readonly folder?: string; readonly volume?: string; readonly network?: string;
  /** The container whose volumes and folders it takes over. */
  readonly joins?: string;
  /** An image that somebody has made of a container. */
  readonly image?: string;
  /** It starts one more container by itself, through the Docker that it holds. */
  readonly starts?: string;
};
/** Docker throws an image that has lost its name away a moment later. Until then it can still make another one of its containers, and nobody can say for how long: `unsure`. */
export type How = 'done' | 'refused' | 'unsure';
/** What somebody can do with Docker, through a door or past every door. All goes by names, as people type them. */
export type Hands = {
  makes(what: Wants): Promise<How>;
  /** `container web`, `container db, stopped`, `network inner`, `volume data`, in the order of the alphabet. */
  sees(): Promise<readonly string[]>;
  removes(called: string): Promise<How>;
  begins(called: string): Promise<How>; stops(called: string): Promise<How>;
  /** Holds it still. */
  pauses(called: string): Promise<How>;
  /** Makes a network or a volume that no container holds yet, and takes one away. */
  adds(kind: Kind, name: string): Promise<How>; drops(kind: Kind, name: string): Promise<How>;
  /** Makes an image of a container. */
  saves(called: string, image: string): Promise<How>;
  /** Builds an image anew. The one that had the name before is gone then, and its containers stay. */
  builds(image: string): Promise<How>;
};
export type Folders = { readonly copy: string | null; readonly folder: string | null; readonly tmp: string };
/** The volumes that the project of a job names, and whether they are those of everybody or some of its own. */
export type Shares = { readonly volumes: readonly string[]; readonly stay: boolean };
export type Dock = {
  readonly containers: Map<ContainerNumber, Box>;
  /** From now on it answers nobody. */
  silent: boolean;
  /** Hangs the door of a run, says whom to tell of each container that it makes, and takes away what a killed one has left there. `onlyNotes`: it refuses and hides nothing. */
  opens(job: string, folders: Folders, shares: Shares, made: (number: ContainerNumber) => void, isOver: (job: string) => boolean, onlyNotes: boolean): void;
  adds(number: ContainerNumber, box: Omit<Box, 'made'>): void;
  hands(job: string | null): Hands;
  /** Ends a run in it. `isOver` says of another run that nobody looks after it any more. */
  clears(job: string, isOver: (job: string) => boolean): void;
  /** The same for a run whose worker is gone. `isTaken`: another one has its copy by now. */
  ends(job: string, left: { readonly folders: Folders; readonly began: number; readonly isTaken: boolean } | 'name only', isOver: (job: string) => boolean): void;
  /** A copy is deleted. */
  forgets(copy: string): void;
};

const within = (path: string | null, folder: string | null) => path !== null && folder !== null && (path === folder || path.startsWith(`${folder}/`));

/** Stands in a container that has stopped for a network that is no more, also when there is another one with that name by now. */
const GONE = 'a network that is no more';

export function inventedDock(now: () => number): Dock {
  const containers: Dock['containers'] = new Map();
  /** Each with whoever has typed it. */
  const things: Readonly<Record<Kind, Map<string, string>>> = { networks: new Map(), volumes: new Map() };
  const images = new Map<string, Image>();
  const doors = new Map<string, {
    readonly folders: Folders; readonly shares: Shares; readonly made: (number: ContainerNumber) => void; readonly told: Set<string>; readonly began: number; readonly onlyNotes: boolean;
    /** The development containers that stood there when it opened, and what they held. What comes later without it is none of its business. */
    readonly met: { readonly containers: ReadonlySet<string> } & Readonly<Record<Kind, Set<string>>>;
    /** The names of the containers that were there before it, and that no job had made. */
    readonly before: ReadonlySet<string>;
  }>();
  let numbers = 0;
  const isPersons = (job: string | null) => job === null || doors.get(job)?.folders.copy === null;
  /** Nothing is kept from whoever types it. */
  const isOpen = (job: string | null) => job === null || doors.get(job)?.onlyNotes === true;
  /** Who counts as the one that made it. In the folder of a person it is that of nobody but them, and so is a volume behind a door that only notes. */
  const ownerOf = (kind: Kind, name: string, job: string | null) => job === null || isShared(kind, name, job) || isPersons(job) || (kind === 'volumes' && isOpen(job)) ? '' : job;
  /** Whatever takes the place of something of the person's is theirs too. */
  const takesPlace = (name: string, job: string) => isOpen(job) && doors.get(job)?.before.has(name) === true;
  const isShared = (kind: Kind, name: string, job: string | null) => { const { volumes = [], stay = false } = doors.get(job ?? '')?.shares ?? {}; return !isOpen(job) && kind === 'volumes' && stay && volumes.includes(name); };
  /** What a job calls one of its own is another one than what everybody else calls so. */
  const really = (kind: Kind, name: string, job: string | null) => { const { volumes = [], stay = true } = doors.get(job ?? '')?.shares ?? {}; return !isOpen(job) && kind === 'volumes' && !stay && volumes.includes(name) ? `${name} of ${job}` : name; };
  const number = (): ContainerNumber => { const text = (numbers += 1).toString(16).padStart(64, 'a'); if (!isContainerNumber(text)) throw new Error('no number of a container'); return text; };
  const copyOf = (job: string) => doors.get(job)?.folders.copy ?? null;
  const saidOf = ({ develops, project, job }: Box) => develops ? project ?? copyOf(job) : null;
  const projectOf = (box: Box) => { const said = saidOf(box); return within(said, box.from ?? null) ? null : said; };

  function tells(job: string, number: ContainerNumber) {
    const door = doors.get(job);
    if (door && !door.told.has(number)) { door.told.add(number); door.made(number); }
  }
  function adds(number: ContainerNumber, box: Omit<Box, 'made'>) {
    containers.set(number, { ...box, ...box.called !== undefined && { made: now() } });
    tells(box.job, number);
  }
  /** Typed by this job, or by an earlier one that had its copy. */
  const isTypedBy = (by: string, job: string) => by !== '' && (by === job || (copyOf(job) !== null && copyOf(by) === copyOf(job)));
  /** The containers that a run may see. */
  function shown(job: string | null): readonly (readonly [ContainerNumber, Box])[] {
    if (job === null || isOpen(job)) return [...containers];
    const { folders: { copy = null } = {}, met } = doors.get(job) ?? {};
    const isMet = (number: string) => met?.containers.has(number) === true;
    return [...containers].filter(([number, box]) => isTypedBy(box.job, job) || (within(projectOf(box), copy) && isMet(number)));
  }
  const names = (kind: Kind, job: string | null) => [...things[kind]].filter(([name, by]) => isOpen(job) || isShared(kind, name, job) || isTypedBy(by, job ?? '') || doors.get(job ?? '')?.met[kind].has(name)).map(([name]) => name);
  const isHeld = (kind: Kind, name: string) => [...containers.values()].some((box) => box[kind]?.includes(name));
  /** Docker keeps a volume for a container that has stopped, and gives its network away. */
  const isInUse = (kind: Kind, name: string) => [...containers.values()].some((box) => (box.runs || kind === 'volumes') && box[kind]?.includes(name));
  function tidies(goes: (kind: Kind, name: string, by: string) => boolean, job?: string) {
    for (const kind of ['networks', 'volumes'] as const) for (const [name, by] of things[kind]) if (!isHeld(kind, name) && !(job !== undefined && isShared(kind, name, job)) && goes(kind, name, by)) things[kind].delete(name);
  }
  const named = (job: string | null, called: string) => shown(job).find(([, box]) => box.called === called);
  const allNames = () => new Set([...containers.values()].map(({ called }) => called));
  function clears(job: string, isOver: (job: string) => boolean, { folders: { copy, folder, tmp }, began, isTaken = false }: { readonly folders: Folders; readonly began: number; readonly isTaken?: boolean } = doors.get(job) ?? { folders: { copy: null, folder: null, tmp: '' }, began: Infinity }) {
    const isIts = (by: string) => isTaken ? by === job : isTypedBy(by, job);
    const gone: Box[] = [];
    /** Of a run that is over and had no copy. */
    const isLeft = (by: string) => by !== '' && copyOf(by) === null && isOver(by);
    for (const [number, box] of containers) {
      if (within(projectOf(box), copy)) { if (!isTaken) { box.runs = false; delete box.still; } continue; }
      if (folder !== null && projectOf(box) !== null) continue;
      const isHidden = (box.made ?? 0) >= began && box.folders?.some((one) => within(one, tmp) || (!isTaken && within(one, copy)));
      const isForgotten = !box.develops && isLeft(box.job);
      if (isIts(box.job) || isHidden || isForgotten) { gone.push(box); containers.delete(number); }
    }
    tidies((kind, name, by) => isIts(by) || (by !== '' && gone.some((box) => box.job === by && box[kind]?.includes(name))), job);
  }

  return {
    containers, silent: false, adds,
    opens(job, folders, shares, made, isOver, onlyNotes) {
      const nothing = { containers: new Set<string>(), networks: new Set<string>(), volumes: new Set<string>() };
      doors.set(job, { folders, shares, made, onlyNotes, told: new Set(), began: Infinity, met: nothing, before: new Set() });
      clears(job, isOver);
      const waits = [...containers].filter(([, box]) => within(projectOf(box), folders.copy));
      const held = (kind: Kind) => new Set(waits.flatMap(([, box]) => folders.copy === null ? [] : box[kind] ?? []));
      doors.set(job, { folders, shares, made, onlyNotes, told: new Set(), began: now(), met: { containers: new Set(waits.map(([number]) => number)), networks: held('networks'), volumes: held('volumes') }, before: new Set([...containers.values()].flatMap((box) => box.job === '' && box.called !== undefined ? [box.called] : [])) });
    },
    ends(job, left, isOver) {
      if (left !== 'name only') return clears(job, isOver, left);
      for (const [number, box] of containers) if (box.job === job && !box.develops) containers.delete(number);
      tidies((_, __, by) => by === job);
    },
    hands: (job) => ({
      async makes({ called, develops, folder, volume, network, joins, image, starts }) {
        const wanted = { networks: network === undefined ? [] : [network], volumes: volume === undefined ? [] : [really('volumes', volume, job)] };
        const has = (kind: Kind) => wanted[kind].every((name) => {
          if (!things[kind].has(name)) things[kind].set(name, ownerOf(kind, name, job));
          return names(kind, job).includes(name);
        });
        const joined = joins === undefined ? undefined : named(job, joins)?.[1];
        const isWrong = allNames().has(called) || (image !== undefined && !images.has(image));
        // Whoever types it makes the network before. A door makes the volume before it asks Docker for the container, and Docker itself does after.
        if (!has('networks') || (joins !== undefined && !joined) || (isOpen(job) && isWrong) || !has('volumes') || isWrong) return 'refused';
        // A door writes down itself what a container is, whatever its image says.
        const its = image === undefined ? undefined : images.get(image);
        const said = job === null ? its : undefined;
        const project = develops ?? said?.project;
        const one = { develops: project !== undefined, runs: true, ...project !== undefined && { project }, ...said?.from !== undefined && { from: said.from }, ...its && { image: its }, folders: [...folder === undefined ? [] : [folder], ...joined?.folders ?? []], networks: wanted.networks, volumes: [...wanted.volumes, ...joined?.volumes ?? []] };
        for (const name of [called, ...starts === undefined ? [] : [starts]]) {
          const [its, by] = [number(), job === null || takesPlace(name, job) ? '' : job];
          adds(its, { ...one, job: by, called: name });
          if (job !== null) tells(job, its);
        }
        return 'done';
      },
      sees: async () => [...shown(job).map(([, { called, runs, still }]) => `container ${called}${still ? ', paused' : runs ? '' : ', stopped'}`), ...names('networks', job).map((name) => `network ${name}`), ...names('volumes', job).map((name) => `volume ${isOpen(job) ? name : name.replace(` of ${job}`, '')}`)].sort(),
      async removes(called) {
        const [number] = named(job, called) ?? [];
        if (!number) return 'refused';
        containers.delete(number);
        return 'done';
      },
      async begins(called) {
        const [number, box] = named(job, called) ?? [];
        if (!number || !box || box.networks?.some((name) => !things.networks.has(name))) return 'refused';
        box.runs = true;
        if (job !== null && (isTypedBy(box.job, job) || within(projectOf(box), copyOf(job)))) tells(job, number);
        return 'done';
      },
      async stops(called) {
        const [, box] = named(job, called) ?? [];
        if (!box) return 'refused';
        box.runs = false;
        return 'done';
      },
      async pauses(called) {
        const [, box] = named(job, called) ?? [];
        if (!box?.runs) return 'refused';
        box.still = true;
        return 'done';
      },
      async adds(kind, called) {
        const name = really(kind, called, job);
        // Docker gives a volume that is there to whoever asks for it, and never a second network of one name.
        if (things[kind].has(name)) return kind === 'volumes' && names(kind, job).includes(name) ? 'done' : 'refused';
        things[kind].set(name, ownerOf(kind, name, job));
        return 'done';
      },
      async drops(kind, called) {
        const name = really(kind, called, job);
        if (isShared(kind, name, job) || (kind === 'volumes' && !isOpen(job) && things.volumes.get(name) === '') || !names(kind, job).includes(name) || isInUse(kind, name) || !things[kind].delete(name)) return 'refused';
        // A network never gets its number again. A volume has only its name, and a door hears of what goes through it.
        for (const [run, { met }] of doors) if (kind === 'networks' || run === job) met[kind].delete(name);
        for (const [number, box] of containers) if (kind === 'networks' && box.networks?.includes(name)) containers.set(number, { ...box, networks: box.networks.map((one) => one === name ? GONE : one) });
        return 'done';
      },
      async saves(called, image) {
        const box = named(job, called)?.[1];
        if (!box) return 'refused';
        if (box.image?.gone) return 'unsure';
        const [project, from] = [saidOf(box), copyOf(box.job) ?? box.from];
        images.set(image, isOpen(job) ? { ...project !== null && { project }, ...from !== undefined && { from } } : {});
        return 'done';
      },
      async builds(image) {
        const last = images.get(image);
        if (last) last.gone = true;
        images.set(image, {});
        return 'done';
      },
    }),
    clears,
    forgets(copy) {
      for (const [number, box] of containers) if (within(projectOf(box), copy) || copyOf(box.job) === copy) containers.delete(number);
      tidies((_kind, _name, by) => copyOf(by) === copy);
    },
  };
}
