// Why one computer does not take a job, in a few words behind its name.
import { isTunedOut, rankOf, type Bar, type NeverRented } from '../../line/offers.ts';
import { KNOWS_VOLUMES } from '../../shared/domain/volumes.ts';
import { KNOWS_WAYS, QUEUE_KNOWS_WAYS, TYPED_KNOWS_WAYS } from '../../shared/domain/ways.ts';
import type { Reason } from '../../talk/offers.ts';
import { begun, BEHIND_FOLDER, called, gigabytes, joined, listed, many, sinceTime, untilTime } from './pieces.ts';

const [SHORT_MEMORY, NO_TOOLS, NOT_NOW, NO_VOLUMES] = ['has too little free memory', "lacks Apple's command line tools", 'does not take it now', 'has an older Engine Room, which knows no "volumes"'];
/** What stands among the programs of a job and is none: only an older version lacks it. */
const OLDER = new Map<string, string>([[KNOWS_VOLUMES, NO_VOLUMES], [KNOWS_WAYS, 'has an older Engine Room, which does not know "on" in lease.json'], [QUEUE_KNOWS_WAYS, 'gets no such job from this queue: an older Engine Room keeps it, which does not know "on" in lease.json'], [TYPED_KNOWS_WAYS, 'does not get it: the computer where it was typed has an older Engine Room, which does not know "on" in lease.json']]);
export const isOlder = (program: string): boolean => OLDER.has(program);
/** These are no lack of any computer, so each is said once. */
const SAID_ONCE = new Map<string, string>([[QUEUE_KNOWS_WAYS, 'the queue is kept by an older Engine Room, which does not know "on" in lease.json'], [TYPED_KNOWS_WAYS, 'this computer still runs an older Engine Room, which does not know "on" in lease.json']]);
const FOR_PERSON = "kept for the person's own work there";
export const ONLY_OWN = 'takes only its own jobs';
const BARS: Readonly<Record<Bar | 'gpu-busy' | 'group-waits' | 'with-its-pair' | 'needs-quiet' | 'kept-for-another' | 'no-jobs', string>> = {
  chip: 'has another processor', memory: 'has too little memory', docker: 'has no Docker that works', gpu: 'has no graphics card for jobs',
  'may-not-go': 'may not get this code', 'no-jobs': 'runs no jobs', 'no-tools': NO_TOOLS,
  'lost-twice': 'has lost this job twice', 'not-prepared': 'could not prepare the copy', 'takes-no-others': 'runs only what was typed on it',
  'rented-in-vain': 'was the second rented computer that came for this job and could not run it',
  'over-the-limit': 'would cost more for this job than the limit for rented computers allows',
  'old-version': 'has an older Engine Room', 'on-battery': 'is on battery', hot: 'is too hot', 'short-disk': 'has too little free disk',
  'just-back': 'was away and takes new jobs again two minutes after it came back',
  'group-waits': 'shares its processor with a silent computer', 'one-at-a-time': 'runs one job at a time', 'gpu-busy': 'has another job on its graphics card',
  'enough-of-others': 'has enough jobs from elsewhere', 'enough-copies': 'has enough jobs of this project', 'copy-in-use': 'has too little free disk for a second copy of this folder, and another job has the first',
  'only-landings': 'takes only landings now', 'others-can': 'takes a job only when no other computer can', 'went-silent': 'went silent twice with this job, so another computer is first', 'needs-quiet': 'cannot run this job beside what runs there', 'kept-for-another': 'is kept for a job that waits longer',
  'looks-for-program': 'still looks whether it has a program', 'looks-for-card': 'still looks whether it has a graphics card', 'code-on-its-way': 'waits for the code, which is not in the queue yet', 'queue-full': 'waits for the code, and the disk of the queue has no room to hand it out',
  'with-its-pair': 'did not run the other half of the pair', 'not-heard-yet': 'has not been heard yet',
};
export const NEVER_RENTED: Readonly<Record<NeverRented, string>> = {
  'needs-a-mac': 'it needs a Mac', 'project-says-no': 'its project says with "rent": false that this command cannot work there', 'too-large': 'it needs more memory than one has',
  'card-says-no': 'the card of its area does not allow it', 'own-folder': 'it runs in its own folder', gpu: 'it needs a graphics card', 'needs-quiet': 'it was typed with --alone or --pair',
  'lacks-there': 'a program that it needs is missing there', 'not-prepared-there': 'its copy could not be prepared there', 'lost-there': 'two runs there ended without a result',
  'no-docker-there': 'Docker did not work on three of them', 'came-in-vain': 'two came for it and could not run it',
  'queue-card-says-no': 'no card on the computer that keeps the queue allows it', 'older-version': 'the computer where it was typed, or the one that keeps the queue, has an Engine Room older than 0.9.5',
  'settings-unknown': `${BEHIND_FOLDER}, so nobody can tell which settings are its own`,
  'brings-packages': 'it runs with the packages from its folder, and those go to no rented computer', 'client-file': 'a client has a file of it too',
  'not-compared': 'nobody could look whether a client has files of it',
};
/** Why a job goes to no rented computer. A queue that is newer may say what this version does not know. */
export function neverRented(code: string | null | undefined, all: readonly { readonly why: string }[]): string | null {
  if (!code || !Object.hasOwn(NEVER_RENTED, code) || all.some(({ why }) => why === 'rented-in-vain')) return null;
  return `no rented computer takes it, because ${NEVER_RENTED[code as NeverRented]}`;
}
const GB = 1024;
type Card = { readonly needs_mb: number; readonly free_mb: number; readonly spare_mb: number; readonly guess: boolean };
const free = (mb: number) => mb < GB ? 'less than 1' : String(Math.floor(mb / GB));
/** What a job for the graphics card has to find, and what is there. */
const forCard = ({ needs_mb, free_mb, spare_mb, guess }: Card) =>
  `has ${free(free_mb)} GB of free memory, and this job for the graphics card needs ${Math.ceil(needs_mb / GB)}${guess ? ' (a guess, because nobody has measured it)' : ''}${spare_mb === 0 ? '' : ` and ${Math.ceil(spare_mb / GB)} more that stay free`}`;
