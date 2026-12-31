// Which lines somebody reads who follows a job, and with which code the command ends. It holds no sentence and no output.
import { BARS } from '../../line/offers.ts';
import type { Mark, Name } from '../../shared/domain/texts.ts';
import type { Over, Reason, State, Trouble } from '../../talk/offers.ts';
import type { Says } from './says.ts';
import type { Held } from './speaks.ts';

export const [NOT_NOW, NO_RESULT, ENDED] = [75, 76, 124];
/** A job that waits says after so long for what, and again only when that changes. */
export const SAYS_WHY_AFTER = 60_000;
/** A command asks a silent queue for so long. Its job stays. */
export const ASKS_FOR = 3_600_000;

/** `new`: this command has handed the job in. `wait`: somebody came later, and has read what the job is. */
export type Asker = {
  readonly by: 'new' | 'wait'; /** This computer, and the file with its key. */ readonly here: Name | null; readonly key: string | null;
  /** Whether the job works on a copy. */ readonly copies: boolean;
  /** Whether its command only has a container do the work. */ readonly in_container: boolean;
  /** Of a job that this command has handed in: why it runs in the folder, what prepares it, and the code that is no red. */
  readonly card: { readonly area: Name | null; readonly project: Name } | null; readonly prepare: string | null; readonly gap: number | null;
};
/** Something to show: a line of this program, or what the job said of `from` and was held back. */
export type Shows = Says | { readonly held: Held } | { /** Is said when the worker had something to tell before the command, which in the folder of the person is only this. */ readonly ifHeld: 'no-door' };

export type Stand = Exclude<State, { readonly what: 'same' | 'older-runs' | 'without-its-pair' | 'queue' | 'output' }>;
/** The reasons that were said. `loosely`: as if a computer with enough jobs of a project had too few free cores, because which of the two holds a job back changes with each job that ends. */
type Why = { readonly exactly: string; readonly loosely: string };
export type Told = {
  readonly number: Name | null; /** Where it stands, so far as that was said. */
  readonly last: Stand | null;
  /** The run whose output stands above. */
  readonly run: Mark | null;
  /** Since when it waits, by the clock that never goes back, and the reasons that were said. */
  readonly since: number | null; readonly why: Why | null; readonly placed: boolean;
  /** Since when the queue is silent while this job can only wait for it. */
  readonly silent: number | null;
  /** The job goes into the line of this computer, and that was not said yet. */
  readonly own: boolean;
  /** Its output cannot come, and that was said. */
  readonly late: boolean;
  /** The queue has refused its code, and that was said. */
  readonly stays: boolean;
  /** Why the queue does not let this computer in, so far as that was said. */
  readonly trouble: Trouble | null;
};
export const NOTHING: Told = { number: null, last: null, run: null, since: null, why: null, placed: false, silent: null, own: false, late: false, stays: false, trouble: null };
type Next = { readonly told: Told; readonly shows: readonly Shows[] };

/** What only changes when somebody or something else does: when all that stands in the way is of this kind, waiting alone helps nobody. */
const FIRM: readonly Reason['why'][] = [...BARS.never, ...BARS.away];
/** What a laptop alone has said already with "after job 1". */
const SAID: readonly Reason['why'][] = ['one-at-a-time', 'cores'];
type Renting = Extract<State, { what: 'waits' }>['renting'];
const GOES_WELL: readonly Renting[] = [null, 'soon', 'comes'];
/** The same reasons with other numbers are no news, and neither is a rented computer that comes as it should, or a laptop that wakes for a moment all night. */
const exactly = (reasons: readonly Reason[], renting: Renting) => JSON.stringify([...reasons.map((one) => [one.on, one.why === 'just-back' ? 'silent' : one.why, one.why === 'cores' ? one.needs : one.why === 'needs-quiet' || one.why === 'kept-for-another' ? one.alone?.number ?? 0 : 0, one.why === 'cores' ? one.tuned : one.why === 'short-memory' && one.kept_mb !== null]), GOES_WELL.includes(renting) ? '' : renting]);

