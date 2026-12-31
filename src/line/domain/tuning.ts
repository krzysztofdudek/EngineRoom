// Every field that whoever tunes the queue may change, with its default. The file holds only what differs from these.
import type { CommandWord, Name } from '../../shared/domain/texts.ts';
import { one, type Read } from './read.ts';
import type { Rents } from './rents.ts';

/** What holds on one computer. */
export type OnComputer = {
  /** So long a job may run, and may do nothing, when its project does not say. */
  readonly minutes: number; readonly quietMinutes: number;
  /** After so long without a word a computer counts as silent. */
  readonly silentSeconds: number;
  /** With less room on the disk a computer takes no job from others. Under `fullDiskGb` nothing starts there at all. */
  readonly guestDiskGb: number; readonly fullDiskGb: number;
  /**
   * Jobs get what everything else on the computer leaves: what that uses is an average over so many minutes, and so much more stays
   * free where it uses anything.
   */
  readonly outsideMinutes: number; readonly leaveCores: number; readonly leaveMemoryGb: number;
  /** Cores for a command that never ran. */
  readonly guessCores: number;
  /** Memory for a command of which nobody knows it, until its run was measured for a minute. 0: it counts with none. */
  readonly guessMemoryGb: number;
  /**
   * The same for a job on the graphics card, but never more than a quarter of the memory there. It holds until the run was measured for ten
   * minutes, and it does not end because the job has waited for long. Beside what such a job takes `cardSpareGb` stay free, but never
   * more than a sixth of the memory.
   */
  readonly guessCardMemoryGb: number; readonly cardSpareGb: number;
  /**
   * So many jobs of one project at once, because each copy holds its own packages. More of them only while the disk has room for jobs
   * from elsewhere (`guestDiskGb`), nobody else waits who could run there, and they are known to be over soon.
   */
  readonly copies: number;
  /** A command that is always over within so many seconds waits for no more cores than these. */
  readonly briefSeconds: number; readonly briefCores: number;
  /** While its memory is short, and so long after that, a computer takes one job at a time. */
  readonly calmMinutes: number;
  /**
   * The brake, which is on trial. It holds after so many seconds with at least `brakeLoad` programs for each processor, and lets go after
   * so many minutes with fewer than `easeLoad`: then one core more comes back each `easeCoreSeconds`. A computer that jobs fill well has
   * about 1, so the lower line lies above that.
   */
  readonly brakeLoad: number; readonly brakeSeconds: number; readonly easeLoad: number; readonly easeMinutes: number; readonly easeCoreSeconds: number;
  /**
   * The brake for memory. It holds when less than `brakeMemoryOnceGb` is free once, or less than `brakeMemoryGb` for so many minutes, and
   * lets go when at least `easeMemoryGb` was free for so many seconds, or when it has held for `brakeMemoryMostMinutes`. `null`: a share
   * of the memory of that computer. `memoryBrake`: whether no new job starts while it holds, or it only says that it would hold.
   */
  readonly memoryBrake: 'notes' | 'acts';
  readonly brakeMemoryOnceGb: number | null; readonly brakeMemoryGb: number | null; readonly brakeMemoryMinutes: number; readonly brakeMemoryMostMinutes: number;
  readonly easeMemoryGb: number | null; readonly easeMemorySeconds: number;
  /**
   * With less than both free the computer ends its largest job, as a last resort. For the memory never more than a tenth of what the
   * computer has. 0 in either: it never does.
   */
  readonly lastMemoryGb: number; readonly lastDiskGb: number;
};
/** What holds for one computer alone. Each of them only narrows what it says of itself. */
export type OfComputer = {
  readonly cores?: number;
  /** When the tuning itself ends its 0 there. It is no field of the file. */
  readonly noCoresUntil?: number;
  /** How many processes a job is told to start there. Its cores, when nothing is said. */
  readonly told?: number;
  /** So many jobs at once, whatever their cores. */
  readonly jobs?: number;
  /** `own`: only what was typed there. `bound`: only landings and what can run nowhere else. */
  readonly takes?: 'all' | 'own' | 'bound';
};
/** What holds now. */
export type Settings = {
  /** Whatever has waited for so long goes before all but the landings. */
  readonly agedMinutes: number;
  /** A job whose end nobody knows counts as this long when the shorter one goes first. */
  readonly unknownSeconds: number;
  /** A job that is over within so many seconds may use the cores that a wider one waits for, when nobody knows how long that one waits. */
  readonly fillSeconds: number;
  /** A project whose use of the last hour counts for less, or for more. 1 is as it is. */
  readonly ahead: ReadonlyMap<Name, number>;
  /** So many cores for a command, whatever was measured, both set aside and told. A star at its end means whatever follows, and the first that fits counts. */
  readonly setAside: readonly { readonly project: Name; readonly command: CommandWord; readonly cores: number; readonly on: readonly Name[] | null }[];
  readonly everywhere: OnComputer;
  /** Values that hold on some computers only, so that they can be tried there. */
  readonly some: ReadonlyMap<Name, Partial<OnComputer>>;
  readonly computers: ReadonlyMap<Name, OfComputer>;
  /** What whoever rents computers says now. It stands in no file. `null`: nobody rents any. */
  readonly rents: Rents | null;
  /** Cores that jobs may have on a processor that a person has said to use in full. It stands in no file either. */
  readonly raised?: ReadonlyMap<Name, { readonly own: number; readonly group: number }>;
};
export const DEFAULTS: Settings = {
  agedMinutes: 30, unknownSeconds: 120, fillSeconds: 120, ahead: new Map(), setAside: [], some: new Map(), computers: new Map(), rents: null,
  everywhere: {
    minutes: 30, quietMinutes: 5, silentSeconds: 60, outsideMinutes: 3, leaveCores: 1, leaveMemoryGb: 1, guestDiskGb: 30, fullDiskGb: 2, guessCores: 2, guessMemoryGb: 2, guessCardMemoryGb: 24, cardSpareGb: 10, copies: 3,
    briefSeconds: 30, briefCores: 2, calmMinutes: 2,
    brakeLoad: 2, brakeSeconds: 30, easeLoad: 1.5, easeMinutes: 3, easeCoreSeconds: 60,
    memoryBrake: 'notes', brakeMemoryOnceGb: null, brakeMemoryGb: null, brakeMemoryMinutes: 5, brakeMemoryMostMinutes: 30, easeMemoryGb: null, easeMemorySeconds: 60,
    lastMemoryGb: 3, lastDiskGb: 15,
  },
};
export const on = ({ everywhere, some }: Settings, name: Name): OnComputer => { const its = some.get(name); return its ? { ...everywhere, ...its } : everywhere; };
/** Whether the brake for memory holds jobs back there, and does not only note that it would. */
export const isActing = (settings: Settings, name: Name): boolean => on(settings, name).memoryBrake === 'acts';
export const of = (settings: Settings, name: Name): OfComputer => settings.computers.get(name) ?? {};
/** On this computer so few bytes are free that no more output is taken. A disk that did not say it counts as one with room. */
export const isAlmostFull = (settings: Settings, name: Name | null, free: number | null): boolean =>
  free !== null && free < (name === null ? settings.everywhere : on(settings, name)).fullDiskGb * 1_073_741_824;

