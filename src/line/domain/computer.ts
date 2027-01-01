// A computer as the line knows it: what it says of itself, and what it was told.
import type { Mark, Name } from '../../shared/domain/texts.ts';

/** Computers that share one processor: the cores of all of them together, and the one that works while the queue is silent. `placed`: `computers.json` says it of this one, and not the computer itself. */
export type Group = { readonly name: Name; readonly cores: number; readonly alone: Name; readonly placed?: boolean };

/** What a computer says of itself, whole, each time. Nothing of it is believed for longer than it answers. */
export type Facts = {
  readonly system: 'linux' | 'macos'; readonly arm: boolean; readonly gpu: boolean;
  /** Its last look for a card brought no answer, so `gpu` is what an earlier one found, or nobody has found out yet. `null`: an earlier version does not say. */
  readonly gpu_unsure: boolean | null;
  /** Cores for jobs. `null`: nobody said how many, so one job at a time. 0: it runs none. */
  readonly cores: number | null;
  /** All that it has. A job is told this number when nobody said another. */
  readonly processors: number;
  readonly group: Group | null;
  readonly last: boolean; readonly of_others: number | null;
  /** The areas whose cards name it, for whoever decides what it may see. They bar no job. `null` outside of a queue. */
  readonly areas: readonly Name[] | null;
  /** Whether a container starts there for a job. After one that did not, `false` until one has. */
  readonly docker: boolean;
  /** It has what a worker needs of its system. `false` on a Mac without Apple's command line tools: it runs no job until a person brings them. */
  readonly tools: boolean;
  /** Programs that it was asked about, with the version it has, or `null` when it has none. */
  readonly programs: readonly { readonly name: Name; readonly version: Name | null }[];
  /** What nobody has said is `null`, and that is no shortage. */
  readonly memory_mb: number | null; readonly memory_free_mb: number | null;
  /** The system itself says that memory is short. */
  readonly memory_short: boolean;
  /** And that it ends programs to get some back. */
  readonly memory_spent: boolean;
  /** What programs of the person that run there will still take, and what they hold already. `null`: there are none, or an earlier version does not say. */
  readonly kept_memory: { readonly will_mb: number; readonly held_mb: number } | null;
  readonly disk_free_mb: number | null;
  readonly battery: boolean; readonly hot: boolean;
  /** The minutes after which nobody is there, once nobody has been at it for as long, and 0 until then. It never says how long that really is. `null`: it cannot tell, or an earlier version does not. */
  readonly untouched_minutes: number | null;
  /** How T3 answers there and on the systems inside it, by their names: `on` is `null` for itself, and `ms` when no answer came. `null`: nobody has looked. */
  readonly t3: readonly { readonly on: Name | null; readonly ms: number | null; readonly late: boolean }[] | null;
  /** For people. What the line takes off is below. */
  readonly load_percent: number | null;
  /** Programs that run or want to, on the system's average of one minute. `null`: it does not say, or an earlier version does not. */
  readonly load: number | null;
  /**
   * What everything there that is no job uses, as it was just measured: cores since the last word, and memory now, without what the
   * system gives back by itself. Whole systems inside it are in it, also those of its group.
   */
  readonly outside_cores: number | null; readonly outside_memory_mb: number | null;
  /** How much of `outside` whole systems inside it use. 0: there are none. `null`: it cannot tell, and `outside` may hold some. */
  readonly inside_cores: number | null; readonly inside_memory_mb: number | null;
  /** What all there uses together, its jobs too. One inside another computer says by it how much of `inside` there is its own. */
  readonly used_cores: number | null; readonly used_memory_mb: number | null;
  /** It understands this queue. One that is too old takes no job from others. */
  readonly understands: boolean;
  /** The last word before it sleeps. */
  readonly asleep: boolean;
  /** The system does not answer, so all that is measured here is what it said last. An earlier version does not hear this, and goes on with those numbers. */
  readonly blind?: true;
};
export const NOTHING_KNOWN: Facts = {
  system: 'linux', arm: false, gpu: false, gpu_unsure: null, cores: null, processors: 1, group: null, last: false, of_others: null, areas: null,
  docker: false, tools: true, programs: [], memory_mb: null, memory_free_mb: null, memory_short: false, memory_spent: false, kept_memory: null, disk_free_mb: null, battery: false, hot: false, untouched_minutes: null, t3: null, load_percent: null, load: null,
  outside_cores: null, outside_memory_mb: null, inside_cores: null, inside_memory_mb: null, used_cores: null, used_memory_mb: null,
  understands: true, asleep: false,
};

