// A large job in shares: into how many it is cut, what each of them is, and what the whole is when they are over.
import type { CommandWord, Mark, Name } from '../../shared/domain/texts.ts';
import { KINDS } from '../../shared/domain/ways.ts';
import type { Handed, Job, Measured, Over, Shares } from './job.ts';
import type { Line, Moment } from './line.ts';
import { narrowed } from './ways.ts';

/** What a share costs before it begins with its part of the work, while nobody has measured it. */
const EACH_SECONDS = 20;
/** No share is reckoned with less work than this. */
const LEAST_SECONDS = 60;
/** Work that nobody has measured is reckoned with so much. */
const UNKNOWN_SECONDS = 3600;
/** With more shares than are over first the whole may take a tenth longer when no other place comes free, and never more than this. */
const IN_VAIN_SECONDS = 120;

const filled = ({ words }: Shares, k: string, n: number) => words.replaceAll('{k}', k).replaceAll('{n}', `${n}`);
/** The words that share `k` of `n` has behind the command. */
export const wordsOf = (shares: Shares, k: number, n: number): readonly CommandWord[] => filled(shares, `${k}`, n).split(/\s+/).filter(Boolean) as CommandWord[];
/** The command of one share of so many, without saying which: what it takes is remembered for each number of shares. */
export const commandOf = ({ command, shares }: Handed, n: number): CommandWord | null => command === null || !shares || n === 1 ? command : `${command} ${filled(shares, '{k}', n)}` as CommandWord;
/** The seconds of work that there are in all, and what each share costs before that. `like`: how many shares the last runs were. */
export type Work = { readonly seconds: number; readonly each: number; readonly like: number };
/** For a job with a way for each system those of its own are asked for, and those of the other one only while there are none. From the runs of the whole and of shares, whatever their number was, the last ones first. Two numbers of shares together say what one costs. */
export function workOf(line: Line, asks: Handed): Work | null {
  const { shares, project, needs: { arm }, way } = asks;
  if (!shares || project === null || asks.command === null) return null;
  const rowsOn = (system: typeof way) => Array.from({ length: shares.most }, (_, at) => at + 1).flatMap((n) => {
    const its = line.known.find((one) => one.project === project && one.arm === arm && one.system === system && one.command === commandOf(asks, n));
    const seconds = its && [...its.seconds].sort((a, b) => a - b)[Math.floor(its.seconds.length / 2)];
    return its && seconds ? [{ n, seconds, at: its.at }] : [];
  }).sort((a, b) => b.at - a.at);
  const own = rowsOn(way);
  const [last, other] = own.length || way === undefined ? own : [way === 'linux' ? 'macos' as const : 'linux' as const, undefined].map(rowsOn).find((rows) => rows.length > 0) ?? [];
  if (!last) return null;
  const most = Math.min(last.seconds, other?.seconds ?? Infinity) / 2;
  const each = Math.min(most, Math.max(0, other ? (other.n * other.seconds - last.n * last.seconds) / (other.n - last.n) : EACH_SECONDS));
  return { seconds: last.n * (last.seconds - each), each, like: last.n };
}

/** How many places are free now, in how many seconds each of those comes free of which that is known, and how many there would be if nothing ran. */
export type Places = { readonly free: number; readonly later: readonly number[]; readonly empty: number };
/**
 * The number of shares with which the whole is over first, and the smaller one of two that are equal. Then as many more as could run
 * side by side if nothing else ran, so long as they cost little when no other place comes free. `placesFor`: the places for shares that take so many seconds.
 */
export function howMany(known: Work | null, most: number, placesFor: (seconds: number) => Places): number {
  const work = known ?? { seconds: UNKNOWN_SECONDS, each: EACH_SECONDS, like: 1 };
  const all: { readonly n: number; readonly over: number; readonly empty: number }[] = [];
  let [best, least] = [1, Infinity];
  for (let n = 1; n <= most && (n === 1 || work.seconds / n >= LEAST_SECONDS); n += 1) {
    const each = work.each + work.seconds / n;
    const { free, later, empty } = placesFor(each);
    const places = [...Array.from({ length: Math.max(1, free) }, () => 0), ...later];
    let over = 0;
    for (let k = 0; k < n; k += 1) {
      const first = places.indexOf(Math.min(...places));
      over = Math.max(over, places[first] = (places[first] ?? 0) + each);
    }
    all.push({ n, over, empty });
    if (over < least - 1) [best, least] = [n, over];
  }
  const latest = least + Math.min(least / 10, IN_VAIN_SECONDS);
  return all.findLast(({ n, over, empty }) => n > best && n <= empty && over <= latest)?.n ?? best;
}

