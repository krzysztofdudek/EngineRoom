// Every field that whoever tunes the queue may change, with its default. The file holds only what differs from these.
import type { CommandWord, Name } from '../../shared/domain/texts.ts';
import { either, one, type Read } from './read.ts';
import type { Rents } from './rents.ts';
import type { Room } from './room.ts';

/** What holds on one computer. */
export type OnComputer = {
  /** So long a job may run, and may do nothing, when its project does not say. */
  readonly minutes: number; readonly quietMinutes: number;
  /** After so long without a word a computer counts as silent. */
  readonly silentSeconds: number;
  /** With less room on the disk a computer takes no job from others. Under `fullDiskGb` nothing starts there at all. */
  readonly guestDiskGb: number; readonly fullDiskGb: number;
  /**
   * Jobs get what everything else on the computer leaves: what that uses is an average over so many minutes, and so many more cores stay
   * free where it uses anything.
   */
  readonly outsideMinutes: number; readonly leaveCores: number;
  /** Cores for a command that never ran. */
  readonly guessCores: number;
  /**
   * So many jobs of one project at once, because each copy holds its own packages. More of them only while the disk has room for jobs
   * from elsewhere (`guestDiskGb`), nobody else waits who could run there, and they are known to be over soon.
   */
  readonly copies: number;
  /** A command that is always over within so many seconds waits for no more cores than these. */
  readonly briefSeconds: number; readonly briefCores: number;
  /**
   * With less than both free the computer ends its largest job, as a last resort. For the memory never more than a tenth of what the
   * computer has. 0 in either: it never does.
   */
  readonly lastMemoryGb: number; readonly lastDiskGb: number;
  /** Which rule gives the cores of its processor to jobs: the limits that somebody has set, or what everything there really uses. */
  readonly room: 'by-limits' | 'by-use';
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
  /** Of all cores of its processor jobs count for at most so many per cent, while somebody is there or while nobody is. */
  readonly gives?: { readonly shared?: number; readonly full?: number };
  /** After so many minutes without a touch nobody is there. `never`: nobody ever sits at it. */
  readonly person?: number | 'never';
};
/** What holds of these two when nothing is said. */
export const [GIVES, PERSON_MINUTES] = [{ shared: 70, full: 100 }, 10] as const;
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
  /** The room of each computer where what is really used decides. */
  readonly rooms?: ReadonlyMap<Name, Room>;
};
export const DEFAULTS: Settings = {
  agedMinutes: 30, unknownSeconds: 120, fillSeconds: 120, ahead: new Map(), setAside: [], some: new Map(), computers: new Map(), rents: null,
  everywhere: {
    minutes: 30, quietMinutes: 5, silentSeconds: 60, outsideMinutes: 3, leaveCores: 1, guestDiskGb: 30, fullDiskGb: 2, guessCores: 2, copies: 3,
    briefSeconds: 30, briefCores: 2,
    lastMemoryGb: 3, lastDiskGb: 15, room: 'by-limits',
  },
};
export const on = ({ everywhere, some }: Settings, name: Name): OnComputer => { const its = some.get(name); return its ? { ...everywhere, ...its } : everywhere; };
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
    minutes: within(1, 1440), quietMinutes: within(1, 1440), silentSeconds: within(20, 3600), outsideMinutes: within(0, 120), leaveCores: within(0, 64), guestDiskGb: within(0, 10_000), fullDiskGb: within(0, 10_000),
    guessCores: within(1, 64), copies: within(1, 100), briefSeconds: within(0, 600), briefCores: within(1, 64),
    lastMemoryGb: within(0, 1024), lastDiskGb: within(0, 10_000), room: one('by-limits', 'by-use'),
  },
  only: { cores: within(0, 1024), told: within(1, 1024), jobs: within(0, 1000), takes: one('all', 'own', 'bound'), person: either<number | 'never'>(within(1, 1440), one('never')) },
  gives: { shared: within(10, 100), full: within(10, 100) },
  ahead: share, setAside: within(1, 1024),
} satisfies { readonly whole: object; readonly computer: { readonly [K in keyof OnComputer]: Read<NonNullable<OnComputer[K]>> }; readonly only: { readonly [K in Exclude<keyof OfComputer, 'noCoresUntil' | 'gives'>]-?: Read<NonNullable<OfComputer[K]>> }; readonly gives: { readonly [K in keyof typeof GIVES]: Read<number> }; readonly ahead: Read<number>; readonly setAside: Read<number> };

/** Fields for a computer that had a meaning in an earlier version. They are passed over, so that a person can go back to it, and `lease check` names them. */
export const GONE = [
  'leaveMemoryGb', 'cardSpareGb', 'guessMemoryGb', 'guessCardMemoryGb', 'calmMinutes',
  'memoryBrake', 'brakeMemoryOnceGb', 'brakeMemoryGb', 'brakeMemoryMinutes', 'brakeMemoryMostMinutes', 'easeMemoryGb', 'easeMemorySeconds',
  'brakeLoad', 'brakeSeconds', 'easeLoad', 'easeMinutes', 'easeCoreSeconds',
] as const;
export type Gone = (typeof GONE)[number];
/** Fields that say nothing of a computer where what is really used decides. A `cores` of 0 does. */
const LIMITS = ['cores', 'jobs', 'leaveCores', 'outsideMinutes', 'guessCores', 'briefSeconds', 'briefCores', 'setAside'] as const;
export type Limit = (typeof LIMITS)[number];

/** One value of the file. `path` leads to it, such as `computers`, `Anvil`, `cores`. */
export type Entry = {
  readonly path: readonly (Name | CommandWord)[]; readonly value: number | 'all' | 'own' | 'bound' | 'never' | 'by-limits' | 'by-use';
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
  for (const { path: [first = '', second = '', third = '', fourth = ''], value: its, until, then, on: those } of entries) {
    const value = until !== null && now >= until ? then : its;
    if (value === null) continue;
    if (first === 'computers' && third === 'cores' && value === 0 && until !== null && now < until && then !== 0) put(computers, second as Name, 'noCoresUntil', until);
    if (first === 'computers' && third === 'gives') computers.set(second as Name, { ...computers.get(second as Name), gives: { ...computers.get(second as Name)?.gives, [fourth]: value } });
    else if (first === 'computers') put<OnComputer | OfComputer>(third in FIELDS.only ? computers as Map<Name, OfComputer> : some as Map<Name, OnComputer>, second as Name, third, value);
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
/** Which limits of the file say nothing now, each once: every computer for which they stand has its room by what is really used. */
export function idleIn(tuned: Tuned, now: number): readonly Limit[] {
  const settings = settingsAt(tuned, now);
  const isByUse = (name: Name) => on(settings, name).room === 'by-use';
  const isEverywhere = settings.everywhere.room === 'by-use' && [...settings.some.keys()].every(isByUse);
  const its = tuned.entries.map(({ path, value, then, on: those }) => {
    const isOwn = path[0] === 'computers';
    const field = LIMITS.find((one) => one === path[isOwn ? 2 : 0]);
    const isIdle = isOwn ? isByUse(path[1] as Name) : those?.every(isByUse) ?? isEverywhere;
    return { field, isIdle: isIdle && !(field === 'cores' && (value === 0 || then === 0)) };
  });
  return LIMITS.filter((name) => { const those = its.filter(({ field }) => field === name); return those.length > 0 && those.every(({ isIdle }) => isIdle); });
}
