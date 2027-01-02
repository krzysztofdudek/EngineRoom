import type { Name } from '../../shared/domain/texts.ts';
import type { Status } from '../../telling/offers.ts';
import type { OwnJob } from '../../talk/offers.ts';
import type { Says } from '../domain/says.ts';
import { shownOf } from '../domain/typed.ts';
import { barely, beside, isFull, neverRented, ONLY_OWN, waitsForCard } from './because.ts';
import { heldAlone, isAllPaused, PAUSED, avoidLines, firstLine, modeOf, noCoresLines, pauseLine } from './by-hand.ts';
import { faultIn, WAITS_TO_CHANGE } from './begin.ts';
import { areFree, atTime, called, clock, dayAfter, gigabytes, inGigabytes, joined, listed, long, many, placed, quoted, sharesOver, sinceTime } from './pieces.ts';
import { money, rentedLine, runLines } from './rented.ts';
import { whyNotIn } from './waiting.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;
type Group = Status['groups'][number];
type Runs = Group['runs'][number];
type Waits = Status['waiting'][number];

/** The jobs that were typed here, by their numbers. */
type OwnJobs = ReadonlyMap<string, OwnJob>;
const placeOf = ({ number, project }: Runs | Waits, own: OwnJobs) => {
  const mine = own.get(String(number));
  const shown = shownOf(mine?.whole ?? null);
  if (mine) return ` ${mine.folder}${shown === null ? '' : ` "${shown}"`}`;
  return project === null ? '' : ` ${project}`;
};
const titleOf = ({ number, title }: Runs | Waits, own: OwnJobs) => title ?? own.get(String(number))?.title ?? null;
const job = (one: Runs | Waits, own: OwnJobs, now: number) => {
  const title = titleOf(one, own);
  return `job ${one.number} of ${one.typed_on}${title === null ? '' : ` "${title}"`}${placeOf(one, own)} since ${clock(Date.parse(one.since))}${dayAfter(one.since, now)}`;
};
const others = (jobs: number) => jobs === 1 ? 'one job of another computer' : `${jobs} jobs of other computers`;

