import type { Code, Found, Picture, Refused, Step } from '../../src/code/offers.ts';
import { isCommandWord, isCommitNumber, isFileName, isFolderName, isMark, isName, isWholePath, type CommandWord, type Mark, type WholePath } from '../../src/shared/domain/texts.ts';
import type { Clock } from '../../src/shared/ports/clock.ts';
import type { DoneHere, Fault, HandIn, Hears, KeptFor, Order, Over, OwnJob, Refusal, Repeats, RentOrder, SettingOrder, State, ToOwnQueue, ToReceiver, Unsure, Which, Trouble } from '../../src/talk/offers.ts';
import { heldLines, lease, say, showing, type Checked, type Mine, type Own } from '../../src/words/offers.ts';
import { settled } from '../pace.ts';
import { keysFrom } from '../ports/shared/chance.ts';
import { inventedResults } from '../ports/words/result.ts';
import { inventedRuns, type Does, type Tells } from '../ports/words/runs.ts';
import { inventedTerminal, type Screen } from '../ports/words/terminal.ts';
import { given } from '../worlds/one-job.ts';
import { chanceOf } from './chance.ts';
import { inventedClock, type Clock as World } from './clock.ts';

export const nameOf = (text: string) => given(isName, text);
const commit = (begins: string) => given(isCommitNumber, begins.padEnd(40, '0'));
export const [RUN, SECOND] = [given(isMark, 'm4k2x8s1'), given(isMark, 'w7d3n5q2')];

/** The day of Alice, at this time on the clock of her wall. */
export const onDay = (time: string): number => new Date(`2027-04-14T${time}`).getTime();

export const FOUND: Found = {
  project: nameOf('brook/tidebook'), repository: null, in_repository: true, area: nameOf('Own work'), of_client: false, may_go: { computers: [nameOf('Anvil'), nameOf('Heron')], rented: false }, stays: null, seen_outside: 'all',
  runs: 'copy', system: 'any', system_by: 'typed', needs: { programs: [], arm: false, memory: false, docker: false }, limits: { minutes: null, quiet_minutes: null },
  kind: { command: given(isCommandWord, 'npm test *'), name: nameOf('Unit tests') }, settings: 'repository', remember: true, gap: null, rent: 'no', to_rented: 'default',
  same: given(isMark, 'aa11'), copy: given(isMark, 'c07be1d4'),
  job: {
    prepare: { text: given(isCommandWord, 'npm ci'), again_for: [given(isFileName, 'package-lock.json')] }, keep: [given(isFileName, 'node_modules')],
    command: ['npm', 'test'].map((one) => given(isCommandWord, one)), folder: given(isFolderName, ''), variables: [], docker: false, bring: [],
  },
};
export const PICTURE: Picture = {
  mark: given(isMark, 'p1c7'), store: given(isMark, '51be09aa'), work: commit('3f9c'), head: commit('3f9c21d8'), brought: null, branches: [], tree: commit('5e0b7c41d9a2'), packages: null,
  commit: commit('3f9c21d8'), branch: given(isFolderName, 'main'), changed: 2, at: onDay('10:12'), along: [], may_go: FOUND.may_go, stays: null, exactly: given(isMark, 'bb22'), notes: [],
};
export const wasOf = ({ commit: its, branch, changed, at, tree, along }: Picture) => ({ commit: its, branch, changed, at, tree, along });

/** What an invented receiver says, one after the other. The last one ends it; without an end it says nothing more. */
export type Says =
  | State | { readonly what: 'kept'; readonly number: string | null } | { readonly rest: number }
  | { readonly prints: string; readonly from?: 'out' | 'err' | 'prepare' | 'programs' | 'files'; readonly run?: typeof RUN }
  | { readonly ends: Over | Refusal | Unsure | 'no answer' };
