// What the line has to know of rented computers. Whoever rents says it anew before each move, and the line keeps nothing of it.
import type { CommandWord, Mark, Name } from '../../shared/domain/texts.ts';
import type { Handed, Job, Reason, Run, Smaller, ToRented } from './job.ts';
import type { Line } from './line.ts';
import { isBesideOthers } from './shares.ts';
import type { Settings } from './tuning.ts';
import { asksOn, programsOf } from './ways.ts';
import { expectedSeconds as secondsOf, isOwn, isWaiting, memoryFor, mostFor, minutesFor, spareOf, usualSeconds, type View } from './view.ts';

export type Size = 'default' | 'large';
/** What a rented computer has, in the two sizes that a project may ask for. */
export type Sizes = Readonly<Record<Size, { readonly cores: number; readonly memory_mb: number }>>;
export type Rented = {
  /** The only project whose jobs it runs. */
  readonly project: Name; readonly size: Size;
  /** Nothing new starts on one that is about to go. */
  readonly takes: boolean;
  /** At this moment of the wall clock it goes away by itself. */
  readonly goes_at: number;
  /** So many minutes a job has to have left there beside its limit, until its copy is prepared. */
  readonly prepares: number;
};
export type Rents = {
  readonly sizes: Sizes;
  /** The jobs that the cards of the computer which keeps the queue let go there. Any other one stays away. */
  readonly lets: Pick<ReadonlySet<Mark>, 'has'>;
  readonly there: ReadonlyMap<Name, Rented>;
  /** From when on each name was that of another computer, so far as that is known. A name comes back when its computer has gone. */
  readonly came: readonly { readonly name: Name; readonly from: number }[];
  /** Those that are on their way. */
  readonly comes: readonly Pick<Rented, 'project' | 'size'>[];
  /**
   * For how many minutes a new one could be paid, those until a job begins there counted: now, with nothing set aside for others, by the day and by the month alone, and with
   * nothing spent yet. `null`: nothing is rented until a person does something.
   */
  readonly pays: { readonly [when in 'now' | 'day' | 'month' | 'ever']: Readonly<Record<Size, number>> } | null;
  /** Why no other one is rented now, whatever it costs. */
  readonly halts: Halts | 'none-wanted' | null;
  /** The hour at which renting ends. */
  readonly until: number | null;
  /** Commands that needed more memory than a rented computer has. */
  readonly too_large: readonly { readonly project: Name; readonly command: CommandWord }[];
  /** Jobs for which computers came in vain, so that no other one is rented for them, and the last that came. */
  readonly in_vain: ReadonlyMap<Mark, Name>;
  /** So many minutes the last ones of a project needed until the first job began there. */
  readonly aside: ReadonlyMap<Name, number>;
  /** Programs that a rented computer lacked. Whatever comes next begins from the same, so none comes for a job that names one of them. */
  readonly lacks: ReadonlySet<Name>;
  /** The service has no large computer for this account, so a usual one takes its place. */
  readonly no_large: boolean;
};

export const HALTS = ['starts-of-the-day', 'most-at-once', 'service-pauses'] as const;
export type Halts = (typeof HALTS)[number];
/** What a job that waits hears of renting. `comes`: one is on its way for its project. `soon`: nothing stands in the way of one. */
export const RENTING = ['comes', 'soon', ...HALTS, 'money-set-aside', 'money-of-the-day', 'money-of-the-month'] as const;
export type Renting = (typeof RENTING)[number];
/** Why a job goes to no rented computer, whatever comes. The first three are the codes of `not_rented`. Those from `lacks-there` on say what became of it there. */
export const NEVER_RENTED = ['needs-a-mac', 'project-says-no', 'too-large', 'card-says-no', 'own-folder', 'gpu', 'needs-quiet', 'lacks-there', 'not-prepared-there', 'lost-there', 'no-docker-there', 'came-in-vain', 'queue-card-says-no', 'older-version', 'settings-unknown', 'brings-packages', 'client-file', 'not-compared'] as const;
export type NeverRented = (typeof NEVER_RENTED)[number];
export type NotThere = NeverRented | 'code-on-its-way';

