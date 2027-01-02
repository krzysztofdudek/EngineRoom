import type { Says } from '../domain/says.ts';
import { isRentedName, type Refused } from '../../line/offers.ts';
import { inGigabytes, listed, long, many, placed } from './pieces.ts';
import { reasons } from './because.ts';
import { neverRuns } from './holds.ts';

type Ran = Extract<Says, { say: 'did-not-run' }>['over'];
type Of<S extends Says['say']> = Extract<Says, { say: S }>;

export const hadCompany = (): string =>
  'lease: this job wanted quiet, but jobs of another area ran on the same processor meanwhile. What it measured may be too slow for that reason alone';
export const stoodStill = ({ seconds, on }: Of<'stood-still'>): string =>
  `lease: this job stood still for ${long(seconds)}, because something on ${on ?? 'this computer'} stopped it for a while. A test that timed out may be red for that reason alone`;
export const redElsewhere = ({ on }: Of<'red-elsewhere'>): string =>
  `lease: this red result comes from ${on}, another computer: other system, other speed, other programs. Before you mend anything, repeat what failed in your own folder: lease --here ...${isRentedName(on) ? ' A rented computer has none of your files, programs or networks. When this command cannot work without them, its entry in lease.json can say so with "rent": false' : ''}`;
export const tooLong = ({ minutes }: Of<'too-long'>): string =>
  `lease: the job ran longer than ${minutes === null ? 'it may' : many(minutes, 'minute')} and was ended. If it is healthy and only needs more, hand it in with lease --minutes <more>`;
export const hung = ({ minutes }: Of<'hung'>): string =>
  `lease: the command hung: ${minutes === null ? '' : `for ${many(minutes, 'minute')} `}it did no work (under 2 % of one core) and printed nothing, so it was ended. What it still ran stands above. If this command only waits for something, its project's settings can allow longer ("quietMinutes")`;

export const goesOnInside = (): string =>
  'lease: what the command had started inside the container was not ended and may still run there. End it in the container, or start that container again';

export const noDoor = (): string =>
  'lease: Docker did not answer in time, or it is not on this computer, so nobody saw what this command made there. Containers that it has started are not cleared up. Look with docker ps, and remove what you do not need';

export const fullDisk = ({ of }: Of<'full-disk'>): string =>
  `lease: the job was ended, because the disk of ${of === 'queue' ? 'the computer that keeps the queue' : of.on ?? 'this computer'} is almost full and has no room for more of its output. Make room there, or let the command print less`;

export const lastResort = ({ on, its: { memory_free_mb, disk_free_mb, held_mb } }: Of<'last-resort'>): string =>
  `lease: the job was ended as a last resort, because ${on ?? 'this computer'} had ${memory_free_mb < 1024 ? '' : 'only '}${inGigabytes(memory_free_mb)} of memory and ${inGigabytes(disk_free_mb)} of its disk left. It held ${inGigabytes(held_mb)} of memory. Type it again when more is free there, or make it smaller`;

export const notFound = ({ program, lone }: Of<'not-found'>): string =>
  `lease: ${program} was not found${lone ? '' : ' on any computer that this job may use'}: a typing mistake, a package that is not installed in the project, or a program to install`;

/** `share 2 of 3`, `shares 2 and 3 of 3`. */
const those = (ks: readonly number[], of?: number): string => `${ks.length === 1 ? 'share' : 'shares'} ${listed(ks.map(String))}${of === undefined ? '' : ` of ${of}`}`;
/** The last line of a run that came to an end. */
export function over({ over: { number, how, on: its, system, exit, result_of, shares }, red, in_order }: Of<'over'>): string {
  const on = its && placed(its, system);
  if (result_of !== null) return `lease: job ${number} took the result of job ${result_of}`;
  if (shares && !shares.red.length && !shares.not_run.length) return `lease: job ${number} ran in ${many(shares.ks.length, 'share')}`;
  if (shares) return `lease: job ${number} ${red ? `failed (exit ${exit})` : 'was ended'}. Red: ${those(shares.red, shares.n)}. ${shares.not_run.length ? `Did not run: ${those(shares.not_run)}. To run only these` : 'To run only what was red'} once more: lease --red ${number}`;
  if (red) return `lease: job ${number} failed (exit ${exit})${in_order ? `. ${on ?? 'This computer'} was in order, so look for the cause in the job` : ` on ${on ?? 'this computer'}`}`;
  return `lease: job ${number} ${how === 'ran' ? 'ran' : 'was ended'} on ${on ?? 'this computer'}`;
}
export const withdrawn = (): string => 'lease: ended by lease cancel';
export const replaced = ({ by }: Of<'replaced'>): string => `lease: the same command was handed in again from this folder and takes this one's place${by === null ? '' : ` as job ${by}`}`;
export const notNow = ({ number, reasons: all, now }: Of<'not-now'>): string =>
  `lease: no computer takes this job now, and --now does not wait: ${all.length ? `${reasons(all, now)}. Job` : 'job'} ${number} is withdrawn`;

