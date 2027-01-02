// A line as it lies on the disk, in rows: one for the line itself, and one for each job, computer and known command.
import { isMark, isName, type CommandWord, type Mark, type Name } from '../../shared/domain/texts.ts';
import type { Kind } from '../../shared/domain/ways.ts';
import { MODES, type Avoid, type ByHand, type First, type ModeOf, type Pause, type Span } from '../domain/by-hand.ts';
import { NO_USE, type Ended, type Facts, type Out } from '../domain/computer.ts';
import type { Job, Reason } from '../domain/job.ts';
import type { AtQueue, Known, Line, RunBeside } from '../domain/line.ts';
import { amount, count, flag, list, one, orNull, orUnsaid, shape, sift, text, whole } from '../domain/read.ts';
import { goingOn, lastingOf, type Lasting } from '../domain/shortage.ts';
import { readAtQueue, readBeside, readEnded, readFacts, readKept, readKnown, readOut } from '../domain/reads.ts';

export const FORM = 1;
/** How often the time of the line is kept when nothing else changes. After a restart it goes on from there. */
const STEP_MS = 60_000;
/** Since when a computer is silent may be wrong by so much after a restart. */
const HEARD_MS = 600_000;

export type Head = {
  readonly form: number; readonly holder: number; readonly of: Name | null; readonly count: number; readonly changes: number | null; readonly awake: number;
  /** The jobs in the order in which they came. */
  readonly jobs: readonly Mark[];
  /** Only what somebody has said. An older version passes over it, and forgets it when it writes. */
  readonly pause?: Pause; readonly modes?: ByHand['modes']; readonly pauses?: ByHand['pauses']; readonly first?: First; readonly avoids?: ByHand['avoids'];
  /** Only when the brake for memory holds a computer or has let one go while it still lacks memory. An older version passes over it too. */
  readonly lacks_memory?: readonly Lasting[];
  readonly queue: { readonly silent: boolean; readonly jobs: readonly Omit<AtQueue, 'said'>[]; readonly beside: readonly RunBeside[]; readonly changes: number | null; readonly highest: number | null } | null;
};
export type OneComputer = { readonly name: Name; readonly heard_at: number; readonly facts: Facts; readonly outs: readonly Out[]; readonly ended: readonly Ended[] | null };
/** `reasons`: all of them, when some of those in `over` were left out for 0.2.0. */
export type KeptJob = Job & { readonly reasons?: readonly Reason[] };
export type Row = { readonly kind: 'line'; readonly key: null; readonly holds: Head } | { readonly kind: 'job'; readonly key: Mark; readonly holds: KeptJob }
  | { readonly kind: 'computer'; readonly key: Name; readonly holds: OneComputer } | { readonly kind: 'known'; readonly key: readonly [Name, CommandWord, 'arm' | 'any']; readonly holds: Known }
  /** What was shown on one system, for a job with a way for each. An older version passes over rows of this name, and would take them for those of the same words everywhere. */
  | { readonly kind: 'known-on'; readonly key: readonly [Name, CommandWord, 'arm' | 'any', Kind]; readonly holds: Known };

/** What changes with every word of a computer is not kept. It says it again before anybody asks for it. */
const PASSING = { memory_free_mb: null, memory_short: false, memory_spent: false, kept_memory: null, disk_free_mb: null, battery: false, hot: false, untouched_minutes: null, t3: null, load_percent: null, load: null, outside_cores: null, outside_memory_mb: null, inside_cores: null, inside_memory_mb: null, used_cores: null, used_memory_mb: null, asleep: false };
const lasting = ({ blind: _, ...facts }: Facts): Facts => ({ ...facts, ...PASSING });
const lastingIn = (facts: object) => Object.keys(facts).filter((name) => name !== 'blind' && !(name in PASSING));
const headOf = ({ holder, of, count: highest, changes, awake, jobs, queue, pause, modes, pauses, first, avoids, shortages }: Line): Head => ({
  form: FORM, holder, of, count: highest, changes, awake, jobs: jobs.map(({ asks }) => asks.mark),
  queue: queue && { silent: queue.silent, jobs: queue.jobs.map(({ mark, kept, on, agreed }) => ({ mark, kept, on, agreed })), beside: queue.beside, changes: queue.changes, highest: queue.highest },
  ...pause && { pause }, ...modes.length > 0 && { modes }, ...pauses.length > 0 && { pauses }, ...first && { first }, ...avoids.length > 0 && { avoids }, ...lastingOf(shortages).length > 0 && { lacks_memory: lastingOf(shortages) },
});
/** The least that was free changes with many words, so it goes along only when something else does. */
function isSameBrakes(before: Line, after: Line): boolean {
  if (before.shortages === after.shortages) return true;
  const [were, are] = [lastingOf(before.shortages), lastingOf(after.shortages)];
  return were.length === are.length && were.every((one, at) => one.group === are[at]?.group && one.held?.from === are[at]?.held?.from && one.spent === are[at]?.spent);
}
const computerOf = ({ name, heard_at, facts, outs, ended }: Line['computers'][number]): OneComputer => ({ name, heard_at, facts: lasting(facts), outs, ended });

