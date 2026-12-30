// `computer.json`: what a person says of this computer. Each field is judged by itself.
import { isCommandWord, isName, isWholePath, type CommandWord, type Name, type WholePath } from '../../shared/domain/texts.ts';
import { count, fieldsOf, listOf, record, text, yesOrNo, type Read } from './fields.ts';
import { isAddressOfNumbers, isPrivate } from './private.ts';

/** The number of the file. One without a number counts as the first. */
const FORM = 1;
/** Where the queue is. Only an address that is private, or this computer's own, may stand here. */
export type Server = { readonly host: Name; readonly port: number; readonly key_file: WholePath | null };
/** A program of the person, by the name of its file or its whole path, and the memory that it will take. `with`: words that all have to stand among its arguments. */
export type OwnProgram = { readonly program: Name | WholePath; readonly with: readonly Name[]; readonly memory_gb: number };
export type Asks = readonly [WholePath, ...CommandWord[]];
export type Settings = {
  /** `null`: nobody has said it, so the name that the system gives this computer holds. */
  readonly name: Name | null;
  /** `null`: this computer asks no queue and has a line of its own. A `server` without an address says the same, see `namesNone`. */
  readonly server: Server | null;
  /** `null`: nobody has said how many, so one job at a time. */
  readonly cores: number | null;
  readonly group: { readonly name: Name; readonly cores: number; readonly alone: Name } | null;
  readonly last: boolean; readonly of_others: number | null;
  readonly secret_files: readonly WholePath[];
  readonly own_programs: readonly OwnProgram[];
  /** The words of a program that prints who types a job. `null`: nobody is asked. */
  readonly who: Asks | null;
};
/** A field that is wrong or that nobody knows. Of a wrong one the last good value holds, or the default. `not-private`: see `Server`. */
export type Wrong = { readonly field: Name; readonly why: 'wrong-value' | 'no-such-field' | 'not-private' };
/**
 * `wrong-file`: it is there and is none. `other-form`: nobody here knows its form. It is never taken for a missing one: this computer
 * may well have a queue that it cannot name, and the program says so.
 */
