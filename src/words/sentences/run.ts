import type { FileName, CommitNumber } from '../../shared/domain/texts.ts';
import type { Says } from '../domain/says.ts';
import { atTime, many } from './pieces.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;

const TREE = 12;
const brought = (along: readonly { readonly name: FileName; readonly number: CommitNumber }[]) =>
  along.map(({ name, number }) => `, and ${name.split('/').at(-1)} ${number.slice(0, 8)}`).join('');
export const NO_ANSWER = 'lease: the queue does not answer (no answer for 30 s)';
export function runs({ number, code, now, own }: Of<'runs'>): string {
  const front = own ? `${NO_ANSWER}: job ${number} runs here, in this computer's own line` : `lease: job ${number} runs`;
  if (code === null) return front;
  const { commit, branch, changed, at, tree, along } = code;
  const which = commit === null ? 'on a folder without a commit' : `on commit ${commit.slice(0, 8)}${branch === null ? '' : ` of ${branch}`} with ${changed ? many(changed, 'uncommitted file') : 'nothing uncommitted'}`;
  return `${front}, ${which}, as the folder was ${atTime(at, now)} (tree ${tree.slice(0, TREE)}${brought(along)})`;
}
export function runsInFolder({ number, card }: Of<'runs-in-folder'>): string {
  const ground = card && `: ${card.area === null ? 'a card' : `the card of ${card.area}`} names ${card.project} under "as_you"`;
  return `lease: job ${number} runs in your folder${ground ?? ''}`;
}
export function fewerCores({ number, fewer: { cores, usual_cores, minutes, usual_minutes } }: Of<'fewer-cores'>): string {
  const longer = minutes === usual_minutes ? '' : `. It takes longer that way, so it may run for ${minutes} min instead of ${usual_minutes}`;
  return `lease: job ${number} runs on ${many(cores, 'core')} instead of ${usual_cores}, because the others are in use${longer}`;
}
export const usualSize = ({ number, smaller: { cores, memory_mb } }: Of<'usual-size'>): string =>
  `lease: job ${number} runs on a usual rented computer, with ${many(cores, 'core')} and ${Math.floor(memory_mb / 1024)} GB of memory, because the renting service has no large one for this account`;
export const filesChanged = (): string => 'lease: files in this folder have changed since the command was typed, and it runs on them as they are now';
export const runsAgain = ({ number }: Of<'runs-again'>): string => `lease: job ${number} runs again from the beginning; what stands above is from the run that was lost`;

export const withoutItsPair = ({ number, of, on, was_on }: Of<'without-its-pair'>): string =>
  `lease: job ${number}${on === null ? '' : ` got a place on ${on} and`} runs on another computer than job ${of}${was_on === null ? '' : `, which had ${was_on}`}, so their times cannot be compared`;

const AGAIN = 'the job is back in its place in the queue and will start again from the beginning';
export function back({ state, prepare }: Of<'back'>): string {
  const on = state.on ?? 'this computer';
  switch (state.why) {
    case 'silent': return `lease: ${on} went silent (asleep, off or without network); ${AGAIN}`;
    case 'not-taken': return `lease: ${on} did not take the job in time; ${AGAIN}`;
    case 'no-docker': return `lease: Docker had ended on ${on}; ${AGAIN}`;
    case 'ended-outside': return `lease: the run on ${on} was ended from outside, without a result; ${AGAIN}`;
    case 'copy-in-use': return `lease: ${on} has too little free disk for a second copy of this folder, and another job has the first; the job is back in its place in the queue and starts on ${on} only when that one is over`;
    case 'no-memory': return `lease: ${on} ran out of memory${state.gb === null ? '' : `: the job needs more than ${state.gb} GB`}; ${AGAIN}`;
    case 'not-prepared': return `lease: ${on} could not prepare the copy (${prepare === null ? 'its preparation' : `"${prepare}"`} ended with ${state.exit}; what it printed stands above); ${AGAIN}`;
    case 'lacks': {
      const { program, least, has, there_is } = state;
      if (least !== null) return `lease: ${on} lacks ${program} ${least} or newer${has === null ? '' : ` (it has ${has})`}; ${AGAIN}`;
      return `lease: ${program} is missing on ${on}${there_is === null ? '' : `, and ${there_is} has it`}; ${AGAIN}. To go there at once: "programs": ["${program}"] in lease.json`;
    }
    case 'other': return `lease: the run on ${on} ended without a result; ${AGAIN}`;
  }
}

const as = ({ of, title }: Of<'same'>['state']) => `job ${of}${title === null ? '' : ` of "${title}"`}`;
export function same({ state, now }: Of<'same'>): string {
  const { how, on, at, exit } = state;
  const ended = `${at === null ? '' : ` ${atTime(at, now)}`}${on === null ? '' : ` on ${on}`}`;
  switch (how) {
    case 'from-memory': return `lease: a result from the queue's memory, not a new run: the same command on exactly this code ended green${ended}, as ${as(state)}. For a new run: lease --again`;
    case 'was-red': return `lease: the same command on the same code ended red${ended} (${as(state)}${exit === null ? '' : `, exit ${exit}`}); a red result is not taken from memory`;
    case 'shares': return `lease: the same command on the same code already runs as ${as(state)}${on === null ? '' : ` from ${on}`}; both get its result (lease --again asks for a run of its own)`;
  }
}
export const olderRuns = ({ of }: Of<'older-runs'>): string => `lease: job ${of}, the same command on older code, still runs; lease cancel ${of} ends it`;

export const files = ({ folder }: Of<'files'>): string => `lease: the files it brought back are in ${folder}`;
export const filesLeft = ({ why, on }: Of<'files-left'>): string =>
  `lease: the files did not come back: ${why === 'too-large' ? 'together they are larger than 500 MB' : `the disk of ${on ?? 'this computer'} is full`}. The result stands`;
export const lacks = ({ what, on }: Of<'lacks'>): string =>
  `lease: ${what === 'output' ? 'the output above may lack its end, and files may be missing' : 'some of the files are missing'}: not everything came back${on === null ? '' : ` from ${on}`}. The result stands. For a new run: lease --again`;
