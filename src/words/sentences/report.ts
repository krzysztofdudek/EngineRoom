// What `lease report` prints.
import type { Found, MayGo } from '../../code/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import { KNOWS_VOLUMES, volumesIn } from '../../shared/domain/volumes.ts';
import { isSign, KINDS } from '../../shared/domain/ways.ts';
import type { AreaReport, WaitedRow, Without } from '../domain/report.ts';
import type { Says } from '../domain/says.ts';
import { BEHIND_FOLDER, clock, listed, long, many, quoted } from './pieces.ts';

type Way = NonNullable<NonNullable<Found['on']>['linux']>;
type Of<S extends Says['say']> = Extract<Says, { say: S }>;

const two = (count: number) => String(count).padStart(2, '0');
/** `37:37`, or `1:04:10`. */
function exactly(all: number): string {
  const seconds = Math.round(all);
  const [hours, minutes] = [Math.floor(seconds / 3_600), Math.floor(seconds / 60) % 60];
  return `${hours ? `${hours}:${two(minutes)}` : minutes}:${two(seconds % 60)}`;
}
/** `5 h 39 min`. */
const inAll = (seconds: number) => seconds < 3_600 ? long(seconds) : `${Math.floor(Math.round(seconds / 60) / 60)} h ${Math.round(seconds / 60) % 60} min`;
function forWhat({ why, on }: WaitedRow['what'][number]): string {
  const there = on === null ? '' : ` on ${on}`;
  switch (why) {
    case 'no-free-cores': return `for free cores${there}`;
    case 'no-free-mac': return 'for a free Mac';
    case 'no-free-memory': return `for free memory${there}`;
    case 'one-computer-only': return `for ${on ?? 'one computer'}, the only one that could run it`;
    case 'after-other-work': return 'for jobs before it';
    case 'needs-quiet': return `for quiet${there}`;
    case 'starts-now': return 'for its start';
    case 'nobody-takes-work': return 'while no computer took work';
    case 'nobody-can': return 'for a computer that can run it';
    case 'queue-listens': return 'for the queue, which had just come back';
    case 'code-on-its-way': return 'for its code to arrive';
  }
}
const HOW: Readonly<Record<Without, string>> = { 'too-long': 'ran too long', hung: 'hung', 'did-not-run': 'could not run', withdrawn: 'withdrawn', 'short-disk': 'a disk was almost full', 'last-resort': 'ended as a last resort' };
const BECAUSE: Readonly<Record<NonNullable<AreaReport['without'][number]['because']>, string>> = {
  'no-place': 'no computer could take it', 'no-program': 'a program was missing', 'no-memory': 'too little memory', 'lost-twice': 'its computer lost it twice', 'not-prepared': 'its copy could not be prepared',
  'not-believed': 'its result could not be believed', 'again-in-folder': 'ended from outside, in the folder itself',
  'stays-home': 'its code may not leave its computer', 'looks-like-password': 'a file in its code looks like a password',
};
/** Columns under a heading. The second kind stands on the right. */
function table(heading: readonly string[], rows: readonly (readonly string[])[], right: number): readonly string[] {
  const all = [heading, ...rows.map(([first = '', ...rest]) => [`  ${first}`, ...rest])];
  const wide = heading.map((_, at) => Math.max(...all.map((row) => (row[at] ?? '').length)));
  return all.map((row) => row.map((cell, at) => at === right ? cell.padStart(wide[at] ?? 0) : cell.padEnd(wide[at] ?? 0)).join('   ').trimEnd());
}
const nameOf = (command: string | null) => command ?? 'commands without a name';
function area({ area: name, jobs, work_seconds, waited_seconds, waited, others, without }: AreaReport, when: string): string {
  const waits = [
    ...waited.map(({ command, project, seconds, what }) => [nameOf(command), project, exactly(seconds), what.map((one) => `${exactly(one.seconds)} ${forWhat(one)}`).join('; ')]),
    ...others.count ? [[many(others.count, 'other'), '', exactly(others.seconds), '']] : [],
  ];
  const ends = without.map(({ command, project, times, how, because }) => [nameOf(command), project, String(times), because === null ? HOW[how] : BECAUSE[because]]);
  return [
    `${name}, ${when}: ${many(jobs, 'job')}, ${inAll(work_seconds)} of work. ${jobs === 1 ? 'It' : 'They'} waited ${inAll(waited_seconds)}${jobs === 1 ? '' : ' in all'}.`,
    ...waits.length ? ['', ...table(['Who waited', '', 'in all', 'for what'], waits, 2)] : [],
    ...ends.length ? ['', ...table(['Ended without a result', '', 'times', 'how'], ends, 2)] : [],
  ].join('\n');
}
export function report({ report: { areas, hidden }, days, project, now }: Of<'report'>): string {
  const when = `${days === 1 ? 'today' : `the last ${days} days`} until ${clock(now)}`;
  const only = hidden.jobs ? [`Of ${many(hidden.jobs, areas.length ? 'more job' : 'job')} only the times are known: ${inAll(hidden.work_seconds)} from ${hidden.jobs === 1 ? 'its' : 'their'} start to ${hidden.jobs === 1 ? 'its' : 'their'} end.`] : [];
  const all = [...areas.map((one) => area(one, when)), ...only];
  return all.length ? all.join('\n\n') : `No job${project === null ? '' : ` of ${project}`} has ended, ${when}`;
}

