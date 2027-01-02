// Which lines somebody reads who follows a job, and with which code the command ends. It holds no sentence and no output.
import type { KeptFrom, Noted } from '../../shared/domain/noted.ts';
import type { Mark, Name } from '../../shared/domain/texts.ts';
import { packagesOf } from '../../code/offers.ts';
import type { Over, State, Trouble } from '../../talk/offers.ts';
import { isRentedName } from '../../line/offers.ts';
import { isLate, PASSED_MS, waitsOn, type On } from './holds.ts';
import type { Says } from './says.ts';
import type { Held } from './speaks.ts';

export const [NOT_NOW, NO_RESULT, ENDED] = [75, 76, 124];
/** A job that waits says after so long for what, and again only when that changes. */
export const SAYS_WHY_AFTER = 60_000;
/** Causes that pass by themselves can take turns for hours. After one was said in place of another, the next one comes so much later. */
const TURNS_AFTER = 600_000;
/** The hour of a job is said again when it has moved by more than this, or when it is over for so long and the job still waits. */
const MOVES_MS = 600_000;
/** A command asks a silent queue for so long. Its job stays. */
export const ASKS_FOR = 3_600_000;

/** `new`: this command has handed the job in. `wait`: somebody came later, and has read what the job is. */
export type Asker = {
  readonly by: 'new' | 'wait'; /** This computer, and the file with its key. */ readonly here: Name | null; readonly key: string | null;
  /** Whether the job works on a copy. */ readonly copies: boolean;
  /** Whether its command only has a container do the work. */ readonly in_container: boolean;
  /** Of a job that this command has handed in: why it runs in the folder, what prepares it, and the code that is no red. */
  /** It was typed with `--clean`. */
  readonly clean?: boolean;
  readonly card: { readonly area: Name | null; readonly project: Name } | null; readonly prepare: string | null; readonly gap: number | null;
};
/** Something to show: a line of this program, or what the job said of `from` and was held back. */
export type Shows = Says | { readonly held: Held } | { /** Is said when the worker had something to tell before the command, which in the folder of the person is only this. */ readonly ifHeld: 'no-door' };

export type Stand = Exclude<State, { readonly what: 'same' | 'older-runs' | 'without-its-pair' | 'queue' | 'output' }>;
export type Told = {
  readonly number: Name | null; /** Where it stands, so far as that was said. */
  readonly last: Stand | null;
  /** The run whose output stands above. */
  readonly run: Mark | null;
  /** Since when it waits, by the clock that never goes back, and the reasons that were said. */
  readonly since: number | null; readonly why: On | null;
  /** Since when the cause that was said holds no more, whatever came after it, and until when nothing is said of that. */
  readonly turned: { readonly since: number; readonly until: number } | null;
  /** When one cause that passes by itself was last said in place of another one. */
  readonly changed: number | null; readonly placed: boolean;
  /** Since when the queue is silent while this job can only wait for it. */
  readonly silent: number | null;
  /** The job goes into the line of this computer, and that was not said yet. */
  readonly own: boolean;
  /** Its output cannot come, and that was said. */
  readonly late: boolean;
  /** The queue has refused its code, and that was said. */
  readonly stays: boolean;
  /** That a computer of the other system is free was said. Once is enough for a job. */
  readonly other: boolean;
  /** Why the queue does not let this computer in, so far as that was said. */
  readonly trouble: Trouble | null;
  /** What its worker has noted of this run. `kept` waits until the job has begun, and `clean` is over once it is heard or missed. */
  readonly kept: KeptFrom | null; readonly clean: boolean; readonly large: boolean;
};
export const NOTHING: Told = { number: null, last: null, run: null, since: null, why: null, turned: null, changed: null, placed: false, silent: null, own: false, late: false, stays: false, other: false, trouble: null, kept: null, clean: false, large: false };
type Next = { readonly told: Told; readonly shows: readonly Shows[] };

