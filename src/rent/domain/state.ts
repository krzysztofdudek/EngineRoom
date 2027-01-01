// Renting as the queue keeps it: what a person has allowed, which computers there are, and what they cost.
import type { AtRented, Rentable, Size, Sizes } from '../../line/offers.ts';
import type { CommandWord, Mark, Name } from '../../shared/domain/texts.ts';
import type { Limits, Millionths, Spell } from './money.ts';

/** What the renting service offers. */
export type Offer = { readonly currency: 'USD' | 'EUR'; readonly sizes: { readonly [size in Size]: Sizes[size] & { readonly per_minute: Millionths } } };

/**
 * `asked`: the service was asked for it and has not said that it is there. `rented`: it is there, and has not spoken to the queue.
 * `up`: it works. `empties`: it gets nothing new. `goes`: the service is to end it.
 */
export type Phase = 'asked' | 'rented' | 'up' | 'empties' | 'goes';
export type Computer = {
  /** What the service calls it. It is made up and kept before anybody is asked. */
  readonly called: Mark;
  /** What people call it. The next one can have the same. */
  readonly name: Name;
  readonly project: Name; readonly size: Size; readonly per_minute: Millionths;
  readonly asked_at: number;
  /** Until this moment money is set aside for it. */
  readonly paid_until: number;
  /** At this moment it goes away by itself, as it has heard. */
  readonly goes_at: number;
  readonly phase: Phase;
  /** Since when it runs nothing. */
  readonly idle_since: number | null;
  /** Since when it runs nothing although jobs wait that it could take. */
  readonly passed_since: number | null;
  /** Before this moment nobody asks the service about it once more. */
  readonly again_at: number;
  /** When the service was first told to end it. */
  readonly ends_since: number | null;
  /** A job has begun there. */
  readonly ran: boolean;
  /** So many lists in a row did not name it. Nothing once somebody has seen it. */
  readonly unseen: number | null;
  /** What it began from: a kept picture, or a release. */
  readonly from: Name | null;
};
/** One that is gone, for the sums. */
export type Went = Spell & { readonly called: Mark; /** An older version has not kept it. */ readonly name?: Name | null };

/** `refuses-key`: until somebody gives another one. `does-not-start`: too many in a row never came up, or ran nothing. */
export type Stopped = { readonly why: 'refuses-key' | 'does-not-start'; readonly since: number };
export type State = {
  readonly on: boolean;
  /** At this hour renting ends by itself. */
  readonly until: number | null;
  /** Who last switched renting on or off, and when. Nothing when an older version did. */
  readonly switched: { readonly on: boolean; readonly by: 'person' | 'program'; readonly since: number } | null;
  readonly limits: Limits | null;
  /** So many at once, as a person has said. It then holds in place of the tuning, and those above it go. */
  readonly wanted: number | null;
  readonly computers: readonly Computer[];
  readonly went: readonly Went[];
  /** When the service last named its computers, and named none that the queue does not know. Before that nothing is rented. */
  readonly listed_at: number | null;
  /** What it says of the money itself. Before that nothing is rented either. */
  readonly billed: { readonly spent: Millionths; readonly ends_at: number | null; readonly at: number } | null;
  /** So much its sum has grown since the first look of the day that begins at `from`. */
  readonly grown: { readonly from: number; readonly spent: Millionths } | null;
  readonly stopped: Stopped | null;
  /** So many in a row did not come up, or went without having run anything. */
  readonly failed: number;
  /** Nothing is asked for before this moment, and whether it is because the service allows no more starts today. */
  readonly pause: { readonly until: number; readonly starts: boolean } | null;
  readonly too_large: readonly { readonly project: Name; readonly command: CommandWord; readonly at: number }[];
  /** When the service said that this account can rent no large one. It is asked again on the next day, and after the next limit. */
  readonly no_large_at: number | null;
  /** How often a computer came for a job that it could not take, and what the last one was called. */
  readonly in_vain: readonly { readonly job: Mark; readonly times: number; readonly on: Name; readonly at: number }[];
  /** How many minutes the last ones of each project needed until the first job began there. */
  readonly took: readonly { readonly project: Name; readonly minutes: number }[];
  /** How many starts the service still allows within 24 hours, as it said last. */
  readonly starts_left: number | null;
  /** Programs that a rented computer lacked, and what that one had begun from. */
  readonly lacks: readonly { readonly program: Name; readonly from: Name; readonly at: number }[];
  /** Since when what was kept before cannot be read, and how many lists in a row have named nothing that is left of it. */
  readonly unread: { readonly since: number; readonly lists: number } | null;
};
export const NOTHING_RENTED: State = {
  on: false, until: null, switched: null, limits: null, wanted: null, computers: [], went: [], listed_at: null, billed: null, stopped: null, failed: 0, pause: null, too_large: [], no_large_at: null, in_vain: [], took: [], grown: null, starts_left: null, lacks: [], unread: null,
};

