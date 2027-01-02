import { BARS, CEILING_BY, NEVER_RENTED, type Braking, type Lacking, type Met, type Reason, type Said } from '../../line/offers.ts';
import type { Rented, Stopped, WhyNot } from '../../rent/offers.ts';

// What another program reads one by one. Each list is closed for number 1 of the form `status`; what fits no code is null there.
export const COMPUTER_STATES = ['works', 'free', 'silent', 'asleep'] as const;
/** Of the graphics card of a computer. */
export const CARD_STATES = ['works', 'free'] as const;
export const JOB_STATES = ['starts', 'runs', 'drags'] as const;
export const HELD_BY = ['person', 'program'] as const;
export const LIMITS = ['short-memory', 'short-disk', 'on-battery', 'hot', 'only-landings', 'one-at-a-time'] as const;
export const WHY_WAITING = ['no-free-cores', 'no-free-memory', 'no-free-mac', 'one-computer-only', 'after-other-work', 'needs-quiet', 'starts-now', 'nobody-takes-work'] as const;
export const NOT_RENTED = ['needs-a-mac', 'project-says-no', 'too-large'] as const;
export const WHY_NOT_MORE = ['starts-of-the-day', 'money-set-aside', 'money-of-the-day', 'money-of-the-month', 'most-at-once', 'over-the-limit', 'unknown-money', 'service-pauses'] as const;
export const UNUSUAL = ['computer-silent', 'held-without-need', 'money-ends', 'renting-stopped'] as const;
export const ENDS = ['by-itself', 'needs-a-person'] as const;
/** Why one computer could not take a job for which nobody was there: the codes of the line. */
export const COULD_NOT = ['cores', 'system', 'out', 'silent', 'lacks', ...BARS.never, ...BARS.away, ...BARS.busy] as const satisfies readonly Reason['why'][];
/** Why jobs stand still, by project: the codes of one computer, what is so for more than one, and why no rented computer takes them. */
export const STANDS_STILL = [...COULD_NOT, 'ceiling', 'paused', 'reserved', 'money-used-up', 't3-late', ...NEVER_RENTED] as const;
export type StandsStill = typeof STANDS_STILL[number];
/** Who ends it. `project`: its settings do. */
export const ENDS_BY = ['by-itself', 'person', 'project'] as const;
export type EndsBy = typeof ENDS_BY[number];
export const REFUSED = ['connection-ended', 'may-not-steer', 'unknown-group', 'no-other-computer'] as const;
/** What does it all the same, for a refusal that somebody may pass over: `--anyway`. */
export const CAN = ['anyway'] as const;

/** What a fault of Engine Room itself has done. */
export const FAULT_DOES = ['set-aside', 'nothing-begins', 'not-shown', 'passed-over'] as const satisfies readonly Met['does'][];
export type FaultDoes = typeof FAULT_DOES[number];

/** How all of it is. */
export const ARE = ['well', 'slow', 'paused', 'broken'] as const;
export type Is = typeof ARE[number];
/** Who has said how much of a processor jobs may use. `seen`: nobody, so what the settings say holds. */
export const MODE_BY = ['seen', ...HELD_BY] as const;
export type ModeBy = typeof MODE_BY[number];
/** What the record keeps each minute of a mode: whether it follows from what is seen, or somebody has said it. */
export const MODE_OF = ['seen', 'said'] as const;
export type ModeFrom = typeof MODE_OF[number];
/** What the record keeps of a word that was said by hand. */
export type SaidWhat = Said['what'];
/** The same of a setting. */
export const CHANGED = 'setting';
export type ChangedWhat = typeof CHANGED;
export type SaidFrom = Said['from'];
export type SaidBy = Said['by'];

export type ComputerState = typeof COMPUTER_STATES[number];
export type CardState = typeof CARD_STATES[number];
export type JobState = typeof JOB_STATES[number];
export type HeldBy = typeof HELD_BY[number];
export type Limit = typeof LIMITS[number];
export type WhyWaiting = typeof WHY_WAITING[number];
export type NotRented = typeof NOT_RENTED[number];
export type WhyNotMore = typeof WHY_NOT_MORE[number];
export type What = typeof UNUSUAL[number];
export type Ends = typeof ENDS[number];
export type Refusal = typeof REFUSED[number];
export type Can = typeof CAN[number];

/** Whether something unusual goes by itself, or somebody has to do something about it. A computer that is silent comes back or not, and jobs go elsewhere. */
export const ENDS_OF: Readonly<Record<What, Ends>> = {
  'computer-silent': 'by-itself', 'held-without-need': 'by-itself', 'money-ends': 'by-itself',
  'renting-stopped': 'needs-a-person',
};

