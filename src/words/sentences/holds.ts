// The one sentence of a job that waits: what it waits for, when it is likely to begin, and what whoever waits can do.
import { isTooBig, rankOf } from '../../line/offers.ts';
import type { Reason, State } from '../../talk/offers.ts';
import { isBehind, isForRented, isRentedOn, ofRented, type OfRented } from '../domain/holds.ts';
import { isOlder, name, NEVER_RENTED, reasons, t3Late } from './because.ts';
import { atTime, called, listed, many, sinceTime, untilTime } from './pieces.ts';

type Waits = Extract<State, { what: 'waits' }>;
type Why<W extends Reason['why']> = Extract<Reason, { why: W }>;
const GB = 1024;
const free = (mb: number) => mb < GB ? 'less than 1' : String(Math.floor(mb / GB));
const aJob = (number: string | null | undefined) => number ? `job ${number}` : 'another job';

const GOES_ON = 'Go on with other work; this command ends with the result';
/** An hour stands here only when the queue can foresee it. Numbers that the reader may not see are left out. */
export function ending({ starts }: Waits, now: number): string {
  if (!starts || starts.at < now) return `When it begins is not known. ${GOES_ON}`;
  const after = starts.after.filter((number) => number !== null);
  const jobs = after.length && after.length === starts.after.length ? `, after ${after.length === 1 ? 'job' : 'jobs'} ${listed(after)}` : '';
  return `Likely to begin ${atTime(starts.at, now).replace(/at (?=\d+:)/, 'at about ')}${jobs}. ${GOES_ON}`;
}

const RENTED_OFF = (of: string) => ` Rented computers are off: the money of ${of} is used up.`;
const RENTING: Readonly<Partial<Record<OfRented, string>>> = {
  comes: ' A rented computer is on its way for it.', soon: ' Otherwise a rented computer comes for it.', 'service-pauses': ' The renting service starts no computer just now.',
  'starts-of-the-day': ' The renting service starts no more computers today.', 'money-set-aside': ' Nothing more is rented until a rented computer has ended.',
  full: ' The rented computers that are on are full.', 'money-of-the-day': RENTED_OFF('today'), 'money-of-the-month': RENTED_OFF('this month'),
};
/** What holds the rented ones stands behind the reason of the others. */
function rents(state: Waits, reason: Reason | null): string {
  const of = ofRented(state, reason);
  if ((of === 'money-of-the-day' || of === 'money-of-the-month') && isRentedOn(state.reasons)) return ` Nothing more is rented: the money of ${of === 'money-of-the-day' ? 'today' : 'this month'} is used up.`;
  return of === null ? '' : RENTING[of] ?? ` No rented computer may take it, because ${NEVER_RENTED[of as keyof typeof NEVER_RENTED]}.`;
}