export type Computer = { readonly settings: Settings; readonly wrong: readonly Wrong[] } | 'wrong-file' | 'other-form';
/** Something that a person has to mend there: one field, or all of the file. */
export type Fault = Wrong | { readonly field: null; readonly why: Extract<Computer, string> | 'unread-file' };
/** `unsure`: why nobody can say which queue this computer asks, not even that there is none. */
export type Known = { readonly settings: Settings; readonly faults: readonly Fault[]; readonly unsure: Fault | null };
export const DEFAULTS: Settings = { name: null, server: null, cores: null, group: null, last: false, of_others: null, secret_files: [], own_programs: [], who: null };
const name = text(isName);
/** `kettle.example.com:4600`, with `https://` before it or not. An address of the sixth version stands in brackets. */
function whereIn(some: unknown): Pick<Server, 'host' | 'port'> | undefined {
  const [, six, plain, port] = /^(?:https:\/\/)?(?:\[([0-9a-f:.]+)\]|([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)):([1-9][0-9]{0,4})\/?$/i.exec(typeof some === 'string' ? some : '') ?? [];
  const host = name(six ?? plain);
  return host !== undefined && Number(port) <= 65_535 ? { host, port: Number(port) } : undefined;
}

/** `written` is `absent` when there is no file, and then all defaults hold. `before` is what held until now, and `memory` what this computer has, in bytes. */
export function readComputer(written: string | 'absent', home: WholePath, before: Settings = DEFAULTS, memory: number | null = null): Computer {
  if (written === 'absent') return { settings: DEFAULTS, wrong: [] };
  const said = fieldsOf(parsed(written));
  if (!said) return 'wrong-file';
  if (said.form !== undefined && said.form !== FORM) return 'other-form';
  const path: Read<WholePath> = (some) => text(isWholePath)(typeof some === 'string' && some.startsWith('~/') ? `${home}${some.slice(1)}` : some);
  const wrong: Wrong[] = [];
  const known = new Set(['form']);
  /** What the file says, the default when it says nothing, and what held before when it says something wrong. */
  function field<K extends keyof Settings>(key: K, read: Read<Settings[K]>): Settings[K] {
    known.add(key);
    if (!Object.hasOwn(said ?? {}, key)) return DEFAULTS[key];
    const value = read(said?.[key]);
    if (value !== undefined) return value;
    wrong.push({ field: key as Name, why: 'wrong-value' });
    return before[key];
  }
  // The system keeps some of the memory for itself, so of 32 GB it names less.
  const most = memory === null ? Infinity : Math.ceil(memory / 2 ** 30);
  const words = listOf(name);
  const ownProgram = record<OwnProgram>({
    program: (some) => typeof some === 'string' && some.includes('/') ? path(some) : name(some),
    // An empty list would mean every program with this file, which is what an entry without the field says.
    with: (some) => some === undefined ? [] : words(some)?.length ? words(some) : undefined,
    memory_gb(some) { const gb = count(some); return gb && gb <= most ? gb : undefined; },
  });
  /** Each entry is judged by itself, and a wrong one takes none of the others with it. */
  const entriesOf: Read<readonly OwnProgram[]> = (some) => {
    if (!Array.isArray(some)) return undefined;
    const right = some.flatMap((one) => ownProgram(one) ?? []);
    if (right.length < some.length) wrong.push({ field: 'own_programs' as Name, why: 'wrong-value' });
    return right;
  };
  const settings: Settings = {
    name: field('name', name),
    server: field('server', (some) => {
      const its = fieldsOf(some);
      if (its && namesNone(its)) return null;
      const where = whereIn(its?.address);
      const key_file = its?.key_file === undefined ? null : path(its.key_file);
      return where && key_file !== undefined ? { ...where, key_file } : undefined;
    }),
    cores: field('cores', count),
    group: field('group', record<NonNullable<Settings['group']>>({ name, cores: count, alone: name })),
    last: field('last', yesOrNo), of_others: field('of_others', count),
    secret_files: field('secret_files', listOf(path)), own_programs: field('own_programs', entriesOf),
    who: field('who', (some) => {
      const [first, ...rest] = Array.isArray(some) ? some as readonly unknown[] : [];
      const [program, others] = [path(first), listOf(text(isCommandWord))(rest)];
      return program && others && [program, ...others];
    }),
  };
  for (const called of Object.keys(said)) if (!known.has(called)) wrong.push({ field: name(called) ?? '?' as Name, why: 'no-such-field' });
  // A name is looked up when somebody connects, and judged then. What is written as a number is judged here.
  const { server } = settings;
  if (!server || !isAddressOfNumbers(server.host) || isPrivate(server.host)) return { settings, wrong };
  return { settings: { ...settings, server: before.server }, wrong: [...wrong, { field: 'server' as Name, why: 'not-private' }] };
}
/** What holds after somebody has looked at the file. When all of it is wrong, everything from before does. */
export function knownFrom(said: { readonly text: string } | 'absent' | 'could not ask', home: WholePath, memory: number, before: Settings = DEFAULTS): Known {
  const computer = said === 'could not ask' ? 'unread-file' : readComputer(said === 'absent' ? said : said.text, home, before, memory);
  if (typeof computer === 'string') { const fault = { field: null, why: computer } as const; return { settings: before, faults: [fault], unsure: fault }; }
  const { settings, wrong } = computer;
  // A field that nobody knows can be `server` with a letter too few.
  const misspelt = settings.server ? undefined : wrong.find(({ why }) => why === 'no-such-field');
  return { settings, faults: wrong, unsure: wrong.find(({ field }) => field === 'server') ?? misspelt ?? null };
}
/** A `server` that stands there without an `address`. It counts as none, and `lease check` says that it does. */
export function lacksAddress(written: string): boolean {
  const said = fieldsOf(parsed(written));
  if (!said || (said.form !== undefined && said.form !== FORM)) return false;
  const server = fieldsOf(said.server);
  return server !== undefined && namesNone(server);
}
/** No `address`, and no field that nobody knows: that one may be the address with a letter too few. */
function namesNone(server: object): boolean {
  return Object.keys(server).every((field) => field === 'key_file');
}
/** The same file for a computer that asks no queue any more. Nothing when it is no file that anybody can read. */
export function withoutQueue(written: string): string | undefined {
  const said = fieldsOf(parsed(written));
  return said && `${JSON.stringify(Object.fromEntries(Object.entries(said).filter(([field]) => field !== 'server')), null, 2)}\n`;
}
function parsed(written: string): unknown {
  // An editor may put its mark before the first letter.
  try { return JSON.parse(written.replace(/^\uFEFF/, '')); } catch { /* Whatever is no JSON is a wrong file, and that is what nothing means here. */ return undefined; }
}
