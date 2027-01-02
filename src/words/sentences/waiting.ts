import { reasonOf } from '../domain/holds.ts';
import { areFree, begun, called, many } from './pieces.ts';
import { name, otherSystem } from './because.ts';
import { KIND, waitsForOne, whatItWaitsFor } from './holds.ts';
import { SETTINGS } from './begin.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Trouble } from '../../talk/offers.ts';
import type { Says } from '../domain/says.ts';
import type { Step } from '../../code/offers.ts';
import { NO_ANSWER } from './run.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;

export const handedIn = ({ number }: Of<'handed-in'>): string => `lease: job ${number} is handed in. If this command breaks off, type: lease wait ${number}`;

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
  const how = state.what === 'waits' ? whatItWaitsFor(state, reasonOf(state), now)
    : state.what === 'back' ? `job ${state.number} is back in its place in the queue`
      : `job ${state.number} ${state.what === 'given' ? 'has its place' : 'runs'}${on}`;
  return `lease: ${how}. Wait on with: lease wait ${state.number}`;
}
export const waitsFor = ({ state, reason, now }: Of<'waits-for'>): string => `lease: ${waitsForOne(state, reason, now)}`;

/** The queue never changes the system of a job. Whoever typed it, or keeps the settings, knows whether the other one would do. */
export function otherIsFree({ number, system, on, has, settings }: Of<'other-system'>): string {
  const free = areFree([on], has);
  return `lease: job ${number} waits for ${KIND[system]}, and none is on. ${settings === null ? `${free}. Does this command run there too? Then type: lease cancel ${number}, and hand it in again with --system any`
    : `${free}, but the settings of ${settings} say that this command needs ${called(has === 'linux' ? 'macos' : 'linux')}. If it runs on ${called(has)} too, whoever keeps those settings can write "any" there`}. Else it begins by itself when one is back.`;
}

const ASKS = 'this command keeps asking';
export const ownLine = ({ number }: Of<'own-line'>): string => `${NO_ANSWER}: job ${number} waits here, in this computer's own line`;
export function queueSilent({ number, system, runs_on, here }: Of<'queue-silent'>): string {
  if (runs_on !== null) return `${NO_ANSWER}, and ${runs_on} runs the jobs of this processor meanwhile. This command keeps asking`;
  const why = system === null || system === 'any' ? `, and this job cannot run on ${name(here)}` : `. ${begun(otherSystem([here], system === 'linux' ? 'macos' : 'linux'))}`;
  return `lease: the queue does not answer (no answer)${why}. ${number === null ? 'The job' : `Job ${number}`} keeps its place, and ${ASKS}`;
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