/** One share of a job, as a job of its own. It keeps the number of the whole, because nobody has to know another one. */
export function shareOf(job: Job, k: number, n: number, mark: Mark, measured: Measured | null): Job {
  const { shares: _, ...asks } = job.asks;
  return {
    ...job, asks: { ...asks, ...narrowed(asks, k, job.asks.shares), mark, command: commandOf(job.asks, n), entry: null, same: null, exactly: null, again: true, now: false, measured }, share: { of: asks.mark, k, n },
    with: null, run: null, missed: 0, before: [], waited: [], notes: [], over: null, over_at: null, let_go: false,
  };
}
export const sharesOf = (line: Line, { split, asks: { mark } }: Job): readonly Job[] => split ? line.jobs.filter(({ share }) => share?.of === mark) : [];
/** Puts the shares into the line behind their job, which waits for no place any more. */
export function cut(line: Line, job: Job, n: number, on: Name, measured: Measured | null, name: string, now: Moment): Line {
  const only = job.asks.shares?.only;
  const ks = only ? only.ks : Array.from({ length: n }, (_, at) => at + 1);
  const all = ks.map((k) => shareOf(job, k, n, `${name}s${k.toString(36)}` as Mark, measured));
  const whole: Job = { ...job, split: { n, ks, run: `${name}g` as Mark, on, at: now.now, got: [] } };
  return { ...line, jobs: line.jobs.flatMap((one) => one.asks.mark === job.asks.mark ? [whole, ...all] : [one]) };
}

/** A `k/n` that stands alone or behind a `=`, so no date and no path. */
const PART = /(?<![^\s=])(\d+)\/(\d+)(?!\S)/g;
/** The command without the number of its part, when it names exactly one. */
function partIn(command: string): { readonly of: string; readonly k: number } | null {
  const [its, other] = [...command.matchAll(PART)];
  if (!its || other) return null;
  const [k, n] = [Number(its[1]), Number(its[2])];
  return k >= 1 && k <= n ? { of: `${command.slice(0, its.index)}/${n}${command.slice(its.index + its[0].length)}`, k } : null;
}
/** Whether two jobs are parts of one work: shares of one job, or the same command on the same code for another `k` of one `k/n`, as whoever cuts a check by hand types it. */
export function areParts({ asks: a, share }: Job, { asks: b, share: other }: Job): boolean {
  if (share || other) return share !== undefined && share.of === other?.of;
  if (a.project === null || a.project !== b.project || a.tree === null || a.tree !== b.tree || a.command === null || b.command === null) return false;
  const [one, two] = [partIn(a.command), partIn(b.command)];
  return one !== null && one.of === two?.of && one.k !== two.k;
}
/** A part has begun or is over, so the work has had its turn, and its next one counts from now. Else one large work would have all turns of a day. */
export const hadTurn = (line: Line, job: Job, { awake }: Moment): Line => {
  const waits = (one: Job) => one.over === null && one.run === null && one.with === null && !one.split && (one.turn ?? one.since) < awake && areParts(job, one);
  return line.jobs.some(waits) ? { ...line, jobs: line.jobs.map((one) => waits(one) ? { ...one, turn: awake } : one) } : line;
};

/** Whether it has come to an end that is not green. */
export const isRed = ({ asks }: Job, over: Over) => 'exit' in over && !(over.how === 'ran' && (over.exit === 0 || over.exit === asks.gap));
/** What the whole is once all of its shares are over and their output stands together. `torn`: a share is missing, so it begins anew. Nothing before that. */
export function wholeOver(line: Line, job: Job): Over | 'torn' | null {
  const { split } = job;
  if (!split) return null;
  const all = new Map(sharesOf(line, job).map((one) => [one.share?.k ?? 0, one]));
  const overs = split.ks.map((k) => all.get(k)?.over);
  if (split.ks.some((k) => !all.has(k)) || overs.some((over) => over && !('exit' in over) && over.how !== 'did-not-run')) return 'torn';
  if (split.ks.some((k, at) => !overs[at] || ('exit' in (overs[at] ?? {}) && !split.got.includes(k)))) return null;
  const inTurn = split.got.flatMap((k) => { const over = all.get(k)?.over; return over && 'exit' in over ? [{ k, over }] : []; });
  const red = inTurn.filter(({ over }) => isRed(job, over));
  const not_run = split.ks.filter((_, at) => overs[at]?.how === 'did-not-run');
  const failed = overs.find((over) => over?.how === 'did-not-run');
  const found = inTurn.find(({ over }) => over.exit !== 0);
  const [its] = [...red, ...failed ? [] : [found ?? inTurn.at(-1)]].filter((one) => one !== undefined);
  const on = Object.fromEntries(KINDS.flatMap((kind) => { const ks = inTurn.filter(({ over }) => over.system === kind).map(({ k }) => k).sort((a, b) => a - b); return ks.length > 0 ? [[kind, ks]] : []; }));
  const shares = { n: split.n, ks: split.ks, red: red.map(({ k }) => k).sort((a, b) => a - b), not_run, ...Object.keys(on).length > 0 && { on } };
  if (!its) return failed?.how === 'did-not-run' ? { ...failed, shares, ...split.got.length > 0 && { gathered: split.run } } : 'torn';
  const still = Math.max(0, ...inTurn.map(({ over }) => over.still_seconds ?? 0));
  const { system: _, ...first } = its.over;
  return { ...first, run: split.run, of: null, from_memory: false, had_company: null, still_seconds: still || its.over.still_seconds, shares };
}
