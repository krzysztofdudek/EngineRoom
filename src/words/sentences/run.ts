import type { FileName, CommitNumber } from '../../shared/domain/texts.ts';
import type { Says } from '../domain/says.ts';
import { atTime, listed, many, placed } from './pieces.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;

const TREE = 12;
const brought = (along: readonly { readonly name: FileName; readonly number: CommitNumber }[]) =>
  along.map(({ name, number }) => `, and ${name.split('/').at(-1)} ${number.slice(0, 8)}`).join('');
export const NO_ANSWER = 'lease: the queue does not answer (no answer for 30 s)';
/** `2 min 10 s`: of a share whoever reads compares the times. */
const exactly = (seconds: number) => seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} s` : ''}`;
export const share = ({ k, n, on, system, seconds, red }: Of<'share'>): string => `lease: share ${k} of ${n}, on ${placed(on, system)}, ${exactly(seconds)}, ${red ? 'red' : 'green'}`;
export function runs({ number, code, now, own, shares, there }: Of<'runs'>): string {
  const front = own ? `${NO_ANSWER}: job ${number} runs here, in this computer's own line` : `lease: job ${number} runs${shares === undefined ? '' : ` in ${many(shares, 'share')}`}${there ? ` on ${placed(there.on, there.system)}` : ''}`;
  if (code === null) return front;
  const { commit, branch, changed, at, tree, along } = code;
  const which = commit === null ? 'on a folder without a commit' : `on commit ${commit.slice(0, 8)}${branch === null ? '' : ` of ${branch}`} with ${changed ? many(changed, 'uncommitted file') : 'nothing uncommitted'}`;
  return `${front}, ${which}, as the folder was ${atTime(at, now)} (tree ${tree.slice(0, TREE)}${brought(along)})`;
}
export function runsInFolder({ number, card }: Of<'runs-in-folder'>): string {
  const ground = card && `: ${card.area === null ? 'a card' : `the card of ${card.area}`} names ${card.project} under "as_you"`;
  return `lease: job ${number} runs in your folder${ground ?? ''}`;
}
export const fewerCores = ({ number, on, fewer: { cores, usual_cores, sooner } }: Of<'fewer-cores'>): string =>
  `lease: job ${number} runs on ${on ?? 'this computer'} on ${cores} of its ${usual_cores} cores, because ${sooner ? 'it is over sooner so' : 'the others are in use'}`;
export const beganOnKept = ({ number, on, kept: { of, folders } }: Of<'began-on-kept'>): string =>
  `lease: job ${number} began${on === null ? '' : ` on ${on}`} with build products kept from ${of === null ? 'an earlier job' : `job ${of}`} (${listed(folders)}). A clean run: --clean`;
export const notClean = ({ number, on }: Of<'not-clean'>): string =>
  `lease: job ${number} did not begin clean: Engine Room${on === null ? ' here' : ` on ${on}`} or where the queue is kept is older and does not know --clean`;
export const usualSize = ({ number, smaller: { cores, memory_mb } }: Of<'usual-size'>): string =>
  `lease: job ${number} runs on a usual rented computer, with ${many(cores, 'core')} and ${Math.floor(memory_mb / 1024)} GB of memory, because the renting service has no large one for this account`;
export const filesChanged = (): string => 'lease: files in this folder have changed since the command was typed, and it runs on them as they are now';
export const runsAgain = ({ number }: Of<'runs-again'>): string => `lease: job ${number} runs again from the beginning; what stands above is from the run that was lost`;

export const withoutItsPair = ({ number, of, on, was_on }: Of<'without-its-pair'>): string =>
  `lease: job ${number}${on === null ? '' : ` got a place on ${on} and`} runs on another computer than job ${of}${was_on === null ? '' : `, which had ${was_on}`}, so their times cannot be compared`;

const AGAIN = 'It runs again by itself';
export function back({ state, prepare }: Of<'back'>): string {
  const [on, stopped] = [state.on ?? 'this computer', `lease: job ${state.number} stopped because`];
  switch (state.why) {
    case 'silent': return `${stopped} ${on} went silent (asleep, off or without network). ${AGAIN}`;
    case 'not-taken': return `lease: job ${state.number} did not begin, because ${on} did not take it in time. It gets its next place by itself`;
    case 'ended-outside': return `${stopped} its run on ${on} was ended from outside. ${AGAIN}`;
    case 'copy-in-use': return `lease: job ${state.number} did not begin, because the disk of ${on} has no room for a second copy of its folder, and another job has the first. It begins there by itself when that one is over`;
    case 'no-memory': return `${stopped} ${on} ran out of memory${state.gb === null ? '' : `: it needs more than ${state.gb} GB`}. ${AGAIN}`;
    case 'not-prepared': return `${stopped} ${on} could not prepare its copy (${prepare === null ? 'the preparation' : `"${prepare}"`} ended with ${state.exit}; what it printed stands above). ${AGAIN}`;
    case 'lacks': {
      const { program, least, has, there_is } = state;
      if (least !== null) return `${stopped} ${on} lacks ${program} ${least} or newer${has === null ? '' : ` (it has ${has})`}. ${AGAIN}`;
      return `${stopped} ${program} is missing on ${on}${there_is === null ? '' : `, and ${there_is} has it`}. ${AGAIN}. To go there at once: "programs": ["${program}"] in lease.json`;
    }
    case 'no-docker': return `${stopped} Docker had ended on ${on}. ${AGAIN}`;
    case 'other': return `${stopped} its run on ${on} ended without a result. ${AGAIN}`;
  }
}

const as = ({ of, title }: Of<'same'>['state']) => `job ${of}${title === null ? '' : ` of "${title}"`}`;
export function same({ state, now }: Of<'same'>): string {
  const { how, on, system, at, exit } = state;
  const ended = `${at === null ? '' : ` ${atTime(at, now)}`}${on === null ? '' : ` on ${placed(on, system)}`}`;
  switch (how) {
    case 'from-memory': return `lease: a result from the queue's memory, not a new run: the same command on exactly this code ended green${ended}, as ${as(state)}. For a new run: lease --again`;
    case 'was-red': return `lease: the same command on the same code ended red${ended} (${as(state)}${exit === null ? '' : `, exit ${exit}`}); a red result is not taken from memory`;
    case 'shares': return `lease: the same command on the same code already runs as ${as(state)}${on === null ? '' : ` from ${on}`}; both get its result (lease --again asks for a run of its own)`;
  }
}
export const olderRuns = ({ of }: Of<'older-runs'>): string => `lease: job ${of}, the same command on older code, still runs; lease cancel ${of} ends it`;

export const files = ({ folder }: Of<'files'>): string => `lease: the files it brought back are in ${folder}`;
export const filesLeft = ({ number, why, on, some }: Of<'files-left'>): string => some
  ? `lease: the files of some shares of job ${number} did not come back, because ${why === 'too-large' ? 'they are over 500 MB. Name fewer files under "bring" in lease.json' : 'the disk there is full. The result stands'}`
  : why === 'too-large'
  ? `lease: the results of job ${number} are over 500 MB and will not come back. Name fewer files under "bring" in lease.json`
  : `lease: the results of job ${number} did not come back, because the disk of ${on ?? 'this computer'} is full. Its exit code stands`;
export const lacks = ({ what, on }: Of<'lacks'>): string =>
  `lease: ${what === 'output' ? 'the output above may lack its end, and files may be missing' : 'some of the files are missing'}: not everything came back${on === null ? '' : ` from ${on}`}. The result stands. For a new run: lease --again`;
