// Decides what is rented, for how long and with which money. It reaches nothing.
import { START, type AtRented, type Rentable, type Rents } from '../../line/offers.ts';
import type { Mark, Name } from '../../shared/domain/texts.ts';
import { dayOf, monthOf } from './money.ts';
import { asideFor, MINUTE_MS, noMoneyFor, paysFor, type NoMoney } from './bill.ts';
import type { Around, Computer, Does, Happened, NoStarts, NotDone, Order, Sees, State, Step, Tuning } from './state.ts';

/** One that has not spoken after so long is given back. */
const COMES_UP_MS = 10 * MINUTE_MS;
/** After so long the list of the service shows a computer whose answer was lost, or there is none. */
const SHOWS_MS = 2 * MINUTE_MS;
/** So long nobody says the same to the service once more. */
export const AGAIN_MS = 30_000;
/** One that stands empty for so long, though jobs wait that it could take, is not worth its money. */
const IDLE_MS = 2 * MINUTE_MS;
/**
 * So long one stays that nobody needs. A minute of it costs little, and the service allows so many starts within 24 hours and no more. When
 * fewer than `STARTS_FEW` of them are left it stays for the longer time.
 */
const [STAYS_MS, STAYS_LONG_MS, STARTS_FEW] = [15 * MINUTE_MS, 30 * MINUTE_MS, 50];
/** No more than so long ahead is an empty one paid for that stays by the tuning, so that the money is there for jobs, and a lower limit soon holds. */
const PAID_AHEAD_MS = 10 * MINUTE_MS;
/** One that the service is told to end is mostly gone by then. After that it is there until its time is over. */
const LEAVES_MS = MINUTE_MS;
/** So long a job can take a little longer than its limit to end. */
const ENDS_MS = MINUTE_MS;
/** So many in a row that never came up or ran nothing, and only each half hour one more is tried. */
const [FAILED_MOST, STOPPED_MS] = [5, 30 * MINUTE_MS];
/** After so many lists without it there was never one. */
const UNSEEN_MOST = 2;
/** For a job for which so many came in vain no other one is rented. */
const IN_VAIN_MOST = 2;
/** By so many of the last ones of a project it is known how long one needs. */
const TOOK_MOST = 3;
const DAY_MS = 86_400_000;
const TOO_LARGE_MS = 14 * DAY_MS;
/** Longer than the longest month, so that no sum loses anything. */
const WENT_MS = 32 * DAY_MS;

export const isComing = ({ phase }: Computer) => phase === 'asked' || phase === 'rented';
const only = (state: State, called: string, change: (one: Computer) => Computer): State => ({ ...state, computers: state.computers.map((one) => one.called === called ? change(one) : one) });
const goes = (one: Computer): Computer => one.phase === 'goes' ? one : { ...one, phase: 'goes', again_at: 0 };
/** It takes nothing new. */
const givesUp = (one: Computer): Computer => isComing(one) ? goes(one) : { ...one, phase: 'empties' };
const gone = (state: State, { called, name, asked_at, per_minute }: Computer, to: number): State => ({
  ...state, computers: state.computers.filter((one) => one.called !== called), went: [...state.went, { called, name, from: asked_at, to: Math.max(asked_at, to), per_minute }],
});
const neverCame = (state: State, called: string): State => ({ ...state, computers: state.computers.filter((one) => one.called !== called) });

/** One more did not come up, or ran nothing. The next is tried after a while, and that grows. */
function failed(state: State, now: number): State {
  const count = state.failed + 1;
  const isOver = count >= FAILED_MOST;
  return {
    ...state, failed: count, pause: { until: now + (isOver ? STOPPED_MS : 2 ** (count - 1) * MINUTE_MS), starts: false },
    stopped: isOver ? state.stopped ?? { why: 'does-not-start', since: now } : state.stopped,
  };
}
/** It goes, and has failed when it never ran anything, unless that was because of the job. */
const lost = (state: State, one: Computer, at: AtRented | undefined, now: number): State => one.ran || one.phase === 'goes' || (at?.spared_at ?? -Infinity) >= one.asked_at ? state : failed(state, now);
/** The first job began there. */
function begun(state: State, one: Computer, at: number): State {
  const { project } = one;
  const [mine, others] = [state.took.filter((its) => its.project === project), state.took.filter((its) => its.project !== project)];
  return {
    ...only(state, one.called, (old) => ({ ...old, ran: true })), failed: 0, stopped: state.stopped?.why === 'does-not-start' ? null : state.stopped,
    took: [...others, ...mine.slice(1 - TOOK_MOST), { project, minutes: Math.max(1, Math.ceil((at - one.asked_at) / MINUTE_MS)) }],
  };
}
const isInVain = ({ in_vain }: State, mark: Mark) => in_vain.some(({ job, times }) => job === mark && times >= IN_VAIN_MOST);
const isFor = ({ project, size }: Computer) => (job: Rentable) => job.project === project && job.size === size && job.not === null;
/** When a job would be over that begins there now. */
const overAt = (state: State, one: Computer, { minutes }: Rentable, now: number) => before(now + (minutes + preparesOn(state, one)) * MINUTE_MS, state.until);
/** The jobs that it could take if more of its time were paid. */
const lackMoney = (state: State, one: Computer, at: AtRented | undefined, { waits }: Sees, now: number) =>
  waits.filter((job) => at?.waits.includes(job.mark) && overAt(state, one, job, now) > one.paid_until).map(({ mark }) => mark);