/** How readily it rents. The file of the tuning holds only what differs. */
export type Tuning = {
  /** So many at once. */
  readonly most: number;
  /** So long a job waits that another computer would take later. */
  readonly waitSeconds: number;
  /** So long an empty one stays. 0: it never goes for being empty. Nothing: as long as is worth its start. */
  readonly emptyMinutes: number | null;
};
/** `shut`: what is said of the rented ones cannot be understood, so none is wanted until somebody has mended it. */
export type Wanting = Tuning & { readonly shut?: true };
export const TUNING: Tuning = { most: 3, waitSeconds: 20, emptyMinutes: null };
export const WANTED_MOST = 100;

/** What the line says at this moment. */
export type Sees = {
  /** The queue has just begun and hears its computers again, so nobody knows what they do. */
  readonly listens: boolean;
  readonly waits: readonly Rentable[];
  readonly rented: ReadonlyMap<Name, AtRented>;
  readonly too_large: readonly { readonly project: Name; readonly command: CommandWord }[];
  /** Those that have passed there since, on no more cores. */
  readonly passed?: readonly { readonly project: Name; readonly command: CommandWord }[];
  /** A person has paused all work, so nothing new is rented, and an empty one goes unless `emptyMinutes` keeps it. */
  readonly paused?: boolean;
  /** Names that no new one can have. */
  readonly taken: (names: readonly Name[]) => Name;
};
export type Around = { readonly now: number; readonly offer: Offer; readonly tuning: Wanting };

/** What a person orders. */
export type Order =
  | { readonly do: 'limit'; readonly limits: Limits }
  | { readonly do: 'on'; readonly until: number | null }
  | { readonly do: 'off'; readonly now: boolean }
  | { readonly do: 'size'; readonly most: number };
/** Why the service did not do it. `could not ask`: nobody knows whether it did. */
export type NotDone = 'refuses-key' | 'no-starts' | 'no-room' | 'could not ask';
/** The service begins no more computers in this window, and `frees_at` is when it does again. Each is nothing when it does not say it. */
export type NoStarts = { readonly full: 'minute' | 'hour' | 'day' | null; readonly frees_at: number | null };
export type Listed = { readonly called: Mark; readonly goes_at: number };
export type Happened =
  | { readonly what: 'time'; readonly sees: Sees; /** For the name of a new one. */ readonly mark: Mark; /** What a new one would begin from. Nothing when that is not known. */ readonly from: Name | null }
  | { readonly what: 'ordered'; readonly order: Order }
  | { readonly what: 'rented'; readonly called: Mark; readonly how: 'done' | 'not-there' | 'no-large' | NoStarts | NotDone }
  | { readonly what: 'longer'; readonly called: Mark; readonly goes_at: number; readonly how: 'done' | 'not-there' | 'no-large' | NoStarts | NotDone }
  | { readonly what: 'ended'; readonly called: Mark; readonly how: 'done' | 'not-there' | NotDone }
  /** `asked_at`: what came after it cannot be in the list. */
  | { readonly what: 'listed'; readonly asked_at: number; readonly all: readonly Listed[] | NotDone }
  | { readonly what: 'spent'; readonly said: { readonly spent: Millionths; readonly ends_at: number | null; readonly starts_left?: number } | NotDone };
/** What is to be said to the service after the state is kept. */
export type Does =
  | { readonly do: 'rent'; readonly one: Computer }
  | { readonly do: 'longer'; readonly called: Mark; readonly goes_at: number }
  | { readonly do: 'end'; readonly called: Mark };
export type Step = { readonly state: State; readonly does: readonly Does[] };