/** Why the queue gave the code to nobody. An older queue does not say which of the reasons it was, and then nobody guesses. */
const STAYS: Readonly<Record<Refused, string | null>> = {
  'stays-home': null,
  'card-keeps-it': "a card on the queue's computer keeps it",
  'nothing-to-compare': "a card on the queue's computer keeps a repository that does not lie there, so nobody can compare the two",
  'card-unread': `what a card on the queue's computer has under "stays" cannot be read, so nobody can tell whether it keeps this code`,
  'nobody-can-judge': `it holds files from no repository, and a card on the queue's computer has no "words" by which to tell whose they are`,
  'looks-like-password': 'a file in it looks like a password',
};
const staysAtHome = (number: string, stays: Refused): string => {
  const because = STAYS[stays];
  return `lease: the queue gives the code of job ${number} to no other computer${because === null ? '' : `, because ${because}`}. So only the computer where it was typed may run it`;
};
export const codeStays = ({ number, stays }: Of<'code-stays'>): string => `${staysAtHome(number, stays)}, and the job waits for that one`;
function neverLeaves({ number, why, stays, reasons: all }: Of<'did-not-run'>['over'], now: number): string {
  const isSecret = why === 'looks-like-password';
  const here = all.length ? `, and ${reasons(all, now)}` : '';
  const does = isSecret ? `If it is none, the project's lead names the file under "notSecret" in its settings` : 'To run it in your own folder all the same: lease --here cpu -- <command>';
  return `${staysAtHome(number, stays ?? (isSecret ? why : 'stays-home'))}${here}. The command did not run. ${does}`;
}
/** Why its runs never got further than their beginning. */
const IN_VAIN: Readonly<Record<NonNullable<Ran['in_vain']>['how'], string>> = { 'no-code': 'its code did not get to the computer', 'no-room': 'there was no room for its copy' };
/** Of a job in shares, what kept the first of those from running that did not. */
export function didNotRun({ over, now }: Of<'did-not-run'>): string {
  const { shares, number } = over, [first] = shares?.not_run ?? [];
  if (!shares || first === undefined) return noResult(over, `job ${number}`, now, '. Withdrawn');
  return `${noResult(over, `share ${first} of job ${number}`, now, '')}. Did not run: ${those(shares.not_run, shares.n)}. To run only what did not run once more: lease --red ${number}`;
}
function noResult(over: Ran, job: string, now: number, end: string): string {
  const { on, why, in_vain, reasons: all } = over;
  const where = on === null ? '' : ` on ${on}`;
  if (in_vain) return `lease: ${job} was started ${in_vain.times} times, and each time ${IN_VAIN[in_vain.how]}. No other computer can run it${over.shares ? '' : '. Type it again, or run it in your own folder: lease --here cpu -- <command>'}`;
  switch (why) {
    case 'nowhere': return `lease: ${job} can never run: ${neverRuns(all, now)}${end}`;
    case 'lost-twice': switch (over.no_worker) {
      case 'gone': return `lease: ${job} can never run: the program that waited in your folder for its place is gone. It was ended from outside, or the computer was started anew. The command did not run. Hand it in again`;
      case 'silent': return `lease: ${job} can never run: the program that waited in your folder for its place did not answer. The command did not run. Hand it in again`;
      default: return `lease: ${job} can never run: ${on ?? 'the computer'} has lost it twice, and no other computer can run it${end}`;
    }
    case 'not-believed': return `lease: what came back from the run${where} cannot be believed, so ${job} ends without a result`;
    case 'not-prepared': return `lease: the copy could not be prepared${where}, and what that printed stands above. The command of ${job} did not run`;
    case 'own-folder': return 'lease: the run was ended from outside, without a result. It worked in your own folder, so it does not start again by itself: look what it changed, then hand it in again';
    case 'stays-home': case 'looks-like-password': return neverLeaves(over, now);
    case 'let-go': return `lease: the queue does not let this computer in any more, so no result of ${job} comes, and nobody here can say whether its command ran. Hand it in again if you need it`;
    default: return `lease: ${job} ended${where} without a result`;
  }
}
export const notStarted = ({ program }: Of<'not-started'>): string => `lease: ${program} could not be started. The command did not run`;