const isFull = ({ why }: Reason) => why === 'cores' || why === 'enough-copies';
const loosely = (reasons: readonly Reason[], renting: Renting) => exactly(reasons.map((one) => isFull(one) ? { on: one.on, why: 'enough-copies' } : one), renting);
/** Says why a job waits, when it is time for it. Asked with each news and once when the minute is over. */
export function whyItWaits(told: Told, awake: number, now: number): Next {
  const { last, since, why } = told;
  if (last?.what !== 'waits' || since === null || (!last.reasons.length && last.renting === null)) return { told, shows: [] };
  const { reasons, lone, number, system, renting, never_rented } = last;
  if (lone && reasons.every((one) => SAID.includes(one.why))) return { told, shows: [] };
  const key: Why = { exactly: `${exactly(reasons, renting)}${never_rented ?? ''}`, loosely: `${loosely(reasons, renting)}${never_rented ?? ''}` };
  const isSame = key.exactly === why?.exactly || (key.loosely === why?.loosely && [key, why].some((one) => one.exactly.includes('"enough-copies"')));
  const nobody = reasons.every((one) => FIRM.includes(one.why));
  if (isSame || (!nobody && awake - since < SAYS_WHY_AFTER)) return { told, shows: [] };
  return { told: { ...told, why: key }, shows: [{ say: 'waits-for', number, system, reasons, renting, never_rented, now }] };
}

export function hears(told: Told, state: State, asker: Asker, awake: number, now: number): Next {
  if (state.what === 'same') return { told: { ...told, number: state.number }, shows: [{ say: 'same', state, now }] };
  if (state.what === 'older-runs') return { told: { ...told, number: state.number }, shows: [{ say: 'older-runs', of: state.of }] };
  if (state.what === 'without-its-pair') return { told: { ...told, number: state.number }, shows: [{ say: 'without-its-pair', number: state.number, of: state.of, on: state.on, was_on: state.was_on }] };
  if (state.what === 'output') {
    const { number, comes } = state;
    if (told.late === !comes) return { told, shows: [] };
    return { told: { ...told, number, late: !comes }, shows: [comes ? { say: 'queue-answers' } : { say: 'output-late', number }] };
  }
  if (state.what === 'queue') {
    const number = state.number ?? told.number;
    if (state.answers) return { told: { ...told, number, silent: null, own: false, trouble: null }, shows: told.silent === null ? [] : [{ say: 'queue-answers' }] };
    const { trouble } = state;
    const mends = trouble !== null && trouble !== told.trouble ? [{ say: 'queue-trouble', trouble, here: asker.here, key: asker.key } as const] : [];
    const heard = { ...told, number, trouble: trouble ?? told.trouble };
    if (state.why === 'here') return { told: { ...heard, silent: null, own: true }, shows: mends };
    return { told: { ...heard, silent: told.silent ?? awake }, shows: [...mends, ...told.silent === null ? [{ say: 'queue-silent', number, system: state.system, runs_on: state.runs_on, here: asker.here } as const] : []] };
  }
  const next: Told = { ...told, number: state.number, last: state, own: false };
  if (state.what === 'waits') {
    const own = told.own ? [{ say: 'own-line', number: state.number } as const] : [];
    const first = !told.placed && asker.by === 'new' ? [{ say: 'waits', state } as const] : [];
    const stays = state.stays !== null && !told.stays ? [{ say: 'code-stays', number: state.number, stays: state.stays } as const] : [];
    const then = whyItWaits({ ...next, placed: true, stays: told.stays || stays.length > 0, since: told.last?.what === 'waits' ? told.since : awake, why: told.last?.what === 'waits' ? told.why : null }, awake, now);
    return { told: then.told, shows: [...own, ...first, ...stays, ...then.shows] };
  }
  if (state.what === 'given') {
    // Until it begins its code is fetched and prepared, and that can take minutes. In the own folder it begins at once.
    const isNews = asker.by === 'new' && asker.copies && !told.placed;
    return { told: { ...next, own: told.own, placed: told.placed || isNews }, shows: isNews ? [{ say: 'has-place', number: state.number, on: asker.here && state.on }] : [] };
  }
  if (state.what === 'back') {
    const held = state.why === 'not-prepared' ? [{ held: 'prepare' } as const] : [];
    return { told: next, shows: [...held, { say: 'back', state, prepare: asker.prepare }] };
  }
  if (told.run === state.run) return { told: next, shows: [] };
  const { number, folder, code, fewer, smaller } = state;
  const line: Says = told.run !== null ? { say: 'runs-again', number }
    : folder === 'own' ? { say: 'runs-in-folder', number, card: asker.card }
      : { say: 'runs', number, code, now, own: told.own };
  return { told: { ...next, run: state.run, silent: null }, shows: [line, ...smaller ? [{ say: 'usual-size', number, smaller } as const] : [], ...fewer ? [{ say: 'fewer-cores', number, fewer } as const] : []] };
}

