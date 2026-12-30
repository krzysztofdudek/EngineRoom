// What a program is, by its own words. The text that a shell was given is never read: it says what may come, and not what runs.

/**
 * `agent`: whoever gives the orders. `ours`: Engine Room, and so a job behind it. `watches`: it stays and looks at files.
 * `run`: a test run, a build or a check. `one-file`: a run of one test file by itself. `passes`: it only starts what it was told to.
 * `daemon`: a build tool leaves it behind for its next run.
 */
export type Kind = 'agent' | 'ours' | 'git' | 'daemon' | 'watches' | 'one-file' | 'run' | 'passes' | 'other';

const SHELLS = /^(?:sh|bash|zsh|dash|ksh|fish)$/;
const [NODES, PYTHONS] = [/^(?:node|nodejs|tsx|ts-node)$/, /^python[\d.]*$/];
const INTERPRETERS = /^(?:ruby|perl)$/;
const PASSES = /^(?:env|nice|ionice|timeout|gtimeout|time|xargs|nohup|setsid|stdbuf|caffeinate|taskset|chrt|arch|xcrun|sandbox-exec|bwrap|script|flock|npx|bunx|corepack|uv|poetry|pipenv|bundle|dotenv|cross-env|cross-env-shell|concurrently|npm-run-all|npm-run-all2|run-s|run-p)$/;
const WATCHERS = /^(?:nodemon|chokidar|watchexec|entr|cargo-watch|watch)$/;
const [MANAGERS, MAKERS] = [/^(?:npm|pnpm|yarn|bun)$/, /^(?:make|gmake|just|task|rake)$/];
const RUNS = /^(?:jest|mocha|ava|pytest|py\.test|unittest|tox|nox|rspec|phpunit|tsc|eslint|webpack|rollup|ninja)$/;
const GRADLE = /^(?::?[\w-]+:)*(?:test|build|check|assemble|package|verify|install)$/;
/** Which word makes a run of a program that does other things too. */
const FIRST = new Map(Object.entries({
  vitest: /^run$/, playwright: /^test$/, cypress: /^run$/, vite: /^build$/, next: /^build$/, astro: /^(?:build|check)$/, nuxt: /^build$/, ng: /^(?:test|build)$/,
  go: /^(?:test|build|vet)$/, cargo: /^(?:build|test|check|clippy|bench|nextest)$/, swift: /^(?:build|test)$/, dotnet: /^(?:build|test)$/, deno: /^(?:test|check)$/, bazel: /^(?:build|test)$/,
}));
const ANY = new Map(Object.entries({ gradle: GRADLE, gradlew: GRADLE, mvn: GRADLE, mvnw: GRADLE, turbo: GRADLE, nx: GRADLE, xcodebuild: /^(?:build|test|build-for-testing|test-without-building)$/ }));
/** Options whose value is the next word, as far as that value could be taken for something else. */
const VALUED = /^(?:--require|--import|--loader|--experimental-loader|--env-file|--conditions|-C|--test-reporter|--test-reporter-destination|--test-name-pattern|--test-concurrency|--test-timeout|--test-shard|--prefix|--workspace|--filter|-F|-w|--dir|--cwd|--config|-c|--project|-p|-t|--testNamePattern|--reporter|-f|-k|-m|-n|-j|-o)$/;
/** The same letter means something else to `pnpm`. */
const isValuedInNode = (word: string) => word === '-r' || VALUED.test(word);
const ASKS_FIRST = /^(?:-e|--eval|-p|--print)$/;

const TASK = /^(?:test|build|check)(?::|$)/;
const STAYS = /(?:^|:)(?:watch|dev|serve|start|ui)(?::|$)/;
const isTask = (name: string) => TASK.test(name) && !STAYS.test(name);
const TEST_FILE = /[._-](?:test|spec)s?\.\w+(?:$|:)|(?:^|\/)test_[^/]*\.py(?:$|:)/;

const lastOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const nameOf = (path: string) => lastOf(path).replace(/\.(?:exe|[cm]?[jt]s|py|sh|rb|pl)$/, '');
/** A package often calls its program `cli` or `index`. Then the package says who it is. */
function programOf(path: string): string {
  const name = nameOf(path).replace(/^_|-cli$/g, '');
  const within = path.lastIndexOf('/node_modules/');
  if (within < 0 || !/^(?:cli|index|bin|main)$/.test(name)) return name;
  const [scope = '', inScope = ''] = path.slice(within + '/node_modules/'.length).split('/');
  return scope.startsWith('@') ? inScope === 'test' ? scope.slice(1) : inScope : scope;
}