/** Nothing runs there, and money keeps each job from it that it could take. */
const isShort = (state: State, one: Computer, at: AtRented | undefined, sees: Sees, now: number) =>
  one.phase === 'up' && one.idle_since !== null && at !== undefined && !at.runs && at.waits.length > 0 && lackMoney(state, one, at, sees, now).length === at.waits.length;
/** It stands there and can take none of the jobs for which one like it is rented. What only lacked money did not bring it in vain. */
function inVain(state: State, one: Computer, sees: Sees, now: number): State {
  const at = sees.rented.get(one.name);
  const others = [...at?.no_docker ?? [], ...lackMoney(state, one, at, sees, now)];
  const marks = sees.waits.filter(isFor(one)).map(({ mark }) => mark).filter((mark) => !others.includes(mark));
  return { ...state, in_vain: [
    ...state.in_vain.filter(({ job }) => !marks.includes(job)), ...marks.map((job) => ({ job, times: (state.in_vain.find((its) => its.job === job)?.times ?? 0) + 1, on: one.name, at: now })),
  ] };
}
const refused = (state: State, now: number): State => state.stopped?.why === 'refuses-key' ? state : { ...state, stopped: { why: 'refuses-key', since: now } };
const answered = (state: State): State => state.stopped?.why === 'refuses-key' ? { ...state, stopped: null } : state;

/** It is written down who switched it only when that changes something. */
function ordered(state: State, order: Order, by: 'person' | 'program', now: number): State {
  const next = orderedNow(state, order);
  return next.on === state.on ? next : { ...next, switched: { on: next.on, by, since: now } };
}
function orderedNow(state: State, order: Order): State {
  const again = { stopped: null, failed: 0, in_vain: [], lacks: [], pause: state.pause?.starts ? state.pause : null };
  switch (order.do) {
    // The first limit is the word with which a person lets renting begin.
    case 'limit': return { ...state, ...again, no_large_at: null, limits: order.limits, on: state.on || state.limits === null };
    case 'on': return { ...state, ...again, on: true, until: order.until };
    case 'size': return { ...state, wanted: order.most };
    case 'off': return { ...state, on: false, until: null, computers: state.computers.map((one) => order.now || isComing(one) ? goes(one) : one.phase === 'up' ? { ...one, phase: 'empties' } : one) };
  }
}

/** While all work is paused an empty one would cost money for nothing, unless the tuning says how long it stays. One that works goes when its last job is over. */
const halted = (state: State, sees: Sees, { emptyMinutes }: Tuning): State => emptyMinutes !== null ? state : state.computers.reduce((next, one) => isComing(one) || (one.phase === 'up' && !sees.rented.get(one.name)?.runs) ? only(next, one.called, givesUp) : next, state);
/** So many at once: what a person has said, and otherwise the tuning. */
export const mostOf = ({ wanted }: State, { most, shut }: Around['tuning']): number => shut ? 0 : wanted ?? most;
/** Those above the number of a person or of the tuning take nothing new: first those on their way, then the empty ones, then those that would go first. */
function shrunk(state: State, most: number, sees: Sees): State {
  const rank = (one: Computer) => isComing(one) ? 0 : sees.rented.get(one.name)?.runs ? 2 : 1;
  const stays = state.computers.filter(({ phase }) => phase !== 'goes' && phase !== 'empties');
  return stays.toSorted((a, b) => rank(a) - rank(b) || a.paid_until - b.paid_until).slice(0, Math.max(0, stays.length - most))
    .reduce((next, { called }) => only(next, called, givesUp), state);
}

const before = (at: number, until: number | null) => Math.min(at, until ?? Infinity);

/** It has a place for jobs, or will have, and none is there for it. */
const isEmpty = (one: Computer, { waits }: Sees) => isComing(one) ? !waits.some(isFor(one)) : one.phase === 'up' && one.idle_since !== null && one.passed_since === null;
/** Until then an empty one stays when nobody else needs its place or its money. */
function staysUntil({ starts_left }: State, { emptyMinutes }: Tuning, since: number): number {
  if (emptyMinutes !== null) return emptyMinutes === 0 ? Infinity : since + emptyMinutes * MINUTE_MS;
  return since + (starts_left !== null && starts_left < STARTS_FEW ? STAYS_LONG_MS : STAYS_MS);
}