const isPlain = (one: Reason): one is Why<'cores'> => one.why === 'cores' && rankOf(one) === 1;
const BEHIND: Readonly<Record<string, string>> = { 'only-landings': 'takes only landings', 'others-can': 'computes last', 'went-silent': 'went silent twice with this job' };
function forCores({ reasons: all, place, after, lone }: Waits, { needs }: Why<'cores'>): string {
  const those = all.filter(isPlain).filter((one) => one.needs === needs);
  const same = those.every((one) => one.free === those[0]?.free);
  const have = same ? `${listed(those.map(({ on }) => name(on)))} ${those.length === 1 ? 'has' : 'have'} ${those[0]?.free || 'none'}`
    : listed(those.map((one, at) => `${name(one.on)}${at ? '' : ' has'} ${one.free || 'none'}`));
  const before = place > 1 ? ` ${many(place - 1, 'job is', 'jobs are')} before it.` : lone && after !== null ? ` Job ${after} is before it.` : '';
  const behind = all.filter(({ why }) => Object.hasOwn(BEHIND, why)).map(({ on, why }) => ` ${name(on)} ${BEHIND[why]}.`).join('');
  return `waits for free cores: it needs ${needs}, and ${have}.${before}${behind}`;
}
function heldTo({ on, needs, free: some, tuned, ceiling }: Why<'cores'>): string {
  if (tuned?.jobs != null && tuned.cores === null) return `waits: ${name(on)} may run no more than ${many(tuned.jobs, 'job')} at once, and it does now.`;
  if (!ceiling) return `waits: jobs may use no more than ${many(tuned?.cores ?? 0, 'core')} of ${name(on)}, and too few of them are free.`;
  const { idle, most, used } = ceiling;
  return `waits: ${name(on)} has ${many(idle, 'free core')}, but jobs may use no more than ${most} there, and ${some === 0 && used >= most ? 'they do now' : `they use ${used} now, while it needs ${needs}`}.`;
}
function forMemory({ on, needs_mb: needs, free_mb: some, kept_mb: kept, card, brake }: Why<'short-memory'>, number: string, isAll = true): string {
  const its = name(on);
  if (brake) return `waits for memory: ${its} has ${some === null ? 'too little' : `${free(some)} GB`} left, and no new job begins there until more is free, for ${brake.minutes === 30 ? 'half an hour' : many(brake.minutes, 'minute')} at most.`;
  const beside = card?.spare_mb ? ` and ${Math.ceil(card.spare_mb / GB)} more that stay free` : '';
  const short = card?.has_mb == null ? null : `for the graphics card it needs ${Math.ceil((needs ?? 0) / GB)} GB${beside}, and ${its} has ${Math.floor(card.has_mb / GB)} GB in all.`;
  if (short) return !isAll ? `waits: ${short}` : `can never begin on ${its}: ${short} Take a smaller model, and change the words of the command with it, because the queue knows by them what a job needs. Withdraw this one: lease cancel ${number}`;
  if (needs === null || some === null || some >= needs + (card?.spare_mb ?? 0)) return `waits for memory: ${its} has too little to give.`;
  return `waits for memory: it needs ${Math.ceil(needs / GB)} GB${beside}, and ${its} has ${free(some)} to give.${kept ? " Some is kept for the person's own work there." : ''}`;
}

export const KIND = { any: 'a computer', linux: 'a computer with Linux', macos: 'a Mac' } as const;
function forOneThatIsAway(state: Waits, reason: Reason, now: number): string {
  const { number, reasons: all, system, left_out } = state;
  const back = `${rents(state, reason)} No longer needed: lease cancel ${number}`;
  // A rented one that ends its work, or makes room for another, can take the job too.
  const or = ofRented(state, reason) === 'money-set-aside' ? ' or a rented computer is free' : '';
  // Of one that may not take the job, or that was left out, nobody says here whether it is on.
  if (!left_out && all.every(({ why }) => why === 'silent' || (why === 'system' && system !== 'any'))) return `waits for ${KIND[system]}, and none is on. It begins by itself when one is back${or}.${back}`;
  const its = name(reason.on);
  if (reason.why === 'group-waits') {
    const { head } = reason;
    return head === null ? `waits for ${its}, which shares its processor with a computer that cannot be heard now. It begins by itself when that one is heard again${or}.${back}`
      : `waits for ${head}, which shares its processor with ${its} and is not on. It begins by itself when ${head} is back${or}.${back}`;
  }
  const how = reason.why === 'out' ? `is out of the queue${sinceTime(reason.since, now)}` : reason.why === 'just-back' ? 'has just come back and takes new jobs two minutes later' : 'is not on';
  return `waits for ${its}, which ${how}. It begins by itself when ${its} ${reason.why === 'just-back' ? 'takes jobs again' : 'is back'}${or}.${back}`;
}
const BROKEN: Readonly<Record<string, string>> = { docker: 'Docker does not work there', 'no-tools': "Apple's command line tools are missing there", 'old-version': 'it has an older Engine Room' };
function toMend(state: Waits, reason: Reason): string | null {
  const [{ on, why }, rented] = [reason, rents(state, reason)];
  const its = name(on);
  const until = (says: string) => rented ? `${says}.${rented}` : says;
  if (why === 'on-battery') return until(`waits: ${its} runs on battery. It begins when ${its} is plugged in`);
  if (why === 'hot') return until(`waits: ${its} is too hot. It begins when ${its} has cooled down`);
  if (why === 'short-disk' || why === 'only-own-jobs') return `waits: the disk of ${its} is nearly full. Somebody has to make room there.${rented}`;
  if (!Object.hasOwn(BROKEN, why)) return null;
  const isOnly = !state.left_out && state.renting === null && state.reasons.every((one) => one.on === on || rankOf(one) >= 7);
  return `waits${isOnly ? `: only ${its} can run it` : ` for ${its}`}, and ${BROKEN[why]}. Whoever looks after ${its} has to mend it${state.left_out ? '' : '; tell the person if nobody does'}.${rented}`;
}