/** 0.2.0 does not know these. It would lay the whole job aside for one of them, and a person can go back to it. */
const SINCE: readonly Reason['why'][] = ['kept-off', 'no-tools', 'just-back', 'went-silent', 'only-own-jobs', 'rented-in-vain', 'over-the-limit', 'looks-for-card', 'copy-in-use', 'queue-full'];
function keptOf(job: Job): KeptJob {
  if (job.over?.how !== 'did-not-run' || !job.over.reasons.some(({ why }) => SINCE.includes(why))) return job;
  const { reasons } = job.over;
  return { ...job, over: { ...job.over, reasons: reasons.filter(({ why }) => !SINCE.includes(why)) }, reasons };
}

function rowOf(holds: Known): Extract<Row, { readonly kind: 'known' | 'known-on' }> {
  const { project, command, arm, system } = holds;
  const key = [project, command, arm ? 'arm' : 'any'] as const;
  return system ? { kind: 'known-on', key: [...key, system], holds } : { kind: 'known', key, holds };
}

/** The rows that a move has changed, and the names of those that it took away. */
export function changed(before: Line | null, after: Line): { readonly puts: readonly Row[]; readonly drops: readonly Exclude<Row, { kind: 'line' }>[] } {
  // Every word of a computer comes here, so only what is another thing than before is written out.
  const same = (a: { readonly [name: string]: unknown }, b: { readonly [name: string]: unknown }, namesOf: (its: object) => readonly string[] = Object.keys) => {
    const names = namesOf(a);
    return names.length === namesOf(b).length && names.every((name) => a[name] === b[name] || JSON.stringify(a[name]) === JSON.stringify(b[name]));
  };
  const [puts, drops]: [Row[], Exclude<Row, { kind: 'line' }>[]] = [[], []];
  if (before?.jobs !== after.jobs) {
    const [were, are] = [new Map(before?.jobs.map((one) => [one.asks.mark, one])), new Set(after.jobs.map(({ asks }) => asks.mark))];
    for (const job of after.jobs) if (were.get(job.asks.mark) !== job) puts.push({ kind: 'job', key: job.asks.mark, holds: keptOf(job) });
    for (const [mark, job] of were) if (!are.has(mark)) drops.push({ kind: 'job', key: mark, holds: job });
  }
  if (before?.computers !== after.computers) for (const one of after.computers) {
    const was = before?.computers.find(({ name }) => name === one.name);
    if (was === one) continue;
    if (!was || Math.floor(one.heard_at / HEARD_MS) !== Math.floor(was.heard_at / HEARD_MS) || !same(was.facts, one.facts, lastingIn) || !same({ outs: was.outs, ended: was.ended }, { outs: one.outs, ended: one.ended })) puts.push({ kind: 'computer', key: one.name, holds: computerOf(one) });
  }
  if (before?.known !== after.known) for (const one of after.known) if (!before?.known.includes(one)) puts.push(rowOf(one));
  if (before && before.computers !== after.computers) for (const one of before.computers) if (!after.computers.some(({ name }) => name === one.name)) drops.push({ kind: 'computer', key: one.name, holds: computerOf(one) });
  if (before && before.known !== after.known) for (const one of before.known) if (!after.known.some(({ project, command, arm, system }) => project === one.project && command === one.command && arm === one.arm && system === one.system)) drops.push(rowOf(one));
  // Jobs that came, went or changed their order are among the rows above, or the lists differ.
  const isSame = before !== null && puts.length === 0 && drops.length === 0 && Math.floor(before.awake / STEP_MS) === Math.floor(after.awake / STEP_MS) && before.holder === after.holder && before.count === after.count && before.changes === after.changes && before.pause === after.pause && before.modes === after.modes && before.first === after.first && before.avoids === after.avoids
    && isSameBrakes(before, after)
    && (before.jobs === after.jobs || before.jobs.every((job, at) => after.jobs[at] === job)) && (before.queue === after.queue || same(headOf(before).queue ?? {}, headOf(after).queue ?? {}));
  if (!isSame) puts.push({ kind: 'line', key: null, holds: headOf(after) });
  return { puts, drops };
}