export type Evening = {
  readonly says?: readonly Says[]; readonly found?: Found | Refused; readonly picture?: Picture | Refused; /** The real search, in this folder. */ readonly real?: { readonly code: Code; readonly folder: string }; readonly mine?: Mine; readonly own?: Own; readonly agent?: Mark | null; /** The jobs that were typed here. */ readonly typedHere?: readonly OwnJob[]; /** What the command would be without `--here`. */ readonly asJob?: Found | Refused; readonly time?: string;
  /** `never`: somebody hears the order, and says nothing. */
  readonly order?: DoneHere | Refusal | Unsure | 'no answer' | 'never'; readonly form?: string | Refusal | 'no answer' | 'never'; readonly codeTakes?: number;
  /** Why the queue does not let this computer in, for whoever asks how it stands. */
  readonly trouble?: Trouble | null; readonly waits?: boolean; /** The programs of the person that run here. */ readonly keptFor?: readonly KeptFor[];
  /** Another project is looked through first, and it takes a while. */
  readonly looksLater?: boolean;
  /** What the picture does one after the other, and for how many milliseconds. */
  readonly steps?: readonly (readonly [Step, number])[];
  /** What was begun does not end, for example on a disk that hangs. */
  readonly neverStops?: boolean;
  /** What `lease check` finds. */
  readonly checked?: () => Promise<Checked>;
  /** What is wrong in the settings of this computer. */
  readonly faults?: readonly Fault[];
  /** What is said about renting, one time after the other. Without it the form is said. */
  /** What the receiver says to `lease --red`. */
  readonly repeats?: Repeats | Refusal;
  readonly rents?: readonly (Refusal | Unsure | 'no answer' | { readonly form: Uint8Array })[];
  /** What is said about the settings, one time after the other. Without it the queue only says its state, as one that does not know the word. */
  readonly settings?: readonly (Refusal | Unsure | 'no answer' | { readonly form: Uint8Array })[];
  /** The queue is kept here, and answers with `rents` itself. */
  readonly keepsQueue?: boolean;
  /** `computer.json` takes no change. */
  readonly keepsSettings?: boolean;
  /** What a person types when they are asked for something. */
  readonly keys?: readonly string[];
  /** What another program hands over on the input, and what the receiver then says that the guard has ended. */
  readonly given?: string; readonly ended?: string;
  /** Gets the moments since which somebody asked for a report. */
  readonly reports?: number[];
  /** The marks of the files in the folder, one for each time that somebody asks. The last one stays. */
  readonly stamps?: readonly string[];
  /** What a command does that runs without a queue. */
  readonly does?: Does;
  /** The program that says who types, and what it says. */
  readonly who?: { readonly words: readonly [WholePath, ...CommandWord[]]; readonly tells: Tells };
  /** Another receiver than the invented one, such as the talk itself. */
  readonly receiver?: (world: World, clock: Clock) => ToReceiver;
  /** Somebody does something at a moment, in milliseconds after the command was typed. */
  readonly then?: readonly { readonly at: number; readonly does: (screen: Screen) => void }[];
};
export type Typed = {
  readonly exit: number; readonly screen: Screen; readonly handed: readonly HandIn[]; readonly asked: readonly Which[]; readonly orders: readonly Order[];
  /** Behind how many orders this computer forgot its queue, for each time. */
  readonly forgot: readonly number[];
  /** The sessions for which somebody asked what the guard has ended. */
  readonly sessions: readonly string[];
  /** What was asked about rented computers. */
  readonly rents: readonly (RentOrder | null)[];
  /** What was asked about the settings. */
  readonly settings: readonly (SettingOrder | null)[];
  /** Milliseconds from the first letter to the end. */
  readonly took: number; readonly words: readonly (readonly string[])[];
  /** What ran in the folder, without a queue. */
  readonly ran: readonly (readonly string[])[];
  /** The programs that were asked who types, and how many of them were ended before they answered. */
  readonly askedWho: readonly (readonly string[])[]; readonly cutShort: number;
  /** The marks that these were told as their place, or nothing. */
  readonly places: readonly (Mark | null)[];
  /** The pictures that are not kept any more. */
  readonly dropped: readonly string[];
  /** How often the code was told to give up what it had begun. */
  readonly stopped: number;
  /** What stands in the files that somebody named for the result. */
  readonly results: ReadonlyMap<string, string>;
};

export const SEVERAL: Mine = { name: nameOf('Heron'), lone: false, system: 'macos', key: '~/.oma/engine-room/config/key' };
export const LONE: Mine = { name: null, lone: true, system: 'macos', key: null };