const within = (least: number, most: number): Read<number> => (some) => typeof some === 'number' && Number.isInteger(some) && some >= least && some <= most ? some : undefined;
const share: Read<number> = (some) => typeof some === 'number' && some >= 0.05 && some <= 20 ? some : undefined;
/** Each field with its bounds. Whoever adds one adds its default above and its line in the test of the tuning. */
export const FIELDS = {
  whole: { agedMinutes: within(1, 1440), unknownSeconds: within(1, 86_400), fillSeconds: within(0, 86_400) },
  computer: {
    minutes: within(1, 1440), quietMinutes: within(1, 1440), silentSeconds: within(20, 3600), outsideMinutes: within(0, 120), leaveCores: within(0, 64), leaveMemoryGb: within(0, 1024), guestDiskGb: within(0, 10_000), fullDiskGb: within(0, 10_000),
    guessCores: within(1, 64), guessMemoryGb: within(0, 1024), guessCardMemoryGb: within(0, 1024), cardSpareGb: within(0, 1024), copies: within(1, 100), briefSeconds: within(0, 600), briefCores: within(1, 64), calmMinutes: within(0, 15),
    brakeLoad: share, brakeSeconds: within(0, 3600), easeLoad: share, easeMinutes: within(0, 120), easeCoreSeconds: within(0, 3600),
    memoryBrake: one('notes', 'acts'), brakeMemoryOnceGb: within(0, 1024), brakeMemoryGb: within(0, 1024), brakeMemoryMinutes: within(0, 120), brakeMemoryMostMinutes: within(1, 1440), easeMemoryGb: within(0, 1024), easeMemorySeconds: within(0, 3600),
    lastMemoryGb: within(0, 1024), lastDiskGb: within(0, 10_000),
  },
  only: { cores: within(0, 1024), told: within(1, 1024), jobs: within(0, 1000), takes: one('all', 'own', 'bound') },
  ahead: share, setAside: within(1, 1024),
} satisfies { readonly whole: object; readonly computer: { readonly [K in keyof OnComputer]: Read<NonNullable<OnComputer[K]>> }; readonly only: { readonly [K in Exclude<keyof OfComputer, 'noCoresUntil'>]-?: Read<NonNullable<OfComputer[K]>> }; readonly ahead: Read<number>; readonly setAside: Read<number> };