const MINUTE_MS = 60_000;
/** So long a job steps aside for a computer that nobody has rented yet, and so long for one that is on its way. */
const [STEPS_ASIDE_MS, ON_ITS_WAY_MS] = [5 * MINUTE_MS, 15 * MINUTE_MS];
/** One comes up in a minute, so none is rented for less. */
const SMALL_SECONDS = 60;
/**
 * What the minute in which a computer comes up is worth, because it is paid like any other. `waits_ms`: whoever has waited for three times
 * as long gets one, however short its job is. `stays_ms`: after ten times as long the start is a small part of what the computer has cost, and
 * another project may have its place. `busy_seconds`: small jobs that keep a computer busy for twice as long are worth one together.
 */
export const START = { waits_ms: 3 * MINUTE_MS, stays_ms: 10 * MINUTE_MS, busy_seconds: 2 * SMALL_SECONDS } as const;
/** So many minutes are set aside for coming up and preparing where no computer of the project has shown it yet. */
export const ASIDE_MINUTES = 5;
/** So much its system holds. */
const SYSTEM_MB = 512;

/** Only whoever rents gives such names, and the runs of one that has gone are known by it. */
export const isRentedName = (name: Name): boolean => /^Rented [1-9]\d*$/.test(name);
/** `older`: an older version typed it, and its project does not name it. By the rule of that version it stays away. */
export function rentOf(asks: Handed): ToRented | 'older' { const { rent, to_rented } = asksOn(asks, 'linux'); return to_rented ?? (rent === 'no' ? 'older' : rent); }
/** Only Linux is rented, so of a job with a way for each system that one counts. */
const expectedSeconds = (view: View, asks: Handed) => secondsOf(view, asksOn(asks, 'linux'));
const wantsLarge = (asks: Handed) => rentOf(asks) === 'large';
export const sizeFor = ({ rents }: Settings, asks: Handed): Size => wantsLarge(asks) && !rents?.no_large ? 'large' : 'default';
export const isSmall = (view: View, asks: Handed): boolean => asks.short || expectedSeconds(view, asks) < SMALL_SECONDS;

/** So short a share brings no computer while another one of its job runs. Until the computer has come up and prepared the code, the shares that run have mostly done it. */
const SHARE_SECONDS = 300;
export const isLeftToOthers = (view: View, job: Job): boolean => job.share !== undefined && (usualSeconds(view, asksOn(job.asks, 'linux')) ?? Infinity) < SHARE_SECONDS && isBesideOthers(view.line, job);

/** What a job can have there when nothing else runs. */
const roomIn = ({ memory_mb }: Sizes[Size]) => memory_mb - spareOf(memory_mb) - SYSTEM_MB;
/** Docker that does not work says something of the computer. When it did not on so many different ones, it is hardly chance. */
const NO_DOCKER_MOST = 3;
/** When the computer came that had this name at that moment. */
export const cameAt = ({ rents }: Settings, on: Name, at: number): number => Math.max(-Infinity, ...rents?.came.flatMap(({ name, from }) => name === on && from <= at ? [from] : []) ?? []);
/** What stands in the way on every rented computer. */
export function neverRented(view: View, job: Job): NeverRented | null {
  const { settings, settings: { rents } } = view;
  const { before } = job;
  const asks = asksOn(job.asks, 'linux');
  if (asks.system === 'macos' || asks.needs.arm) return 'needs-a-mac';
  if (isOwn(job)) return 'own-folder';
  // One that stays at home has no name here.
  if (asks.project === null) return 'card-says-no';
  // Asked before the card: whoever hands in such a job says of the card too that it may not go there.
  const its = rentOf(asks);
  if (its === 'no') return 'project-says-no';
  if (its === 'older') return 'older-version';
  if (its === 'unknown') return 'settings-unknown';
  if (its === 'packages') return 'brings-packages';
  if (its === 'client-file' || its === 'not-compared') return its;
  if (asks.may_go === 'home' || !asks.may_go.rented) return 'card-says-no';
  if (rents && !rents.lets.has(asks.mark)) return 'queue-card-says-no';
  if (asks.gpu) return 'gpu';
  if (asks.alone || asks.pair !== null) return 'needs-quiet';
  const ends = before.flatMap(({ on, end }) => end && isRentedName(on) && !('behind' in end) ? [end.how] : []);
  if (ends.includes('no-memory') || rents?.too_large.some(({ project, command }) => project === asks.project && command === asks.command)) return 'too-large';
  if (rents && (memoryFor(view, asks, true, { cores: coresThere(view, asks) }) ?? 0) > roomIn(rents.sizes[sizeFor(settings, asks)])) return 'too-large';
  if (ends.includes('lacks')) return 'lacks-there';
  if (ends.includes('not-prepared')) return 'not-prepared-there';
  if (ends.filter((how) => how === 'lost' || how === 'silent' || how === 'no-room').length >= 2) return 'lost-there';
  const noDocker = new Set(before.flatMap(({ on, end, given_at }) => end?.how === 'no-docker' && isRentedName(on) ? [`${on} ${cameAt(settings, on, given_at)}`] : []));
  if (noDocker.size >= NO_DOCKER_MOST) return 'no-docker-there';
  return rents?.in_vain.has(asks.mark) ? 'came-in-vain' : null;
}
/** The words that its project has written and those that it has met, compared as they stand: a pattern or a path is the same only as itself. */
const lackedBy = ({ settings }: View, job: Job): Name | undefined => programsOf(job, 'linux').find(({ name }) => settings.rents?.lacks.has(name))?.name;
/** What keeps a new one from being rented for it. One that is there may have the program all the same, and says so itself. */
export const noneComes = (view: View, job: Job): NeverRented | null => neverRented(view, job) ?? (lackedBy(view, job) === undefined ? null : 'lacks-there');
/** The same for whoever waits, as long as computers are rented. */
export const saysNever = (view: View, job: Job): NeverRented | null => view.settings.rents?.pays ? noneComes(view, job) : null;