/** The computer where the fewest are missing. An older queue tells no numbers. */
function lacksCores({ reasons, why: whole }: Waits): string | null {
  if (whole === 'after-other-work') return null;
  const [soon] = reasons.flatMap(({ needs_cores: needs, free_cores: some, ...one }) => isFull(one) && needs != null && some != null ? [{ on: one.on, needs, some }] : []).sort((a, b) => a.needs - a.some - (b.needs - b.some));
  return soon ? `, needs ${many(soon.needs, 'free core')} on ${soon.on}, and ${soon.some === 0 ? 'none is' : soon.some === 1 ? '1 is' : `${soon.some} are`} free` : null;
}
const SET_ASIDE = ', set aside, because Engine Room has a fault in itself that it meets';
function waitsFor(one: Waits): string {
  if (one.set_aside) return SET_ASIDE;
  const { why, on, system, gpu } = one;
  // It has a computer with that system already, and only memory is missing there.
  const card = why === 'no-free-memory' && on !== null ? one.reasons.find((its) => its.on === on && its.memory)?.memory : undefined;
  if (card && on !== null) return waitsForCard(card, on);
  const brake = why === 'no-free-memory' && on !== null ? one.reasons.find((its) => its.on === on && its.brake)?.brake : undefined;
  if (brake && on !== null) return `, waits until the brake for memory lets jobs start on ${on} again`;
  if (why === 'no-free-memory') return on !== null && one.reasons.some((its) => its.on === on && its.kept_mb) ? `, waits for memory on ${on}, which is kept for the person's own work there` : `, waits for free memory${on === null ? '' : ` on ${on}`}`;
  const cores = lacksCores(one);
  if (cores !== null) return cores;
  if (system !== 'any') return `, waits for a computer with ${called(system)}`;
  switch (why) {
    case 'no-free-cores': case 'no-free-mac': return gpu ? ', waits for a free graphics card' : one.reasons.some(({ tuned, alone }) => tuned || alone) && !one.reasons.some(isFull) ? ', waits for a place' : ', waits for free cores';
    case 'one-computer-only': return on === null ? ', waits for the only computer that can run it' : `, waits for ${on}`;
    case 'after-other-work': return ', waits for the jobs before it';
    case 'needs-quiet': return ', waits until nothing else runs';
    case 'starts-now': return ', starts now';
    case 'nobody-takes-work': return one.reasons.some((its) => its.why === 'others-can') ? ', waits for another computer' : ', and no computer takes work now';
    case null: return '';
  }
}
/** Computer by computer, so that a person sees what they could do about it. */
function inTheWay({ reasons, why, on }: Waits, now: number): string {
  const all = beside(reasons).filter((one) => why !== 'no-free-memory' || one.why !== 'short-memory' || (on === null && (one.kept_mb || one.memory || one.brake)));
  return all.length ? ` (${joined(all.map((one) => `${one.on} ${barely(one, now)}`))})` : '';
}
function notRented({ never_rented, not_rented, reasons }: Waits): string {
  const why = neverRented(never_rented ?? not_rented, reasons);
  return why === null ? '' : `; ${why}`;
}
const LIMITED: Readonly<Record<NonNullable<Group['limits']>[number], string>> = {
  'short-memory': 'short of memory', 'short-disk': 'short of disk', 'on-battery': 'on battery', hot: 'too hot', 'only-landings': 'only landings now', 'one-at-a-time': 'one job at a time',
};
/** The computers of a group share the disk. When one of them is not shown, the number may be its own, and nobody says one. */
function onlyOwn({ only_own_jobs, computers, hidden }: Group): readonly string[] {
  if (!only_own_jobs) return [];
  const free = Math.min(...computers.map(({ disk_free_mb }) => disk_free_mb ?? Infinity));
  return [hidden.computers || free === Infinity ? ONLY_OWN : `${ONLY_OWN}: ${gigabytes(free)} free`];
}
/** With one of these it takes no job, so its card is not called free. */
const CLOSED: readonly NonNullable<Group['limits']>[number][] = ['short-memory', 'short-disk', 'on-battery', 'hot'];
const brakeLines = ({ name, memory_brake: memory, last_resort: last }: Group, now: number): readonly string[] => [
  ...!memory ? [] : [`${name ?? 'a computer of another area'}: ${memory.free_mb < 1024 ? '' : 'only '}${memory.trial ? `${gigabytes(memory.free_mb)} free of its memory. The brake for memory is on trial, so jobs still start there`
    : `${gigabytes(memory.free_mb).replace(/ (is|are)$/, ' of its memory $1')} free. The brake for memory has let no new job start there${sinceTime(Date.parse(memory.since), now)}`}`],
  ...!last ? [] : [`${name ?? 'a computer of another area'}: a job was ended ${atTime(Date.parse(last.at), now)} as a last resort, because ${last.memory_free_mb < 1024 ? '' : 'only '}${inGigabytes(last.memory_free_mb)} of memory and ${inGigabytes(last.disk_free_mb)} of the disk were free. It held ${inGigabytes(last.held_mb)} of memory`],
];
/** The jobs on a graphics card, and the cards that are free. They stand beside those on the cores. */
function cardLines({ name, computers, runs, hidden: { gpu_jobs = 0 }, held, limits }: Group, own: OwnJobs, now: number): string[] {
  const those = runs.filter(({ gpu }) => gpu);
  const silent = computers.filter((one) => one.gpu === 'works' && !those.some(({ on }) => on === one.name));
  // Several with one processor share its card, so all of them say that it works, and nobody knows for which one.
  const untold = silent.length > gpu_jobs ? [] : silent;
  const elsewhere = gpu_jobs - untold.length;
  const isShort = !!limits?.some((one) => CLOSED.includes(one));
  const isOut = (name: Name) => !!held?.some(({ on }) => !on || on.includes(name));
  return [
    ...those.map((one) => `${computers.some((its) => its.name === one.on) ? one.on : name ?? 'a computer of another area'} gpu: ${one.state === 'starts' ? 'starts' : 'runs'}${one.on_system ? ` on ${called(one.on_system)}` : ''}: ${job(one, own, now)}`),
    ...untold.map((one) => `${one.name} gpu: runs: ${others(1)}`),
    ...elsewhere > 0 ? [`${name ?? 'a computer of another area'} gpu: runs: ${others(elsewhere)}`] : [],
    ...computers.filter(({ name: its, gpu, state }) => gpu === 'free' && !isShort && !isOut(its) && state !== 'silent' && state !== 'asleep').map((one) => `${one.name} gpu: free`),
  ];
}
function groupLines(form: Status, group: Group, own: OwnJobs, now: number): string[] {
  const { cores, given, limits, computers, hidden } = group;
  const [runs, jobs] = [group.runs.filter(({ gpu }) => !gpu), hidden.jobs - (hidden.gpu_jobs ?? 0)];
  const name = group.name ?? 'a computer of another area';
  const alone = computers.length === 1 ? computers[0] : undefined;
  const away = computers.filter(({ state }) => state === 'silent' || state === 'asleep').map((one) => `${alone ? '' : `${one.name} `}${one.state}${sinceTime(one.since === null ? null : Date.parse(one.since), now)}`);
  const kept = heldAlone(form, group).map(({ why, until, on }) => `${on ? `${on.length ? listed(on) : 'a computer of another area'} ` : ''}out of the queue${until === null ? '' : ` until ${clock(Date.parse(until))}`}${why === null ? '' : ` ("${why}")`}`);
  const notes = [...away, ...kept, ...modeOf(group, now), ...onlyOwn(group), ...(limits ?? []).map((one) => LIMITED[one])];
  const isNamed = (on: Name | null) => on !== group.name && computers.some((one) => one.name === on);
  const front = `${name} cpu${given ? ` (${given} of ${many(cores, 'core')} given)` : ''}: `;
  const isHere = (on: Name | null) => computers.some((one) => one.name === on);
  /** The shares of a job that run on computers of this group. Their job stands where its first one runs. */
  const sharesHere = ({ shares }: Runs) => { const those = shares?.running.filter(({ on }) => isHere(on)) ?? []; return { count: those.length, cores: those.reduce((sum, one) => sum + one.cores, 0) }; };
  const beside = form.groups.flatMap((one) => one === group ? [] : one.runs).flatMap((one) => { const its = sharesHere(one); return its.count ? [`${front}runs, ${many(its.cores, 'core')}: ${many(its.count, 'share')} of job ${one.number}`] : []; });
  const lines = [
    ...runs.map((one) => `${front}${one.state === 'starts' ? 'starts' : 'runs'}${isNamed(one.on) && one.on ? ` on ${placed(one.on, one.on_system)}` : one.on_system ? ` on ${called(one.on_system)}` : ''}, ${many(one.shares ? sharesHere(one).cores : one.cores, 'core')}: ${job(one, own, now)}${one.shares ? `, ${many(sharesHere(one).count, 'share')} here, ${sharesOver(one.shares)}` : ''}`),
    ...beside,
    ...jobs ? [`${front}runs, ${many(hidden.cores, 'core')}: ${others(jobs)}`] : [],
  ];
  const cards = [...cardLines(group, own, now), ...brakeLines(group, now)];
  const without = noCoresLines(group, now);
  if (!lines.length) return [...notes.length || !without.length || cores > 0 ? [`${name} cpu: ${notes.length ? listed(notes) : cores > 0 ? 'free' : 'takes no processor jobs'}`] : [], ...without, ...cards];
  return [...lines, ...notes.length ? [`${name} cpu: ${listed(notes)}`] : [], ...without, ...cards];
}
const rentedLines = ({ rented }: Status, now: number): readonly string[] => rented ? [rentedLine(rented, now), ...runLines(rented.runs, now)] : [];
/** Whichever comes first is news, and the end of the month's money lasts longer. */
function moneyEnds(rented: Status['rented']): string {
  const { ends_at = null, spent_month = 0, limit_month = null } = rented ?? {};
  if (limit_month !== null && limit_month - spent_month <= limit_month / 10) return `unusual: only ${money(Math.max(0, limit_month - spent_month))} of the money for rented computers is left for this month`;
  return `unusual: the money for rented computers ends for today${ends_at === null ? ' soon' : ` at about ${clock(Date.parse(ends_at))}`}`;
}
const REPORT = 'Somebody has to report it: lease check, on the computer that keeps the queue, says where it is';
/** Since 0.20.0. A fault of Engine Room itself of which no single job is the cause, or that only keeps something out of this list. */
export function inItself({ in_itself: its }: Status, now: number): readonly string[] {
  const from = (at: string) => sinceTime(Date.parse(at), now);
  return !its ? [] : [
    ...its.nothing_begins === null ? [] : [`unusual: no job gets a place${from(its.nothing_begins)}, because the queue has a fault in itself. Jobs that run go on, and nothing is lost. ${REPORT}`],
    ...its.list_incomplete === null ? [] : [`unusual: something is missing in this list${from(its.list_incomplete)}, because the queue has a fault in itself. Jobs run and wait as before. ${REPORT}`],
  ];
}
export function unusual({ what: code, computer, since }: Status['unusual'][number], rented: Status['rented'], now: number): string {
  const [on, from] = [computer ?? 'a computer of another area', sinceTime(Date.parse(since), now)];
  switch (code) {
    case 'computer-silent': return `unusual: ${on} is silent${from}. When it is on, look there with lease check`;
    case 'held-without-need': return `unusual: ${on} is held${from} by a job that other computers could take, and a job that can run nowhere else waits for it`;
    case 'money-ends': return moneyEnds(rented);
    case 'renting-stopped': return `unusual: nothing is rented${from}. Somebody has to look at the account of the renting service`;
    default: return `unusual: ${on} needs somebody who looks after it${from}`;
  }
}

