// What is said about a command before its job is handed in, and why nothing ran.
import type { Refused, SecretKind, Stays, System, Wants, Wrong } from '../../code/offers.ts';
import type { Mine, Prepared, Says } from '../domain/says.ts';
import { BEHIND_FOLDER, called, IN_FOLDER, listed, many, short } from './pieces.ts';

const some = (names: readonly string[], last?: string) => listed(names.length > 3 ? [...names.slice(0, 3), `${names.length - 3} more`] : names, last);
type Of<S extends Says['say']> = Extract<Says, { say: S }>;

const BACK = 'only its output comes back, not the files it makes';
const prepared = (how: Prepared) => {
  if (how.how === 'packages') return `, with the packages from your folder${how.there === null ? '' : how.there === 'never' ? ', which go to no rented computer' : ` (a rented computer makes its own with "${how.there.with}")`}`;
  if (how.how === 'lock') return `, prepared with ${how.with.split(' ').slice(0, 2).join(' ')} because there is a ${how.lock}`;
  return how.how === 'as-others' ? ", prepared as the project's other commands are" : '';
};
export const noSettings = ({ project, prepared: how, behind_folder }: Of<'no-settings'>): string =>
  `lease: ${behind_folder ? `no settings were found for ${project}, because ${BEHIND_FOLDER}` : `${project} has no settings`}${how === null ? '' : `, so it runs on a copy of your code${prepared(how)}; ${BACK}`}`;
export const noSuchCommand = ({ project, prepared: how }: Of<'no-such-command'>): string => `lease: the settings of ${project} name no such command, so it runs on a copy of your code${prepared(how)}; ${BACK}`;

const LOOKS: Readonly<Record<SecretKind, string>> = {
  'private-key': 'a private key', token: 'a token', password: 'a password', 'file-of-passwords': 'a file of passwords', 'key-file': 'a key', 'value-of-this-computer': 'a secret of this computer',
};
const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const here = ({ name }: Mine) => name === null ? 'here' : `here on ${name}`;
const computer = ({ name }: Mine) => name ?? 'this computer';
/** The reasons that are not about the project itself, but about something in it or beside it. */
function kept(why: Stays | null, on: string): string | undefined {
  if (why?.why === 'stays' && why.file !== undefined) return `${why.file} is also in a repository that never leaves its computer, or names one`;
  if (why?.why === 'files-of-kept') return `${why.shared} of ${many(why.of, 'file')} ${why.shared === 1 ? 'is' : 'are'} also in a repository that never leaves its computer${why.files.length ? `${why.files.length < why.shared ? ', among them' : ':'} ${why.files.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : ''}`;
  if (why?.why === 'history-of-kept') return 'the history of this code has commits of a repository that never leaves its computer';
  if (why?.why !== 'not-compared') return undefined;
  const it = why.path === null ? 'this folder' : short(why.path);
  const { repositories: all } = why;
  return all.length
    ? `${it} may be a copy of ${some(all, 'or')}, which never ${all.length === 1 ? 'leaves its computer' : 'leave their computer'}, and nobody can compare them, because ${all.length === 1 ? 'it is' : 'they are'} not on ${on}`
    : `nobody can read which repositories the cards on ${on} keep at home, and ${it} may be a copy of one`;
}
/** Why this code does not leave, and where the job runs then. */
export function stays({ stays: why, project, repository, mine }: Of<'stays'>): string {
  const runs = `The job runs ${here(mine)}, on a copy beside`;
  const on = computer(mine);
  const beside = kept(why, on);
  if (beside) return `lease: ${beside}. So this code does not leave ${on}. ${runs}`;
  switch (why?.why) {
    case undefined: case 'stays': case 'not-compared': case 'files-of-kept': case 'history-of-kept': return `lease: this code belongs to ${project}, whose files never leave their computer. ${runs}`;
    case 'no-card': return `lease: no card on ${on} names ${repository ?? project}, so nobody has said that this code may leave. ${runs}. When you know whose it is: "recognise" on the card of that area, in ~/.oma/areas`;
    case 'names-no-computer': return `lease: the card for ${project} names no computer under "heavy_on", so this code does not leave ${on}. ${runs}`;
    case 'command-looks-like-password': return `lease: the command holds something that looks like a password, so it does not leave ${on}. ${runs}`;
    case 'could-not-look': return `lease: this code could not be searched for passwords, so it does not leave ${on}. ${runs}`;
    case 'no-repository': return `lease: this folder is in no repository, and ${why.cards === 1 ? 'one card lies' : `${COUNTS[why.cards] ?? why.cards} ${why.cards ? 'cards lie' : 'card lies'}`} on ${on}, so nobody has said that this code may leave. ${runs}`;
    case 'two-cards': return `lease: the cards ${listed(why.cards)} both name ${repository ?? project}, so nobody can tell whose it is, and no code of it leaves ${on}. ${runs}`;
    case 'broken-card': return `lease: ${why.file === null ? 'the cards' : `the card ${short(why.file)}`} cannot be read${why.wrong ? ` (${fault(why.wrong)})` : ''}. Until ${why.file === null ? 'they are' : 'it is'} mended, no code leaves ${on}. ${runs}`;
    case 'looks-like-password': return why.file === null
      ? `lease: something in this code looks like ${LOOKS[why.kind]}, so it does not leave ${on} and the job runs here`
      : `lease: ${why.file} looks like ${LOOKS[why.kind]}, so this code does not leave ${on} and the job runs here. If it is none, the project's lead names the file under "notSecret" in its settings`;
    case 'taken-along-stays': return `lease: ${short(why.path)}, which the command names, may not leave ${on}. ${runs}`;
  }
}