const braked = (free_mb: number, since: number, now: number) => `has ${free(free_mb)} GB of free memory, and the brake for memory has let no new job start there${sinceTime(since, now)}`;
/** The same behind the name of a job in the status. */
export const waitsForCard = ({ needs_mb, free_mb, spare_mb, guess }: Card, on: string) =>
  `, waits for ${Math.ceil(needs_mb / GB)} GB of free memory on ${on}${guess ? ' (a guess)' : ''}${spare_mb === 0 ? '' : ` and ${Math.ceil(spare_mb / GB)} more that stay free`}, and ${free(free_mb)} GB ${free_mb < 2 * GB ? 'is' : 'are'} free`;
type HeldTo = { readonly jobs: number | null; readonly cores: number | null };
/** The bare code of a reason, as the status holds it. */
export type Bare = { readonly on: string | null; readonly why: Reason['why']; readonly tuned?: HeldTo | null; readonly until?: string | null; readonly because?: string; readonly kept_mb?: number | null; readonly alone?: Alone | null; readonly memory?: Card; readonly brake?: { readonly since: string; readonly free_mb: number }; readonly late?: { readonly until: string } };
type Alone = { readonly on: string | null; readonly number: string | number | null; readonly project: string | null; readonly since: string | number | null };
/** Which job wants nothing beside it, on this computer or on another one with the same processor. One that has not begun has the computer kept for it. */
function quietFor({ on, number, project, since }: Alone, here: string | null, now: number): string {
  const which = number === null ? 'a job of another computer' : `job ${number}${project === null ? '' : ` of ${project}`}`;
  const there = on === here ? '' : `shares its processor with ${on ?? 'another computer'}, which `;
  return since === null ? `${there}is kept for ${which}, which wants nothing beside it` : `${there}runs ${which} alone${sinceTime(typeof since === 'string' ? Date.parse(since) : since, now)}`;
}
const heldTo = ({ jobs, cores }: HeldTo) => `is held to ${[...jobs === null ? [] : [`${many(jobs, 'job')} at once`], ...cores === null ? [] : [`${many(cores, 'core')} for jobs`]].join(' and to ')} by computers.json`;
/** Beside a job, whether it needs the processor or the graphics card. */
const noCores = (until: string | number | null | undefined, now: number) => `gives no cores to jobs${untilTime(until, now)}, by computers.json`;
/** Only cores are missing there, and no limit that a person has set. */
export const isFull = ({ why, tuned }: Pick<Bare, 'why' | 'tuned'>): boolean => why === 'cores' && !tuned;
const lateThere = (until: number, now: number) => `begins nothing new${untilTime(until, now)} at the latest, because T3 answers late there`;
/** The one name that is said is that of the computer whose T3 it is. One that the reader may not see is only beside this one. */
export const t3Late = ({ on }: Pick<Bare, 'on'>, late: { readonly on: string | null; readonly until: number }, now: number) =>
  `T3 ${late.on === null ? `beside ${name(on)}` : `on ${late.on}`} answers late, so nothing new begins ${late.on === null || late.on === on ? 'there' : `on ${name(on)}`}${untilTime(late.until, now)} at the latest`;