/** Says why a job waits, when it is time for it. Asked with each news, once when a minute is over, and when an hour that was said has passed. */
export function whyItWaits(before: Told, awake: number, now: number): Next {
  const { told, shows } = whyNow(before, awake, now);
  const { last, since } = told;
  const its = last?.what === 'waits' ? last.other_system : undefined, [on] = its?.free ?? [];
  if (told.other || last?.what !== 'waits' || since === null || !its || !on || awake < since + SAYS_WHY_AFTER) return { told, shows };
  return { told: { ...told, other: true }, shows: [...shows, { say: 'other-system', number: last.number, system: last.system, on, has: its.has, settings: its.settings }] };
}
function whyNow(told: Told, awake: number, now: number): Next {
  const { last, since, why } = told;
  if (last?.what !== 'waits' || since === null) return { told, shows: [] };
  const on = waitsOn(last, why?.on ?? null, now);
  if (!on) return { told, shows: [] };
  let { changed } = told;
  if (why !== null && on.key === why.key) {
    // An hour that was said stands until it has passed, or until it is another one.
    const isSame = why.starts === null ? on.starts === null : !isLate(why, now) && (on.starts === null || Math.abs(on.starts - why.starts) <= MOVES_MS);
    if (isSame) return { told: { ...told, turned: null }, shows: [] };
  } else if (on.passes) {
    // Cores and memory lack in turn, and what is over again within the minute is no news.
    const from = why === null ? since : told.turned?.since ?? awake;
    const isTurn = why !== null && why.passes && why.rented === on.rented;
    const until = Math.max(from + SAYS_WHY_AFTER, isTurn && changed !== null ? changed + TURNS_AFTER : 0);
    if (awake < until) return { told: { ...told, turned: why === null ? null : { since: from, until } }, shows: [] };
    if (isTurn) changed = awake;
  }
  return { told: { ...told, why: on, turned: null, changed }, shows: [{ say: 'waits-for', state: last, reason: on.reason, now }] };
}
/** In so many milliseconds that has to be asked again, though no news may come. Nothing when only news change it. */
export function asksAgainIn({ last, since, why, turned, other }: Told, awake: number, now: number): number {
  if (last?.what !== 'waits' || since === null) return 0;
  const until = why === null ? since + SAYS_WHY_AFTER : turned?.until;
  const all = [...until === undefined ? [] : [until - awake], ...!other && last.other_system ? [since + SAYS_WHY_AFTER - awake] : [], ...why?.starts != null ? [why.starts + PASSED_MS + 1 - now] : []].filter((ms) => ms > 0);
  return all.length ? Math.min(...all) : 0;
}

/** The line of a job that came back has said this one already. */
function saidBy(last: Told['last'], state: Extract<State, { what: 'waits' }>, now: number): On | null {
  const on = last?.what === 'back' && last.why === 'copy-in-use' ? waitsOn(state, last.on, now) : null;
  return on?.reason?.why === 'copy-in-use' ? on : null;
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
    const first = !told.placed && asker.by === 'new' ? [{ say: 'handed-in', number: state.number } as const] : [];
    const stays = state.stays !== null && !told.stays ? [{ say: 'code-stays', number: state.number, stays: state.stays } as const] : [];
    const then = whyItWaits({ ...next, placed: true, stays: told.stays || stays.length > 0, since: told.last?.what === 'waits' ? told.since : awake, why: told.last?.what === 'waits' ? told.why : saidBy(told.last, state, now), turned: told.last?.what === 'waits' ? told.turned : null, changed: told.last?.what === 'waits' ? told.changed : null }, awake, now);
    return { told: then.told, shows: [...own, ...first, ...stays, ...then.shows] };
  }
  if (state.what === 'given') {
    // Until it begins its code is fetched and prepared, and that can take minutes. In the own folder it begins at once.
    const isNews = asker.by === 'new' && asker.copies && !told.placed;
    return { told: { ...next, own: told.own, placed: told.placed || isNews }, shows: isNews ? [{ say: 'handed-in', number: state.number }] : [] };
  }
  if (state.what === 'back') {
    const held = state.why === 'not-prepared' ? [{ held: 'prepare' } as const] : [];
    return { told: { ...next, kept: null, clean: false, large: false }, shows: [...held, { say: 'back', state, prepare: asker.prepare }] };
  }
  if (told.run === state.run) return { told: next, shows: [] };
  const { number, folder, code, fewer, smaller, shares, on, system } = state;
  const line: Says = told.run !== null ? { say: 'runs-again', number }
    : folder === 'own' ? { say: 'runs-in-folder', number, card: asker.card }
      : { say: 'runs', number, code, now, own: told.own, ...shares !== undefined ? { shares } : asker.here !== null && on !== null && system !== undefined && { there: { on, system } } };
  return { told: { ...next, run: state.run, silent: null, kept: null }, shows: [line, ...told.kept ? [{ say: 'began-on-kept', number, on: asker.here && state.on, kept: told.kept } as const] : [], ...smaller ? [{ say: 'usual-size', number, smaller } as const] : [], ...fewer ? [{ say: 'fewer-cores', number, fewer, on: asker.here && state.on } as const] : []] };
}

