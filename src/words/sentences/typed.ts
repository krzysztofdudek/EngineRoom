// Answers to what was typed: words that are no command, and the short commands about one job.
import type { Later, WrongWords } from '../domain/typed.ts';
import type { Says } from '../domain/says.ts';
import { cannotBegin, SETTINGS } from './begin.ts';
import { atTime, clock, listed, many, short } from './pieces.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;

const MODE = (is: string) => `lease ${is} "<computer>" [--until <18:00 or saturday>|--end]`;
const USAGE: Readonly<Record<Later | 'guard' | 'report' | 'project' | 'rent' | 'settings' | 'set' | 'out' | 'in' | 'pause' | 'go' | 'full' | 'shared' | 'first' | 'avoid' | 'leave' | 'status' | 'check' | 'help', string>> = {
  status: 'lease status [--all|--json]', check: 'lease check [--json]', help: 'lease help, lease help agents, lease help trust or lease help fault', report: 'lease report [--days 7] [--project "<name>"]', project: 'lease project try -- <command>, or lease project format',
  guard: 'lease guard [on [--only-says]|off]', out: 'lease out ["<computer>"] [--for 30m --because "<why>"] [--as "<name>"]', in: 'lease in ["<computer>"] [--as "<name>"]', rent: 'lease rent [on [--until 18:00]|off [--now]|size <0 to 100>], or lease rent limit <day> <month>, both in dollars',
  settings: 'lease settings [--json]', set: 'lease set <id> <value> [--of "<computer>"] [--until <18:00, saturday or a moment with its zone>] [--was <value>] [--was-until <moment|never>] [--try] [--from <word>] [--json], or --default in place of the value; with --try also several <id> <value> at once, and then one --was for each or none, and --was-until the same',
  pause: 'lease pause [--until 18:00] [--because "<why>"]', go: 'lease go on', first: 'lease first --project "<project>" [--until <18:00 or saturday>|--end]', avoid: 'lease avoid "<computer>" --project "<project>" --until <18:00 or saturday> --because "<why>" [--anyway], or the same with --end in place of all behind the project', full: MODE('full'), shared: MODE('shared'),
  key: 'lease key "<program>"', share: 'lease share [--cores <n>] [--last]', join: 'lease join <address> <word>', leave: 'lease leave ["<computer>"]',
};
function wrong(words: WrongWords): string {
  switch (words.why) {
    case 'nothing': case 'no-command': return 'expected lease cpu -- <command>; lease help shows the rest';
    case 'names-a-computer': return 'no job names a computer: --system any|linux|macos says what it needs';
    case 'pair-without-alone': return '--pair goes with --alone';
    case 'minutes': return '--minutes takes a whole number, at most 600';
    case 'max': return 'lease wait <number> --max <for example 10m or 90s>';
    case 'for-and-because': return 'lease out takes --for and --because together, and --as only with both';
    case 'json-needs-since': return 'lease report --json --since <moment>';
    case 'system': return `--system is any, linux or macos, and not "${words.said}"`;
    case 'need': return `--need is arm or memory, or both with a comma, and not "${words.said}"`;
    case 'since': case 'days': return `--${words.why} does not take "${words.said}"`;
    case 'option': return `there is no option ${words.option}; lease help shows them all`;
    case 'without-value': return `${words.option} needs a value behind it`;
    case 'number': return `lease ${words.of} <number of the job>${words.of === 'first' ? ' or lease first --project "<project>"' : ''}`;
    case 'red': return 'lease --red <number of the job>';
    case 'usage': return USAGE[words.of];
  }
}
export const wrongWords = ({ wrong: words }: Of<'wrong-words'>): string => `lease: ${wrong(words)}. Nothing ran`;
export const later = ({ word }: Of<'later'>): string => `lease: lease ${word} is not in this version yet. Nothing changed`;

export const cancelled = ({ number }: Of<'cancelled'>): string => `job ${number} is being ended; its place is free once its programs are gone`;
export const isFirst = ({ number }: Of<'is-first'>): string => `job ${number} is now the first of its project`;
export const onlyItself = ({ here, of }: Of<'only-itself'>): string => here !== null && of === here ? `lease: ${here} is also the name of its group, and only the computer that the group names as "alone" decides about all of it. For this one alone type the command without a name. Nothing changed`
  : `lease: ${here ?? 'this computer'} decides only about itself. Type this ${of === null ? '' : `on ${of}, or `}on the computer that keeps the queue. Nothing changed`;
