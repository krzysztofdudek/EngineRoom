// The short `lease status`: what is yours, how much else there is, and what somebody has to look at.
import { isTunedOut, rankOf, soonest } from '../../line/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { OwnJob } from '../../talk/offers.ts';
import type { Status } from '../../telling/offers.ts';
import type { Says } from '../domain/says.ts';
import { heldAlone, isAllPaused, PAUSED, avoidLines, firstLine, modeOf, noCoresLines, pauseLine } from './by-hand.ts';
import { barely } from './because.ts';
import { faultIn, WAITS_TO_CHANGE } from './begin.ts';
import { called, clock, dayAfter, listed, long, placed, sharesOver } from './pieces.ts';
import { money } from './rented.ts';
import { inItself, otherSystems, tuning, unusual } from './status.ts';
import { whyNotIn } from './waiting.ts';

type Runs = Status['groups'][number]['runs'][number];
type Waits = Status['waiting'][number];
const DOT = ' \u00b7 ';
/** Of so many jobs a line says how they stand, and of the others only how many they are. */
const MOST = 4;

function runs({ number, on: where, on_system, state, began_at, usual_seconds: usual, shares }: Runs, now: number): string {
  if (shares) return `${number} runs, ${sharesOver(shares)}, ${shares.running.length} ${shares.running.length === 1 ? 'runs' : 'run'} now${shares.waits ? `, ${shares.waits} ${shares.waits === 1 ? 'waits' : 'wait'}` : ''}`;
  const on = where && placed(where, on_system);
  if (state === 'starts' || began_at === null) return `${number} starts${on === null ? '' : ` on ${on}`}`;
  const since = Math.max(0, now - Date.parse(began_at)) / 1000;
  const whole = usual === null ? '' : ` of about ${long(usual)}`;
  const so = usual !== null && usual >= 90 && since >= 60 && since < 7200 && usual < 7200 ? String(Math.round(since / 60)) : long(since);
  return `${number} runs${on === null ? '' : ` on ${on}`}, ${so}${whole}`;
}
const CORES: readonly string[] = ['cores', 'one-at-a-time', 'enough-of-others', 'enough-copies', 'kept-for-another', 'busy-beside'];
const MENDS: Readonly<Record<string, string>> = { docker: 'Docker does not work there', 'on-battery': 'it runs on battery', hot: 'it is too hot', 'short-disk': 'its disk is nearly full', 'only-own-jobs': 'its disk is nearly full', 'no-tools': "Apple's command line tools are missing there", 'old-version': 'it has an older Engine Room' };
const AWAY: Readonly<Record<string, string>> = { out: 'is out of the queue', silent: 'is not on', 'group-waits': 'shares its processor with one that is not on', 'just-back': 'has just come back' };
function what({ reasons, system, why, not_rented, never_rented }: Waits, isRenting: boolean, now: number): string {
  const one = soonest(reasons);
  if (why === 'after-other-work' && (!one || (one.why !== 'kept-for-another' && rankOf(one) <= 3))) return 'waits for another job';
  if (!one || rankOf(one) >= 6) return why === 'nobody-takes-work' ? 'waits, and no computer can run it now' : isRenting && why !== null && not_rented === null && !never_rented ? 'waits for a rented computer' : 'waits for its turn';
  if (isTunedOut(one) || one.why === 'kept-off') return `waits: ${one.on} ${barely(one, now)}`;
  if (CORES.includes(one.why)) return `waits for free cores${system === 'any' ? '' : ` with ${called(system)}`}`;
  if (one.why === 'short-memory') return `waits for memory on ${one.on}`;
  if (one.why === 'copy-in-use') return `waits for room for its copy on the disk of ${one.on}`;
  if (one.why === 'code-on-its-way') return 'waits until its code has reached the queue';
  if (one.why === 'queue-full') return 'waits until the disk of the queue has room to hand out its code';
  if (rankOf(one) === 3) return `waits until ${one.on} has said what it can run`;
  if (one.why === 'gpu-busy') return `waits for the graphics card of ${one.on}`;
  if (one.why === 'needs-quiet') return 'waits, because nothing may run beside a job that measures time';
  if (Object.hasOwn(MENDS, one.why)) return `waits for ${one.on}: ${MENDS[one.why]}`;
  return Object.hasOwn(AWAY, one.why) ? `waits for ${one.on}, which ${AWAY[one.why]}` : 'waits';
}
const waits = (one: Waits, form: Status, now: number): string => `${one.number}${one.shares ? `, ${sharesOver(one.shares)},` : ''} ${isAllPaused(form) ? PAUSED : what(one, hasRented(form.rented), now)}${one.starts_about !== null ? `, likely to begin at about ${clock(Date.parse(one.starts_about))}` : one.ahead > 0 ? `, ${one.ahead} before it` : ''}`;