/** One value of the file. `path` leads to it, such as `computers`, `Anvil`, `cores`. */
export type Entry = {
  readonly path: readonly (Name | CommandWord)[]; readonly value: number | 'all' | 'own' | 'bound' | 'notes' | 'acts';
  /** From this moment of the wall clock on `then` holds. */
  readonly until: number | null;
  /** The last value that was to stay. `null`: the default. */
  readonly then: Entry['value'] | null;
  /** The computers where it holds. `null`: all. */
  readonly on: readonly Name[] | null;
};
export type Wrong = { readonly path: Entry['path']; readonly why: 'unknown-field' | 'wrong-value'; /** What holds instead. `null`: the default. */ readonly holds: Entry['value'] | null };
export type Tuned = { readonly entries: readonly Entry[]; readonly wrong: readonly Wrong[] };
export const UNTUNED: Tuned = { entries: [], wrong: [] };

/** What holds at a moment. */
export function settingsAt({ entries }: Tuned, now: number): Settings {
  const whole: Partial<Record<string, number>> = {};
  const everywhere: Partial<Record<string, Entry['value']>> = {};
  const [some, computers, ahead] = [new Map<Name, Partial<OnComputer>>(), new Map<Name, OfComputer>(), new Map<Name, number>()];
  const setAside: Settings['setAside'][number][] = [];
  const put = <T extends object>(where: Map<Name, T>, name: Name, field: string, value: Entry['value']) => { where.set(name, { ...where.get(name), [field]: value } as T); };
  for (const { path: [first = '', second = '', third = ''], value: its, until, then, on: those } of entries) {
    const value = until !== null && now >= until ? then : its;
    if (value === null) continue;
    if (first === 'computers' && third === 'cores' && value === 0 && until !== null && now < until && then !== 0) put(computers, second as Name, 'noCoresUntil', until);
    if (first === 'computers') put<OnComputer | OfComputer>(third in FIELDS.only ? computers as Map<Name, OfComputer> : some as Map<Name, OnComputer>, second as Name, third, value);
    else if (first === 'ahead' || first === 'setAside' || first in FIELDS.whole) {
      if (typeof value !== 'number') continue;
      if (first === 'ahead') ahead.set(second as Name, value);
      else if (first === 'setAside') setAside.push({ project: second as Name, command: third as CommandWord, cores: value, on: those });
      else whole[first] = value;
    } else if (those === null) everywhere[first] = value;
    // What stands under the name of a computer itself goes before a value for several of them.
    else for (const name of those) if (some.get(name)?.[first as keyof OnComputer] === undefined || !entries.some(({ path }) => path[0] === 'computers' && path[1] === name && path[2] === first)) put(some, name, first, value);
  }
  return { ...DEFAULTS, ...whole, everywhere: { ...DEFAULTS.everywhere, ...everywhere }, some, computers, ahead, setAside };
}
