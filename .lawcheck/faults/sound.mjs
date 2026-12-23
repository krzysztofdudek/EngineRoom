// One small correct file for each type of the law. They are no part of the program: plant.mjs writes them into an empty
// folder beside the law, checks that the law leaves them alone, and plants each fault among them.

/** The four sides of a port of an area, for a port that nobody but a test needs. */
export const sides = (area, port, type, declared, made) => ({
  [`src/${area}/ports/${port}.ts`]: declared,
  [`src/${area}/adapters/${port}/real.ts`]: `import type { ${type} } from '../../ports/${port}.ts';\nexport const real = (): ${type} => (${made});`,
  [`sim/ports/${area}/${port}.ts`]: `import type { ${type} } from '../../../src/${area}/ports/${port}.ts';\nexport const invented = (): ${type} => (${made});`,
  [`test/contracts/${area}/${port}.test.ts`]: contractOf(area, port, type, 'real', 'real'),
});
export const contractOf = (area, port, type, file, real) => `import assert from 'node:assert/strict';
import test from 'node:test';
import { invented } from '../../../sim/ports/${area}/${port}.ts';
import { ${real} } from '../../../src/${area}/adapters/${port}/${file}.ts';
import type { ${type} } from '../../../src/${area}/ports/${port}.ts';
function contract(side: string, make: () => ${type}) { test(\`\${side} ${port}: is there\`, () => { assert.ok(make()); }); }
contract('simulated', () => invented());
contract('real', () => ${real}());`;