const FIELDS: readonly (readonly [field: string, says: string, among?: 'several'])[] = [
  ['form', 'the version of this file: 1; the only field that a file must have'],
  ['notSecret', 'files that only look like a password'],
  ['history', 'branches that jobs need beside their commit'],
  ['jobs', 'a list; each entry has the fields below, and needs "command"'],
  ['  command', 'the command as it is typed in the root, with * at the end for any more words; * alone is every command that no other entry names'],
  ['  name', 'what it is, in a few words'],
  ['  system', 'linux, macos, or any for what runs the same everywhere', 'several'],
  ['  on', 'for a command that is done in another way on each system: what differs there, such as { "linux": { "command": "sh tools/in-container.sh check *", "programs": ["git", "docker"] }, "macos": { "prepare": "npm ci" } }. Each may have command, programs, prepare, prepareAgainFor, keep, volumes, bring and env, and linux also rent. What it leaves out holds as the entry says it. It needs "system": "any"', 'several'],
  ['  needs', 'arm, memory (over 7 GB)'],
  ['  programs', 'what has to be there, such as "node>=24"; docker means Linux'],
  ['  prepare', 'what runs in the copy before the first job there'],
  ['  prepareAgainFor', 'files after whose change it runs again'],
  ['  keep', 'folders that stay for the next job'],
  ['  volumes', 'names of Docker volumes that jobs share and that stay, such as a store of packages'],
  ['  bring', 'files that come back, such as "report/*" or "$TMPDIR/logs-*"; a folder comes with all that is in it'],
  ['  env', 'variables and their values, never a secret'],
  ['  minutes', 'how long it may run, when 30 is too short'],
  ['  quietMinutes', 'how long it may do nothing, when 5 is too short'],
  ['  cores', 'how many cores it gets, for a command that takes all it is told and is no faster for it. Without it they are measured'],
  ['  remember', 'false: a green result is not given again, because it depends on more than the code'],
  ['  gap', 'an exit code that does not count as red: it did its work and found something'],
  ['  shares', 'the command can do a share of its work, such as { "words": "--share {k}/{n}", "most": 10 }: the queue starts up to so many shares, on several computers at once, each with these words behind the command. {k} is its number and {n} how many there are. It is still one job with one number and one result', 'several'],
  ['  rent', 'false: this command cannot work on a rented computer, because it needs your own network or a file outside the repository, for example. It says nothing of who may see the code: the card of the area does. In the entry * it counts for nothing. "large": a rented computer with 8 cores, at twice the price', 'several'],
];
const WIDE = 18;
export const format = ({ lone }: Of<'format'>): string => ['lease.json, in the root of the repository:', ...FIELDS.filter(([, , among]) => !(among && lone)).map(([field, says]) => `  ${field.padEnd(WIDE)}${says}`)].join('\n');