/** What a computer lacks is true of each that begins from the same, until one of them has it. */
function lackingNow({ lacks, computers }: State, { rented }: Sees, from: Name | null, now: number): State['lacks'] {
  const known = lacks.filter((one) => now - one.at < DAY_MS && (from === null || one.from === from));
  if (from === null) return known;
  const all = computers.flatMap((one) => one.from === from && !isComing(one) ? rented.get(one.name)?.programs ?? [] : []);
  const isThere = (program: Name) => all.some(({ name, version }) => name === program && version !== null);
  const news = new Set(all.flatMap(({ name }) => isThere(name) || known.some(({ program }) => program === name) ? [] : [name]));
  return [...known.filter(({ program }) => !isThere(program)), ...[...news].map((program) => ({ program, from, at: now }))];
}
/** The line hears of it with its next look only. */
const withoutLacking = (sees: Sees, { lacks }: State): Sees => lacks.length === 0 ? sees
  : { ...sees, waits: sees.waits.map((job) => job.not === null && job.programs.some((name) => lacks.some(({ program }) => program === name)) ? { ...job, not: 'lacks-there' } : job) };

/** Where one that is there or on its way stands now. `from`: what a new one would begin from. */
function aged(state: State, one: Computer, at: AtRented | undefined, sees: Sees, from: Name | null, { now, tuning }: Around): State {
  const put = (its: Partial<Computer>) => only(state, one.called, (old) => ({ ...old, ...its }));
  const end = () => only(state, one.called, goes);
  // One that was good and had nothing to do has not failed, and of one that empties it is counted already.
  const isGood = one.phase === 'empties' || (one.phase === 'up' && one.idle_since !== null && one.passed_since === null) || isShort(state, one, at, sees, now);
  const isOver = (next: State) => sees.listens || isGood ? next : lost(next, one, at, now);
  if (now >= one.paid_until) return isOver(gone(state, one, one.paid_until));
  if (one.phase === 'goes') return state;
  if (now >= one.goes_at) return isOver(end());
  if (sees.listens) return state;
  if (isComing(one)) {
    if (at?.speaks) return put({ phase: 'up', idle_since: now, passed_since: now, unseen: null });
    if (now - one.asked_at >= COMES_UP_MS) return failed(end(), now);
    return state;
  }
  if (!at?.speaks) return lost(end(), one, at, now);
  if (!one.ran && at.begun_at !== null && at.begun_at >= one.asked_at) state = begun(state, one, at.begun_at);
  if (at.runs) return one.idle_since === null ? state : put({ idle_since: null, passed_since: null });
  // What was given to it a moment ago would be lost, so it gets nothing new first, and goes with the next look.
  if (one.phase === 'empties') return end();
  const mayTake = at.waits.length > 0 || (at.looks_for_docker && !one.ran);
  if (mayTake && (one.passed_since === null || now - one.passed_since < IDLE_MS)) return one.idle_since === null || one.passed_since === null ? put({ idle_since: one.idle_since ?? now, passed_since: now }) : state;
  // One from another picture says nothing of the next one.
  const isOld = from !== null && one.from !== null && one.from !== from;
  const hasFailed = !one.ran && (at.failed_at ?? -Infinity) >= one.asked_at;
  if (isShort(state, one, at, sees, now) && !hasFailed) return inVain(put({ phase: 'empties' }), one, sees, now);
  if (mayTake || hasFailed || sees.waits.some(isFor(one))) return lost(isOld ? put({ phase: 'empties' }) : inVain(put({ phase: 'empties' }), one, sees, now), one, at, now);
  const since = one.idle_since ?? now;
  if (now >= staysUntil(state, tuning, since)) return put({ phase: 'empties' });
  return one.idle_since === null || one.passed_since !== null ? put({ idle_since: since, passed_since: null }) : state;
}

