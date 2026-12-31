import { called, listed, long, many } from './pieces.ts';
import { beside, isFull, name, neverRented, reasons } from './because.ts';
import { SETTINGS } from './begin.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Reason, State, Trouble } from '../../talk/offers.ts';
import type { Says } from '../domain/says.ts';
import type { Step } from '../../code/offers.ts';
import { NO_ANSWER } from './run.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;
type Waits = Extract<State, { what: 'waits' }>;

type Cores = Extract<Reason, { why: 'cores' }>;
const isCores = (one: Reason): one is Cores => one.why === 'cores';
const coresOf = (full: readonly Cores[]) => listed(full.map(({ on, needs }) => `${many(needs, 'free core')} on ${name(on)}`), 'or');

const kind = ({ lone, system }: Waits) => lone ? '' : system === 'any' ? ', takes the first free computer' : `, waits for a computer with ${called(system)}`;
const place = (state: Waits, how = kind(state)) => `job ${state.number} is number ${state.place} in the queue${state.after === null ? '' : `, after job ${state.after}`}${how}`;
export function waits({ state }: Of<'waits'>): string {
  const time = state.usual_seconds !== null ? `, usually runs ${long(state.usual_seconds)}` : state.minutes !== null ? `, is ended after ${state.minutes} min` : '';
  return `lease: ${place(state)}${time}. When this command is cut: lease wait ${state.number}`;
}
export const hasPlace = ({ number, on }: Of<'has-place'>): string => `lease: job ${number} has its place${on === null ? '' : ` on ${on}`}. When this command is cut: lease wait ${number}`;

/** Before anything was handed in, so a command that is cut now has no job. */
export const looksLater = (): string => 'lease: before code may leave, this computer looks through it, one project at a time. Another one is first, and this command waits for its turn';

const STEPS: Readonly<Record<Step, string>> = {
  finds: 'reads the folder and its settings', copies: 'takes a copy of the files with Git', compares: 'compares the code with the repositories that its cards keep', waits: 'looks through another project first',
  looks: 'looks through the code for passwords and keys', packs: 'packs the packages of the folder', stamps: 'notes how the files of the folder are now',
};
export const notHandedIn = ({ step, minutes }: Of<'not-handed-in'>): string => `lease: the job is not handed in yet after ${many(minutes, 'minute')}: this computer ${STEPS[step]}. When this command is cut now, nothing has run`;
export const notNowHere = ({ step, minutes }: Of<'not-now-here'>): string => `lease: --now does not wait longer than ${many(minutes, 'minute')} for this computer: this computer ${STEPS[step]}. The job was not handed in, and nothing ran`;

/** Where a job stands when somebody has waited long enough. */
export function stands({ state, now }: Of<'stands'>): string {
  const on = 'on' in state && state.on !== null ? ` on ${state.on}` : '';
  const [others, full] = state.what === 'waits' ? [beside(state.reasons), state.reasons.filter(isCores).filter(isFull)] : [[], []];
  // How many are free may have changed since this was heard.
  const how = state.what === 'waits' ? `${full.length > 0 && !state.lone ? place(state, `, needs ${coresOf(full)}`) : place(state)}${others.length ? ` (${reasons(others, now)})` : ''}`
    : state.what === 'back' ? `job ${state.number} is back in its place in the queue`
      : `job ${state.number} ${state.what === 'given' ? 'has its place' : 'runs'}${on}`;
  return `lease: ${how}. Wait on with: lease wait ${state.number}`;
}

const ENDS = 'This command ends with the result';
const holding = ({ holds }: Cores) => holds.map(({ number, project, cores, runs_seconds, usual_seconds }) =>
  `${number === null ? 'a job of another computer' : `job ${number}${project === null ? '' : ` of ${project}`}`} on ${many(cores, 'core')}, for ${usual_seconds === null || usual_seconds < 90 || runs_seconds < 90 ? long(runs_seconds) : Math.round(runs_seconds / 60) + ' min'}${usual_seconds === null ? '' : ` of its usual ${usual_seconds < 90 ? `${Math.round(usual_seconds)} s` : Math.round(usual_seconds / 60)}`}`).join('; ');