const WANTS: Readonly<Record<Wants, string>> = {
  text: 'a text', 'short-text': 'a short text', texts: 'a list of texts', object: 'an object', system: '"any", "linux" or "macos"', needs: 'a list of "arm" and "memory"',
  'files-inside': 'a list of files inside the repository', 'folders-inside': 'a list of folders inside the repository, without *', 'files-that-come': 'a list of files inside the repository, or below $TMPDIR/',
  branches: 'a list of branches', volumes: 'a list of names of Docker volumes, and never a path', variables: 'names with their values', minutes: 'a whole number of minutes, at most 600', cores: 'a whole number of cores, at most 64', 'yes-or-no': 'true or false', 'exit-code': 'an exit code from 1 to 123',
  rent: 'true, false or "large"', shares: 'like { "words": "--share {k}/{n}", "most": 10 }, with both signs, no quotes, and from 2 to 64 shares at the most', jobs: 'a list of jobs', comma: 'a comma', names: 'a list of names', addresses: 'a list of addresses', folders: 'a list of folders', kind: '"own" or "client"', 'seen-outside': '"nothing", "counts" or "all"',
  ways: 'an object with "linux" and "macos"',
};
/** One mistake in a file, without the place where it stands. */
function fault({ why, field, line, wants }: Wrong): string {
  const at = line === undefined ? '' : `line ${line}: `;
  const it = field === null ? 'it' : `"${field}"`;
  switch (why) {
    case 'not-json': return `${at}${wants === undefined ? 'this is no JSON' : `${WANTS[wants]} is missing`}`;
    case 'said-twice': return `${at}${it} stands there twice`;
    case 'unknown-form': return `${at}${it} is of a kind that this Engine Room does not know`;
    case 'missing': return `${at}${it} is missing`;
    case 'no-such-field': return `${at}there is no field ${it}`;
    case 'wrong-value': return `${at}${it} is ${wants === undefined ? 'wrong' : WANTS[wants]}`;
    case 'acts-outside': return `${at}${it} acts on the outside, and that never goes through the queue`;
    case 'looks-like-password': return `${at}${it} holds something that looks like a password`;
    case 'version-of-path': return `${at}${it} gives a whole path a version, and a whole path takes none: name the program alone, or leave the version out`;
    case 'without-docker': return `${at}${it} needs "docker" among the "programs"`;
    case 'only-with-any': return `${at}${it} needs "system": "any"`;
    case 'docker-on-a-mac': return `${at}${it} names docker, and no job has Docker on a Mac`;
    case 'needs-a-shell': return `${at}${it} holds what only a shell understands, and no shell reads it here. Write sh -c '...' for that`;
    case 'ends-with-star': return `${at}${it} has to end with * as the command of the entry does`;
    case 'ends-without-star': return `${at}${it} ends with *, and the command of the entry does not`;
  }
}
function settingsWrong({ file, wrong }: Extract<Refused, { refused: 'settings-wrong' }>): string {
  const lines = wrong.map((one) => `  ${one.job === undefined ? '' : `job ${one.job}${one.command ? ` (${one.command})` : ''}${one.on === undefined ? '' : `, on ${one.on}`}: `}${fault(one)}${one.why === 'no-such-field' ? '; lease project format lists them' : ''}`);
  return [`lease: ${file} is wrong:`, ...lines, 'Mend it there and type the command again. Nothing ran'].join('\n');
}

