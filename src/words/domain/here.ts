// What may always run in the folder of the person: what the line of a refusal sends there, and code that runs nowhere else.
import type { Found, Refused } from '../../code/offers.ts';
import { fixedIn } from '../../shared/domain/named.ts';
import type { Kind } from '../../shared/domain/ways.ts';

const CANNOT_BE_A_JOB: Readonly<Record<Refused['refused'], boolean>> = {
  'command-in-a-container': true, 'runs-nowhere': true, 'names-a-place': true, 'way-takes-nothing': true, 'nobody-gets-it': true, 'not-there': true, 'large-file': true, 'not-one-job': true,
  'settings-wrong': false, 'no-system': false, 'another-system': false, 'acts-outside': false, stays: false, 'too-large': false, 'no-room': false, gone: false, 'no-files': false,
  'no-command': false, 'long-words': false, 'cannot-read': false, 'still-changes': false, 'changed-inside': false, 'could-not-ask': false,
};
export const cannotBeJob = ({ refused }: Refused): boolean => CANNOT_BE_A_JOB[refused];
/** Whether this code goes to no other computer. What can be mended, a card that cannot be read or a password in a file, decides nothing. */
const GOES_NOWHERE: Readonly<Record<NonNullable<Found['stays']>['why'], boolean>> = {
  stays: true, 'names-no-computer': true, 'no-card': true, 'no-repository': true, 'not-compared': true, 'files-of-kept': true, 'history-of-kept': true,
  'two-cards': false, 'broken-card': false, 'could-not-look': false, 'looks-like-password': false, 'command-looks-like-password': false, 'taken-along-stays': false,
};
export const isKeptHere = ({ stays }: Pick<Found, 'stays'>): boolean => stays !== null && GOES_NOWHERE[stays.why];
/**
 * What runs in the folder of the person when nobody keeps the line: the command of the way for this system, where the project names one. What was
 * typed for the star stays as it was typed, because a file that a job takes along lies here at its own place.
 */
export function inFolder({ on, kind, job }: Pick<Found, 'on' | 'kind' | 'job'>, system: Kind, typed: readonly string[]): readonly string[] {
  const own = on?.[system]?.job.command;
  if (!own || kind.command === null || JSON.stringify(own) === JSON.stringify(job.command)) return typed;
  const behind = typed.slice(fixedIn(kind.command));
  return [...own.slice(0, own.length - behind.length).map(String), ...behind];
}