/** For the first job there the minutes are set aside already. */
const preparesOn = (state: State, { project, ran }: Computer) => ran ? asideFor(state, project) : 0;
/** Until when money has to be set aside for what runs there, or for the next job that could. Nothing when the time does for that. */
function needed(state: State, one: Computer, at: AtRented | undefined, sees: Sees, now: number): { readonly to: number; readonly job: Mark | null } | null {
  if (one.phase !== 'up' && one.phase !== 'empties') return null;
  const next = one.phase === 'up' ? sees.waits.find(({ mark, cores }) => at?.waits.includes(mark) && cores <= at.free) : undefined;
  const least = Math.max(at?.lasts_ms ? before(now + at.lasts_ms, state.until) : 0, next ? overAt(state, one, next, now) : 0);
  return least <= one.paid_until ? null : { to: before(least + ENDS_MS, state.until), job: next?.mark ?? null };
}
const setsAside = (state: State, { called }: Computer, to: number): State => only(state, called, (old) => ({ ...old, paid_until: to, again_at: 0 }));
function canStay(state: State, one: Computer, to: number, now: number): boolean {
  const others: State = { ...state, computers: state.computers.filter(({ called }) => called !== one.called) };
  // Beside what it has cost and what is set aside for it already.
  const mine: State = { ...others, went: [...others.went, { called: one.called, from: one.asked_at, to: now, per_minute: one.per_minute }] };
  return noMoneyFor(mine, now, to, one.per_minute) === null;
}
/** Sets more money aside for the jobs of one that is there. */
function longer(state: State, one: Computer, at: AtRented | undefined, sees: Sees, now: number): State {
  const to = needed(state, one, at, sees, now)?.to;
  return to !== undefined && canStay(state, one, to, now) ? setsAside(state, one, to) : state;
}
/** The same for an empty one, when all that jobs need is set aside. */
function stayed(state: State, one: Computer, sees: Sees, { now, tuning }: Around): State {
  if (!isEmpty(one, sees) || one.idle_since === null) return state;
  const last = before(staysUntil(state, tuning, one.idle_since) + ENDS_MS, state.until);
  const to = tuning.emptyMinutes === null ? last : Math.min(last, now + PAID_AHEAD_MS);
  // The service hears of more time only when half of it is over, and not with each look.
  if (to < last && one.paid_until - now > PAID_AHEAD_MS / 2) return state;
  return to > one.paid_until && canStay(state, one, to, now) ? setsAside(state, one, to) : state;
}

/** Until when an empty one stays that the tuning keeps, when nobody else needs it, and whether the money ends its stay. */
export function endOfStay(state: State, one: Computer, since: number, { now, tuning }: Around): { readonly until: number | null; readonly money_ends: boolean } {
  const ends = before(staysUntil(state, tuning, since), state.until);
  if (one.paid_until < Math.min(ends, now + PAID_AHEAD_MS) && !canStay(state, one, Math.min(ends, now + PAID_AHEAD_MS), now)) return { until: one.paid_until, money_ends: true };
  return { until: ends === Infinity ? null : ends, money_ends: false };
}

type Next = { readonly job: Rentable & { readonly project: NonNullable<Rentable['project']> }; readonly to: number };
/** Those that take jobs, or will. */
const working = ({ computers }: State) => computers.filter(({ phase }) => phase !== 'goes' && phase !== 'empties');
const isOf = (project: Name | null) => (one: Computer) => one.project === project;
/** Of each project the first job that another computer would help, whatever stands in the way. */
function helped(state: State, sees: Sees, { now, offer, tuning }: Around, most: number): readonly Next[] {
  const all = new Map<Name, Next>();
  /** For how many seconds the small jobs without a place would keep a computer busy. */
  const small_seconds = new Map<string, number>();
  const places = working(state).map((one) => {
    const at = sees.rented.get(one.name);
    // What one that has just come can take shows with the next look.
    const isNew = isComing(one) || (!one.ran && !at?.runs);
    return { takes: ({ project, size, mark }: Rentable) => project === one.project && size === one.size && (isNew || (at?.waits.includes(mark) ?? false)), free: isComing(one) ? offer.sizes[one.size].cores : at?.free ?? 0, soon: isComing(one) ? offer.sizes[one.size].cores : at?.soon ?? 0, small_seconds: 0 };
  });
  for (const job of sees.waits) {
    const { mark, project, not, cores, small, others_can, waits_seconds, minutes, expected_seconds, size } = job;
    if (not !== null || project === null || all.has(project) || isInVain(state, mark)) continue;
    // Small ones go one after the other onto one computer, for as long as another one would be worth its start.
    const seconds = small ? expected_seconds * cores / offer.sizes[size].cores : 0;
    const place = places.find((one) => one.takes(job) && (small ? one.soon >= cores && one.small_seconds + seconds <= START.busy_seconds : one.free >= cores));
    if (place) { if (small) place.small_seconds += seconds; else { place.free -= cores; place.soon -= cores; } continue; }
    if (others_can && waits_seconds < tuning.waitSeconds) continue;
    if (small && waits_seconds * 1000 < START.waits_ms) {
      const [its, sum] = [`${project} ${size}`, seconds + (small_seconds.get(`${project} ${size}`) ?? 0)];
      small_seconds.set(its, sum);
      if (sum < START.busy_seconds) continue;
    }
    const aside = asideFor(state, project);
    if (state.until !== null && now + aside * MINUTE_MS + expected_seconds * 1000 > state.until) continue;
    // One that no day could ever pay stands in nobody's way.
    if ((minutes + aside) * offer.sizes[size].per_minute > most) continue;
    all.set(project, { job: { ...job, project }, to: before(now + (minutes + aside) * MINUTE_MS, state.until) });
  }
  return [...all.values()];
}
const mostToPay = ({ limits }: State) => Math.min(limits?.day ?? 0, limits?.month ?? 0);
/**
 * The next job for which a computer is to be rented, whatever stands in the way: of the project that has the fewest, and among equals the
 * one that stands first. `most`: what one may cost, when that is not the limit.
 */