const RENTS: Readonly<Record<NonNullable<Waits['renting']>, string>> = {
  comes: ' A rented computer is on its way.', soon: '', 'service-pauses': ' The renting service starts no computer just now.', 'starts-of-the-day': ' The renting service starts no more computers today.',
  'most-at-once': ' Nothing more is rented until a rented computer has ended.', 'money-set-aside': ' Nothing more is rented until a rented computer has ended.',
  'money-of-the-day': ' Nothing more is rented today.', 'money-of-the-month': ' Nothing more is rented this month.',
};
/** Nobody knows when a silent computer comes back, so whoever waits hears what they can do. */
function comesBack(number: Name, all: readonly Reason[]): string {
  const silent = all.filter((one) => one.why === 'silent' && one.since !== null).map(({ on }) => name(on));
  return silent.length ? `. This job starts by itself when ${listed(silent, 'or')} is back, also after days, and lease cancel ${number} withdraws it` : '';
}
/** Memory for the graphics card may never come free by itself, so whoever waits for it hears what they can do. */
function makesRoom(number: Name, all: readonly Reason[]): string {
  const those = all.flatMap((one) => one.why === 'short-memory' && one.card && one.needs_mb !== null ? [{ on: one.on, needs_mb: one.needs_mb, ...one.card }] : []);
  if (!those.length) return '';
  const small = those.filter(({ needs_mb, spare_mb, has_mb }) => has_mb !== null && needs_mb + spare_mb > has_mb);
  if (small.length < those.length) return `. It starts by itself once so much is free. Until then you can end other programs there, take a smaller model, or withdraw the job: lease cancel ${number}`;
  const has = listed(small.map(({ on, has_mb }) => `${name(on)} has only ${Math.round((has_mb ?? 0) / 1024)} GB in all`));
  return `. ${has}, so this job can never start there. Take a smaller model, and change the words of the command with it, because the queue knows by them what a job needs. This one is withdrawn with: lease cancel ${number}`;
}
const goesOn = (all: readonly Reason[]): string =>
  all.some((one) => one.why === 'short-memory' && one.brake_since !== undefined) ? '. That is over as soon as enough memory is free, and after a while in any case, and then the job starts by itself' : '';
export function waitsFor({ number, system, reasons: all, renting, never_rented, now }: Of<'waits-for'>): string {
  const never = neverRented(never_rented, all);
  const [taken, rents] = [all.filter(isCores), renting !== null ? RENTS[renting] : never === null ? '' : ` ${never.charAt(0).toUpperCase()}${never.slice(1)}.`];
  if (taken.length) {
    const [full, tuned] = [taken.filter(isFull), taken.filter((one) => !isFull(one))];
    const there = taken.filter(({ holds }) => holds.length).map((one) => ` ${taken.length === 1 ? 'There' : `On ${name(one.on)}`}: ${holding(one)}.`).join('');
    const others = beside(all).filter((one) => full.length > 0 || !tuned.some((its) => its === one));
    return `lease: job ${number} waits for ${full.length ? coresOf(full) : `a place: ${reasons(tuned, now)}`}.${there}${others.length ? ` ${reasons(others, now)}.` : ''}${rents} When a place comes free is not known. ${ENDS}`;
  }
  const needs = system === 'any' ? '' : `. It needs ${called(system)}`;
  const [last, others] = [all.filter(({ why }) => why === 'others-can'), beside(all).filter(({ why }) => why !== 'others-can')];
  // The last one could run it, so "no computer can" would not be true. Nor does it wait for a rented one while none is to come.
  if (last.length && others.length && renting !== 'soon' && renting !== 'comes') {
    return `lease: job ${number} waits for another computer, because ${reasons(last, now)}${needs}: ${reasons(others, now)}${makesRoom(number, others)}${goesOn(others)}${renting === null && !rents ? '' : `.${rents} ${ENDS}`}`;
  }
  // Only a rented one is left, and nobody should take the silence until it is there for a hang.
  if (renting !== null) return `lease: job ${number} waits for a rented computer.${rents}${all.length ? ` No other one can run it now: ${reasons(all, now)}.` : ''} ${ENDS}`;
  return `lease: job ${number} waits: no computer can run it now${needs}: ${reasons(all, now)}${makesRoom(number, all)}${goesOn(all)}${comesBack(number, all)}${rents && `.${rents} ${ENDS}`}`;
}