/** What the queue only says: it never gives a job to another system by itself. */
export const otherSystems = ({ other_system: all }: Status): readonly string[] => (all ?? []).map(({ needs, has, count, on }) => `${many(count, 'job waits', 'jobs wait')} for ${called(needs)}, and no such computer is on. ${areFree(on, has)}`);
/** On a laptop alone one job waits for the other, unless something else is in the way. */
function until({ reasons }: Waits, running: readonly Runs[], now: number): string {
  const other = beside(reasons).filter(({ why }) => why !== 'one-at-a-time');
  if (other.length) return `: this computer ${joined(other.map((one) => barely(one, now)))}`;
  return running.length ? `, until ${joined(running.map(({ number }) => `job ${number}`))} ends` : '';
}
const [FILE, OLD_FILE] = ['computers.json', 'tuning.json'];
/** One thing in `computers.json` that is none. A queue before 0.18 says no line, because it read another file. */
export function tuning({ path, why, holds, set, keeps, line, meant, shuts }: Status['wrong_tuning'][number]): string {
  const where = line === undefined || line === null ? '' : ` line ${line}`;
  if (why === 'not-there') return `${FILE} is not there, so what it said before holds until somebody writes it again`;
  if (why === 'not-written') return `nobody can write ${FILE} into its folder, so what was said before it holds`;
  if (path.length === 1 && (path[0] === FILE || path[0] === OLD_FILE)) {
    return `${path[0]}${where}: ${where ? 'from here on ' : ''}nobody can read it, so ${shuts ? 'nothing begins on any computer until that is mended' : 'what it said before holds'}`;
  }
  const its = `${where ? FILE : 'tuning'}${where}: "${path.join('.')}"`;
  if (why === 'unknown-name') return `${its} names a computer that the queue does not know. Look whether the name is right`;
  if (why === 'more-than-set') return `${its} says more than was set last without this file, so ${holds} holds until somebody writes another number there or sets it with lease rent`;
  if (why === 'less-than-set') return `${its} says less than the ${set} that was set last without this file, so ${holds} holds until somebody writes another number there or sets it with lease rent`;
  const so = shuts ? `nothing begins on ${shuts.on ?? 'any computer'} until that is mended` : holds !== null ? `${holds} holds ${where ? 'until that is mended' : 'as before'}` : keeps ? 'what held last holds until that is mended' : where ? 'it counts as if it were not there' : 'the default holds';
  return `${its} ${why === 'unknown-field' ? 'is no field that Engine Room knows' : 'has a wrong value'}${meant ? `. "${meant}" may be meant` : ''}, so ${so}`;
}