export const nextToRent = (state: State, sees: Sees, around: Around, most = mostToPay(state)): Next | undefined => inTurn(state, sees, around, most)[0];
function inTurn(state: State, sees: Sees, around: Around, most: number): readonly Next[] {
  const count = ({ job: { project } }: Next) => working(state).filter(isOf(project)).length;
  return helped(state, sees, around, most).toSorted((a, b) => count(a) - count(b));
}
/** Another one stands there for it, for as long as it is paid. */
const comeFor = (one: Computer, { job: { project, size }, to }: Next, { now, offer }: Around): Computer => ({ ...one, project, size, per_minute: offer.sizes[size].per_minute, asked_at: now, paid_until: to });
/**
 * An empty one stands in nobody's way: it goes when its place or its money is what keeps a job from the time that it needs on a computer that
 * is there, or from another computer. One beside which only jobs wait that lack money goes for a job of its own project, so that not each of
 * several keeps the money from the others. No more go than are needed, those first that have been empty for the longest time.
 */
function yields(state: State, sees: Sees, around: Around): State {
  const { now, offer } = around;
  const longest = (some: readonly Computer[]) => some.toSorted((a, b) => (a.idle_since ?? now) - (b.idle_since ?? now));
  const empty = longest(state.computers.filter((one) => isEmpty(one, sees)));
  const short = longest(state.computers.filter((one) => isShort(state, one, sees.rented.get(one.name), sees, now)));
  const [first] = [...empty, ...short];
  if (!first) return state;
  type Want = { /** The computer that is to stay for longer. */ readonly on: Computer | null; readonly job: Mark | null; readonly fits: (its: State) => boolean; readonly gets: (its: State) => State };
  const wants: Want[] = [
    ...state.computers.flatMap((one) => {
      const its = needed(state, one, sees.rented.get(one.name), sees, now);
      return its ? [{ on: one, job: its.job, fits: (then: State) => canStay(then, one, its.to, now), gets: (then: State) => setsAside(then, one, its.to) }] : [];
    }),
    // Without a start left nothing would come in its place.
    ...(state.starts_left === 0 ? [] : inTurn(state, sees, around, mostToPay(state))).map((next) => ({
      on: null, job: next.job.mark, fits: (its: State) => whyNot(its, next.to, offer.sizes[next.job.size].per_minute, around) === null, gets: (its: State) => ({ ...its, computers: [...its.computers, comeFor(first, next, around)] }),
    })),
  ];
  // Those that go already, with nothing on them, are gone in a moment.
  let then = state.computers.filter(({ phase, name, ends_since }) => phase === 'goes' ? now - (ends_since ?? now) < LEAVES_MS : phase === 'empties' && !sees.rented.get(name)?.runs).reduce((its, one) => gone(its, one, now), state);
  const going: Computer[] = [];
  const stays = new Set<Computer>();
  const served = new Set<Mark>();
  for (const { on, job, fits, gets } of wants) {
    // Several can wait for the same job, and one of them is enough.
    if ((on && going.includes(on)) || (job && served.has(job))) continue;
    const may = [...empty, ...on ? short.filter(({ project }) => project === on.project) : []].filter((one) => one !== on && !stays.has(one) && !going.includes(one));
    let [without, many] = [then, 0];
    for (; !fits(without) && many < may.length; many += 1) without = gone(without, may[many] as Computer, now);
    if (!fits(without)) continue;
    then = gets(without);
    going.push(...may.slice(0, many));
    if (on) stays.add(on);
    if (job) served.add(job);
  }
  return going.reduce((its, { called }) => only(its, called, givesUp), state);
}
/**
 * When all that are wanted are there, a project with several gives one up for each that has none and has waited: of those that have been
 * worth their start the one that can be empty first. It stays and costs until its jobs are over, so nothing is given up when the money
 * or the hour would let no other one come by then.
 */