/** Whether a job is over in time there: its limit before the computer goes, or what it mostly takes before the hour at which renting ends. */
export function isInTime(view: View, job: Job, goes_at: number, minutes: number): boolean {
  const { now, settings: { rents } } = view;
  const isHour = rents?.until != null && goes_at >= rents.until;
  return now.now + (isHour ? expectedSeconds(view, job.asks) * 1000 : minutes * MINUTE_MS) <= goes_at;
}
/** Cores that a job would get on a rented one with nothing else on it. */
export function coresThere(view: View, asks: Handed): number {
  const { line, settings } = view;
  const [most, any] = [settings.rents?.sizes[sizeFor(settings, asks)].cores ?? 1, line.computers[0]];
  return any ? Math.min(most, mostFor(view, asksOn(asks, 'linux'), { ...any, facts: { ...any.facts, cores: most, group: null } })) : most;
}
const waitsSince = ({ since, before }: Job) => Math.max(since, ...before.map(({ ended }) => ended ?? 0));
/** What a new one has to be paid for: the limit of the job, and the time until it begins. */
const paidMinutes = ({ settings }: View, { asks }: Job) => minutesFor(settings, asks, asks.typed_on) + ((asks.project === null ? undefined : settings.rents?.aside.get(asks.project)) ?? ASIDE_MINUTES);
const isPaid = (view: View, job: Job, when: 'now' | 'ever') => {
  const { now, settings } = view;
  const { rents } = settings;
  return rents?.pays != null && paidMinutes(view, job) <= rents.pays[when][sizeFor(settings, job.asks)]
    && (rents.until === null || now.now + (SMALL_SECONDS + expectedSeconds(view, job.asks)) * 1000 <= rents.until);
};
/** Seconds for which a job keeps all of a rented computer busy. */
const fills = (view: View, { asks }: Job) => expectedSeconds(view, asks) * coresThere(view, asks) / (view.settings.rents?.sizes[sizeFor(view.settings, asks)].cores ?? 1);
/** For how many seconds the small jobs that wait would keep a computer busy, for each project and size. Counted once for a look, because every one of them asks for it. */
export type Together = ReadonlyMap<string, number>;
const sharedBy = ({ settings }: View, { asks }: Job) => `${sizeFor(settings, asks)} ${asks.project ?? ''}`;
export function smallTogether(view: View): Together {
  const all = new Map<string, number>();
  for (const one of view.line.jobs) {
    if (!isWaiting(one) || !isSmall(view, one.asks) || noneComes(view, one)) continue;
    all.set(sharedBy(view, one), (all.get(sharedBy(view, one)) ?? 0) + fills(view, one));
  }
  return all;
}
/** No computer comes for a small job alone before it has waited for long. */
const isTooSmall = (view: View, job: Job, together: () => Together): boolean =>
  isSmall(view, job.asks) && view.now.awake - job.since < START.waits_ms && (together().get(sharedBy(view, job)) ?? 0) < START.busy_seconds;