const readPause = shape<Pause>({ since: whole, until: orNull(whole), because: orNull(text(isName)) });
const readMode = shape<ModeOf>({ of: text(isName), is: one(...MODES), since: whole, until: whole });
const readSpan = shape<Span>({ from: whole, to: whole });
const ofProject = { project: text(isName), since: whole, until: whole, typed_on: text(isName), area: orNull(text(isName)), seen_outside: one('nothing', 'counts', 'all') } as const;
const readFirst = shape<First>(ofProject);
const readAvoid = shape<Avoid>({ ...ofProject, of: text(isName), because: text(isName) });
const readLasting = shape<Lasting>({ group: text(isName), held: orNull(shape<NonNullable<Lasting['held']>>({ from: whole, since: whole, lowest_mb: amount })), spent: flag });
const readHead = shape<Omit<Head, 'pause' | 'modes' | 'pauses' | 'first' | 'avoids' | 'lacks_memory'>>({
  form: count, holder: count, of: orNull(text(isName)), count, changes: orUnsaid(count), awake: whole, jobs: list(text(isMark)),
  queue: orNull(shape<NonNullable<Head['queue']>>({ silent: flag, jobs: list(readAtQueue), beside: list(readBeside), changes: orUnsaid(count), highest: orUnsaid(count) })),
});
const readComputer = shape<OneComputer>({ name: text(isName), heard_at: whole, facts: readFacts, outs: list(readOut), ended: orUnsaid(list(readEnded)) });
/**
 * The line again. `wrong` is how many rows could not be read. They are left out, because their computers tell of their jobs again.
 * `newer`: a later version wrote it. Nothing: not even its head can be read.
 */
export function read(first: unknown, rows: { readonly jobs: readonly unknown[]; readonly computers: readonly unknown[]; readonly known: readonly unknown[] }): { readonly line: Line; readonly wrong: number } | 'newer' | undefined {
  const { form, pause, modes, pauses, first: goesFirst, avoids, lacks_memory: lacks } = (first ?? {}) as { readonly form?: unknown; readonly pause?: unknown; readonly modes?: unknown; readonly pauses?: unknown; readonly first?: unknown; readonly avoids?: unknown; readonly lacks_memory?: unknown };
  if (typeof form === 'number' && form > FORM) return 'newer';
  const head = readHead(first);
  if (!head) return undefined;
  const [jobs, computers, known] = [sift(rows.jobs, readKept), sift(rows.computers, readComputer), sift(rows.known, readKnown)];
  const named = new Map(jobs.all.map((job) => [job.asks.mark, job]));
  return {
    line: {
      holder: head.holder, of: head.of, count: head.count, counted: 0, changes: head.changes ?? 0, knew: 0, had: [], awake: head.awake, listens: null, expects: [], brakes: [], shortages: sift(Array.isArray(lacks) ? lacks : [], readLasting).all.map(goingOn), known: known.all, pause: readPause(pause) ?? null, modes: sift(Array.isArray(modes) ? modes : [], readMode).all, pauses: sift(Array.isArray(pauses) ? pauses : [], readSpan).all, first: readFirst(goesFirst) ?? null, avoids: sift(Array.isArray(avoids) ? avoids : [], readAvoid).all,
      computers: computers.all.map((one) => ({ ...one, ended: one.ended ?? [], heard: null, back: null, steady_since: null, inside_worked: null, there: [], knows: [], owes: false, outside: NO_USE, inside: NO_USE, used: NO_USE, lately: [], on_card: [], short_from: null, short_since: null, no_card_since: null, old_since: null })),
      jobs: head.jobs.flatMap((mark) => named.get(mark) ?? []), queue: head.queue && { silent: head.queue.silent, beside: head.queue.beside, changes: head.queue.changes, highest: head.queue.highest ?? 0, orders: [], jobs: head.queue.jobs.map((one) => ({ ...one, said: [] })) },
    },
    wrong: jobs.wrong + computers.wrong + known.wrong,
  };
}