function shared(state: State, sees: Sees, around: Around): State {
  const { now, tuning } = around;
  const works = working(state);
  // Without a start left nothing would come in its place.
  if (state.starts_left === 0 || state.computers.length < mostOf(state, tuning)) return state;
  // Beside the money only the number may be in the way now.
  const halt = whyNot({ ...state, wanted: Infinity }, now, 0, around);
  if (halt !== null && !NO_MONEY.includes(halt)) return state;
  const up = works.filter(({ phase }) => phase === 'up');
  const many = ({ project }: Computer) => up.filter(isOf(project)).length;
  const lasts = ({ name }: Computer) => sees.rented.get(name)?.lasts_ms ?? 0;
  const one = up.filter((its) => many(its) > 1 && now - its.asked_at >= START.stays_ms).toSorted((a, b) => many(b) - many(a) || lasts(a) - lasts(b))
    .find((its) => isFollowed(state, its, sees, { ...around, now: now + lasts(its) + ENDS_MS }));
  return one ? only(state, one.called, (old) => ({ ...old, phase: 'empties' })) : state;
}
const NO_MONEY: readonly (WhyNot | null)[] = ['money-set-aside', 'money-of-the-day', 'money-of-the-month'];
/** Whether another project gets a computer at the moment `later.now`, when this one has gone. By then each of the others can have begun one more job, and those that go already have been followed too. */
function isFollowed(state: State, one: Computer, sees: Sees, later: Around): boolean {
  const works = working(state);
  const without = helped(state, sees, later, mostToPay(state)).filter(({ job }) => job.waits_seconds * 1000 >= START.waits_ms && !works.some(isOf(job.project)));
  const leaving = state.computers.length - works.length;
  const next = without[leaving];
  if (!next) return false;
  const price = ({ job: { size } }: Next) => later.offer.sizes[size].per_minute;
  const stays = state.computers.map((its) => {
    const more = its !== one && works.includes(its) ? Math.max(0, ...sees.waits.filter(isFor(its)).map(({ minutes }) => minutes * MINUTE_MS + ENDS_MS)) : 0;
    return { ...its, paid_until: Math.max(its.paid_until, before(later.now + more, state.until)) };
  });
  const then: State = { ...state, computers: stays };
  const come = without.slice(0, leaving).map((its) => comeFor(one, its, later));
  const left: State = { ...then, wanted: Infinity, computers: [...then.computers, ...come] };
  return whyNot(gone(left, one, later.now), next.to, price(next), later) === null;
}
/** `over-the-limit`: the next job may cost more than a whole day or month. */
export type WhyNot = 'over-the-limit' | 'off' | 'unknown-money' | 'stopped' | 'starts-of-the-day' | 'pause' | 'most-at-once' | NoMoney;
/** What stands in the way of one more. */
export function whyNot(state: State, to: number, per_minute: number, { now, tuning }: Around): Exclude<WhyNot, 'over-the-limit'> | null {
  const { on, limits, listed_at, billed, stopped, pause, computers } = state;
  if (!on || !limits) return 'off';
  // With none wanted no pause ends in a try. A refused key is still to be told, because nobody can end a computer with it.
  if (state.wanted === 0 && stopped?.why !== 'refuses-key') return 'most-at-once';
  if (stopped && (stopped.why === 'refuses-key' || now < (pause?.until ?? 0) || computers.some(({ ran }) => !ran))) return 'stopped';
  if (listed_at === null || billed === null) return 'unknown-money';
  if (pause && now < pause.until) return pause.starts ? 'starts-of-the-day' : 'pause';
  if (computers.length >= mostOf(state, tuning)) return 'most-at-once';
  return noMoneyFor(state, now, to, per_minute);
}

function time(before: State, { sees: seen, mark, from }: Extract<Happened, { what: 'time' }>, around: Around): Step {
  const { now, offer } = around;
  let state: State = {
    ...before, went: before.went.filter(({ to }) => now - to < WENT_MS),
    too_large: [...before.too_large.filter(({ at, project, command }) => now - at < TOO_LARGE_MS && !seen.passed?.some((one) => one.project === project && one.command === command)), ...seen.too_large.filter((one) => !before.too_large.some(({ project, command }) => project === one.project && command === one.command)).map((one) => ({ ...one, at: now }))],
    in_vain: before.in_vain.filter(({ at }) => now - at < TOO_LARGE_MS),
  };
  state = { ...state, lacks: lackingNow(state, seen, from, now) };
  const sees = withoutLacking(seen, state);
  if (state.until !== null && now >= state.until) state = ordered(state, { do: 'off', now: true }, 'program', now);
  for (const one of state.computers) state = aged(state, one, sees.rented.get(one.name), sees, from, around);
  if (!sees.listens && sees.paused) state = halted(state, sees, around.tuning);
  if (!sees.listens) state = shrunk(state, mostOf(state, around.tuning), sees);
  if (!sees.listens) {
    const given = yields(state, sees, around);
    // One with a job is given up only when no empty one goes in its place.
    state = given === state ? shared(state, sees, around) : given;
  }
  for (const one of state.computers) state = longer(state, one, sees.rented.get(one.name), sees, now);
  const next = sees.listens || sees.paused ? undefined : nextToRent(state, sees, around);
  let come: Computer | undefined;
  if (next) {
    const { job: { project, size }, to } = next;
    const { per_minute } = offer.sizes[size];
    if (whyNot(state, to, per_minute, around) === null) {
      come = { called: mark, name: sees.taken(state.computers.map(({ name }) => name)), project, size, per_minute, asked_at: now, paid_until: to, goes_at: to, phase: 'asked', idle_since: null, passed_since: null, ends_since: null, again_at: 0, ran: false, unseen: 0, from };
      state = { ...state, computers: [...state.computers, come] };
    }
  }
  for (const one of state.computers) state = stayed(state, one, sees, around);
  const does: Does[] = [];
  for (const one of state.computers) {
    if (now < one.again_at) continue;
    if (one.phase === 'goes') does.push({ do: 'end', called: one.called });
    else if (!isComing(one) && one.goes_at < one.paid_until) does.push({ do: 'longer', called: one.called, goes_at: one.paid_until });
    else continue;
    state = only(state, one.called, (old) => ({ ...old, again_at: now + AGAIN_MS, ends_since: old.phase === 'goes' ? old.ends_since ?? now : null }));
  }
  if (come) does.push({ do: 'rent', one: come });
  return { state, does };
}