const notHere = `Hand it in with --here: ${IN_FOLDER}. Nothing ran`;
const systemOf = (system: System) => system === 'any' ? 'any system' : called(system);
export function refused({ why, mine }: Of<'refused'>): string {
  switch (why.refused) {
    case 'settings-wrong': return settingsWrong(why);
    case 'no-system': return "lease: say what this command needs: lease cpu --system any|linux|macos -- ... (any: it runs the same everywhere; linux or macos: it needs that system). Its project's settings do not name it. Nothing ran";
    case 'another-system': return `lease: the project's settings say that this command needs ${systemOf(why.needs)}, and not ${systemOf(why.asked)}. Nothing ran`;
    case 'acts-outside': return `lease: "${why.words}" acts on the outside, and that never goes through the queue: run it without lease. Nothing ran`;
    case 'command-in-a-container': return mine.lone
      ? `lease: this command cannot be a job: the container it works in is yours. ${notHere}`
      : 'lease: this command cannot go to another computer: the container it works in stands only on this computer. Hand it in with --here: it then waits for this computer alone, so what repeats belongs into a command of the project, which runs anywhere. Nothing ran';
    case 'no-command': return 'lease: expected lease cpu -- <command>; lease help shows the rest. Nothing ran';
    case 'long-words': return 'lease: this command is too long: one word of it may have 120 KB, and all of them together 900 KB. Put what is long into a file that the command reads. Nothing ran';
    case 'runs-nowhere': {
      const whose = kept(why.stays, computer(mine)) ?? (why.stays.why === 'stays' ? `this code belongs to ${why.project}, whose files never leave their computer` : `this code of ${why.project} may not leave ${computer(mine)}`);
      const runs = why.here === 'runs-none' ? 'runs no jobs' : `runs ${called(mine.system)}, and the command needs ${called(mine.system === 'linux' ? 'macos' : 'linux')}`;
      return `lease: ${whose}, and ${computer(mine)} ${runs}. Type the command on another computer that has this code, or here with --here: ${IN_FOLDER}. Nothing ran`;
    }
    case 'names-a-place': return `lease: this command cannot be a job: its script names ${why.path}, and a job works on a copy elsewhere. ${notHere}`;
    case 'way-takes-nothing': return `lease: this command cannot be a job: "on" in its settings names ${why.path}, which is not in the repository, and nothing goes along for it. ${notHere}`;
    case 'nobody-gets-it': return `lease: this command cannot be a job: ${why.path} lies in no temporary folder and in no repository, so no job gets it. ${notHere}`;
    case 'not-there': return `lease: this command cannot be a job: ${why.path} is not there, and what a job writes there stays with the job. ${notHere}`;
    case 'large-file': return `lease: this command cannot be a job: ${why.path} is too large to go along. ${notHere}`;
    case 'not-one-job': return `lease: this command cannot be a job: ${why.path} is no folder of one piece of work. ${notHere}`;
    case 'cannot-read': return `lease: ${why.path} cannot be read, so there is no copy of your code. Nothing ran`;
    case 'still-changes': return `lease: your files kept changing while the copy was made${why.names.length ? `, ${listed(why.names.slice(0, 3))} among them` : ''}. Type the command again when they rest. Nothing ran`;
    case 'changed-inside': return `lease: ${listed(why.names.slice(0, 3))} ${why.names.length === 1 ? 'is a repository of its own with files that stand' : 'are repositories of their own with files that stand'} in no commit there, and a copy would not have them. Commit them there. Nothing ran`;
    case 'stays': return `lease: this code may not leave ${computer(mine)}. Nothing ran`;
    case 'too-large': return 'lease: this code is too large to go through the queue. Nothing ran';
    case 'no-room': return `lease: the disk of ${computer(mine)} is full, so there is no copy of your code. Nothing ran`;
    case 'gone': return 'lease: the copy of your code is gone. Type the command again. Nothing ran';
    case 'no-files': return 'lease: the files of this folder are not there. Nothing ran';
    case 'could-not-ask': return `lease: ${why.what === 'git' ? 'Git gave no answer about this folder' : 'the disk could not be read'}, so nobody knows which code this is. Nothing ran`;
  }
}
export const cleanInFolder = (): string => 'lease: --clean is for a job on a copy. This one runs in your folder and finds there what lies in it. Nothing ran';
export const saysNotWhat = (): string => 'lease: this is a script of your own, so say in a few words what it checks: lease cpu --what "<what it checks>" -- ... Nothing ran';
export function note({ note: it }: Of<'note'>): string {
  switch (it.what) {
    case 'repository-inside': return `lease: ${some(it.names)} ${it.names.length === 1 ? 'is a repository of its own, and its files are' : 'are repositories of their own, and their files are'} not in the copy`;
    case 'stored-otherwise': return `lease: ${some(it.names)} ${it.names.length === 1 ? 'is' : 'are'} kept outside of Git's own store, and the copy has only what stands for ${it.names.length === 1 ? 'it' : 'them'}`;
    case 'ignored-folder': return `lease: Git ignores ${some(it.names)}, so ${it.names.length === 1 ? 'it' : 'they'} did not come along. If the job needs ${it.names.length === 1 ? 'it' : 'them'}, type ${some(it.names.map((one) => `./${one}`))}`;
    case 'link-out': return `lease: ${some(it.names)} ${it.names.length === 1 ? 'is a link that leads' : 'are links that lead'} out of the copy, so ${it.names.length === 1 ? 'it' : 'they'} did not come along: a job could change or delete your own files through ${it.names.length === 1 ? 'it' : 'them'}`;
    case 'no-history': return 'lease: this clone holds only a part of the history, so the copy has none';
    case 'client-file': return `lease: ${it.name === null ? 'a commit of this project' : `${it.name}, as it is now or was once,`} is also in a repository of a client, so this code goes to no rented computer`;
    case 'packages': return `lease: ${it.folder} goes along and stands in no commit, so this code goes to no rented computer`;
    case 'not-compared': return it.why === 'counts-otherwise' ? `lease: this code cannot be compared with the repository of a client in ${it.path}, because Git counts in another way there (SHA-256 or SHA-1), so it goes to no rented computer`
      : `lease: ${it.path === null ? 'Git or a card on this computer' : it.path} ${it.why === 'too-many' ? 'has too many folders to look through' : it.why === 'too-many-files' ? 'has too many files to look through' : 'cannot be read'}, so nobody knows whether a client has files of this code, and it goes to no rented computer`;
    case 'no-such-branch': return `lease: "history" names ${some(it.names)}, and there is no such branch here`;
  }
}