/** A person keeps a project off that computer. Whoever reads of the job knows its project, and the status does not repeat it. */
const keptOff = (project: string | null, until: string | number | null | undefined, why: string | null | undefined, now: number) => `takes no job of ${project ?? 'its project'}${untilTime(until, now)}${why == null ? '' : ` ("${why}")`}`;
function because(reason: Exclude<Reason, { why: 'system' }>, now: number): string {
  switch (reason.why) {
    case 'cores': return reason.tuned ? heldTo(reason.tuned) : `has fewer than ${many(reason.needs, 'free core')}`;
    case 'busy-beside': {
      const { free, needs, uses, of, spare } = reason;
      if (reason.late) return lateThere(reason.late.until, now);
      const more = spare === 0 ? '' : ` and ${spare === 1 ? 'one more stays' : `${spare} more stay`} free for it`;
      return `has ${needs === 1 ? 'no free core' : `${free || 'none'} of the ${needs} free cores that this job needs`}, because work outside the queue uses ${uses} of its ${of}${more}`;
    }
    case 'short-memory': {
      const { free_mb: some, needs_mb: needs, kept_mb: kept, card, brake } = reason;
      if (brake && some !== null) return braked(some, brake.since, now);
      const why = kept === null ? '' : `, because ${kept < GB ? 'some of it is' : gigabytes(kept)} ${FOR_PERSON}`;
      if (card && some !== null && needs !== null) return `${forCard({ needs_mb: needs, free_mb: some, ...card })}${why}`;
      return some === null || needs === null || some >= needs ? `${SHORT_MEMORY}${why}` : `has ${free(some)} GB of free memory and this job needs ${Math.ceil(needs / GB)}${why}`;
    }
    case 'only-own-jobs': return `${ONLY_OWN}, because ${reason.free_mb < 1024 ? '' : 'only '}${gigabytes(reason.free_mb)} free there`;
    case 'no-jobs': return reason.tuned ? noCores(reason.tuned.until, now) : BARS['no-jobs'];
    case 'out': return `is out of the queue${sinceTime(reason.since, now)}`;
    case 'kept-off': return keptOff(reason.project, reason.until, reason.because, now);
    case 'silent': return reason.since === null ? 'is silent' : `has been silent${sinceTime(reason.since, now)}`;
    case 'group-waits': return reason.head === null ? BARS['group-waits'] : `waits for ${reason.head}, which shares its processor and is silent`;
    case 'lacks': return OLDER.get(reason.program) ?? `lacks ${reason.program}${reason.least === null ? '' : ` ${reason.least} or newer`}${reason.has === null ? '' : ` (it has ${reason.has})`}`;
    case 'no-tools': return `${NO_TOOLS} ("xcode-select --install" there brings them)`;
    case 'needs-quiet': case 'kept-for-another': return reason.alone ? quietFor(reason.alone, reason.on, now) : BARS[reason.why];
    case 'other': return NOT_NOW;
    default: return BARS[reason.why];
  }
}
/** The same without the numbers. */
export function barely({ on, why, program, tuned, kept_mb, alone, memory, brake, until, because: said, late }: Bare & { readonly program: string | null }, now: number): string {
  if (alone) return quietFor(alone, on, now);
  switch (why) {
    case 'no-jobs': return tuned ? noCores(until, now) : BARS['no-jobs'];
    case 'cores': return tuned ? heldTo(tuned) : 'has too few free cores';
    case 'busy-beside': return late ? lateThere(Date.parse(late.until), now) : 'has too few free cores beside work outside the queue';
    case 'short-memory': return brake ? braked(brake.free_mb, Date.parse(brake.since), now) : memory ? forCard(memory) : kept_mb ? `${SHORT_MEMORY}, because some is ${FOR_PERSON}` : SHORT_MEMORY;
    case 'system': return 'has another system than the job needs';
    case 'out': return 'is out of the queue';
    case 'kept-off': return keptOff(null, until, said, now);
    case 'silent': return 'is silent';
    case 'lacks': return OLDER.get(program ?? '') ?? `lacks ${program ?? 'a program'}`;
    case 'only-own-jobs': return ONLY_OWN;
    case 'other': return NOT_NOW;
    // The form of the status comes from the queue, and a newer one may name what this version does not know.
    default: return Object.hasOwn(BARS, why) ? BARS[why] : NOT_NOW;
  }
}
export const name = (on: string | null): string => on ?? 'this computer';
/** The brakes for memory that hold a job back. */
export const brakesOf = (all: readonly Reason[]) => all.flatMap((one) => one.why === 'short-memory' && one.brake ? [one.brake] : []);
/** A system alone says nothing to whoever does not know what the job needs. Those with the other one stand together, behind the rest. */
export const otherSystem = (on: readonly (string | null)[], has: 'linux' | 'macos'): string =>
  `${listed(on.map(name))} ${on.length === 1 ? 'runs' : 'run'} ${called(has)}, and the job needs ${called(has === 'linux' ? 'macos' : 'linux')}`;
