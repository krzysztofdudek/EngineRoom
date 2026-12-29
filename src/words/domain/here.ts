// What may always run in the folder of the person: what the line of a refusal sends there, and code that runs nowhere else.
import type { Found, Refused } from '../../code/offers.ts';

const CANNOT_BE_A_JOB: Readonly<Record<Refused['refused'], boolean>> = {
  'command-in-a-container': true, 'runs-nowhere': true, 'names-a-place': true, 'nobody-gets-it': true, 'not-there': true, 'large-file': true, 'not-one-job': true,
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