// The codes of `lease settings` and `lease set`. A new one may come.
/** What a setting is of. */
export const SETTING_OF = ['rented', 'computer', 'area'] as const;
export const SETTING_KINDS = ['number', 'switch', 'choice'] as const;
export const UNITS = ['cores', 'computers', 'minutes', 'percent', 'money'] as const;
/** Why a setting is only shown. */
export const WHY_FIXED = ['card-says-no', 'may-not-steer', 'no-effect-now'] as const;
/** Why a share of the cores changes nothing on a computer: the queue counts fixed numbers there, or it runs inside another one, and that one has a share. */
export const WHY_IDLE = ['fixed-cores', 'inside-another'] as const;
/** Why nothing was set. `too-old`: only the command says it, of a queue that knows no settings. `may-still-hold`: it was not kept, and what was written of it could not be taken back. */
export const NOT_SET = [...WHY_FIXED, 'out-of-bounds', 'changed-meanwhile', 'unknown-setting', 'not-kept', 'may-still-hold', 'too-old', 'connection-ended'] as const;
/** Why another computer does not come, as far as a setting can change that. */
export const MENDED_WHY = ['off', 'most-at-once', 'money-of-the-day', 'money-of-the-month'] as const;
export type SettingOf = typeof SETTING_OF[number];
export type SettingKind = typeof SETTING_KINDS[number];
export type Unit = typeof UNITS[number];
export type WhyFixed = typeof WHY_FIXED[number];
export type WhyIdle = typeof WHY_IDLE[number];
export type NotSet = typeof NOT_SET[number];
export type MendedWhy = typeof MENDED_WHY[number];

// The codes of `lease rent`. A new one may come.
export const WHY_NOTHING_RENTED = ['off', 'unknown-money', 'stopped', 'starts-of-the-day', 'pause', 'over-the-limit', 'money-set-aside', 'money-of-the-day', 'money-of-the-month', 'most-at-once'] as const satisfies readonly WhyNot[];
export const WHY_STOPPED = ['refuses-key', 'does-not-start'] as const satisfies readonly Stopped['why'][];
export const MONEY_OF = ['day', 'month'] as const satisfies readonly NonNullable<Rented['money_ends']>['of'][];
export type WhyNothingRented = typeof WHY_NOTHING_RENTED[number];
export type WhyStopped = typeof WHY_STOPPED[number];
export type MoneyOf = typeof MONEY_OF[number];

// The codes of the record of ended jobs. A new one may come at the end of a list, and one that is there keeps its meaning.
export const HOW = ['ran', 'too-long', 'hung', 'did-not-run', 'withdrawn', 'replaced', 'refused', 'not-now', 'short-disk'] as const;
export const BECAUSE = ['no-place', 'no-program', 'no-memory', 'lost-twice', 'not-prepared', 'not-believed', 'again-in-folder', 'stays-home', 'looks-like-password'] as const;
/** How one try came to its end, so also why the job began again. */
export const RUN_ENDED_BY = [
  'itself', 'too-long', 'hung', 'withdrawn', 'computer-silent', 'not-taken', 'ended-outside', 'not-prepared', 'lacks-program', 'no-code', 'no-docker', 'no-room', 'no-memory', 'not-believed',
] as const;
export const WAITED_FOR = [...WHY_WAITING, 'nobody-can', 'queue-listens', 'code-on-its-way'] as const;
/** What ties a job to the computer where it was typed. */
export const STAYS = ['here', 'card', 'no-card', 'system', 'as-you'] as const;
/** Whose fault it was that a job has no green result. */
export const FAULT = ['computer', 'code'] as const;

/** What the brake would do. Beside the record, in a file of its own. */
export const BRAKE_DOES = ['brake', 'let-go'] as const satisfies readonly Braking['what'][];

/** What the brake for memory does, the least of an hour and what is free each minute, in the same file. */
export const OF_MEMORY = 'memory' as const;
export const MEMORY_DOES = ['hold', 'let-go', 'lowest-of-hour', 'free'] as const satisfies readonly Lacking['does'][];

/** A job that was ended as a last resort, in that file too. */
export const LAST_RESORT = 'last-resort' as const;

export type MemoryDoes = typeof MEMORY_DOES[number];
export type BrakeDoes = typeof BRAKE_DOES[number];
export type How = typeof HOW[number];
export type Because = typeof BECAUSE[number];
export type RunEndedBy = typeof RUN_ENDED_BY[number];
export type WaitedFor = typeof WAITED_FOR[number];
export type Stays = typeof STAYS[number];
export type Fault = typeof FAULT[number];

export type CouldNot = typeof COULD_NOT[number];
/** What held a job for a time: the reason of one computer, or what no computer is meant with. `rented-only`: none of those that it may go to can run it, and it waits for a rented one. */
export const HOLDS_BACK = [...new Set([...COULD_NOT, ...WAITED_FOR, 'rented-only'])] as readonly HoldsBack[];
export type HoldsBack = CouldNot | WaitedFor | 'rented-only';
export { CEILING_BY };
