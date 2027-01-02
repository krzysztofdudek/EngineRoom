// What `lease help` prints, for a person, for the file of an agent, and for whoever wants to know what a job may do.
import type { Says } from '../domain/says.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;

const SEVERAL = 'several';
/** What is marked means something only where there are several computers, and one alone does not print it. */
const HELP: readonly (readonly [line: string, among?: typeof SEVERAL])[] = [
  ['lease: heavy commands take turns'],
  ['  lease cpu -- <command>      wait for a place, run it on a copy of your code, give back output and exit code'],
  ['  lease gpu -- <command>      the same for the graphics card'],
  ['      --system <kind> any (it runs the same everywhere), linux or macos; not needed for a command that lease.json names', SEVERAL],
  ['      --minutes <n>   it may run this long; without it 30 minutes, or what lease.json says'],
  ['      --short         it takes less than a minute (then it is ended)'],
  ['      --what "<...>"  what a script of your own checks; such a job needs it'],
  ['      --need <what>   arm, memory (over 7 GB); several with commas', SEVERAL],
  ['      --landing       the check a finished batch waits for: before all others'],
  ['      --alone         nothing else runs beside it: only to measure time'],
  ['      --pair "<name>" with --alone: measurements to compare run on the same computer', SEVERAL],
  ['      --here          in this folder: to repeat what has just failed, or because it cannot be a job'],
  ['      --again         run it, although it has passed on exactly this code'],
  ['      --clean         begin without the build products that an earlier job has left in the copy; it runs anew, as with --again'],
  ['      --now           do not wait: when no place is free, say so and exit 75'],
  ['      --as "<name>"   whose job it is; the variable LEASE_WHO does the same'],
  ['  lease wait <number> [--max 10m]   its output and exit code when it ends; after --max say where it stands (exit 75)'],
  ['  lease --red <number>              run once more what was red in that job, on your files as they are now'],
  ['  lease cancel <number>             withdraw a job that waits, or end one of yours that runs'],
  ['  lease first <number>              put a waiting job before the other jobs of its project'],
  ['  lease status [--all|--json]       your jobs and how many others there are; --all: every job and computer'],
  ['  lease check [--json]              whether the installation here is whole; starts and changes nothing'],
  ['  lease report [--days 7] [--project "<name>"]   who waited for what, how long and why'],
  ['  lease report --json --since <moment>   one line for each ended job, for a program'],
  ['  lease project try -- <command>    what would happen to this command; nothing runs'],
  ['  lease project format              every field of lease.json'],
  ['  lease guard [on|off]              end heavy work beside the queue on this computer'],
  ['                                    what you type with ! in the window of an agent counts as its own'],
  ['  lease out ["<computer>"] [--for 30m --because "<why>" [--as <name>]]   no new job there; lease in ends that, and lease in --as <name> only what that name began', SEVERAL],
  ['  lease pause [--until <hour>] [--because "<why>"]   no new job on any computer; lease go on ends that. What runs goes on'],
  ['  lease full|shared "<computer>" [--until <hour or weekday>|--end]   full: jobs may use all its cores but the spare; shared: what the settings say. 12 hours when no end is said'],
  ['  lease first --project "<project>" [--until <hour or weekday>|--end]   its jobs have their turn before those of all other projects; 2 hours when no end is said'],
  ['  lease avoid "<computer>" --project "<project>" --until <hour or weekday> --because "<why>"   no job of that project begins there until then; --end in place of both ends it'],
  ['  lease rent [on [--until <hour>]|off [--now]]   the rented computers', SEVERAL],
  ['  lease rent size <n>               how many there may be, 0 to 100', SEVERAL],
  ['  lease rent limit <day> <month>    how much they may cost', SEVERAL],
  ['  lease settings [--json]           what can be set here, and what holds'],
  ['  lease set <id> <value> [--of "<computer>"] [--until <hour or weekday>] [--try]   changes one of them, and with --try says what several <id> <value> would do together; --default in place of the value puts back what holds without a word'],
  ['  lease leave ["<computer>"]        this computer goes out of the queue for good; on the one that keeps it, with a name: one that is silent for good', SEVERAL],
  ['What a job can do, and what leaves this computer: lease help trust'],
  ['When Engine Room itself does something wrong: lease help fault'],
  ['For the file that your agents read first: lease help agents'],
];
export const help = ({ lone }: Of<'help'>): string => HELP.filter(([, among]) => !(among && lone)).map(([line]) => line).join('\n');