const isComing = ({ settings }: View, { asks }: Job) => settings.rents?.comes.some(({ project, size }) => project === asks.project && size === sizeFor(settings, asks)) ?? false;
/**
 * Whether a computer that takes a job only when no other one does steps back for one that is to be rented. A promise is no computer, so
 * it holds for a short time only.
 */
export function isPromised(view: View, job: Job): boolean {
  if (noneComes(view, job) || isLeftToOthers(view, job)) return false;
  const waits = view.now.awake - waitsSince(job);
  return (waits < STEPS_ASIDE_MS && !isSmall(view, job.asks) && isPaid(view, job, 'now')) || (waits < ON_ITS_WAY_MS && isComing(view, job));
}
/** Whether a job that none of the others will ever take can still get a rented computer. */
export const mayBeRented = (view: View, job: Job): boolean => !noneComes(view, job) && (isPaid(view, job, 'ever') || isComing(view, job));

/** Of a run that was to have a large computer and has a usual one. */
export function smallerOf({ rents }: Settings, asks: Handed, { on }: Run): Smaller | null {
  if (!wantsLarge(asks) || rents?.there.get(on)?.size !== 'default') return null;
  const { cores, memory_mb } = rents.sizes.default;
  return { cores, memory_mb };
}

/** What a job hears of rented computers beside the reasons of those that are there: they came in vain, they lack a program, or none can ever be paid for it. */
export function noneRented(view: View, job: Job): readonly Reason[] {
  const { line, settings } = view;
  const { rents } = settings;
  const last = rents?.in_vain.get(job.asks.mark);
  if (last !== undefined) return line.computers.some(({ name }) => name === last) ? [] : [{ on: last, why: 'rented-in-vain' }];
  if (!rents?.pays || neverRented(view, job)) return [];
  const program = lackedBy(view, job);
  if (program !== undefined) return line.computers.some(({ name }) => rents.there.has(name)) ? [] : [{ on: freeName(line, []), why: 'lacks', program, least: null, has: null }];
  if (isComing(view, job)) return [];
  return paidMinutes(view, job) > rents.pays.ever[sizeFor(settings, job.asks)] ? [{ on: freeName(line, []), why: 'over-the-limit' }] : [];
}

/** What keeps a rented computer from a job that could go there. Nothing when none will ever be rented for it, or while it is too small for one. */
export function rentingFor(view: View, job: Job, together: () => Together): Renting | null {
  const stands = rentingOnceWaited(view, job);
  return stands !== 'comes' && isTooSmall(view, job, together) ? null : stands;
}
/** The same once it has waited for so long that one comes for it however short it is. */
export function rentingOnceWaited(view: View, job: Job): Renting | null {
  const { settings } = view;
  const { rents } = settings;
  if (!mayBeRented(view, job)) return null;
  if (isComing(view, job)) return 'comes';
  if (isLeftToOthers(view, job)) return null;
  const { pays, halts } = rents ?? { pays: null, halts: null };
  // Then no other one comes when one has ended either.
  if (halts === 'none-wanted') return null;
  if (!pays || halts) return halts;
  const minutes = paidMinutes(view, job);
  const isShort = (when: 'now' | 'day' | 'month') => minutes > pays[when][sizeFor(settings, job.asks)];
  return isShort('month') ? 'money-of-the-month' : isShort('day') ? 'money-of-the-day' : isShort('now') ? 'money-set-aside' : 'soon';
}

/** The last computer whose name can come back must have gone from the line. */
export const freeName = (line: Line, taken: readonly Name[]): Name => {
  for (let nth = 1; ; nth += 1) {
    const name = `Rented ${nth}` as Name;
    if (!taken.includes(name) && !line.computers.some((one) => one.name === name)) return name;
  }
};