const isRed = ({ how, exit }: Over, gap: number | null) => how !== 'ran' || (exit !== null && exit !== 0 && exit !== gap);
/** Less is not worth a line. */
const STILL_LEAST = 1;
/** The end, and the code with which the command ends too. */
export function ends(over: Over, asker: Asker, now: number): { readonly shows: readonly Shows[]; readonly exit: number } {
  const { how, on, files, minutes, quiet_minutes, number } = over;
  const said = asker.here === null && !over.elsewhere ? null : on;
  if (how === 'withdrawn') return { shows: [{ say: 'withdrawn' }], exit: NO_RESULT };
  if (how === 'replaced') return { shows: [{ say: 'replaced', by: over.by }], exit: NO_RESULT };
  if (how === 'not-now') return { shows: [{ say: 'not-now', number, reasons: over.reasons, now }], exit: NOT_NOW };
  if (how === 'did-not-run') {
    return { shows: [...over.why === 'not-prepared' ? [{ held: 'prepare' } as const] : [], { say: 'did-not-run', over, now }], exit: NO_RESULT };
  }
  const shows: Shows[] = [];
  if (how === 'hung') shows.push({ held: 'programs' }, { say: 'hung', minutes: quiet_minutes });
  if (how === 'too-long') shows.push({ say: 'too-long', minutes });
  if (over.last_resort) shows.push({ say: 'last-resort', on: said, its: over.last_resort });
  else if (how === 'full-disk') shows.push({ say: 'full-disk', of: { on: said } });
  if (how === 'full-queue') shows.push({ say: 'full-disk', of: 'queue' });
  if (how !== 'ran' && asker.in_container) shows.push({ say: 'goes-on-inside' });
  if (!asker.copies) shows.push({ ifHeld: 'no-door' });
  shows.push({ held: 'files' });
  if (files && 'left' in files) shows.push({ say: 'files-left', why: files.left, on });
  else if (files?.count) shows.push({ say: 'files', folder: files.folder });
  if (over.lacks) shows.push({ say: 'lacks', what: over.lacks, on });
  if (over.had_company) shows.push({ say: 'had-company' });
  if (over.still_seconds !== null && over.still_seconds >= STILL_LEAST && isRed(over, asker.gap)) shows.push({ say: 'stood-still', seconds: over.still_seconds, on: said });
  if (over.missing) shows.push({ say: 'not-found', program: over.missing, lone: said === null });
  else if (over.elsewhere && on !== null && how === 'ran' && over.result_of === null && isRed(over, asker.gap)) shows.push({ say: 'red-elsewhere', on });
  shows.push({ say: 'over', over: { ...over, on: said } });
  return { shows, exit: how === 'ran' ? over.exit ?? NO_RESULT : ENDED };
}
