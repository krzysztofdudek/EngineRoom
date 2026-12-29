// What the guard says: into the output of a command that it ends, and to whoever asks how it stands.
import type { Kept, Noted } from '../../guard/offers.ts';
import type { Says } from '../domain/says.ts';
import { atTime, quoted, short } from './pieces.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;

const MAY = 'a test run, a build or a check';
const SHOWN = 100;
const typedIn = ({ words, cut }: Noted) => `${words.map(quoted).join(' ')}${cut ? ' ...' : ''}`;
function inShort(noted: Noted): string {
  const all = typedIn(noted);
  return all.length > SHOWN ? `${all.slice(0, SHOWN)}...` : all;
}
function ended(noted: Noted): string {
  const handed = `lease cpu ${noted.system === null ? '' : `--system ${noted.system} `}-- ${noted.cut ? '<the whole command>' : typedIn(noted)}`;
  return `this command ${noted.ended ? 'was' : 'would have been'} ended (${inShort(noted)}). It used 60 seconds of processor time outside the queue, which is all ${MAY} may use there. Hand it in, from the root of the repository:  ${handed}`;
}
const AFTER = 'red results in the output above may come from this end, not from the code, and what the command had changed for a while may still lie in the folder: look at git status. One test file at a time runs freely';
/** It begins on a line of its own, wherever the command has stopped. */
export const guardEnded = ({ noted }: Of<'guard-ended'>): string => `\nlease: ${ended(noted)}\nlease: ${AFTER}\n`;

const STANDS: Readonly<Record<NonNullable<Kept['how']> | 'off', string>> = {
  off: 'lease: the guard is off. With lease guard on this computer ends heavy work beside the queue',
  on: `lease: the guard is on: it ends ${MAY} that an agent has started beside the queue, after 60 seconds of processor time`,
  'only-says': `lease: the guard only notes what it would end: ${MAY} that an agent has started beside the queue, after 60 seconds of processor time. Nothing is ended`,
};
export const guardStands = ({ kept: { how, noted }, now }: Of<'guard'>): string => [
  STANDS[how ?? 'off'],
  ...noted.map((one) => `${atTime(one.at, now)}${one.folder === null ? '' : ` in ${short(one.folder)}`}: ${ended(one)}`),
  ...noted.some((one) => one.ended) ? [`lease: ${AFTER}`] : [],
].join('\n');
export const guardNotKept = (): string => 'lease: this could not be kept, because the disk is full or takes no change. The guard stands as it did before';