function comesFirst({ comes_first: first }: Waits): string {
  if (first?.what === 'queue') return 'waits for the queue, which has given it to a computer and does not answer now.';
  return first?.number ? `waits for job ${first.number}, the landing of its project that is before it.` : 'waits for another landing of its project, which is before it.';
}
/** Nobody has said what it lacks, so it hears at least where it stands. */
const itsTurn = ({ place, lone, after }: Waits) => place > 1 ? `waits for its turn: ${many(place - 1, 'job is', 'jobs are')} before it.`
  : lone && after !== null ? `waits for its turn: job ${after} is before it.` : 'waits for its turn, and it is next.';

/** All computers that its project keeps off, those with the same word together. */
function keptOff(all: readonly Reason[], now: number): string {
  const those = all.filter((one): one is Why<'kept-off'> => one.why === 'kept-off');
  return listed([...Map.groupBy(those, ({ until, because }) => JSON.stringify([until, because])).values()].map((its, at) => {
    const [{ project, until, because } = { project: null, until: null, because: null }] = its;
    return `${at ? '' : `${project} keeps off `}${listed(its.map(({ on }) => name(on)))}${untilTime(until, now)}: "${because}"`;
  }));
}
/** Without the way it ends: what stands behind the name of the job. `open`: whoever waits is told to go on with other work. */
function held(state: Waits, reason: Reason | null, now: number): { readonly says: string; readonly open: boolean } {
  const open = (says: string) => ({ says, open: true });
  const whole = (says: string) => ({ says, open: false });
  if (state.aside) return whole(`is set aside: Engine Room has a fault in itself that this job meets, so it gets no place. All other jobs go on. It is tried again from time to time, and when the queue gets another version or its computers change. Until then withdraw it: lease cancel ${state.number}. Somebody has to report the fault: lease check, on the computer that keeps the queue, says where it is`);
  if (state.paused) return whole(`waits: all work is paused${untilTime(state.paused.until, now)}. It begins by itself when work goes on. No longer needed: lease cancel ${state.number}`);
  if (isBehind(state, reason)) return open(comesFirst(state));
  const rented = rents(state, reason);
  if (!reason) {
    const isWell = state.renting === 'soon' || state.renting === 'comes';
    return open(state.renting === null ? `${itsTurn(state)}${rented}` : `waits for a rented computer${state.renting === 'comes' ? ', which is on its way' : ''}.${isWell ? '' : rented}`);
  }
  if (isForRented(reason)) return open(`waits for a rented computer, and those that are on are full.${rented}`);
  const { on, why } = reason;
  const its = name(on);
  const pair = state.reasons.find((one): one is Why<'with-its-pair'> => one.why === 'with-its-pair' && one.pair === on);
  if (pair && rankOf(reason) <= 2) return open(`waits for ${its}, where the other measurement of the pair ran.${rented}`);
  switch (why) {
    case 'cores': return open((isPlain(reason) ? forCores(state, reason) : heldTo(reason)) + rented);
    case 'one-at-a-time': return open(`waits: ${its} runs one job at a time now, and ${state.lone && state.place === 1 && state.after !== null ? aJob(state.after) : 'one'} runs there.${rented}`);
    case 'enough-of-others': return open(`waits: ${its} already runs as many jobs of other computers as it takes.${rented}`);
    case 'enough-copies': return open(`waits: ${its} already runs as many jobs of its project as one project may have there.${rented}`);
    case 'kept-for-another': return open(`waits: ${reason.alone ? `${its} is kept for ${aJob(reason.by ?? reason.alone.number)}, which may have nothing beside it` : `the next cores of ${its} are for ${aJob(reason.by)}, which is before it`}.${rented}`);
    case 'busy-beside': return reason.late ? open(`waits: ${t3Late(reason, reason.late, now)}.${rented}`) : open(`waits: other programs use ${reason.uses} of the ${many(reason.of, 'core')} of ${its}.${rented}`);
    case 'short-memory': if (!isTooBig(reason)) return open(forMemory(reason, state.number) + rented); break;
    case 'gpu-busy': return open(`waits for the graphics card of ${its}.${reason.by ? ` Job ${reason.by} has it.` : ' Another job has it.'}${rented}`);
    case 'copy-in-use': return open(`waits: the disk of ${its} has no room for a second copy of its folder, and another job has the first.${rented}`);
    case 'needs-quiet': return open(reason.alone ? `waits: ${aJob(reason.alone.number)} on ${reason.alone.on ?? 'the same processor'} measures time, and nothing may run beside it.${rented}`
      : state.alone ? `waits until nothing else runs on ${its}, because it was typed with --alone.${rented}` : `waits: a job on ${its} measures time, and nothing may run beside it.${rented}`);
    case 'code-on-its-way': return whole('waits until its code has reached the queue');
    case 'queue-full': return open('waits until the disk of the queue has room to hand out its code.');
    case 'looks-for-program': case 'looks-for-card': case 'not-heard-yet': return whole(`waits until ${its} has said what it can run`);
    case 'out': case 'silent': case 'group-waits': case 'just-back': return whole(forOneThatIsAway(state, reason, now));
    case 'kept-off': return open(`waits for ${KIND[state.system]}. ${keptOff(state.reasons, now)}.${rented}`);
    case 'no-jobs': if (reason.tuned) return open(`waits: ${reasons([reason], now)}.${rented}`); break;
    default: { const mends = toMend(state, reason); if (mends) return whole(mends); }
  }
  // To give it up is good advice only when nothing else can take it.
  if (reason.why === 'short-memory' && state.renting === null) return state.left_out ? open(forMemory(reason, state.number, false)) : whole(forMemory(reason, state.number));
  if (state.renting === 'soon' || state.renting === 'comes') return open(`waits: ${reasons(state.reasons, now)}.${state.renting === 'soon' ? ' A rented computer comes for it.' : rented}`);
  // It keeps its place all the same: a computer that can run it may still come.
  return open(`waits${state.left_out ? '' : ', and no computer can run it now'}: ${reasons(state.reasons, now)}.${rented}`);
}
export function waitsForOne(state: Waits, reason: Reason | null, now: number): string {
  const { says, open } = held(state, reason, now);
  return `job ${state.number} ${says}${open ? ` ${ending(state, now)}` : ''}`;
}
/** The same for whoever stops waiting: without what they could do meanwhile. */
export const whatItWaitsFor = (state: Waits, reason: Reason | null, now: number): string => `job ${state.number} ${held(state, reason, now).says.replace(/\.$/, '')}`;

type Never = Why<'system' | 'lacks'> | Reason;
const LACKS: Readonly<Record<string, string>> = { chip: 'it needs an ARM processor, and no computer has one', memory: 'it needs more memory than any computer has', gpu: 'it needs a graphics card, and no computer has one for jobs' };
/** Why nobody can ever run it, when it is one thing for all of them. */
export function neverRuns(all: readonly Never[], now: number): string {
  const those = all.filter(({ why }) => why !== 'may-not-go');
  const [first] = those;
  if (!first) return 'no computer may run it';
  if (those.every((one) => one.why === first.why)) {
    if (first.why === 'system') return `it needs ${called(first.has === 'linux' ? 'macos' : 'linux')}, and no computer has it`;
    if (first.why === 'lacks' && !isOlder(first.program) && those.every((one) => one.why === 'lacks' && one.program === first.program)) return `it needs ${first.program}${first.least === null ? '' : ` ${first.least} or newer`}, and no computer has it`;
    if (Object.hasOwn(LACKS, first.why)) return LACKS[first.why] ?? '';
  }
  return reasons(those, now);
}