/** Types a command on an invented computer, and waits until it has ended. */
export async function types(line: readonly string[], evening: Evening = {}): Promise<Typed> {
  const { says = [], found = FOUND, picture = PICTURE, mine = SEVERAL, own = { title: null, tied: false, inside: false, result: null, session: null }, agent = null, typedHere = [], trouble = null, faults = [], time = '10:12', order = 'done', form = '{}', codeTakes = 0, stamps = ['f1'], then = [] } = evening;
  const world = inventedClock();
  const clock: Clock = { now: () => onDay(time) + world.now(), awake: world.now, ring: (after, what) => world.ring(world.now() + after, what) };
  const screen = inventedTerminal();
  for (const line of evening.keys ?? []) screen.types(line);
  screen.gives(evening.given ?? '');
  const sessions: string[] = [];
  const [handed, asked, orders, words]: [HandIn[], Which[], Order[], (readonly string[])[]] = [[], [], [], []];
  const rents: (RentOrder | null)[] = [], settings: (SettingOrder | null)[] = [];
  const forgot: number[] = [];
  for (const { at, does } of then) world.ring(at, () => does(screen));

  async function plays(hears: Hears): Promise<Over | Refusal | Unsure | 'no answer'> {
    let at = 0;
    for (const one of says) {
      if ('rest' in one) await world.until(world.now() + one.rest);
      else if ('ends' in one) return one.ends;
      else if ('prints' in one) {
        const bytes = new TextEncoder().encode(one.prints);
        await hears({ what: 'printed', run: one.run ?? RUN, from: one.from ?? 'out', at, bytes });
        at += bytes.length;
      } else await hears(one.what === 'kept' ? { what: 'kept', number: one.number === null ? null : nameOf(one.number) } : one);
    }
    return new Promise(() => {});
  }
  let stopped = 0;
  const [left, dropped]: [string[], string[]] = [[...stamps], []];
  const code: Code = {
    async stamp() { const now = (left.length > 1 ? left.shift() : left[0]) ?? ''; return now === 'could not ask' ? now : given(isMark, now); },
    async find(_folder, typed, { here }) { words.push(typed); if (codeTakes) await world.until(world.now() + codeTakes); return here === false && 'runs' in found && found.runs === 'asked' ? evening.asJob ?? FOUND : found; },
    knownBy: async () => null,
    async picture(_found, waits, at) { if (evening.looksLater) waits?.(); for (const [step, lasts] of evening.steps ?? []) { at?.(step); await world.until(world.now() + lasts); } return picture; }, areas: async () => ({ all: [], only_here: [], tells: false }),
    bundle: async () => ({ refused: 'gone' }), packages: async () => ({ refused: 'gone' }), drop: async ({ mark }) => { dropped.push(mark); }, tidy: async () => {},
    async stops() { stopped += 1; if (evening.neverStops) await new Promise<never>(() => {}); },
  };
  const formed = async () => form === 'never' ? new Promise<never>(() => {}) : typeof form === 'string' && form !== 'no answer' ? { form: new TextEncoder().encode(form), own: typedHere, trouble, waits_to_change: evening.waits ?? false, kept_for: evening.keptFor ?? [] } : form as Refusal | 'no answer';
  const receiver: ToReceiver = evening.receiver?.(world, clock) ?? {
    handIn(job, hears) { handed.push(job); return plays(hears); },
    async follow(which, _from, hears) { asked.push(which); const came = await plays(hears); return typeof came === 'object' && 'unsure' in came ? 'no answer' : came; },
    async order(what) { orders.push(what); return order === 'never' ? new Promise<never>(() => {}) : order; },
    async rent(what) { rents.push(what); return evening.rents?.[rents.length - 1] ?? formed(); },
    async settings(what) { settings.push(what); return evening.settings?.[settings.length - 1] ?? 'no answer'; },
    red: async (which) => { asked.push(which); return evening.repeats ?? { refused: 'unknown-job' }; },
    guard: formed, status: formed, report: async (since) => { evening.reports?.push(since); return formed(); },
  };
  const queue: ToOwnQueue = { async settings(what) { if (!evening.keepsQueue) return 'nobody'; const came = await receiver.settings(what); return came === 'no answer' ? { refused: 'connection-ended' } : came; },
     async rent(what) { if (!evening.keepsQueue) return 'nobody'; const came = await receiver.rent(what); return came === 'no answer' ? { refused: 'connection-ended' } : came; },
    async order(what) { if (!evening.keepsQueue) return 'nobody'; const came = await receiver.order(what); return came === 'no answer' ? { refused: 'connection-ended' } : typeof came === 'object' && !('refused' in came || 'unsure' in came) ? 'done' : came === 'later' ? 'done' : came; },
    status: async () => 'nobody' };
  const [runs, result] = [inventedRuns(() => evening.does, () => evening.who?.tells ?? 'could not ask'), inventedResults((folder) => folder !== '/nowhere')];
  const all = lease(line, { terminal: screen, runs, result, speaks: { say, showing, heldLines }, clock, chance: keysFrom(chanceOf(7)), seesEnded: async (session) => { sessions.push(session); return evening.ended === 'never' ? new Promise<never>(() => {}) : evening.ended === undefined ? null : new TextEncoder().encode(evening.ended); }, code: evening.real?.code ?? code, receiver, queue, check: evening.checked ?? (async () => ({ form: { version: nameOf('1.0.0'), receiver_version: null, whole: true, wrong: [], computers: null }, faults: [], number: null, unaddressed: false, queue: null, now: clock.now() })), forgetsQueue: async () => { forgot.push(orders.length); return evening.keepsSettings ? 'could not ask' : 'kept'; }, mine, faults, folder: given(isWholePath, evening.real?.folder ?? '/Users/alice/tidebook'), own, agent, who: evening.who?.words ?? null });
  let exit: number | undefined;
  let took = 0;
  const thrown: unknown[] = [];
  all.then((it) => { exit = it; took = world.now(); }, (error: unknown) => { thrown.push(error); });
  for (;;) {
    await settled();
    if (thrown.length) throw thrown[0];
    if (exit !== undefined) return { exit, screen, handed, asked, orders, forgot, sessions, rents, settings, took, words, ran: runs.started, places: runs.runs, askedWho: runs.asked, cutShort: runs.cutShort(), results: result.lies, dropped, stopped };
    if (!world.next()) throw new Error(`nothing goes on any more\n${screen.shown}`);
  }
}