const saidOnce = (one: Reason) => one.why === 'lacks' ? SAID_ONCE.get(one.program) : undefined;
export function reasons(all: readonly Reason[], now: number): string {
  const rest = joined([...new Set(all.flatMap((one) => saidOnce(one) ?? [])), ...all.flatMap((one) => one.why === 'system' || saidOnce(one) ? [] : [`${name(one.on)} ${because(one, now)}`])]);
  const systems = (['linux', 'macos'] as const).flatMap((has) => { const on = all.flatMap((one) => one.why === 'system' && one.has === has ? [one.on] : []); return on.length ? [otherSystem(on, has)] : []; });
  return [...rest ? [rest] : [], ...systems].map((one, at) => at ? begun(one) : one).join('. ');
}

/** A computer that this job was never meant for is no news beside one that will take it. */
const NEVER_MEANT: readonly Reason['why'][] = ['system', 'may-not-go', 'no-jobs'];
/** What stands in the way beside too few free cores, which has a sentence of its own. When nothing is left to wait for, all of it. */
export function beside<T extends Omit<Bare, 'brake'>>(all: readonly T[]): readonly T[] {
  const waitsForNone = all.every((one) => rankOf(one) > 3);
  const news = all.filter((one) => !isFull(one) && !NEVER_MEANT.includes(one.why) || (waitsForNone && isTunedOut(one)));
  return news.length || all.some(isFull) ? news : all;
}