const SILENT = 'The queue does not answer just now. Hand in all the same: the job runs here, or keeps its place until the queue is back.';
export const agents = ({ lone, silent }: Of<'agents'>): string => `# Heavy commands take turns

A command that keeps the processor or the graphics card busy for more than a moment
(a whole test suite, a build, a render, a local model) goes through \`lease\`,
typed in the root of the repository:

    lease cpu -- npm test
    lease gpu -- <command>      when it needs the graphics card

- Start it in the background and go on with other work. It ends with the result, and says what it waits for. Do not ask in between.
- It runs on a copy of your files, so you may go on editing. Its output comes back, and the files that lease.json names.
- Make all your changes first, then hand in once.
- The exit code is that of your command. The last line says how it ended: \`ran\` is green, \`failed\` is red.
- When your command was cut, the job goes on: \`lease wait <number>\`.
- A job runs as this account, with its keys and sign-ins.
- Red, and you doubt it? Repeat what failed in your own folder: \`lease --here cpu -- <the failed test>\`.
- Work in a container that you started: \`lease --here cpu -- docker exec <container> <command>\`.
- One test file, or a check of a few seconds, needs no lease.
- A push, a release, or whatever acts on the outside never goes through it.
- Change what costs money, such as the limits or the number of rented computers, only when your person asked for exactly that.
- The rest, such as a run over 30 minutes: \`lease help\`.${lone ? '' : `
- There are several computers. Say what a command needs, never which computer: \`lease cpu --system any|linux|macos -- …\`. Write \`any\` whenever the command runs on macOS too, and \`linux\` only for what really needs it. A command that lease.json names needs none of it, and \`lease gpu\` neither.
- A large test may run in shares, on several computers. It is still one job with one result. \`lease --red <number>\` runs only what was red again.`}${silent ? `
- ${SILENT}` : ''}
- \`lease\` itself does something wrong: \`lease help fault\`.`;
/** The same for whoever has not asked: in one piece, as each session begins with it. */
export const session = ({ lone, silent }: Of<'session'>): string => `Heavy commands on this computer take turns through the command lease: a whole test suite, a build, a render, a local model. In the root of the repository type: lease cpu ${lone ? '' : '--system any|linux|macos '}-- <command>, or lease gpu -- <command>. Start it in the background and do not ask in between: it ends with the result. It runs on a copy of your files. One test file needs no lease, and a push or a release never goes through it. ${silent ? `${SILENT} ` : ''}The rest: lease help agents`;

export const fault = (): string => `**A fault of Engine Room itself.** When it does something else than its texts say, and doing what \`lease check\` advises does not mend it, report it. Ten lines at most: what you did, what happened, what should have happened, the version, the system, and what \`lease check\` says. Replace every name, address, path and key by an invented one.
Send the report to the conversation that leads Engine Room, if the person has one. Otherwise look whether the fault is known (\`gh issue list -R krzysztofdudek/EngineRoom --state all --search "<words>"\`, with general words, never a name or a path of the person). When it is not, show the person the exact text, and open the issue only after their yes.`;

export const trust = (): string => `What a job can do on this computer
  Whatever you can. It runs in your account, with your programs, keys and sign-ins. A package that a job installs can read them.
  All jobs on a computer share that account. While a client's job runs, another job there could read its copy.
  It works on a copy of your code and gets few of your variables. Neither would stop a program that means harm.
  When a computer has less than 3 GB of memory and less than 15 GB of its disk free at the same time, Engine Room ends the job there that holds the most memory. It ends no program of yours for that.
What leaves this computer
  With one computer Engine Room sends nothing. It has no server of its own, no account, and tells nobody that you use it.
  A job has your network, and could send away whatever you can read.
  In a queue: the files of your project, uncommitted ones too, and the history of that commit. They go to the computer that keeps the queue and to the one that runs the job; to a rented one when the card of the area has "rented": true, and then every command of its projects may go there. The code of an area whose card is a client's never goes to a rented one.
  Never: a repository that no card names, one that a card keeps at home, or a folder in no repository when nobody can tell whose it is. Of their jobs others get a number, cores and times.
What stays there
  the output of a job and the files it brought, with the queue      24 hours, files 3 GB together
  the same, once your computer has fetched the files,
    and the queue's disk has less than 40 GB free                   10 minutes
  the same where it ran, once the queue has the files               10 minutes, or 1 with less than 40 GB free
  files that came back, on your computer                            3 days, 3 GB together
  one line about each job: command, tree, exit code, when, where    90 days
  the copy with what was installed in it, where it ran              24 hours after its last job, or less
  packages that came from your folder, where it ran                 a week at most
  the files of the project in the queue's store                     3 days after its last job
  images that a job has built, in the Docker where it ran           until somebody removes them
  what a client's job printed and brought, with the queue           24 hours after the last job that got it
  the same, once your computer has fetched all of it,
    or was heard again after it slept                               2 minutes
  of a client's code, on any other computer                         the line and the images
  on a rented computer                                              nothing; its disk is deleted when it goes`;
