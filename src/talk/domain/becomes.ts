// What a tell of the line means for the command that waits: the state or the end that it hears.
import type { Name } from '../../shared/domain/texts.ts';
import type { Kind } from '../../shared/domain/ways.ts';
import { isForGood, type Because, type NeverRented, type Note } from '../../line/offers.ts';
import type { Found, knownHere, Was } from './handed.ts';
import type { Trouble } from './key.ts';
import type { ToComputer } from './said.ts';
import type { Back, Over, OwnJob, State } from './told.ts';
import type { With } from './fields.ts';

type TellOf<W extends ToComputer['tell']> = With<ToComputer, 'tell', W>;
export type Standing = TellOf<'waits' | 'given' | 'begun'>;

/**
 * The computer where it was typed knows best what the project and the card say. A queue hears neither of a job that stays at home, and one
 * from before 0.9.5 says of the project that it does not name the command, which is no reason any more.
 */
function neverFor(said: NeverRented | null, { to_rented, may_go }: Pick<Found, 'to_rented' | 'may_go'>): NeverRented | null {
  if (said !== 'project-says-no' && said !== 'card-says-no') return said;
  if (to_rented === 'no') return 'project-says-no';
  if (to_rented === 'unknown') return 'settings-unknown';
  if (to_rented === 'packages') return 'brings-packages';
  if (to_rented === 'client-file' || to_rented === 'not-compared') return to_rented;
  return said === 'project-says-no' && may_go !== 'home' && may_go.rented ? 'older-version' : 'card-says-no';
}

export function stateOf(tell: Standing, code: Was | null, found: ReturnType<typeof knownHere>): State {
  const { number } = tell;
  switch (tell.tell) {
    case 'waits': {
      const comes_first = tell.with === null ? tell.comes_first : { what: 'same', number: tell.with } as const;
      return { what: 'waits', number, place: tell.place, after: tell.after, lone: tell.lone, system: tell.system, usual_seconds: tell.usual_seconds, minutes: tell.minutes, reasons: tell.reasons, renting: tell.renting, never_rented: neverFor(tell.never_rented, found), stays: tell.stays, ...tell.starts && { starts: tell.starts }, ...tell.alone && { alone: tell.alone }, ...tell.paused && { paused: tell.paused }, ...comes_first && { comes_first }, ...tell.left_out && { left_out: tell.left_out }, ...tell.aside && { aside: tell.aside },
        // Without that nobody knows what to advise.
        ...tell.other_system && found.system_by && { other_system: { ...tell.other_system, settings: found.system_by === 'settings' ? found.project : null } } };
    }
    case 'given': return { what: 'given', number, on: tell.on };
    case 'begun': return { what: 'begun', number, on: tell.on, ...tell.system && { system: tell.system }, run: tell.run, again: tell.again, folder: tell.own_folder ? 'own' : 'copy', code, fewer: tell.fewer, smaller: tell.smaller, ...tell.shares !== undefined && { shares: tell.shares } };
  }
}

/** The queue never hears that a job that stays at home has a way for each system, so it does not say which one it took. This computer does. */
export function ranHere<T extends ToComputer>(tell: T, here: Name, system: Kind): T {
  if (tell.tell === 'begun') return tell.on === here && !tell.system && tell.shares === undefined ? { ...tell, system } : tell;
  return tell.tell === 'over' && 'run' in tell.over && tell.over.on === here && !tell.over.system && !tell.over.shares ? { ...tell, over: { ...tell.over, system } } : tell;
}

/** The same for whoever asks how it stands. */
export const ownStateOf = ({ what }: State): OwnJob['state'] => what === 'begun' ? 'runs' : what === 'given' ? 'starts' : 'waits';

/** The queue says nothing. `runs_on` is the one of the group that goes on meanwhile. */
export type Quiet = { readonly runs_on: Name | null; readonly trouble: Trouble | null };
/** What a command hears of it. */
export function silentOf(tell: Standing, here: Name, { runs_on, trouble }: Quiet): Extract<State, { what: 'queue' }> {
  const said = { what: 'queue', number: tell.number, answers: false, system: null, runs_on: null, trouble } as const;
  const bar = tell.tell === 'waits' ? tell.reasons.find(({ on }) => on === here) : undefined;
  if (bar?.why === 'group-waits') return { ...said, why: 'group', runs_on };
  return tell.tell === 'waits' && bar && isForGood(bar) ? { ...said, why: 'cannot-here', system: bar.why === 'system' ? tell.system : null } : { ...said, why: 'here' };
}

function backOf({ end: { how, ...end }, there_is }: Extract<Note, { note: 'back' }>): Back {
  if (how === 'silent' || how === 'not-taken' || how === 'no-docker') return { why: how };
  if (how === 'lost') return { why: 'ended-outside' };
  if ('behind' in end) return { why: 'copy-in-use' };
  if (how === 'no-memory') return { why: how, gb: null };
  if (how === 'not-prepared' && 'exit' in end) return { why: how, exit: end.exit };
  if (how === 'lacks' && 'program' in end) return { why: how, program: end.program, least: null, has: null, there_is };
  return { why: 'other' };
}
/** Nothing for a note that no sentence speaks of. */
export function noteOf({ number, note }: TellOf<'note'>): State | null {
  switch (note.note) {
    case 'back': return { what: 'back', number, on: note.on, ...backOf(note) };
    case 'red-before': return { what: 'same', number, how: 'was-red', of: note.number, title: note.title, on: note.on, at: note.at, exit: note.exit };
    case 'joins': return { what: 'same', number, how: 'shares', of: note.number, title: note.title, on: null, at: null, exit: null };
    case 'older-runs': return { what: 'older-runs', number, of: note.number };
    case 'without-its-pair': return null;
  }
}

const WHY: Readonly<Record<Because, Over['why']>> = { 'nobody-can': 'nowhere', 'lost-twice': 'lost-twice', 'not-prepared': 'not-prepared', 'in-own-folder': 'own-folder', 'not-believed': 'not-believed', 'stays-home': 'stays-home', 'looks-like-password': 'looks-like-password' };
/** `here` is where it was typed. */
export function overOf({ number, over, minutes, quiet_minutes }: TellOf<'over'>, here: Name, files: Over['files'], lacks: Over['lacks'] = null): Over | 'not-for-here' {
  if (over.how === 'not-for-here') return over.how;
  const none = { what: 'over', number, how: over.how, on: null, exit: null, elsewhere: false, minutes, quiet_minutes, by: null, result_of: null, files, why: null, stays: null, reasons: [], missing: null, had_company: null, still_seconds: null, lacks: null } as const;
  switch (over.how) {
    case 'ran': case 'too-long': case 'hung': case 'full-disk': case 'full-queue': return { ...none, on: over.on, exit: over.exit, elsewhere: over.on !== here, result_of: over.of, missing: over.missing, had_company: over.had_company, still_seconds: over.still_seconds, lacks, ...over.last_resort && { last_resort: over.last_resort }, ...over.in_order !== undefined && { in_order: over.in_order }, ...over.system && { system: over.system }, ...over.shares && { shares: over.shares } };
    case 'withdrawn': return none;
    case 'not-now': return { ...none, reasons: over.reasons ?? [] };
    case 'replaced': return { ...none, by: over.by };
    case 'did-not-run': return { ...none, lacks, why: WHY[over.because], stays: over.stays, reasons: over.reasons, ...over.in_vain && { in_vain: over.in_vain }, ...over.shares && { shares: over.shares } };
  }
}