/** Told as the end of the starts of today only when the service names that window. No start comes free later than a day from now. */
const fullUntil = ({ full, frees_at }: NoStarts, now: number): State['pause'] =>
  ({ until: frees_at === null || frees_at > now + DAY_MS ? now + STOPPED_MS : Math.max(frees_at, now + AGAIN_MS), starts: full === 'day' });

function rented(state: State, called: string, how: Extract<Happened, { what: 'rented' }>['how'], now: number): State {
  const one = state.computers.find((its) => its.called === called);
  if (!one) return state;
  if (typeof how === 'object') return { ...neverCame(state, called), pause: fullUntil(how, now) };
  switch (how) {
    case 'done': return only(state, called, (old) => ({ ...old, unseen: null, ...old.phase === 'asked' ? { phase: 'rented' } : { again_at: 0 } }));
    // The list says later whether it is there.
    case 'could not ask': return state;
    case 'refuses-key': return refused(neverCame(state, called), now);
    case 'no-large': return { ...neverCame(state, called), no_large_at: now };
    case 'no-starts': return { ...neverCame(state, called), pause: fullUntil({ full: null, frees_at: null }, now) };
    case 'not-there': case 'no-room': return failed(neverCame(state, called), now);
  }
}
const isNotDone = (some: unknown): some is NotDone => typeof some === 'string';

/** It takes renting and what has just happened, and gives back the new state and what the service is to be told after that is kept. */
export function step(state: State, happened: Happened, around: Around): Step {
  const { now } = around;
  const says = (next: State): Step => ({ state: next, does: [] });
  switch (happened.what) {
    case 'time': return time(state, happened, around);
    case 'ordered': return says(ordered(state, happened.order, 'person', now));
    case 'rented': {
      const { called, how } = happened;
      // The answer can come after the queue has given it up, and nobody else would end it.
      return { state: rented(state, called, how, now), does: how === 'done' && !state.computers.some((one) => one.called === called) ? [{ do: 'end', called }] : [] };
    }
    case 'longer': {
      const one = state.computers.find(({ called }) => called === happened.called);
      if (!one) return says(state);
      if (happened.how === 'done') return says(only(state, one.called, (old) => ({ ...old, goes_at: Math.min(old.paid_until, Math.max(old.goes_at, happened.goes_at)) })));
      return says(happened.how === 'not-there' ? only(state, one.called, goes) : happened.how === 'refuses-key' ? refused(state, now) : state);
    }
    case 'ended': {
      const one = state.computers.find(({ called }) => called === happened.called);
      if (!one || happened.how === 'could not ask' || happened.how === 'no-starts' || happened.how === 'no-room') return says(state);
      // The service can forget one that still costs money, so until its time is over it counts as there.
      return says(happened.how === 'refuses-key' ? refused(state, now) : happened.how === 'not-there' ? state : gone(state, one, now));
    }
    case 'listed': {
      const { all, asked_at } = happened;
      if (isNotDone(all)) return says(all === 'refuses-key' ? refused(state, now) : state);
      const strange = all.filter(({ called }) => !state.computers.some((one) => one.called === called));
      // One that was ended a moment ago can still stand there.
      const isKnown = strange.every(({ called }) => state.went.some((one) => one.called === called));
      let next = answered({ ...state, listed_at: isKnown ? now : null, unread: state.unread && stillUnread({ ...state.unread, lists: isKnown ? state.unread.lists + 1 : 0 }, asked_at) });
      for (const one of state.computers) {
        const its = all.find(({ called }) => called === one.called);
        if (its) next = only(next, one.called, (old) => ({ ...old, unseen: null, phase: old.phase === 'asked' ? 'rented' : old.phase }));
        if (its || one.unseen === null || asked_at - one.asked_at < SHOWS_MS) continue;
        // A list that names it later has it ended all the same, and then it counts.
        if (one.unseen + 1 >= UNSEEN_MOST) next = gone(next, one, one.asked_at);
        else next = only(next, one.called, (old) => ({ ...goes(old), unseen: old.unseen === null ? null : old.unseen + 1 }));
        if (one.phase === 'asked') next = failed(next, now);
      }
      next = { ...next, went: next.went.map((one) => one.from === one.to && strange.some(({ called }) => called === one.called) ? { ...one, to: now } : one) };
      return { state: next, does: strange.map(({ called }) => ({ do: 'end', called })) };
    }
    case 'spent': {
      const { said } = happened;
      if (isNotDone(said)) return says(said === 'refuses-key' ? refused(state, now) : state);
      const { billed } = state;
      state = { ...state, starts_left: said.starts_left ?? null };
      // An end of the month that it has named is not gone a moment later.
      if (billed?.ends_at != null && said.ends_at === null) return says(state);
      // The service can tell an old sum, and no month becomes cheaper.
      const isSame = billed !== null && isSameEnd(billed.ends_at, said.ends_at) && monthOf(billed.at, said.ends_at).from === monthOf(now, said.ends_at).from;
      const spent = isSame ? Math.max(billed.spent, said.spent) : said.spent;
      const { from } = dayOf(now);
      // Its first word about the end can mean another month than that of the calendar, so what it says then has not grown.
      const isFirst = billed === null || (billed.ends_at === null && said.ends_at !== null);
      const grown = state.grown?.from === from ? { from, spent: state.grown.spent + (isFirst ? 0 : spent - (isSame ? billed.spent : 0)) } : { from, spent: 0 };
      return says({ ...answered(state), billed: { spent, ends_at: said.ends_at, at: now }, grown });
    }
  }
}