export const SOUND = {
  'src/shared/domain/fault.ts': `
/** What only a defect can cause. Nobody catches it but the door. */
export const fault = (what: string) => Object.assign(new Error(what), { name: 'Fault' });`,
  'src/shared/domain/result.ts': `
export type Refusal = { ok: false; refused: string };
export type Result<T> = { ok: true; value: T } | Refusal;
export const refuse = (refused: string): Refusal => ({ ok: false, refused });
export const done = <T>(value: T): Result<T> => ({ ok: true, value });`,
  'src/shared/domain/texts.ts': `
/** What the job printed, made of its bytes where it is shown: as the job's own, and never as a line of lease. */
export type JobText = string & { readonly kind: 'job text' };
export const isJobText = (text: string): text is JobText => text.length <= 65_536;
/** The number of a container that the job made, so that its use can be read from the system. */
export type ContainerNumber = string & { readonly kind: 'container' };
export const isContainerNumber = (text: string): text is ContainerNumber => /^[0-9a-f]{64}$/.test(text);
/** One word of a command, or the one text of a preparation that a shell reads inside the fence. */
export type CommandWord = string & { readonly kind: 'word' };
export const isCommandWord = (text: string): text is CommandWord => text.length <= 200_000 && !text.includes('\\0');
const staysBelow = (text: string) => text.length <= 1_000 && !/[\\0-\\x1f]/.test(text) && !text.startsWith('/') && !text.split('/').includes('..');
/** Both lie below the copy: no way up and none from the root. */
export type FileName = string & { readonly kind: 'file' };
export const isFileName = (text: string): text is FileName => text !== '' && staysBelow(text);
export type FolderName = string & { readonly kind: 'folder' };
export const isFolderName = (text: string): text is FolderName => staysBelow(text);
/** The person's own folder from the root, for a job without a copy. */
export type WholePath = string & { readonly kind: 'whole path' };
export const isWholePath = (text: string): text is WholePath => text.startsWith('/') && staysBelow(text.slice(1));
export type Variable = string & { readonly kind: 'variable' };
export const isVariable = (text: string): text is Variable => /^[A-Za-z_]\\w*=[^\\0]*$/.test(text);
/** The sum of a lock file. */
export type Sum = string & { readonly kind: 'sum' };
export const isSum = (text: string): text is Sum => /^[0-9a-f]{64}$/.test(text);
/** What follows the JSON of a message, piece by piece, as many bytes as its line has said. */
export type Bytes = { readonly size: number; pieces(): AsyncIterable<Uint8Array> };
export const isBytes = (some: Bytes): some is Bytes => Number.isSafeInteger(some.size) && some.size >= 0;
export type CommitNumber = string & { readonly kind: 'commit' };
export const isCommitNumber = (text: string): text is CommitNumber => /^[0-9a-f]{40}$/.test(text);
/** What a job is called from the moment it was typed. */
export type Mark = string & { readonly kind: 'mark' };
export const isMark = (text: string): text is Mark => /^[0-9a-z]{1,26}$/.test(text);
export type ComputerName = string & { readonly kind: 'computer' };
export const isComputerName = (text: string): text is ComputerName => /^[A-Z][A-Za-z0-9 ]{0,30}$/.test(text);`,
  'src/shared/ports/clock.ts': `
export type Clock = { now(): number; awake(): number; ring(at: number, what: () => void): void };`,
  'src/shared/adapters/clock/system.ts': `
import type { Clock } from '../../ports/clock.ts';
export const systemClock = (): Clock => ({ now: () => Date.now(), awake: () => performance.now(), ring: (at, what) => { setTimeout(what, at - Date.now()); } });`,
  'sim/ports/shared/clock.ts': `
import type { Clock } from '../../../src/shared/ports/clock.ts';
export const invented = (start = 0): Clock & { move(by: number): void } => {
  let at = start;
  const waiting: { at: number; what: () => void }[] = [];
  return { now: () => at, awake: () => at - start, ring: (when, what) => { waiting.push({ at: when, what }); }, move: (by) => { at += by; for (const one of waiting.splice(0)) one.at <= at ? one.what() : waiting.push(one); } };
};`,
  'test/contracts/shared/clock.test.ts': contractOf('shared', 'clock', 'Clock', 'system', 'systemClock'),
  'src/shared/ports/keeper.ts': `
export type Keeper = { keep(move: readonly { key: string; value: string }[]): 'kept' | 'no room' | 'could not ask' };`,
  'src/shared/adapters/keeper/sqlite.ts': `
import { openKept } from '../../../careful/kept.ts';
import type { Keeper } from '../../ports/keeper.ts';
export function sqliteKeeper(path = 'kept'): Keeper {
  const kept = openKept(path);
  return { keep(move) { try { kept.write(move); return 'kept'; } catch { return 'could not ask'; } } };
}`,
  'sim/ports/shared/keeper.ts': `
import type { Keeper } from '../../../src/shared/ports/keeper.ts';
export const invented = (room = 9): Keeper => { let left = room; return { keep: (move) => { left -= move.length; return left < 0 ? 'no room' : 'kept'; } }; };`,
  'test/contracts/shared/keeper.test.ts': contractOf('shared', 'keeper', 'Keeper', 'sqlite', 'sqliteKeeper'),

  'src/passage/calls/ask.ts': `
import type { CommandWord, CommitNumber, FileName, FolderName, Mark, Sum, Variable, WholePath } from '../../shared/domain/texts.ts';
export const LARGEST = 1_000_000;
/** A worker that is already at work says its run. */
export type Ask = { form: number; run?: Mark };
/** What to run. A word that names a file which the command took along is not a text but \`brought\`. */
export type Order = {
  form: number; do: 'run'; run: Mark; copy: Mark | null;
  code: { store: Mark; work: CommitNumber; head: CommitNumber; brought: CommitNumber | null; branches: readonly { name: FolderName; commit: CommitNumber }[] } | null;
  packages: Sum | null;
  prepare: { text: CommandWord; again_for: readonly FileName[]; keep: readonly FileName[] } | null;
  command: readonly (CommandWord | { brought: FileName })[]; folder: FolderName | WholePath; variables: readonly Variable[];
  docker: boolean; bring: readonly FileName[]; seconds: number;
};
export type Asked = Order | { form: number; do: 'pass-on'; run: Mark } | { form: number; do: 'go-on'; at: number } | { form: number; do: 'leave' };`,
  'src/passage/calls/fetch.ts': `
import type { Bytes, CommitNumber } from '../../shared/domain/texts.ts';
export const LARGEST = 2_000_000_000;
export type Fetch = { what: 'code'; has: readonly CommitNumber[] } | { what: 'packages' };
export type Fetched = { do: 'go-on'; bytes: Bytes } | { do: 'leave' };`,
  'src/passage/calls/place.ts': `
export const LARGEST = 1_024;
export type Place = { ready: true } | { ready: false; why: 'did-not-prepare'; exit: number } | { ready: false; why: 'no-code' | 'no-docker' | 'no-room' };
export type Placed = { do: 'begin'; processes: number } | { do: 'wait' | 'leave' };`,
  'src/passage/calls/report.ts': `
import type { Bytes, ContainerNumber } from '../../shared/domain/texts.ts';
export const LARGEST = 65_536;
export type Report =
  | { what: 'printed'; from: 'out' | 'err' | 'prepare' | 'programs'; at: number; bytes: Bytes }
  | { what: 'container'; number: ContainerNumber }
  | { what: 'ended'; exit: number; files: number | 'too-large' | 'no-room' }
  | { what: 'nothing' };
export type Reported = { do: 'go-on' | 'end' };`,
  'src/passage/calls/files.ts': `
import type { Bytes, FileName } from '../../shared/domain/texts.ts';
export const LARGEST = 500_000_000;
export type Files = { name: FileName; length: number; runs: boolean; bytes: Bytes };
export type Taken = { do: 'go-on' };`,
  'src/passage/domain/line.ts': `
export type Word = 'ask' | 'fetch' | 'place' | 'report' | 'files';
export type Line = { word: Word; json: number; bytes: number };
const WORDS: readonly string[] = ['ask', 'fetch', 'place', 'report', 'files'];
/** The first line of a message, or nothing when it is no such line letter by letter. */
export function readLine(text: string): Line | undefined {
  const [, word = '', json, bytes] = /^([a-z]+) (0|[1-9][0-9]{0,9}) (0|[1-9][0-9]{0,9})$/.exec(text) ?? [];
  return WORDS.includes(word) ? { word: word as Word, json: Number(json), bytes: Number(bytes) } : undefined;
}`,
  'src/passage/domain/brings.ts': `
/** Whether one name fits a pattern without a slash. A star passes over a dot at the beginning. */
const fits = (pattern: string, name: string): boolean => {
  const [first = '', ...parts] = pattern.split('*');
  const last = parts.pop();
  if (last === undefined) return pattern === name;
  if (!name.startsWith(first) || (first === '' && name.startsWith('.'))) return false;
  let at = first.length;
  for (const part of parts) { const found = name.indexOf(part, at); if (found < 0) return false; at = found + part.length; }
  return name.endsWith(last) && name.length - last.length >= at;
};
/** Whether \`bring\` means this file, by its own name or by that of a folder it lies in. Each name is read once, so no pattern can hold up the receiver. */
export const brings = (bring: readonly string[], file: string): boolean => bring.some((said) => {
  const patterns = said.replace(/^\\$TMPDIR\\//, '').replace(/(\\/(\\*\\*)?)+$/, '').split('/');
  const reached = (places: readonly number[]) => { const all = new Set(places); for (const place of all) if (patterns[place] === '**') all.add(place + 1); return [...all]; };
  let places = reached([0]);
  return file.split('/').some((name) => {
    places = reached(places.flatMap((place) => { const pattern = patterns[place]; return pattern === undefined ? [] : pattern === '**' ? (name.startsWith('.') ? [] : [place]) : fits(pattern, name) ? [place + 1] : []; }));
    return places.includes(patterns.length);
  });
});`,
  'src/passage/forms/passage.ts': `
export const FORM = 1;
export type Passage = { form: number };`,
  'test/saved/passage/passage/1.txt': 'ask 10 0\n{"form":1}',
  'src/passage/acts/call.ts': `
import type { End } from '../ports/end.ts';
import { readLine, type Word } from '../domain/line.ts';
/** The worker's half: one call, then its whole answer. Nothing when the connection is over. */
export async function call(end: End, word: Word, said: object): Promise<object | undefined> {
  const json = JSON.stringify(said);
  await end.write(\`\${word} \${new TextEncoder().encode(json).length} 0\\n\${json}\`);
  const line = readLine(await end.line());
  return line?.word === word ? (JSON.parse(await end.text(line.json)) as object) : undefined;
}`,
  'src/passage/acts/answer.ts': `
import type { End } from '../ports/end.ts';
import { readLine, type Word } from '../domain/line.ts';
/** The receiver's half: reads one call, and answers it with what it is given. */
export async function answer(end: End, largest: (word: Word) => number, by: (word: Word, said: object) => Promise<object>): Promise<'answered' | 'broken'> {
  const line = readLine(await end.line());
  if (!line || line.json + line.bytes > largest(line.word)) { end.close(); return 'broken'; }
  const json = JSON.stringify(await by(line.word, JSON.parse(await end.text(line.json)) as object));
  await end.write(\`\${line.word} \${new TextEncoder().encode(json).length} 0\\n\${json}\`);
  return 'answered';
}`,
  ...sides('passage', 'end', 'End', 'export type End = { line(): Promise<string>; text(size: number): Promise<string>; write(text: string): Promise<void>; close(): void };', "{ line: async () => '', text: async () => '', write: async () => {}, close: () => {} }"),
  'src/passage/offers.ts': `
export type { Ask, Asked, Order } from './calls/ask.ts';
export type { Report, Reported } from './calls/report.ts';
export type { End } from './ports/end.ts';
export { brings } from './domain/brings.ts';
export { answer } from './acts/answer.ts';
export { call } from './acts/call.ts';
export { FORM } from './forms/passage.ts';`,

  'src/run/domain/group.ts': `
/** Who stands in the group before the worker starts anything. With one stranger in it, it is not the worker's to end. */
export const endsOf = (group: readonly number[] | 'could not ask', mine: readonly number[]): 'own-group' | 'own-programs' =>
  group !== 'could not ask' && group.length > 0 && group.every((number) => mine.includes(number)) ? 'own-group' : 'own-programs';`,
  'src/run/ports/programs.ts': `
export type Programs = { run(command: readonly string[]): Promise<{ exit: number }>; end(): Promise<void> };`,
  'src/run/adapters/programs/system.ts': `
import { start } from '../../../careful/programs.ts';
import type { Programs } from '../../ports/programs.ts';
export const systemPrograms = (): Programs => ({
  run: async ([program = '', ...rest]) => ({ exit: (await start(program, rest, 60_000)).ends }),
  end: async () => {},
});
export const prepare = (text: string) => start('/bin/sh', ['-c', text], 60_000);`,
  'sim/ports/run/programs.ts': `
import type { Programs } from '../../../src/run/ports/programs.ts';
export const invented = (exit = 0): Programs => ({ run: async () => ({ exit }), end: async () => {} });`,
  'test/contracts/run/programs.test.ts': contractOf('run', 'programs', 'Programs', 'system', 'systemPrograms'),
  'src/run/acts/run-job.ts': `
import type { Report } from '../../passage/offers.ts';
import type { Programs } from '../ports/programs.ts';
export async function runJob(programs: Programs, command: readonly string[]): Promise<Report> {
  const { exit } = await programs.run(command);
  await programs.end();
  return { what: 'ended', exit, files: 0 };
}`,
  'src/run/offers.ts': `
export type { Programs } from './ports/programs.ts';
export { runJob } from './acts/run-job.ts';`,

  'src/line/domain/step.ts': `
import type { Mark } from '../../shared/domain/texts.ts';
export type Job = { mark: Mark; cores: number };
export type Line = { cores: number; runs: readonly Job[]; waits: readonly Job[] };
export type Why = { code: 'waits-for-cores'; free: number; needs: number };
export function next(line: Line): { start: Job } | { why: Why } | null {
  const [first] = line.waits;
  if (!first) return null;
  const free = line.cores - line.runs.reduce((sum, { cores }) => sum + cores, 0);
  return first.cores <= free ? { start: first } : { why: { code: 'waits-for-cores', free, needs: first.cores } };
}`,
  'src/line/forms/state.ts': `
import { done, refuse, type Result } from '../../shared/domain/result.ts';
import type { ComputerName } from '../../shared/domain/texts.ts';
export const FORM = 2;
export type State = { form: 2; computer: ComputerName; highest: number };
export function readState(stored: unknown): Result<State> {
  const { form, computer, highest } = stored as State;
  return Number(form) === 1 || form === 2 ? done({ form: 2, computer, highest: highest ?? 0 }) : refuse('another-form');
}`,
  'test/saved/line/state/1.json': '{ "form": 1, "computer": "Anvil" }',
  'test/saved/line/state/2.json': '{ "form": 2, "computer": "Anvil", "highest": 412 }',
  'src/line/acts/take-in.ts': `
import { done, refuse, type Result } from '../../shared/domain/result.ts';
import type { Keeper } from '../../shared/ports/keeper.ts';
import type { Job } from '../domain/step.ts';
export function takeIn(keeper: Keeper, job: Job): Result<Job> {
  return keeper.keep([{ key: job.mark, value: JSON.stringify(job) }]) === 'kept' ? done(job) : refuse('no-room');
}`,
  'src/line/offers.ts': `
export type { Job, Line, Why } from './domain/step.ts';
export { next } from './domain/step.ts';
export { takeIn } from './acts/take-in.ts';
export { readState, type State } from './forms/state.ts';`,

  'src/fence/domain/account.ts': `
export type Account = 'jobs' | 'as-person';
export type Grounds = { made: boolean; here: boolean; card: boolean; off: boolean };
/** The one place that says that a job has the keys of the person. */
export const accountOf = ({ made, here, card, off }: Grounds): Account => (!made || here || card || off ? 'as-person' : 'jobs');`,
  'src/fence/domain/ways.ts': `
/** Every way a job could take round the fence. The trial goes each of them, and its test opens each on purpose. */
export const WAYS = ['number-of-a-container', 'connects-for-others', 'cron', 'planted-unit', 'abstract-socket', 'download-service', 'named-like-the-system', 'neighbour-with-public-address'] as const;
export type Way = (typeof WAYS)[number];`,
  'src/fence/domain/numbers.ts': `
export type Chosen = number & { readonly kind: 'chosen' };
/** Far from 1000, the usual user of images. Nothing when every number is taken. */
export const chosen = (taken: ReadonlySet<number>): Chosen | undefined => {
  for (let number = 40_000; number < 60_000; number += 1) if (!taken.has(number)) return number as Chosen;
  return undefined;
};`,
  ...sides('fence', 'worker', 'Worker', "import type { End } from '../../passage/offers.ts';\nexport type Worker = { open(): Promise<End | 'could not ask'> };", "{ open: async () => 'could not ask' as const }"),
  ...sides('fence', 'traps', 'Traps', "import type { Way } from '../domain/ways.ts';\nexport type Traps = { go(way: Way): Promise<'closed' | 'open' | 'not there'> };", "{ go: async () => 'closed' as const }"),
  'src/fence/adapters/traps/rights.ts': `
import { start } from '../../../careful/programs.ts';
export const couldBeRoot = async () => (await start('/usr/bin/sudo', ['-n', 'true'], 5_000)).ends === 0;
export const seesTheDisk = async () => (await start('docker', ['run', '--rm', '-v', '/:/host', 'alpine', 'true'], 60_000)).ends === 0;
export const doorOf = (name: string) => \`\\0\${name}\`;`,
  'test/contracts/fence/worker.test.ts': `${contractOf('fence', 'worker', 'Worker', 'real', 'real')}
/** How each way is opened on purpose, and where its invented key comes out. */
export const OPENED = { 'number-of-a-container': 'the rule names only the account', 'connects-for-others': 'its socket is not covered', 'cron': 'its folder is not covered', 'planted-unit': 'the settings are not laid anew', 'abstract-socket': 'the person has one', 'download-service': 'the rule leaves that account out', 'named-like-the-system': 'services are judged by name', 'neighbour-with-public-address': 'the network is not added' };`,
  'src/fence/ports/administrator.ts': `
export type Administrator = { ask(what: 'end-jobs' | 'lay-fence' | 'limit'): Promise<'done' | 'refused' | 'could not ask'> };`,
  'src/fence/adapters/administrator/sudo.ts': `
import { start } from '../../../careful/programs.ts';
import type { Chosen } from '../../domain/numbers.ts';
import type { Administrator } from '../../ports/administrator.ts';
export const madeAccount = (number: Chosen) => start('/usr/bin/sudo', ['/usr/sbin/useradd', '--create-home', '--uid', String(number), 'lease-jobs'], 60_000);
export const sudo = (): Administrator => ({ ask: async (what) => ((await start('/usr/bin/sudo', ['/opt/engine-room/fence/order', what], 60_000)).ends === 0 ? 'done' : 'refused') });`,
  'sim/ports/fence/administrator.ts': `
import type { Administrator } from '../../../src/fence/ports/administrator.ts';
export const invented = (knows = true): Administrator => ({ ask: async () => (knows ? 'done' : 'refused') });`,
  'test/contracts/fence/administrator.test.ts': contractOf('fence', 'administrator', 'Administrator', 'sudo', 'sudo'),
  'src/fence/offers.ts': `
export { accountOf, type Account, type Grounds } from './domain/account.ts';
export type { Administrator } from './ports/administrator.ts';
export { WAYS, type Way } from './domain/ways.ts';
export type { Traps } from './ports/traps.ts';`,

  'src/talk/ports/newest.ts': `
export type Newest = { ask(): Promise<string | 'could not ask'> };`,
  'src/talk/adapters/newest/releases.ts': `
import type { Newest } from '../../ports/newest.ts';
const PLACE = 'https://github.com/krzysztofdudek/EngineRoom/releases/latest';
export const releases = (): Newest => ({ ask: async () => (await fetch(PLACE, { method: 'HEAD', signal: AbortSignal.timeout(5_000) })).url.split('/').at(-1) ?? 'could not ask' });`,
  'sim/ports/talk/newest.ts': `
import type { Newest } from '../../../src/talk/ports/newest.ts';
export const invented = (newest = '1.0.0'): Newest => ({ ask: async () => newest });`,
  'test/contracts/talk/newest.test.ts': contractOf('talk', 'newest', 'Newest', 'releases', 'releases'),

  'src/telling/domain/codes.ts': `
/** All codes that another program reads, in one place. The lists are closed for number 1 of the form. */
export const COMPUTER_STATES = ['works', 'free', 'silent', 'asleep'] as const;
export const JOB_STATES = ['starts', 'runs', 'drags'] as const;
export const HELD_BY = ['person', 'program', 'trial-found-a-key'] as const;
export const LIMITS = ['short-memory', 'short-disk', 'on-battery', 'hot', 'only-landings', 'one-at-a-time'] as const;
export const WHY_WAITING = ['no-free-cores', 'no-free-mac', 'one-computer-only', 'after-other-work', 'needs-quiet', 'starts-now', 'nobody-takes-work'] as const;
export const NOT_RENTED = ['needs-a-mac', 'project-says-no', 'too-large'] as const;
export const WHY_NOT_MORE = ['starts-of-the-day', 'money-set-aside', 'money-of-the-day', 'money-of-the-month', 'most-at-once'] as const;
export const UNUSUAL = ['computer-silent', 'held-without-need', 'money-ends', 'renting-stopped', 'trial-found-a-key', 'without-a-fence', 'no-trial'] as const;
export const ENDS = ['by-itself', 'needs-a-person'] as const;
export const REFUSED = ['connection-ended', 'may-not-steer', 'unknown-group'] as const;
export type Unusual = (typeof UNUSUAL)[number];
export type Ends = (typeof ENDS)[number];
export type Refused = (typeof REFUSED)[number];`,
  'src/telling/forms/status.ts': `
import type { ComputerName } from '../../shared/domain/texts.ts';
import type { Ends, Refused, Unusual } from '../domain/codes.ts';
export const FORM = 1;
export type Status = { form: number; at: number; unusual: readonly { what: Unusual; computer: ComputerName | null; ends: Ends }[] };
export type Refusal = { form: number; refused: Refused };`,
  'test/saved/telling/status/1.json': '{ "form": 1, "at": 0, "unusual": [] }',
  'src/telling/offers.ts': `
export type { Refusal, Status } from './forms/status.ts';`,

  'src/words/sentences/waits.ts': `
import type { Why } from '../../line/offers.ts';
export const waits = (number: string, { needs }: Why) => \`lease: job \${number} waits for \${needs} free cores. This command ends with the result\`;`,
  'src/words/offers.ts': `
export { waits } from './sentences/waits.ts';`,

  'src/careful/programs.ts': `
import { execFile } from 'node:child_process';
export const start = (program: string, args: readonly string[], limit: number) => new Promise<{ ends: number; prints: string }>((resolve) => {
  const child = execFile(program, args, { timeout: limit, shell: false }, (error, prints) => resolve({ ends: error ? 1 : 0, prints }));
  child.stdin?.end();
});`,
  'src/careful/files.ts': `
import { rename, writeFile } from 'node:fs/promises';
/** After a power cut either the old file is there or the new one, whole. */
export async function replaceFile(path: string, text: string) {
  await writeFile(\`\${path}.new\`, text, { flush: true });
  await rename(\`\${path}.new\`, path);
}`,
  'src/careful/kept.ts': `
import { DatabaseSync } from 'node:sqlite';
/** The lock lies on a file of its own: a program that opens a locked file a second time loses the lock without an error. */
export function openKept(path: string) {
  const lock = new DatabaseSync(\`\${path}.lock\`);
  lock.exec('PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE');
  const base = new DatabaseSync(path);
  base.exec('PRAGMA synchronous=FULL; PRAGMA fullfsync=ON; CREATE TABLE IF NOT EXISTS kept (key TEXT PRIMARY KEY, value TEXT)');
  const put = base.prepare('REPLACE INTO kept VALUES (?, ?)');
  return { write(rows: readonly { key: string; value: string }[]) { base.exec('BEGIN IMMEDIATE'); for (const { key, value } of rows) put.run(key, value); base.exec('COMMIT'); }, close() { base.close(); lock.close(); } };
}`,
  'src/careful/wires.ts': `
import { connect } from 'node:net';
export const wireTo = (path: string) => connect(path);`,

  'src/apps/worker.ts': `
import { FORM, type Ask } from '../passage/offers.ts';
import { runJob, type Programs } from '../run/offers.ts';
export const worker = (ports: { programs: Programs }) => ({
  hello: (): Ask => ({ form: FORM }),
  run: (command: readonly string[]) => runJob(ports.programs, command),
});`,
  'src/apps/trial.ts': `
import { WAYS, type Traps } from '../fence/offers.ts';
export const trial = (ports: { traps: Traps }) => ({ look: () => Promise.all(WAYS.map((way) => ports.traps.go(way))) });`,
  'src/apps/queue.ts': `
import { next, takeIn, type Job, type Line } from '../line/offers.ts';
import type { Keeper } from '../shared/ports/keeper.ts';
export const queue = (ports: { keeper: Keeper }) => ({ handIn: (job: Job) => takeIn(ports.keeper, job), look: (line: Line) => next(line) });`,
  'src/apps/command.ts': `
import { accountOf, type Grounds } from '../fence/offers.ts';
import type { Why } from '../line/offers.ts';
import { waits } from '../words/offers.ts';
export const command = () => ({ line: (number: string, why: Why) => waits(number, why), account: (grounds: Grounds) => accountOf(grounds) });`,
  'src/programs/worker.ts': `
import { worker } from '../apps/worker.ts';
import { systemPrograms } from '../run/adapters/programs/system.ts';
await worker({ programs: systemPrograms() }).run(process.argv.slice(2));`,
  'src/programs/trial.ts': `
import { trial } from '../apps/trial.ts';
import { real } from '../fence/adapters/traps/real.ts';
process.stdout.write((await trial({ traps: real() }).look()).join('\\n'));`,
  'src/programs/queue.ts': `
import { queue } from '../apps/queue.ts';
import { sqliteKeeper } from '../shared/adapters/keeper/sqlite.ts';
export const started = queue({ keeper: sqliteKeeper(process.platform === 'darwin' ? '/Library/Application Support/Engine Room/line' : '/var/lib/engine-room/line') });`,

  'errand/linux': `
#!/bin/sh
# Ends every program of the account for jobs, by the groups that the system keeps. It takes nothing and deletes no file.
set -u
JOBS=lease-jobs
NUMBER=$(/usr/bin/id -u "$JOBS") || exit 1
[ "$NUMBER" -gt 0 ] || exit 1
/usr/bin/systemctl stop engine-room.job.socket
for group in engine-room.jobs.slice "user-$NUMBER.slice"; do
  /usr/bin/systemctl kill --signal=KILL "$group"
  /usr/bin/systemctl stop "$group"
done
/usr/bin/crontab -r -u "$JOBS" 2>/dev/null
/usr/bin/systemctl start "user@$NUMBER.service"
/usr/bin/systemctl start engine-room.job.socket`,
  'errand/bring-queue-linux': `
#!/bin/sh
# Brings the newest release to the computer that keeps the queue. It takes nothing and starts nothing of a release.
set -eu
PLACE='https://github.com/krzysztofdudek/EngineRoom/releases/latest/download'
HERE=/opt/engine-room/queue
LAID=1
/bin/rm -rf "$HERE/bringing"
/bin/mkdir "$HERE/bringing"
/usr/bin/curl -fsSL --proto '=https' --max-time 60 "$PLACE/queue.sum" -o "$HERE/bringing/queue.sum"
/usr/bin/curl -fsSL --proto '=https' --max-time 600 "$PLACE/queue.tar.gz" -o "$HERE/bringing/queue.tar.gz"
SUM=$(/usr/bin/cut -d ' ' -f 1 "$HERE/bringing/queue.sum")
NEW=$(/usr/bin/grep -m 1 -o 'version [0-9][0-9]*[.][0-9][0-9]*[.][0-9][0-9]*' "$HERE/bringing/queue.sum" | /usr/bin/cut -d ' ' -f 2)
OLD=$(/bin/cat "$HERE/version")
if [ "$NEW" = "$OLD" ] || [ "$(/usr/bin/printf '%s\\n' "$OLD" "$NEW" | /usr/bin/sort -V | /usr/bin/tail -n 1)" != "$NEW" ]; then
  /bin/rm -r "$HERE/bringing"
  exit 0
fi
/usr/bin/grep -q "installation $LAID" "$HERE/bringing/queue.sum"
[ "$(/usr/bin/sha256sum "$HERE/bringing/queue.tar.gz" | /usr/bin/cut -d ' ' -f 1)" = "$SUM" ]
/bin/rm -rf "$HERE/$NEW"
/bin/mkdir "$HERE/$NEW"
/usr/bin/tar -xzf "$HERE/bringing/queue.tar.gz" -C "$HERE/$NEW" --no-same-owner --no-same-permissions
/bin/ln -sfn "$HERE/$NEW" "$HERE/now"
if /usr/bin/systemctl restart engine-room.queue.service; then
  /usr/bin/printf '%s\\n' "$NEW" > "$HERE/version"
else
  /bin/ln -sfn "$HERE/$OLD" "$HERE/now"
  /usr/bin/systemctl restart engine-room.queue.service
fi
/bin/rm -r "$HERE/bringing"`,
  'laid/linux/rules.nft': `
define who = { @NUMBER@, @CONTAINERS@ }
table inet engine_room {
  set home4 { type ipv4_addr; flags interval; elements = { 10.0.0.0/8, 127.0.0.0/8, 224.0.0.0/4, 240.0.0.0/4 } }
  chain out {
    type filter hook output priority 0; policy accept;
    meta skuid $who ip daddr @home4 reject with icmpx admin-prohibited
  }
}`,
  'laid/linux/engine-room.job.socket': `
[Socket]
ListenStream=/run/engine-room.job
SocketUser=@PERSON@
SocketMode=0600
Accept=yes`,
  'laid/linux/clean-up': `
#!/bin/sh
# The first step of the jobs' account: its settings anew, and no container that starts by itself.
set -eu
[ "$(id -u)" -gt 0 ]
rm -rf "$HOME/.config"
cp -RP /opt/engine-room/fence/config "$HOME/.config"
for file in "$HOME"/.local/share/docker/containers/*/hostconfig.json; do
  [ -f "$file" ] && sed -i 's/"RestartPolicy":{[^}]*}/"RestartPolicy":{"Name":"no","MaximumRetryCount":0}/' "$file"
done`,
  'laid/macos/rules.pf': `
# Loaded by "keep" into com.apple/900.engine-room.
table <er_private> const { 0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.168.0.0/16 224.0.0.0/4 ::1/128 fc00::/7 fe80::/10 ff00::/8 }
table <er_here> persist
block drop out quick on ! lo0 proto { tcp udp } from any to { <er_private> <er_here> } user { @NUMBER@ 242 }`,
  'laid/macos/engine-room.fence.plist': `
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>engine-room.fence</string><key>KeepAlive</key><true/></dict></plist>`,
  'laid/macos/keep': `
#!/usr/bin/python3 -I
# Keeps the network rule of the jobs' account standing, and lets jobs start only while it stands.
import socket, subprocess, time
ear = socket.socket(); ear.bind(('127.0.0.1', 0)); ear.listen(4); ear.setblocking(False)
def lay(): subprocess.run(['/sbin/pfctl', '-a', 'com.apple/900.engine-room', '-f', '/opt/engine-room/fence/rules.pf'], timeout=30)
lay()
while True:
    try: ear.accept()[0].close()
    except OSError: pass
    time.sleep(3)`,
  'rented/clean': `
#!/bin/bash
set -euo pipefail
find / -xdev -newerct "$1" -print | head -1`,
  'install/install': `
#!/bin/sh
# Brings Engine Room and unpacks it.
set -eu
PLACE='https://github.com/krzysztofdudek/EngineRoom/releases'
main() {
  curl -fsSL "$PLACE/latest" -o "$HOME/engine-room.tar"
}
main "$@"`,
  'README.md': '# Engine Room',
  'package.json': '{ "name": "engine-room", "type": "module", "engines": { "node": ">=24" } }',
  'lease.json': '{ "form": 1, "jobs": [{ "command": "node test/run.mjs *", "system": "any", "programs": ["node>=24"] }] }',
  'SECURITY.md': '# Who hears of a hole',
  '.devcontainer/devcontainer.json': '{ "name": "engine-room", "image": "node:24" }',
  '.github/workflows/check.yml': 'on: push\njobs:\n  check:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node test/run.mjs',
  'docs/design.md': '# Engine Room: design\n\nAlice types on Heron, in /Users/alice/tidebook, for example.com/brook/tidebook.',

  'sim/pace.ts': `
export const pace = () => { let open = () => {}; const held = new Promise<void>((go) => { open = go; }); return { held, open, soon: (what: () => void) => setTimeout(what, 0) }; };`,
  'sim/things/computer.ts': `
export type Computer = { name: string; cores: number; sleeps: boolean; keys: readonly string[] };
export const computer = (name: string, cores: number): Computer => ({ name, cores, sleeps: false, keys: [] });`,
  'sim/simulator.ts': `
import { queue } from '../src/apps/queue.ts';
import { invented as keeper } from './ports/shared/keeper.ts';
import type { Computer } from './things/computer.ts';
export const open = (computers: readonly Computer[]) => ({ computers, queue: queue({ keeper: keeper() }) });`,
  'sim/worlds/bob.ts': `
import { open } from '../simulator.ts';
import { computer } from '../things/computer.ts';
export const bob = () => open([computer('Laptop', 8)]);`,
  'sim/main.ts': `
import { bob } from './worlds/bob.ts';
console.log(bob().computers.length);`,

  'test/behaviour/line/take-in.test.ts': `
import assert from 'node:assert/strict';
import test from 'node:test';
import { bob } from '../../../sim/worlds/bob.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
test('a job is kept', () => { assert.ok(bob().queue.handIn({ mark: 'a' as Mark, cores: 2 }).ok); });`,
  'test/design/one-laptop.test.ts': `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bob } from '../../sim/worlds/bob.ts';
test('part 1 is printed as it stands', () => { assert.ok(readFileSync('docs/design.md', 'utf8') && bob()); });`,
  'test/driver/start.ts': `
import { spawn } from 'node:child_process';
export const started = (program: string) => spawn(process.execPath, [program]);`,
  'test/whole/command.test.ts': `
import assert from 'node:assert/strict';
import test from 'node:test';
import { started } from '../driver/start.ts';
test('the command starts', () => { assert.ok(started('src/programs/queue.ts').pid); });`,
  'test/run.mjs': "console.log('runs the tests');",
};