/** A run that is there, as its computer sees it: from when it keeps it until nothing of it is left. */
export type There = {
  readonly run: Mark;
  /** Of which job. A queue that has lost its state finds the run again by it. */
  readonly mark: Mark;
  readonly begun: boolean; readonly cores: number;
  /** As it was told with the run: nothing starts beside it, and it holds the graphics card. */
  readonly alone: boolean; readonly gpu: boolean;
  /** So long it may still be there at the most, for whoever cannot ask. */
  readonly most_seconds: number;
  /** What it has used until now. Nothing when the system could not be asked. */
  readonly core_seconds: number | null; readonly memory_mb: number | null;
  /** What it has used is the last that anybody could measure. */
  readonly blind?: true;
};

/**
 * Taken out of the queue: what runs goes on, and nothing new comes. `until` is a moment of the wall clock. `as` is the name of the
 * program that did it. It ends only its own, and after three hours it ends by itself. A person has none. `of_group`: it was begun for
 * the whole group, and ends only for all of it. `null` when 0.3.1 kept it, and then it ends as one of this computer alone, or nobody there could.
 * `by`: the computer that began it for itself or its group. `null`: whoever sits at the queue did, or nobody kept it.
 */
export type Out = { readonly since: number; readonly until: number | null; readonly as: Name | null; readonly because: Name | null; readonly of_group: boolean | null; readonly by: Name | null };
/** The program `as` has ended a pause that nobody knew, at this moment of the wall clock. Its beginning comes from another process, and may come after it. `of_group` as in `Out`. */
export type Ended = { readonly as: Name; readonly at: number; readonly of_group: boolean | null };

/** Cores and memory in use, on an average of some minutes, so that a short peak changes nothing. `null`: nobody has said it. */
export type Use = { readonly cores: number | null; readonly memory_mb: number | null };
export const NO_USE: Use = { cores: null, memory_mb: null };

export type Computer = {
  readonly name: Name;
  readonly facts: Facts;
  /** When it was last heard, in the time of the line. `null` until it has spoken to this holder. */
  readonly heard: number | null;
  readonly heard_at: number;
  /** When it spoke again after it had been silent, in the time of the line. Only the queue of several computers says it. */
  readonly back: number | null;
  /** Since when it has spoken without a silence, in the time of the line, also when nobody else spoke meanwhile. */
  readonly steady_since: number | null;
  /** When it last saw a system inside it work of which no other computer of its group told. */
  readonly inside_worked: number | null;
  /** What was there when it was last heard. */
  readonly there: readonly There[];
  /** What it said to be free in the word before its last one. Nothing when it was silent between them. */
  readonly free_before?: number | null;
  /** What ran there at its last word but one. In a group the computer around it may have looked before the last one. */
  readonly there_before?: readonly There[];
  /** As in `Facts`: what is no job, how much of that whole systems inside it are, and all together. */
  readonly outside: Use; readonly inside: Use; readonly used: Use;
  /** Cores that something else than jobs used there, by each of its words of the last two minutes. */
  readonly lately: readonly { readonly at: number; readonly cores: number }[];
  /**
   * What was used in the last minute, for the rule that goes by it: the first three as in `Facts`, and each run that is there. `words`: what a run had
   * used at each of its last words, and `last` the last `cores` that were known, also while nothing can be measured. Nothing until it has spoken.
   */
  readonly minute?: {
    readonly outside: number | null; readonly inside: number | null; readonly used: number | null;
    readonly runs: readonly { readonly run: Mark; readonly cores: number | null; readonly last: number | null; readonly words: readonly { readonly at: number; readonly core_seconds: number }[] }[];
  };
  /** Which T3 there answers late, by the names in `Facts`, and since when each of its words has said so, in the time of the line. */
  readonly t3_late?: readonly { readonly on: Name | null; readonly since: number }[];
  /** Cores that each run on its graphics card uses, on the same average. Such a run is given none, and what it uses is not in `outside`. */
  readonly on_card: readonly { readonly run: Mark; readonly cores: number }[];
  /** Since when each of its words has said that its memory is short, in the time of the line. */
  readonly short_from: number | null;
  /** When it was last short for so long, or so much, that nothing may begin beside a job for a while. */
  readonly short_since: number | null;
  /** Since when each of its words has said that it has no graphics card, in the time of the line. */
  readonly no_card_since: number | null;
  /** Since when it does not understand this queue. */
  readonly old_since: number | null;
  readonly outs: readonly Out[];
  readonly ended: readonly Ended[];
  /** The runs of others of its group that it knows of. Only for the one that works alone. */
  readonly knows: readonly Mark[];
  /** It knows a later state than this holder began with, and has not said yet what ended there. */
  readonly owes: boolean;
};
