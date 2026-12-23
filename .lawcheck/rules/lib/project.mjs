// What the rules have to know of this project: its types, its places and which area may use which.

/** The types of law.yaml that a rule asks for by name. Lawcheck stops a rule that asks for a type the law does not have. */
export const TYPES = {
  port: 'port',
  call: 'call',
  sentence: 'sentence',
  adapter: 'adapter',
  simulator: 'simulator',
  test: 'test',
  saved: 'saved',
};

/** Where the four sides of a port lie. A place that ends with a slash is a folder. */
export const PLACES = {
  port: 'src/<area>/ports/<port>.ts',
  real: 'src/<area>/adapters/<port>/',
  simulated: 'sim/ports/<area>/<port>.ts',
  contract: 'test/contracts/<area>/<port>.test.ts',
};

/** The areas, each with those it may use beside `shared`. The same table stands in docs/architecture.md, part 3. */
export const AREAS = {
  passage: [],
  run: ['passage'],
  code: [],
  line: [],
  rent: ['line'],
  fence: ['passage'],
  talk: ['passage', 'line'],
  telling: ['line', 'rent', 'fence'],
  guard: [],
  words: ['passage', 'code', 'line', 'rent', 'fence', 'talk', 'telling', 'guard'],
};
/** The five programs, each with the areas it is built from. Worker and trial stand inside the fence, and the queue makes no sentence. */
export const BUILT_FROM = {
  worker: ['passage', 'run'],
  trial: ['fence'],
  queue: ['line', 'rent', 'fence', 'talk', 'telling'],
  receiver: ['passage', 'code', 'line', 'fence', 'talk', 'telling', 'guard', 'words'],
  command: ['passage', 'code', 'line', 'fence', 'talk', 'telling', 'guard', 'words'],
};

/** The area whose files hold sentences. */
export const SENTENCES = 'src/words/';
/** The file with the names for texts that may be stored or sent, each with its check. */
export const TEXTS = 'src/shared/domain/texts.ts';
/** What a function gives back, a value or a refusal by its code. It is never stored and never sent. */
export const RESULT = 'src/shared/domain/result.ts';
/** The one file that shows what a job printed, marked where it looks like a line of lease. */
export const PRINTED = 'src/words/sentences/printed.ts';
/**
 * What may pass between the job's account and the person's: the most bytes of one message, and the texts it may hold. What only
 * the job's side knows comes as the job's output, in `report` alone, so no sentence of the program can hold it. It comes as
 * bytes, because a piece can end in the middle of a letter.
 */
export const CALLS = {
  ask: { largest: 1_000_000, texts: ['Mark', 'CommitNumber', 'Sum', 'CommandWord', 'FolderName', 'WholePath', 'FileName', 'Variable'] },
  fetch: { largest: 2_000_000_000, texts: ['CommitNumber', 'Bytes'] },
  place: { largest: 1_024, texts: [] },
  report: { largest: 65_536, texts: ['Bytes', 'ContainerNumber'] },
  files: { largest: 500_000_000, texts: ['FileName', 'Bytes'] },
};
/** The codes that another program reads, closed for number 1 of the form `status`, and the folder whose forms take them from there. */
export const CODES = {
  file: 'src/telling/domain/codes.ts',
  forms: 'src/telling/forms/',
  lists: {
    COMPUTER_STATES: ['works', 'free', 'silent', 'asleep'],
    JOB_STATES: ['starts', 'runs', 'drags'],
    HELD_BY: ['person', 'program', 'trial-found-a-key'],
    LIMITS: ['short-memory', 'short-disk', 'on-battery', 'hot', 'only-landings', 'one-at-a-time'],
    WHY_WAITING: ['no-free-cores', 'no-free-mac', 'one-computer-only', 'after-other-work', 'needs-quiet', 'starts-now', 'nobody-takes-work'],
    NOT_RENTED: ['needs-a-mac', 'project-says-no', 'too-large'],
    WHY_NOT_MORE: ['starts-of-the-day', 'money-set-aside', 'money-of-the-day', 'money-of-the-month', 'most-at-once'],
    UNUSUAL: ['computer-silent', 'held-without-need', 'money-ends', 'renting-stopped', 'trial-found-a-key', 'without-a-fence', 'no-trial'],
    ENDS: ['by-itself', 'needs-a-person'],
    REFUSED: ['connection-ended', 'may-not-steer', 'unknown-group'],
  },
};