const ASKS = 'this command keeps asking';
export const ownLine = ({ number }: Of<'own-line'>): string => `${NO_ANSWER}: job ${number} waits here, in this computer's own line`;
export function queueSilent({ number, system, runs_on, here }: Of<'queue-silent'>): string {
  if (runs_on !== null) return `${NO_ANSWER}, and ${runs_on} runs the jobs of this processor meanwhile. This command keeps asking`;
  const why = system === null || system === 'any' ? `this job cannot run on ${name(here)}` : `${name(here)} has no ${called(system)}`;
  return `lease: the queue does not answer (no answer), and ${why}. ${number === null ? 'The job' : `Job ${number}`} keeps its place, and ${ASKS}`;
}
const ITS_FILE = `the file that "key_file" names in ${SETTINGS}`;
const SAME_KEY = 'The same key has to lie here and on the computer that keeps the queue';
/** Why the queue does not let a computer in, and what somebody has to do there. */
export function whyNotIn(trouble: Trouble, here: Name | null, key: string | null): string {
  const on = name(here);
  switch (trouble) {
    case 'key-absent': return `the queue does not let ${on} in, because ${on} has no key: "key_file" in ${SETTINGS} names no file. ${SAME_KEY}`;
    case 'key-open-to-others': return `the queue does not let ${on} in, because another account can read its key or change it, and then it does not count. ${key === null ? `Only your own account may reach ${ITS_FILE}` : `Type: chmod 600 ${key}`}`;
    case 'key-wrong': return `the queue does not let ${on} in, because ${ITS_FILE} holds no key. ${SAME_KEY}`;
    case 'key-unread': return `the queue does not let ${on} in, because its key could not be read: ${ITS_FILE}`;
    case 'key-refused': return `the queue does not let ${on} in: it has another key for ${on}, or none. ${SAME_KEY}`;
    case 'other-name': return `the queue does not let ${on} in: it knows the key of ${on} under another name. "name" in ${SETTINGS} has to be the name that the queue knows`;
    case 'too-far-apart': return `the queue does not let ${on} in: the versions of Engine Room on the two computers do not understand each other. Type the first command of the installation again on the older one`;
  }
}
export const queueTrouble = ({ trouble, here, key }: Of<'queue-trouble'>): string => `lease: ${whyNotIn(trouble, here, key)}`;
export const outputLate = ({ number }: Of<'output-late'>): string => `lease: the queue does not answer. Job ${number} goes on without it, and its output comes when the queue answers again`;
export const queueAnswers = (): string => 'lease: the queue answers again';
export const anHour = ({ number }: Of<'an-hour'>): string =>
  `lease: the queue has not answered for an hour. ${number === null ? 'The job keeps its place: lease status shows it' : `Job ${number} keeps its place. Go on with: lease wait ${number}`}`;

export const cut = ({ number }: Of<'cut'>): string => `lease: this command was cut, the job was not: lease wait ${number} gives its result, lease cancel ${number} withdraws it`;
export const cutEarly = (): string => 'lease: this command was cut before its job was handed in. Nothing ran';
/** The job was on its way, and no answer had come yet. */
export const cutBetween = (): string => 'lease: this command was cut while its job was being handed in. When it got there it goes on: lease status shows it';
export const cutTied = (): string => 'lease: this command was cut, and its job ends with it';