/** What somebody would type for it. A program that gave itself a name has one word for all of them. */
export const wordsOf = (words: readonly string[]): readonly string[] => words.slice(1).some((word) => word !== '') ? words : (words[0] ?? '').split(' ');

/** Those that come before the script. */
function optionsOf(rest: readonly string[]): readonly string[] {
  const until = rest.findIndex((word, at) => !word.startsWith('-') && !isValuedInNode(rest[at - 1] ?? ''));
  return until < 0 ? rest : rest.slice(0, until);
}
type Read = { readonly name: string; readonly path: string; readonly rest: readonly string[] };
/** The program that somebody meant: not `node` but the script that it runs. Nothing, when it runs a text or only itself. */
function readOf(words: readonly string[]): Read | null {
  const [first = '', ...rest] = wordsOf(words);
  const name = nameOf(first);
  const [isNode, isPython] = [NODES.test(name), PYTHONS.test(name)];
  if (!isNode && !isPython && !INTERPRETERS.test(name) && !(['bun', 'deno'].includes(name) && /[./]/.test(rest[0] ?? ''))) return { name: programOf(first), path: first, rest };
  if (isNode && optionsOf(rest).includes('--test')) return { name: 'node --test', path: '', rest: rest.filter((word) => word !== '--test') };
  for (let at = 0; at < rest.length; at += 1) {
    const word = rest[at] as string;
    if (isPython && word === '-m') return { name: rest[at + 1] ?? '', path: '', rest: rest.slice(at + 2) };
    if ((isNode && ASKS_FIRST.test(word)) || (isPython && word === '-c') || word === '-e') return null;
    if (!word.startsWith('-')) return { name: programOf(word), path: word, rest: rest.slice(at + 1) };
    if (isNode && isValuedInNode(word)) at += 1;
  }
  return null;
}

/** The words that are no option and no value of one. */
const plainOf = (rest: readonly string[]) => rest.filter((word, at) => !/^[-+]/.test(word) && !VALUED.test(rest[at - 1] ?? ''));
const isOn = (word: string) => !/=(?:false|0|no)$/.test(word);
/** For every tool alike: where one means something else by such a word, a run is left alone that could have ended. */
const STAYING = /^(?:serve|dev|start|watch)$/;
/** Node hands `--watch-kill-signal` to every child of `node --test`, watching or not. */
const STAYING_OPTION = /^(?:-w$|--(?!watch-(?:kill-signal|preserve-output)(?:=|$))(?:watch[\w-]*|continuous|ui|mcp|serve)(?:=|$))/;
const GRADLE_ITSELF = /(?:^|\/)gradlew?(?:\.bat)?$|GradleWrapperMain$/;
const stays = (words: readonly string[], name: string) => STAYING.test(name)
  || words.some((word) => STAYING.test(word) || (STAYING_OPTION.test(word) && isOn(word)))
  || (words.includes('-t') && words.some((word) => GRADLE_ITSELF.test(word)));