/** The word for running a job as the person, and the one file that says it. */
export const DECIDED = { 'as-person': 'src/fence/domain/account.ts' };

/** The only files that ask the computer for the time or a random number, and the one that holds something halfway in a world. */
export const TIME_HERE = ['src/shared/adapters/clock/', 'src/shared/adapters/chance/', 'sim/pace.ts'];
/** Opens a world in a terminal, so it reads and prints there. */
export const TERMINAL = 'sim/main.ts';
/** These tests run in one process on invented computers. The others may start what they prove. */
export const NOTHING_REAL = 'test/behaviour/';

/** What an adapter answers when it could not find out. */
export const COULD_NOT = 'could not ask';

/** Each way to the outside with the one file that goes it. */
const [PROGRAMS, WIRES] = ['src/careful/programs.ts', 'src/careful/wires.ts'];
/** It speaks SQL, whose orders look like sentences. */
export const KEEPER = 'src/careful/kept.ts';
/** The end of a path or of a name that means the file of the line or the file of its lock. */
export const LINE_FILE = /(^|\W)line(\.lock)?['"`]?$/;
export const FILES = 'src/careful/files.ts';
export const ONE_WAY = { child_process: PROGRAMS, net: WIRES, tls: WIRES, sqlite: KEEPER, http: '', https: '', http2: '', dgram: '', cluster: '', inspector: '' };
/** All that is asked by `fetch`: the renting service, and the public repository for the number of the newest version. */
export const FETCHES = ['src/rent/adapters/renting/', 'src/talk/adapters/newest/'];
/** Inside the fence a project's `prepare` is one text, so a shell reads it. */
export const SHELL_HERE = 'src/run/adapters/programs/';
/** Says whether a worker may end the whole group in which it stands, or only what it has started. */
export const ENDS = 'src/run/domain/group.ts';

/** Where administrator's rights are asked for. */
export const TO_ROOT = 'src/fence/adapters/administrator/';
/** The trial goes the ways round the fence here, on purpose. With `sudo` it may only ask whether it could. */
export const TRAPS = 'src/fence/adapters/traps/';
/** All that the errand may start. On Linux it ends the groups that the system keeps, and only a Mac, where jobs have no containers, goes by the account. */
export const ERRAND_PROGRAMS = {
  linux: ['/usr/bin/systemctl', '/usr/bin/crontab', '/bin/sleep', '/usr/bin/id'],
  macos: ['/bin/launchctl', '/usr/bin/pkill', '/usr/bin/pgrep', '/usr/bin/crontab', '/bin/sleep', '/usr/bin/id'],
};
/** The program that keeps the network rule on a Mac, as administrator and for as long as the computer is on. */
export const KEEPS = /^laid\/[^/]+\/keep$/;
/** Picks the number of the jobs' account and the range for its containers. */
export const NUMBERS = 'src/fence/domain/numbers.ts';
/** Ways round the fence. Each stays on the list, and its test opens it on purpose and wants to see the invented key. */
export const WAYS = {
  names: ['number-of-a-container', 'connects-for-others', 'cron', 'planted-unit', 'abstract-socket', 'download-service', 'named-like-the-system', 'neighbour-with-public-address'],
  files: ['src/fence/domain/ways.ts', 'test/contracts/fence/worker.test.ts'],
};
/** The script that brings a newer queue: where it lies, the one place it fetches from, and all that it may start. Nothing of a release is on the list. */
export const BRINGS = {
  path: 'errand/bring-queue-',
  from: 'https://github.com/krzysztofdudek/EngineRoom/releases/latest/download',
  programs: ['/usr/bin/curl', '/usr/bin/tar', '/usr/bin/sha256sum', '/usr/bin/shasum', '/usr/bin/cut', '/usr/bin/sort', '/usr/bin/tail', '/usr/bin/grep', '/usr/bin/printf', '/bin/cat', '/bin/rm', '/bin/mkdir', '/bin/mv', '/bin/ln', '/usr/bin/systemctl', '/bin/launchctl', '/bin/sleep'],
};

/** The folder of the programs, which alone ask for the system. */
export const CHOOSES = 'src/programs/';