/** What a worker notes of its job comes with the output, and that may be here before or after the word that it has begun. */
export function notes(told: Told, noted: Noted, asker: Asker): Next {
  const { last, number } = told;
  if (noted.note === 'clean') return { told: { ...told, clean: true }, shows: [] };
  if (noted.note === 'too-large') return number === null ? { told, shows: [] } : { told: { ...told, large: true }, shows: told.large ? [] : [{ say: 'files-left', number, why: 'too-large', on: null }] };
  if (noted.note === 'share') return { told, shows: [{ say: 'share', ...noted }] };
  const kept = { of: noted.of, folders: noted.folders.filter((one) => packagesOf(one) !== one.replace(/\/+$/, '')) };
  if (!kept.folders.length) return { told, shows: [] };
  return last?.what === 'begun' ? { told, shows: [{ say: 'began-on-kept', number: last.number, on: asker.here && last.on, kept }] } : { told: { ...told, kept }, shows: [] };
}
/** The command prints, or is over, and its worker has not said that it began clean. */
export function missesClean(told: Told, asker: Asker): Next {
  const { last, clean } = told;
  return asker.clean && !clean && last?.what === 'begun' ? { told: { ...told, clean: true }, shows: [{ say: 'not-clean', number: last.number, on: asker.here && last.on }] } : { told, shows: [] };
}

const isRed = ({ how, exit }: Over, gap: number | null) => how !== 'ran' || (exit !== null && exit !== 0 && exit !== gap);
/** Less is not worth a line. */
const STILL_LEAST = 1;
function broughtBack({ files, number, on, lacks }: Over, isLargeSaid: boolean): readonly Shows[] {
  const shows: Shows[] = [{ held: 'files' }];
  if (files && 'left' in files) { if (!isLargeSaid || files.left !== 'too-large') shows.push({ say: 'files-left', number, why: files.left, on }); }
  else if (files?.count) {
    shows.push({ say: 'files', folder: files.folder });
    if (files.behind) shows.push({ say: 'files-left', number, why: files.behind, on: null, some: true });
  }
  if (lacks) shows.push({ say: 'lacks', what: lacks, on });
  return shows;
}
/** The end, and the code with which the command ends too. */
export function ends(over: Over, asker: Asker, now: number, isLargeSaid = false): { readonly shows: readonly Shows[]; readonly exit: number } {
  const { how, on, minutes, quiet_minutes, number } = over;
  const said = asker.here === null && !over.elsewhere ? null : on;
  if (how === 'withdrawn') return { shows: [{ say: 'withdrawn' }], exit: NO_RESULT };
  if (how === 'replaced') return { shows: [{ say: 'replaced', by: over.by }], exit: NO_RESULT };
  if (how === 'not-now') return { shows: [{ say: 'not-now', number, reasons: over.reasons, now }], exit: NOT_NOW };
  if (how === 'did-not-run') {
    return { shows: [...over.why === 'not-prepared' ? [{ held: 'prepare' } as const] : [], ...over.shares ? broughtBack(over, isLargeSaid) : [], { say: 'did-not-run', over, now }], exit: NO_RESULT };
  }
  const shows: Shows[] = [];
  if (how === 'hung') shows.push({ held: 'programs' }, { say: 'hung', minutes: quiet_minutes });
  if (how === 'too-long') shows.push({ say: 'too-long', minutes });
  if (over.last_resort) shows.push({ say: 'last-resort', on: said, its: over.last_resort });
  else if (how === 'full-disk') shows.push({ say: 'full-disk', of: { on: said } });
  if (how === 'full-queue') shows.push({ say: 'full-disk', of: 'queue' });
  if (how !== 'ran' && asker.in_container) shows.push({ say: 'goes-on-inside' });
  if (!asker.copies) shows.push({ ifHeld: 'no-door' });
  shows.push(...broughtBack(over, isLargeSaid));
  if (over.had_company) shows.push({ say: 'had-company' });
  if (over.still_seconds !== null && over.still_seconds >= STILL_LEAST && isRed(over, asker.gap)) shows.push({ say: 'stood-still', seconds: over.still_seconds, on: said });
  if (over.missing) shows.push({ say: 'not-found', program: over.missing, lone: said === null });
  // Something of its own has been said of why it may be red, or nobody knows how its computer was. A rented one has nothing of the person's, and that alone may be why.
  const isDoubted = !over.in_order || (on !== null && isRentedName(on)) || over.missing !== null || over.had_company || over.lacks !== null || (over.still_seconds ?? 0) >= STILL_LEAST;
  const red = isRed(over, asker.gap);
  if (!over.missing && isDoubted && over.elsewhere && on !== null && how === 'ran' && over.result_of === null && !over.shares && red) shows.push({ say: 'red-elsewhere', on });
  shows.push({ say: 'over', over: { ...over, on: said }, red: red && how === 'ran', in_order: !isDoubted });
  return { shows, exit: how === 'ran' ? over.exit ?? NO_RESULT : ENDED };
}