export const onlyQueueSteers = (): string => 'lease: only somebody at the computer that keeps the queue can say this. Type it there. Nothing changed';
export const onlyOwnProjects = ({ project }: Of<'only-own-projects'>): string => `lease: a computer says this only for a project whose code lies on it. Type it in the folder of ${project}, or on the computer that keeps the queue. Nothing changed`;
export const resultNotPut = ({ file }: Of<'result-not-put'>): string => `lease: how it ended could not be written to ${short(file)}, the file that LEASE_RESULT names`;
type Names = Of<'is-in'>['of'];
/** A hidden one has no name. A computer that is in no queue has none either, and is the only one. */
export function there(of: Names): string {
  const [named, hidden] = [of.filter((one) => one !== null), of.filter((one) => one === null).length];
  return of.length === 1 ? of[0] ?? 'this computer' : listed([...named, ...hidden ? [hidden === 1 ? 'a computer of another area' : `${hidden} computers of other areas`] : []]);
}
export const are = (of: Names) => of.length === 1 ? 'is' : 'are';
const LATER = '. The queue does not answer, and hears this as soon as it is back';
export function isOut({ of, until, because, runs, later }: Of<'is-out'>): string {
  const time = until === null ? '' : ` until ${clock(until)}`;
  const goes = !runs ? '' : runs === 1 ? ', one job runs to the end' : `, ${runs} jobs run to the end`;
  return `${there(of)} ${are(of)} out of the queue${time}${because === null ? '' : ` ("${because}")`}: nothing new starts there${goes}${later ? LATER : ''}`;
}
const whoIsIn = ({ of, still }: Of<'is-in'>): string => !still ? `${there(of)} ${are(of)} in the queue again`
  : of.length === 1 ? `${there(of)} is still out of the queue: somebody else holds it` : `${there(of)} are not all in the queue again: somebody else holds one of them`;
export const isIn = (said: Of<'is-in'>): string => `${whoIsIn(said)}${said.later ? LATER : ''}`;
const LET_GO = (of: string) => `lease leave "${of}"`;
export function hasLeft({ of, here, later, whom }: Of<'has-left'>): string {
  const who = of ?? 'this computer';
  const others = whom.filter((one) => one !== of);
  const freed = others.length ? `. The pause that it began for its group is over, so ${there(others)} ${are(others)} in the queue again` : '';
  if (!here) return `${who} is no longer in the queue, and its key opens nothing any more${freed}`;
  return `${who} is in no queue any more, and has a line of its own${whom.length > others.length ? '. It is not paused any more, so jobs start here again' : ''}${freed}${later ? `. The queue did not answer. If it still shows ${who}, type there: ${LET_GO(who)}` : ''}`;
}
export function hasNotLeft({ of, here, why, jobs }: Of<'has-not-left'>): string {
  const who = of ?? 'this computer';
  switch (why) {
    case 'no-queue': return 'lease: this computer is in no queue. Nothing changed';
    case 'keeps-none': return 'lease: this computer keeps no queue, and only there somebody lets go of another computer. Nothing changed';
    case 'keeps-queue': return `lease: ${who} keeps the queue, so it cannot leave it. To let go of a computer that is silent for good: ${LET_GO('<computer>')}. Nothing changed`;
    case 'still-there': return `lease: ${who} is not silent, so it leaves by itself: type lease leave on ${who}. Nothing changed`;
    case 'not-heard-yet': return `lease: the queue has just begun, and does not know yet whether ${who} is silent. Type this again in a minute. Nothing changed`;
    case 'has-jobs': return `lease: ${many(jobs, 'job')} of ${who} ${jobs === 1 ? 'has' : 'have'} not ended, so it stays in the queue. ${here ? 'lease out keeps new ones away. Type this again when nothing waits or runs' : 'End them first: lease status shows their numbers, and lease cancel <number> ends one'}. Nothing changed`;
    case 'not-kept': return `lease: this could not be kept, because the disk of the queue is full or takes no change. ${LOOK}`;
    case 'file': return `lease: ${SETTINGS} could not be changed, so ${who} still asks the queue. Take "server" out of that file`;
  }
}
export const outOrInUnsure = (): string => 'lease: no answer came in time, so nobody can say whether that was done. Look with: lease status';
const RECEIVER = 'the part of Engine Room that keeps the jobs of this computer';
const SILENT = `lease: ${RECEIVER} does not answer`;
const LOOK = 'Look with: lease status';
const KEEPS = 'The job keeps its place: lease status shows it';
export const orderUnsure = ({ silent, look }: Of<'order-unsure'>): string => `lease: ${silent === 'queue' ? 'the queue' : RECEIVER} does not answer, so nobody can say whether that was done. Look with: lease ${look}`;
export const noReceiver = ({ number, asked, kept }: Of<'no-receiver'>): string => asked === 'order' ? `${SILENT}. Nothing changed`
  : kept === 'perhaps' ? `${SILENT}, so nobody can say whether it has the job. ${LOOK}`
  : !kept ? `${SILENT}. Nothing ran` : number === null ? `${SILENT}. ${KEEPS}` : `${SILENT}. The job is not lost. Go on with: lease wait ${number}`;

