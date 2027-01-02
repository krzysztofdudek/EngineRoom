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
  talk: ['passage', 'line'],
  telling: ['line', 'rent'],
  guard: [],
  words: ['passage', 'code', 'line', 'rent', 'talk', 'telling', 'guard'],
};
/** The four programs, each with the areas it is built from. The worker knows its job alone, and the queue makes no sentence. */
export const BUILT_FROM = {
  worker: ['passage', 'run'],
  queue: ['passage', 'code', 'line', 'rent', 'talk', 'telling'],
  receiver: ['passage', 'run', 'code', 'line', 'talk', 'telling', 'guard', 'words'],
  command: ['passage', 'run', 'code', 'line', 'talk', 'telling', 'guard', 'words'],
};
/** The programs that each one starts, and so names. A program that is missing here starts none. */
export const STARTS = { command: ['receiver', 'worker'], receiver: ['worker'] };

/** The area whose files hold sentences. */
export const SENTENCES = 'src/words/';
/** The file with the names for texts that may be stored or sent, each with its check. */
export const TEXTS = 'src/shared/domain/texts.ts';
/** What a function gives back, a value or a refusal by its code. It is never stored and never sent. */
export const RESULT = 'src/shared/domain/result.ts';
/** The one file that shows what a job printed, marked where it looks like a line of lease. */
export const PRINTED = 'src/words/sentences/printed.ts';
/**
 * What may pass between a worker and its receiver: the most bytes of one message, and the texts it may hold. What only the job
 * knows comes as its output, in `report` alone, so no sentence of the program can hold it. It comes as bytes, because a piece
 * can end in the middle of a letter.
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
    HELD_BY: ['person', 'program'],
    LIMITS: ['short-memory', 'short-disk', 'on-battery', 'hot', 'only-landings', 'one-at-a-time'],
    WHY_WAITING: ['no-free-cores', 'no-free-memory', 'no-free-mac', 'one-computer-only', 'after-other-work', 'needs-quiet', 'starts-now', 'nobody-takes-work'],
    NOT_RENTED: ['needs-a-mac', 'project-says-no', 'too-large'],
    WHY_NOT_MORE: ['starts-of-the-day', 'money-set-aside', 'money-of-the-day', 'money-of-the-month', 'most-at-once', 'over-the-limit', 'unknown-money', 'service-pauses'],
    UNUSUAL: ['computer-silent', 'held-without-need', 'money-ends', 'renting-stopped'],
    ENDS: ['by-itself', 'needs-a-person'],
    REFUSED: ['connection-ended', 'may-not-steer', 'unknown-group', 'no-other-computer'],
  },
};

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
/** A project's `prepare` is one text, so a shell reads it. */
export const SHELL_HERE = 'src/run/adapters/programs/';
/** Says whether a worker may end the whole group in which it stands, or only what it has started. */
export const ENDS = 'src/run/domain/group.ts';

/** The folder of the programs, which alone ask for the system. */
export const CHOOSES = 'src/programs/';