function few(all: readonly string[], more: string): readonly string[] {
  return all.length <= MOST ? all : [...all.slice(0, MOST), `${all.length - MOST} more ${more}`];
}
/** Those that were typed in this conversation. Without one, those that were typed here in none. */
function yours(own: readonly OwnJob[], session: string | null): ReadonlySet<string> {
  return new Set(own.flatMap(({ number, session: its }) => number !== null && (its ?? null) === session ? [String(number)] : []));
}
function ofProject(project: string, running: readonly Runs[], waiting: readonly Waits[], now: number): string | null {
  const [some, rest] = [running.slice(0, 2), running.length - 2];
  const parts = [...some.map((one) => runs(one, now)), ...rest > 0 ? [`${rest} more run`] : [], ...waiting.length ? [`${waiting.length}${running.length ? ' more' : ''} wait${waiting.length === 1 ? 's' : ''}`] : []];
  return parts.length ? `${project}: ${parts.join(DOT)}` : null;
}
/** Computers that take no new jobs because somebody has said so. */
const kept = (form: Status, now: number): readonly string[] => form.groups.flatMap((group) => heldAlone(form, group).map(({ on, why, until }) =>
  `${on ? on.length ? listed(on) : 'a computer of another area' : group.name ?? 'a computer of another area'} ${on && on.length > 1 ? 'are' : 'is'} ${why === null ? 'out of the queue' : `kept for "${why}"`}${until === null ? '' : ` until ${clock(Date.parse(until))}${dayAfter(until, now)}`}`));
const hasRented = (its: Status['rented']) => its !== null && (its.on || its.works > 0 || (its.computers ?? 0) > 0);
function rented({ rented: its }: Status): readonly string[] {
  if (!its || !hasRented(its)) return [];
  const [month, day] = [its.limit_month === null ? null : its.limit_month - its.spent_month, its.limit_day === null ? null : its.limit_day - its.spent_today];
  const left = month !== null && (day === null || month <= day) ? `${money(Math.max(0, month))} left this month` : day !== null ? `${money(Math.max(0, day))} left today` : `${money(its.spent_month)} spent this month`;
  return [`rented: ${its.computers ?? its.works} on, ${left}`];
}

export function briefly({ form, own, session, project, now, trouble, faults, waits: changes, here, key }: Extract<Says, { say: 'status-short' }>): string {
  const running = [...form.groups.flatMap((one) => one.runs), ...form.rented?.runs ?? []];
  const hidden = form.groups.reduce((sum, one) => sum + one.hidden.jobs, form.rented?.hidden.jobs ?? 0);
  const mine = yours(own, session);
  const isMine = ({ number }: Runs | Waits) => mine.has(String(number));
  const [ran, stood] = [running.filter(isMine), form.waiting.filter(isMine)];
  const projects = [...new Set([...[...ran, ...stood].map((one) => one.project), project])].filter((one): one is Name => one !== null);
  const its = [...ran.map((one) => runs(one, now)), ...stood.map((one) => waits(one, form, now))];
  const wrong = [...faults.map(faultIn), ...changes ? [WAITS_TO_CHANGE] : [], ...(form.wrong_tuning ?? []).map(tuning), ...inItself(form, now).map((one) => one.replace(/^unusual: /, '')), ...form.unusual.filter(({ ends }) => ends === 'needs-a-person').map((one) => unusual(one, form.rented, now).replace(/^unusual: /, ''))];
  const modes = form.groups.flatMap((one) => modeOf(one, now).map((says) => `${one.name ?? 'a computer of another area'} is ${says}`));
  const beside = [...kept(form, now), ...form.groups.flatMap((one) => noCoresLines(one, now)), ...modes, ...rented(form)];
  return [
    ...trouble === null ? [] : [whyNotIn(trouble, here, key)],
    ...pauseLine(form, now),
    ...firstLine(form, now, false), ...avoidLines(form, now, false),
    `yours: ${its.length ? few(its, 'of yours').join(DOT) : 'nothing runs or waits'}`,
    ...projects.flatMap((name) => ofProject(name, running.filter((one) => one.project === name && !isMine(one)), form.waiting.filter((one) => one.project === name && !isMine(one)), now) ?? []),
    `all: ${running.length + hidden} run, ${form.waiting.length + form.waiting_hidden} wait`,
    ...otherSystems(form),
    ...beside.length ? [beside.join(DOT)] : [],
    ...wrong.map((one) => `wrong: ${one}`),
    'Everything: lease status --all',
  ].join('\n');
}