/** For a refusal that says nothing of a job that was handed in before it. */
const whetherKept = (kept: boolean | 'perhaps') => kept === 'perhaps' ? `. Nobody can say whether the job was kept. ${LOOK}` : kept ? `. ${KEEPS}` : '. Nothing ran';
/** A job that was kept before is handed in once more only when the line of this computer was lost, and it may have run by then. */
const whetherRan = (kept: boolean | 'perhaps' | null) => kept ? `. Nobody can say whether it ran before. ${LOOK}` : '. Nothing ran';
export function notDone({ why, number, kept, now }: Of<'not-done'>): string {
  const job = number === null ? 'the job' : `job ${number}`;
  switch (why.refused) {
    case 'output-gone': return `lease: the output of ${job} is gone; it is kept for 24 hours. What is left: it ended${why.exit === null ? '' : ` with ${why.exit}`}${why.on === null ? '' : ` on ${why.on}`} ${atTime(why.at, now)}`;
    case 'not-for-here': return 'lease: --here is for repeating what has just failed as a job, and for what cannot be a job; this is neither. Without --here it runs on a copy of your code. Nothing ran';
    case 'unknown-job': return `lease: nobody here knows ${job}`;
    case 'too-late': return `lease: ${job} has gone on meanwhile, so this cannot be done any more`;
    case 'not-over': return `lease: ${job} is not over, so nobody knows yet all that is red in it. Nothing ran`;
    case 'nothing-red': return `lease: nothing was red in ${job}. Nothing ran`;
    case 'no-result': return `lease: ${job} did not run to its end, so nobody knows what is red in it. Type the command again. Nothing ran`;
    case 'words-not-kept': return `lease: the words of ${job} were not kept, because they looked as if they held a password, or because an older Engine Room took them. Type the command again. Nothing ran`;
    case 'too-far-apart': return number === null
      ? `lease: this command and the program that keeps the jobs are of versions that do not understand each other${whetherKept(kept ?? false)}`
      : `lease: this command is older than the program that holds ${job}, and they no longer understand each other. The job goes on. Go on with: lease wait ${number}`;
    case 'unknown-computer': return 'lease: nobody here knows a computer of that name. Nothing changed';
    case 'connection-ended': return 'lease: the queue does not answer. Nothing changed';
    case 'of-group': return `lease: it is out only because its whole group is, and that ends only for all of it${why.group === null ? '' : `: lease in "${why.group}"`}. Nothing changed`;
    case 'gives-no-cores': return 'lease: that computer runs one job at a time and gives no cores, so there is nothing to raise. Nothing changed';
    case 'may-not-steer': return 'lease: this computer decides only about itself. Nothing changed';
    case 'is-back': return 'lease: this pause is over already: lease in --as with the same name came before it. Nothing changed';
    case 'stays-home': return 'lease: this code may not leave its computer, so no other one takes the job. Nothing ran';
    case 'no-room': return `lease: the disk is full, so the job could not be kept${whetherRan(kept)}`;
    case 'cannot-begin': return `lease: ${cannotBegin(why)}${number !== null ? `. Job ${number} keeps its place. Go on with: lease wait ${number}` : kept === null ? '' : whetherKept(kept)}`;
    case 'not-kept': return `lease: the job could not be kept${whetherRan(kept)}`;
    case 'no-limit': return 'lease: nothing is rented before there is a limit. Set one with: lease rent limit <day> <month>. Nothing changed';
    case 'rent-unknown': return 'lease: what was kept of rented computers cannot be read, so nobody knows whether a rented computer is still there. The queue asks the renting service for them and ends each one. Type this again in three minutes, or look at your account at boat.dev';
    case 'rent-fault': return 'lease: renting had a fault, so nobody can say how it stands, or whether something was done. Look again with: lease rent';
    case 'needs-key': return 'lease: the queue has no key of the renting service that works. Nothing changed';
    default: return `lease: that could not be done${number === null ? '' : ` for ${job}`}`;
  }
}