function lone(form: Status, own: OwnJobs, now: number): string[] {
  const { groups, waiting } = form;
  const running = groups.flatMap(({ runs }) => runs);
  const rows = [
    ...running.map((one) => ({ one, how: `${one.state === 'starts' ? 'starts' : 'runs'} for ${long((now - Date.parse(one.since)) / 1000)}` })),
    ...waiting.map((one) => ({ one, how: `waits for ${long((now - Date.parse(one.since)) / 1000)}${one.set_aside ? SET_ASIDE : isAllPaused(form) ? ', until work goes on' : until(one, running, now)}` })),
  ].map(({ one, how }) => {
    const [mine, title] = [own.get(String(one.number)), titleOf(one, own)];
    const what = [title === null ? null : `"${title}"`, shownOf(mine?.whole ?? null) ?? mine?.folder ?? one.project];
    return [`job ${one.number}`, what.filter((its) => its !== null).join(' '), how] as const;
  });
  const wide = (nth: 0 | 1) => Math.max(...rows.map((row) => row[nth].length));
  return [...pauseLine(form, now), ...firstLine(form, now, true), ...avoidLines(form, now, true), ...groups.flatMap((one) => modeOf(one, now).map((says) => `this computer is ${says}`)), ...rows.map(([number, name, how]) => `${number.padEnd(wide(0))}  ${name.padEnd(wide(1))}  ${how}`), ...groups.flatMap((one) => brakeLines(one, now))];
}
/** How the computers stand, as a person reads it. */
export function status({ form, own: typedHere, lone: alone, now, trouble, faults, waits, keptFor, here, key }: Of<'status'>): string {
  const wrong = [...faults.map(faultIn), ...waits ? [WAITS_TO_CHANGE] : [], ...keptFor.length ? [`kept for your own work: ${joined(keptFor.map(({ program, with: words, memory_mb }) => `${Math.max(1, Math.round(memory_mb / 1024))} GB for ${program}${words.length ? ` with ${words.map(quoted).join(' ')}` : ''}`))}`] : []];
  const own: OwnJobs = new Map(typedHere.flatMap((one) => one.number === null ? [] : [[one.number, one]]));
  if (alone) return [...wrong, ...inItself(form, now), lone(form, own, now).join('\n') || 'nothing runs, and nothing waits'].join('\n');
  const { waiting, waiting_hidden, groups } = form;
  return [
    ...trouble === null ? [] : [whyNotIn(trouble, here, key)],
    ...wrong,
    ...pauseLine(form, now),
    ...firstLine(form, now, true), ...avoidLines(form, now, true),
    `waiting: ${waiting.length || 'nothing'}${waiting_hidden ? `, and ${waiting_hidden} of other computers` : ''}`,
    ...waiting.map((one, nth) => `  ${nth + 1}. ${job(one, own, now)}${one.shares ? `, ${sharesOver(one.shares)}` : ''}${isAllPaused(form) ? `, ${PAUSED}` : `${waitsFor(one)}${inTheWay(one, now)}${notRented(one)}`}`),
    ...otherSystems(form),
    ...groups.flatMap((one) => groupLines(form, one, own, now)),
    ...rentedLines(form, now),
    ...(form.wrong_tuning ?? []).map(tuning),
    ...inItself(form, now),
    ...form.unusual.map((one) => unusual(one, form.rented, now)),
  ].join('\n');
}