/** One file, whichever command takes it. A folder or a wildcard beside it may stand for many. */
function isOneFile(name: string, rest: readonly string[]): boolean {
  if (rest.some((word) => /^--(?:coverage|cov|experimental-test-coverage)(?:=|$)/.test(word) && isOn(word))) return false;
  const plain = plainOf(rest).filter((word) => name === 'node --test' || TEST_FILE.test(word) || /[/*?{]|^\.+$/.test(word));
  return plain.length === 1 && !/[*?{]/.test(plain[0] ?? '') && (TEST_FILE.test(plain[0] ?? '') || (name === 'node --test' && /\.\w+$/.test(plain[0] ?? '')));
}

function ofShell(rest: readonly string[]): Kind {
  const at = rest.findIndex((word) => !word.startsWith('-') || /^-\w*c/.test(word));
  const script = rest[at];
  if (script === undefined || script.startsWith('-')) return 'passes';
  const name = nameOf(script);
  return isGit(name) ? 'git' : name === 'lease' ? 'ours' : isOneFile(name, rest.slice(at + 1)) ? 'one-file' : isTask(name) ? 'run' : 'passes';
}
function ofTask(names: readonly string[]): Kind {
  return names.some((name) => STAYS.test(name)) ? 'watches' : names.length && names.every(isTask) ? 'run' : 'passes';
}
function ofManager(name: string, plain: readonly string[]): Kind {
  const [sub = '', task = ''] = plain;
  if (['run', 'run-script'].includes(sub)) return ofTask([task]);
  if (['t', 'tst', 'test'].includes(sub) || (sub === 'build' && name === 'bun')) return 'run';
  if (['exec', 'x', 'dlx'].includes(sub)) return 'passes';
  return name === 'npm' || name === 'bun' ? 'other' : ofTask([sub]);
}

const isGit = (name: string) => name === 'git' || name.startsWith('git-');
const AGENT = /^(?:claude|codex|copilot|opencode)(?:\.exe)?$/;
/** The file that a package of an agent starts with, and the one that Claude Code installs under its number. */
const AGENT_ENTRY = /\/(?:@anthropic-ai\/claude-code\/cli\.js|@openai\/codex\/bin\/codex\.js|@github\/copilot\/[^/]+\.js|claude\/versions\/\d[\w.-]*)$/;
const isAgent = (path: string) => AGENT.test(lastOf(path)) || AGENT_ENTRY.test(path);

/** How the daemons of Gradle, Kotlin, Bazel, sbt, Nx and .NET show themselves. */
const DAEMON = /^(?:org\.gradle\.launcher\.daemon\.|org\.jetbrains\.kotlin\.daemon\.|bazel\()|(?:^|\/)(?:A-server\.jar|sbt-launch\.jar|VBCSCompiler\.dll|nx\/src\/daemon\/server\/start\.js)$/;
function isDaemon(words: readonly string[]): boolean {
  const name = nameOf(words[0] ?? '');
  return name === 'watchman' || (name === 'turbo' && words.includes('daemon')) || words.some((word) => DAEMON.test(word))
    || (words.some((word) => /^[/-]nodemode:/i.test(word)) && words.some((word) => /^[/-]nodereuse:true$/i.test(word)));
}
const isOurs = (name: string, path: string) => name === 'lease' || /\/src\/programs\/(?:command|receiver|worker|queue)\.ts$/.test(path);

export function kindOf(words: readonly string[]): Kind {
  const all = wordsOf(words);
  if (isDaemon(all)) return 'daemon';
  const read = readOf(words);
  if (read) {
    if (isAgent(read.path)) return 'agent';
    if (isOurs(read.name, read.path)) return 'ours';
    if (isGit(read.name)) return 'git';
  }
  if (stays(all, read?.name ?? '')) return 'watches';
  if (!read) return 'other';
  const { name, path, rest } = read;
  if (SHELLS.test(name)) return ofShell(rest);
  if (PASSES.test(name)) return 'passes';
  const plain = plainOf(rest);
  if (WATCHERS.test(name)) return 'watches';
  if (isOneFile(name, rest)) return 'one-file';
  if (MANAGERS.test(name)) return ofManager(name, plain);
  if (MAKERS.test(name)) return ofTask(plain.filter((word) => !word.includes('=')));
  if (name === 'node --test' || RUNS.test(name)) return 'run';
  if (FIRST.get(name)?.test(plain[0] ?? '') || plain.some((word) => ANY.get(name)?.test(word))) return 'run';
  return path !== '' && isTask(name) ? 'run' : 'other';
}

/** These run the tasks of a project by `npm` and the like. */
const TASK_RUNNERS = /^(?:turbo|nx|lerna|wireit)$/;
/** So does Node itself. */
const isNodeRun = ([first = '', ...rest]: readonly string[]) => NODES.test(nameOf(first)) && optionsOf(rest).some((word) => /^--run(?:=|$)/.test(word));
/** Whether a program only starts what somebody typed or wrote down as a task. A test tool does work of its own, and what it starts is only its help. */
export function onlyStarts(words: readonly string[]): boolean {
  const name = readOf(words)?.name ?? '';
  return isNodeRun(wordsOf(words)) || [SHELLS, PASSES, MANAGERS, MAKERS, TASK_RUNNERS].some((those) => those.test(name));
}

const READS_A_SCRIPT = /^(?:sh|bash|zsh|dash|ksh|fish|node|nodejs|bun|deno|tsx|ts-node|ruby|perl|python[\d.]*)$/;
/**
 * The ways in which the settings of a project may name a program with these words. The first word always stays the program, or the
 * script that it reads: `echo npm test` is no `npm test`.
 */
export function namableAs(words: readonly string[]): readonly (readonly string[])[] {
  const [program = '', ...rest] = words;
  const isScript = READS_A_SCRIPT.test(nameOf(program)) && rest[0] !== undefined && !rest[0].startsWith('-');
  return [words, [lastOf(program), ...rest], ...isScript ? [rest] : []];
}