/** A card can name a computer that is in no queue, and nothing goes there. Where the card has only rented ones, a command that may not be rented stays. */
function mayGo({ computers, rented }: Exclude<MayGo, 'home'>, knows: readonly Name[] | null, stays: string): string {
  if (!computers.length && !rented) return stays;
  if (computers.includes('*' as Name)) return `may go to every computer on which the card of this area lies${rented ? ', or to a rented one' : ''}`;
  const there = computers.filter((one) => knows === null || knows.includes(one));
  if (!there.length && !rented) return `may go to none of the computers in the queue: the card names ${listed(computers)}`;
  return `may go to ${listed([...there, ...rented ? ['a rented computer'] : []], 'or')}${knows === null && computers.length ? ', as the card names them, and the queue does not say which are there' : ''}`;
}
const needed = ({ programs, docker }: Pick<Way, 'programs' | 'docker'>): readonly string[] => {
  const all = [...programs.filter(({ name }) => name !== KNOWS_VOLUMES && !isSign(name)).map(({ name, least }) => least === null ? name : `${name} ${least} or newer`), ...docker ? ['docker'] : []];
  return all.length ? [`  needs ${listed(all)}`] : [];
};
function shares({ variables }: Way['job'], isAway: boolean): readonly string[] {
  const volumes = volumesIn(variables);
  return volumes.length ? [`  shares the Docker ${volumes.length === 1 ? 'volume' : 'volumes'} ${listed(volumes)}${isAway ? '; away from this computer it gets its own, which go with it' : ''}`] : [];
}
const bringsBack = ({ bring }: Way['job']): readonly string[] => bring.length ? [`  brings back ${listed(bring)}`] : [];
const wordOf = (word: Way['job']['command'][number]) => quoted(typeof word === 'string' ? word : `${word.before ?? ''}${word.brought}`);
/** What only this system has. */
function way({ programs, docker, job }: Way, { job: { command } }: Found, isAway: boolean): readonly string[] {
  const own = job.command.map(wordOf).join(' ');
  const runs = `  runs ${own === command.map(wordOf).join(' ') ? 'as it was typed' : `"${own}"`}${job.prepare ? `, prepared with "${job.prepare.text}"` : ''}`;
  return [runs, ...needed({ programs, docker }), ...shares(job, isAway), ...bringsBack(job)];
}
const ON = { linux: 'Linux', macos: 'a Mac' } as const;
/** What would become of a command, one line for each thing that somebody can change. */
export function tried({ found, may_go, knows, mine }: Of<'tried'>): string {
  const { project, repository, settings, kind, runs, system, needs, limits, job } = found;
  const file = settings === null ? `without settings${found.settings_at === null ? `, because ${BEHIND_FOLDER}` : ''}` : `settings in ${settings === 'repository' ? 'lease.json' : `~/.oma/engine-room/config/projects/${found.settings_at ?? repository}.json`}`;
  const which = settings === null ? '' : kind.command === null ? ', a command that they do not name' : `, job "${kind.command}"`;
  const stays = `stays on ${mine.name ?? 'this computer'}`;
  const where = may_go === 'home' ? stays : mayGo({ ...may_go, rented: may_go.rented && found.to_rented !== 'no' }, knows, stays);
  const isAway = found.of_client && may_go !== 'home';
  // What cannot leave this computer runs only in the way of its system.
  const ways = KINDS.flatMap((kind) => { const its = found.on?.[kind]; return its && ((may_go !== 'home' && !mine.lone) || kind === mine.system) ? [{ kind, its }] : []; });
  const systems = ways.length ? `runs on ${listed(ways.map(({ kind }) => ON[kind]))}` : system === 'any' ? 'runs the same on every system' : `needs ${system === 'linux' ? 'Linux' : 'macOS'}`;
  return [
    `Project ${project}${which}, ${file}`,
    runs === 'copy' ? `  runs on a copy of your code${job.prepare ? `, prepared with "${job.prepare.text}"` : ''}` : '  runs in your folder',
    ...mine.lone ? [] : [`  ${systems}, and ${where}`],
    ...found.to_rented === 'no' && !mine.lone ? ['  cannot work on a rented computer, as its "rent": false says'] : [],
    ...found.to_rented === 'packages' && !mine.lone ? ['  goes to no rented computer, because it runs with the packages from its folder'] : [],
    ...found.shares && !mine.lone ? [`  is cut into up to ${found.shares.most} shares, each with "${found.shares.words}" behind the command`] : [],
    ...ways.length ? [] : [...needed(needs), ...shares(job, isAway)],
    ...limits.minutes === null ? [] : [`  is ended after ${limits.minutes} min`],
    ...ways.length ? ways.flatMap(({ kind, its }) => [`  on ${ON[kind]}:`, ...way(its, found, isAway).map((line) => `  ${line}`)]) : bringsBack(job),
    'Nothing ran',
  ].join('\n');
}