/** The same holds as for a request that nobody heard: a list can be old, and a computer can still be on its way. */
const stillUnread = (unread: NonNullable<State['unread']>, asked_at: number) => unread.lists >= UNSEEN_MOST && asked_at - unread.since >= SHOWS_MS ? null : unread;
/** One that moves by less than a day is no other month. */
const isSameEnd = (one: number | null, other: number | null) => one === other || (one !== null && other !== null && Math.abs(one - other) < DAY_MS);

function haltsNow(state: State, around: Around): Rents['halts'] {
  const why = whyNot(state, around.now, 0, around);
  if (why === 'most-at-once' && mostOf(state, around.tuning) === 0) return 'none-wanted';
  return why === 'starts-of-the-day' || why === 'most-at-once' ? why : why === 'pause' || why === 'unknown-money' || why === 'stopped' ? 'service-pauses' : null;
}
/** What the line hears before each of its moves. */
export function rentsFor(state: State, around: Around): Omit<Rents, 'lets'> | null {
  if (state.limits === null && state.computers.length === 0) return null;
  const { offer: { sizes } } = around;
  return {
    sizes, until: state.until, too_large: state.too_large, lacks: new Set(state.lacks.map(({ program }) => program)), no_large: state.no_large_at !== null && around.now < dayOf(state.no_large_at).to, pays: paysFor(state, around), halts: haltsNow(state, around),
    in_vain: new Map(state.in_vain.flatMap(({ job, on }) => isInVain(state, job) ? [[job, on]] : [])), aside: new Map(state.took.map(({ project }) => [project, asideFor(state, project)])),
    there: new Map(state.computers.filter(({ phase }) => phase !== 'goes').map((one) => [one.name, { project: one.project, size: one.size, takes: one.phase !== 'empties', goes_at: one.goes_at, prepares: preparesOn(state, one) }])),
    came: [...state.went.flatMap(({ name, from }) => name ? [{ name, from }] : []), ...state.computers.map(({ name, asked_at }) => ({ name, from: asked_at }))],
    comes: state.computers.filter(isComing).map(({ project, size }) => ({ project, size })),
  };
}
/** What is to be asked of the service now: soon while it is not known what became of a computer, and else now and then. */
export function asksFor(state: State, now: number): { readonly list_every: number; readonly spent_every: number } | null {
  if (state.limits === null && state.computers.length === 0 && !state.unread) return null;
  const isUnsure = state.listed_at === null || state.unread !== null || state.computers.some(({ unseen, asked_at }) => unseen !== null && now - asked_at >= MINUTE_MS);
  return { list_every: isUnsure ? AGAIN_MS : 10 * MINUTE_MS, spent_every: state.billed === null || state.stopped ? MINUTE_MS : 10 * MINUTE_MS };
}
