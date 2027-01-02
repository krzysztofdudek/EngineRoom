// The program that keeps the queue. It holds the line of all computers, their output and their code on its way, answers them, and
// calls nobody. Every move is kept first and told after that.
import { countsAgain, DEFAULTS, GIVES, hold, isAlmostFull, isRed, isRentedName, holdsFor, isForGroup, jobsWith, mayNotLeave, mayRunThere, meant, namedBy, NO_PLACES, newLine, nobodyAfter, PERSON_MINUTES, rentedShut, processorOf, goneWays, made, readComputers, readTuning, settingsAt, sharesOf, withRented, withRooms, wordsOf, writtenMoved, toRent, UNTUNED, type Beside, type Happened, type Holding, type HoldsLine, type Computer as InLine, type Fault, type Job, type Line, type Made, type Moment, type Refusal as NotDone, type Refused, type Run, type SaidOfComputers, type Tuned } from '../line/offers.ts';
import { judge as judgeBy, type Judge, type Judged } from '../code/offers.ts';
import { holdRent, readTuning as readRentTuning, TUNING, type HoldingRent, type Renting, type ServiceKeyFile } from '../rent/offers.ts';
import { fault } from '../shared/domain/fault.ts';
import { fieldIn, withField } from '../shared/domain/placed-json.ts';
import { isMark, isName, isServiceKey, isSettingsText, isWholePath, type Bytes, type FileName, type Mark, type Name, type ServiceKey, type WholePath } from '../shared/domain/texts.ts';
import { written as asNote } from '../shared/domain/noted.ts';
import { inOne, partsOf, roomTogether, type Lies as LiesTogether } from '../shared/domain/together.ts';
import { FILES_STAY, RESULTS_BYTES_MOST, TIGHT_ROOM } from '../shared/domain/room.ts';
import type { From, Shelf } from '../shared/ports/shelf.ts';
import type { Came, Looks, Store } from '../shared/ports/store.ts';
import { COMPUTER_DEFAULTS, follows, isByHand, isUnnamed, openHere, openWire, readComputer, type Done, type AllPrinted, type AtQueue, type Computer, type Ended, type FileUp, type Here, type KeyFiles, type Keys, type Leave, type Look, type NoKey, type OpenWire, type Order, type Parcel, type Refusal, type RentOrder, type SettingHeld, type SettingOrder, type SettingsTried, type SettingWish, type SettingsFile, type Wire, type Work, type Wrong, workOn, workThere } from '../talk/offers.ts';
import { changedIn, courseOf, dueIn, endedOf, expectedOf, firstIn, heldOf, judged, keyOf, latelyIn, listed, notSetForm, outUntil, piled, setForm, settingsForm, settingsSet, triedForm, withSets, rented, report, seesProject, standsOf, status, tellFor, writeDown, type Change, type Holds, type HoldsNow, type Lately, type NotSet, type Pile, type Record as Ends, type Sees, type SetForm, type Setting, type SettingId, type SettingValue, type Standing, type Stands, type Word } from '../telling/offers.ts';

export type Around = Pick<HoldsLine, 'keeper' | 'clock' | 'chance' | 'expects' | 'release'> & {
  /** `computers.json`, all that is said of computers. It counts from the next tick on. */
  readonly computers: SettingsFile;
  /** `tuning.json`, which said it up to 0.15. It is read until the new file is made of it, and stays as it is. `moved`: what was made of it. */
  readonly tuning: SettingsFile; readonly moved: SettingsFile;
  /** For the log of this program: what the first start has made of the files of before, and each fault that the line has met. */
  readonly says?: (what: { readonly made: Made } | { readonly lower_holds: readonly Money[] } | { readonly fault: Fault }) => void;
  readonly shelf: Shelf; readonly store: Store; readonly record: Ends;
  /** Looks at the code of a job before another computer can have it, by the cards on this one. */
  readonly judge: () => Promise<Judge | 'could not ask'>;
  /** The computer on which this runs, as its person calls it now. Whoever sits there sees everything and steers everything. */
  readonly self: () => Name | null;
  /** Who may ask, besides the rented ones: whoever has a key here. */
  readonly keyed: { has(name: Name): boolean; drops(name: Name): Promise<'gone' | 'could not ask'> };
  /** Where the key lies that a person has given for the renting service. It is read each time that the service is asked something. */
  readonly service_key: ServiceKeyFile;
  /** The renting service, with that key. */
  readonly renting: (key: () => Promise<string | null>) => Renting;
};
export type AtLine = {
  readonly answers: AtQueue;
  /** The key of a rented computer that may speak now. */
  rentedKey(name: string): Uint8Array | undefined;
  /** Has to come every five seconds. After `another-holder` this program ends. */
  tick(): Promise<'goes on' | 'another-holder'>;
  close(): Promise<void>;
};

const TICK_MS = 5_000;
const MINUTE_MS = 60_000;
/** So long whoever looks at code goes by the cards as they were, but for what goes down to a rented computer. Reading them can mean to look through every repository that they keep. */
const JUDGES_MS = MINUTE_MS;
const DAY_MS = 86_400_000;
/** So often it lets go of what nobody needs, and with a full disk each minute. */
const TIDY_MS = 10 * MINUTE_MS;
/** So long packages and the history of a project stay for its next job. */
const STAYS_MS = 3 * DAY_MS;
/** So long after its beginning a job that nobody knows may still be one that a lost state had, and whoever has it tells of it again. */
const MAY_COME_MS = 2 * MINUTE_MS;
/** So many jobs of one computer may wait. The rest waits there. */
const MOST_WAITING = 200;
/** So many commits it names to whoever brings code. */
const HAS_MOST = 64;
/** Each upload is a part, and with many of them every look into a store takes longer. One that goes is brought whole by the next job. */
const PARTS_MOST = 500;
/** So long it wants no code at which it could not look, because nothing changes from one second to the next. */
const LOOKS_AGAIN_MS = 10 * MINUTE_MS;
/** So long a bundle that was made for one computer is there for the next that has the same. */
const READY_MS = 60 * MINUTE_MS;
/** So long whoever orders something waits for a word of the renting service. */
const SERVICE_MS = 10_000;
const SETTINGS = 'lease.json' as FileName;
const wrongFile = (name: 'computers.json' | 'tuning.json', line?: number, isShut = false): Tuned['wrong'] => [{ path: [name as Name], why: 'wrong-value', holds: null, ...line !== undefined && { line }, ...isShut && { shuts: { on: null } } }];
const aboutFile = (why: 'not-there' | 'not-written'): Tuned['wrong'] => [{ path: ['computers.json' as Name], why, holds: null }];
/** The numbers of the rented ones that stand in the file and are kept with the state too. Money in millionths of a dollar. */
const MONEY = ['most', 'day', 'month'] as const;
type Money = (typeof MONEY)[number];
type Numbers = Readonly<Record<Money, number | null>>;
/** Limits of money are kept in millionths of a dollar, and people write dollars. */
const DOLLAR = 1_000_000;
const BY_ITSELF: Word = { by: 'program', on: null, from: null };
/** How the record calls what a key of a setting means. */
const IN_RECORD: Readonly<Record<SettingId, (of: string) => readonly string[]>> = {
  'rent.on': () => ['rent.on'], 'rent.most': () => ['rent.size', 'rent.most'], 'rent.day': () => ['rent.limit.day'], 'rent.month': () => ['rent.limit.month'], 'rent.stays': () => ['rent.emptyMinutes'],
  in_queue: (of) => [`computers.${of}.in_queue`], 'gives.shared': (of) => [`computers.${of}.gives.shared`], person: (of) => [`computers.${of}.person`], rented: () => [],
};
const namesOf = (key: string): readonly string[] => { const [id = ''] = key.split(' ', 1); return IN_RECORD[id as SettingId](key.slice(id.length + 1)); };
const no = (refused: Exclude<Refusal['refused'], 'output-gone' | 'cannot-begin' | 'has-jobs' | 'of-group'>): Refusal => ({ refused });
const NOT_DONE: Readonly<Record<NotDone | 'no-room' | 'another-holder' | 'not-reckoned' | 'fault', Refusal>> = {
  'unknown-job': no('unknown-job'), 'has-ended': no('too-late'), 'does-not-wait': no('too-late'), 'may-not-steer': no('may-not-steer'), 'unknown-computer': no('unknown-computer'),
  'still-there': no('still-there'), 'not-heard-yet': no('not-heard-yet'), 'has-jobs': { refused: 'has-jobs', jobs: 1 }, 'of-group': { refused: 'of-group', group: null }, 'gives-no-cores': no('gives-no-cores'), 'no-other-computer': no('no-other-computer'), 'no-room': no('not-kept'), 'another-holder': no('not-kept'), 'not-reckoned': no('not-kept'), fault: no('rent-fault'),
};

/** Only a full disk keeps an order from being kept. Of anything else nobody knows how far it came. */
const notOrdered = (how: 'no-room' | 'another-holder' | 'fault') => how === 'no-room' ? NOT_DONE[how] : NOT_DONE.fault;

const runsOf = ({ run, before }: Job): readonly Run[] => run ? [run, ...before] : before;
/** After so many looks without a job its computer has heard the end, or wants no more of it. It says nothing of output and files, which are fetched only after that. */
const HOME_AFTER = 2;
/** A computer looks every 20 seconds and gives a dead connection up after 30, so with a longer gap than this between two words it slept, or its network was away. */
const GAP_MS = 60_000;
/**
 * So long after its computer has last asked for any of it the result of a client stays. A nap shorter than `GAP_MS` shows in no look, then the dead connection
 * is given up after 30 seconds, and a second later the same is asked for again.
 */
const CLIENTS_STAY_MS = 2 * MINUTE_MS;
const isDone = ({ over, run }: Job) => over !== null && (run === null || run.gone || run.end !== null);
/** The run whose output and files belong to an end. */
const readIn = (over: NonNullable<Job['over']>): Mark | null => 'run' in over ? over.run : 'gathered' in over ? over.gathered ?? null : null;
const jobOf = (line: Line, mark: Mark) => line.jobs.find(({ asks }) => asks.mark === mark);
/** The job that somebody typed, for one of its shares too. */
const wholeOf = (line: Line, job: Job) => job.share ? jobOf(line, job.share.of) : job;
/** A job whose code comes here, so that another computer can have it. */
const travels = ({ may_go, runs }: Job['asks']) => may_go !== 'home' && runs === 'copy';

/** Whether this computer may have the code of a job at all. */
const mayHave = ({ computers }: Line, asks: Job['asks'], name: Name) => {
  const computer = computers.find((one) => one.name === name);
  return isRentedName(name) ? asks.may_go !== 'home' && asks.may_go.rented : computer ? mayRunThere(asks, computer) : asks.typed_on === name;
};

const BECAUSE: Readonly<Record<Exclude<Judged, 'could-not-look'>, Refused>> = {
  'may leave': 'stays-home', stays: 'card-keeps-it', 'nothing-to-compare': 'nothing-to-compare', 'card-unread': 'card-unread', 'nobody-can-judge': 'nobody-can-judge', 'looks-like-password': 'looks-like-password',
};

/** Does one thing after the other for each name, in the order in which they came. */
function turns() {
  const last = new Map<string, Promise<unknown>>();
  return <T>(name: string, does: () => Promise<T>): Promise<T> => {
    const mine = (last.get(name) ?? Promise.resolve()).then(does, does);
    last.set(name, mine);
    const over = () => { if (last.get(name) === mine) last.delete(name); };
    mine.then(over, over);
    return mine;
  };
}

const parsed = (text: string): unknown => { try { return JSON.parse(text); } catch (error) { if (error instanceof SyntaxError) return undefined; throw error; } };
/** An end that is still to come. */
const ahead = (until: number | null, now: number) => until !== null && until > now ? until : null;
/** Small things lie beside the line, and are kept with it. */
const SET = 'settings';
/** The last text of `computers.json` that could be read. After a new start it holds while the file itself cannot be read. */
const GOOD = 'computers';
/** What the file and the state said of money when they were compared last, so that it is known which of the two somebody has changed since. */
const COMPARED = 'money';
/** What stands again when a setting ends that holds until an hour. */
const ENDS = 'ends';
/** A change that is under way. */
const CHANGE = 'changes';
/** What stood there before, as it was written. `outs`: those who held a computer. */
type Piles = Readonly<Record<string, Pile<Back>>>;
type Back = { readonly written: unknown } | { readonly on: boolean; readonly until: number | null } | { readonly outs: readonly Pick<Out, 'until' | 'as' | 'because' | 'of_group'>[] };
type Out = InLine['outs'][number];
const beside = { work: (job: Mark) => `work ${job}`, end: (run: Mark) => `end ${run}`, file: (run: Mark, nth: number) => `file ${run} ${nth}` };
/** Large ones lie on the shelf. */
const shelved = { output: (run: Mark) => `runs/${run}/output`, file: (run: Mark, nth: number, all = 1) => `runs/${run}/files/${nth}${all > 1 ? `-${all}` : ''}` };
/** One file of a run as it is kept. Without `lies` it lies by itself. */
type FileKept = Omit<FileUp, 'also' | 'several'> & { readonly lies?: LiesTogether; /** The share that made it, and its number there. Its bytes stay where they are. */ readonly of?: { readonly run: Mark; readonly nth: number } };
const liesAt = ({ run, nth, lies, of }: FileKept) => shelved.file(of?.run ?? run, lies?.first ?? of?.nth ?? nth, lies?.all);
/** What came with a job, and the place where the history of its repository lies here. */
type Lies = Kept & { readonly place: Mark };
/** Without a place while the queue has not heard yet what the computer of the job is. */
type Kept = { readonly work: Work; readonly place: Mark | null; /** An earlier version kept nothing of it. */ readonly in_repository?: boolean | null };
/** Whether a job is one of a repository without an address, or of none. Without a word of it the slash in its name decides, which only an address has. */
const liesIn = (project: Name | null, said: boolean | null | undefined) => { const hasAddress = project?.includes('/') ?? false; return { isLoose: !(said ?? hasAddress), isNameless: said === true && !hasAddress }; };
/** Packages belong to the history they came with, so nobody can ask by their sum whether another project has them. */
const packagesOf = (place: Mark) => `packages/${place}`;
const packagesAt = ({ work: { packages }, place }: Lies) => packages && `${packagesOf(place)}/${packages}`;
/** The place of a client's code is known by its name, also when the state is lost. No store is called so by itself. */
const OF_CLIENT = 'x';
const isOfClient = (place: string) => place.startsWith(OF_CLIENT);
const cameOf = ({ work: { code: { work, head, brought, branches } } }: Lies): Came => ({ work, others: [head, ...branches.map(({ commit }) => commit)], brought });
const written = (name: string, some: object) => ({ puts: new Map([[name, JSON.stringify(some)]]) });
const NEW_LINE = 10;
const formOf = (some: object) => new TextEncoder().encode(JSON.stringify(some));

/** What the keys of the kept rows of renting begin with. The first word of any other names what it is, and the second a job or a run. */
const RENT = 'rent';
/** Up to 0.7.7 the key of the renting service lay here. */
const OLD_KEY = `${RENT} service`;
/** The key has gone from the rows, and its bytes may still lie in the file of the state. */
const OWES_WIPE = `${RENT} wipe`;
/** So long until the file is written anew once more, when that could not be done. */
const WIPES_AGAIN_MS = 60 * MINUTE_MS;
/** A rented computer is a stranger's. It says nothing of others, types no jobs, and shares a processor with nobody. */
const alone = ({ meanwhile: _, ...look }: Look): Look => ({ ...look, meanwhile: [], facts: { ...look.facts, group: null, last: false, of_others: null, areas: [] } });

/** Holds the line from the last kept state on, and answers. */
export async function holdLine({ shelf, store, judge: judges, record, self, keyed, renting, service_key, tuning: oldFile, computers: file, moved: movedFile, says, ...holds }: Around, stir: OpenWire['stir']): Promise<AtLine | Exclude<Awaited<ReturnType<typeof hold>>, Holding>> {
  const { clock } = holds;
  let rentTuned: ReturnType<typeof readRentTuning> = { tuning: TUNING, wrong: [] };
  let tuned: Tuned = UNTUNED;
  let wrongTuning: Tuned['wrong'] = [];
  /** The last text that could be read, and what it says. Nothing while the files of before still hold. */
  let good: { readonly text: string; readonly said: SaidOfComputers } | null = null;
  let unread: string | null = null;
  /** The last text that could be read is the one that lies there. */
  let isThere = false;
  /** Nobody can write into the folder of the settings, so the files of before hold on. */
  let isStuck = false;
  /** Each computer has to hear what is said of it, before the queue can be silent. */
  let isNews = false;
  const heard = new Map<Name, string>();
  /** What stands in the file of before, as long as no new one is made of it. `null`: it cannot be read. */
  let old: { readonly written: unknown; readonly tuned: Tuned } | null = null;
  /** As before 0.18, so that nothing changes while the new file is made. */
  async function readsOld(): Promise<void> {
    const said = await oldFile.read();
    const some = said === 'absent' ? { form: 1 } : typeof said === 'string' ? undefined : parsed(said.text);
    const { [RENT]: its, ...lines } = typeof some === 'object' && some !== null ? some as Readonly<Record<string, unknown>> : {};
    const now = readTuning(lines, tuned);
    wrongTuning = now ? [] : wrongFile('tuning.json');
    old = now ? { written: some, tuned: now } : null;
    if (!now) return;
    [tuned, rentTuned] = [now, readRentTuning(its, rentTuned.tuning)];
    wrongTuning = [...now.wrong, ...rentTuned.wrong];
  }
  function goesBy(text: string, said: SaidOfComputers): void {
    // Since when nothing begins on a computer stays, or whoever waits for it would hear something new each time.
    const since = good?.said.tuned.places?.shut;
    const { places } = said.tuned;
    tuned = { ...said.tuned, ...places && { places: { ...places, shut: new Map([...places.shut].map(([name, at]) => [name, since?.get(name) ?? at])) } } };
    good = { text, said: { ...said, tuned } };
    isNews = true;
    wrongTuning = tuned.wrong;
    rentTuned = { wrong: [], tuning: { most: said.rented?.unsure_most ? rentTuned.tuning.most : said.rented?.most ?? TUNING.most, waitSeconds: said.wait_seconds ?? TUNING.waitSeconds, emptyMinutes: said.rented?.empty_minutes ?? TUNING.emptyMinutes } };
  }
  async function tunes(): Promise<void> {
    const now = await file.read();
    isThere = false;
    if (now === 'absent' && !good) return readsOld();
    if (typeof now === 'string') { if (good) wrongTuning = [...good.said.tuned.wrong, ...now === 'absent' ? aboutFile('not-there') : wrongFile('computers.json')]; else shuts(); return; }
    if (now.text === good?.text) { [wrongTuning, unread, isThere] = [good.said.tuned.wrong, null, true]; return; }
    if (now.text === unread) return;
    const said = readComputers(now.text, clock.now());
    if ('tuned' in said) { [unread, isThere] = [null, true]; goesBy(now.text, said); return; }
    unread = now.text;
    if (good) wrongTuning = wrongFile('computers.json', said.line); else shuts(said.line);
  }
  /** Nobody can tell which computer may get what, so none gets anything until somebody has mended the file. */
  function shuts(line?: number): void {
    const since = tuned.places?.all_shut ?? clock.now();
    [tuned, wrongTuning] = [{ entries: [], wrong: [], places: { ...NO_PLACES, all_shut: since } }, wrongFile('computers.json', line, true)];
  }
  await tunes();
  let rent: HoldingRent | undefined;
  /** The cards here as they were read last. While nobody can read them, no job goes to a rented computer. */
  let cards: Judge | null = null;
  async function judge(): ReturnType<Around['judge']> { const now = await judges(); cards = now === 'could not ask' ? null : now; return now; }
  const letsRent = (job: Job | undefined) => job !== undefined && cards !== null && cards.letsRent(job.asks);
  /** Asked before each thing that goes down to a rented computer. A card that was changed a moment ago holds. */
  async function letsRentNow(job: Job | undefined): Promise<boolean> { const now = job ? await judge() : 'could not ask'; return job !== undefined && now !== 'could not ask' && now.letsRentNow(job.asks); }
  const settings = () => ({ ...settingsAt(tuned, clock.now()), rents: rent?.rents() ?? null });
  const inTurn = turns();
  const latelyOf = latelyIn(record);
  /** Jobs that are over and do not stand in the record yet, with what was expected of each. */
  let owed: readonly { readonly job: Job; readonly usual: number | null; readonly shares?: readonly Job[] }[] = [];
  let was: Line | undefined;
  const held = await hold({
    ...holds, settings, of: null, queue: null, faults: (fault) => says?.({ fault }),
    tells(tells) {
      // What the first move says stands in the line, and nobody listens yet.
      if (!was) return;
      for (const tell of tells) {
        if (tell.tell === 'ended') { owed = [...owed, { job: tell.job, usual: usualOf(was, tell.job), ...tell.shares && { shares: tell.shares } }]; continue; }
        if (tell.tell === 'brake') { const { change } = tell; void inTurn('record', () => record.brake(change)); continue; }
        if (tell.tell === 'memory') { const { change } = tell; void inTurn('record', () => record.memory(change)); continue; }
        if (tell.tell === 'last-resort') { const { change } = tell; void inTurn('record', () => record.lastResort(change)); continue; }
        if (tell.tell === 'said') { const { change } = tell; void inTurn('record', () => record.said(change)); continue; }
        stir(tell.to, 'tells');
        if (tell.tell === 'over') stir(tell.to, 'output');
        // Nothing starts in a group before the one that goes on alone for it knows of the run.
        const alone = tell.tell === 'given' ? holding.state.computers.find(({ name }) => name === tell.on)?.facts.group?.alone : undefined;
        if (alone && alone !== tell.to) stir(alone, 'tells');
      }
      was = holding.state;
      if (owed.length) void writeOwed();
    },
  });
  if (typeof held === 'string') return held;
  const holding = held;
  const usualOf = (line: Line, job: Job) => holding.passes(() => expectedOf(line, job), null, job.number);
  was = holding.state;
  const before = holding.beside.get(GOOD);
  const kept = before === undefined || good ? undefined : readComputers(before, clock.now());
  // A file that is gone takes nothing away either, and nothing is made anew of the files of before.
  if (before !== undefined && kept && 'tuned' in kept) { [old, unread] = [null, null]; goesBy(before, kept); await tunes(); }
  const keyInFile = async () => { const lies = await service_key.read(); return typeof lies === 'string' ? null : lies.key(); };
  /** The key that the version before used, as long as it has not moved into the file. */
  const oldKey = () => { const old = holding.beside.get(OLD_KEY); return old !== undefined && isServiceKey(old) ? old : null; };
  const serviceKey = async () => oldKey() ?? keyInFile();
  let wiped = -Infinity;
  const dropsOldKey = async () => {
    if (!holding.beside.has(OLD_KEY)) return 'kept';
    wiped = -Infinity;
    return holding.keep({ puts: new Map([[OWES_WIPE, '']]), drops: [OLD_KEY] });
  };
  /** The older one in the state goes too, or it would take the place of this one. */
  const writesKey = (key: ServiceKey) => inTurn('service key', async () => { const how = await service_key.write(key); return how === 'kept' ? dropsOldKey() : how; });
  /** Takes the key out of the state, and only once it can be read in its file, so that a cut in between loses none. What cannot be done now is tried again with a later tick. */
  const movesKey = () => inTurn('service key', async () => {
    const old = oldKey();
    if (old === null || (await service_key.write(old) === 'kept' && await keyInFile() === old)) await dropsOldKey();
    if (!holding.beside.has(OWES_WIPE) || clock.awake() - wiped < WIPES_AGAIN_MS) return;
    wiped = clock.awake();
    if (await holding.wipe()) await holding.keep({ drops: [OWES_WIPE] });
  });
  await movesKey();
  const renter = rent = holdRent({ holding, clock, chance: holds.chance, renting: renting(serviceKey), tuning: () => ({ ...rentTuned.tuning, ...rentedShut(tuned.places) !== null && { shut: true as const } }), settings, lets: () => ({ has: (mark) => letsRent(jobOf(holding.state, mark)) }) });
  type NoFile = 'computers-not-there' | 'computers-unread';
  /** The file as a command may write into it. `not yet`: it was never made. */
  async function toWrite(): Promise<{ readonly text: string; readonly said: SaidOfComputers } | 'not yet' | NoFile> {
    const now = await file.read();
    if (now === 'absent') return good ? 'computers-not-there' : 'not yet';
    const said = typeof now === 'string' ? undefined : readComputers(now.text, clock.now());
    return typeof now === 'string' || !said || !('tuned' in said) ? 'computers-unread' : { text: now.text, said };
  }
  /** Writes the file only while it is what was read. Whoever has changed it by hand meanwhile loses nothing. */
  async function rewrites(was: string, next: string): Promise<boolean> {
    const now = await file.read();
    return typeof now === 'object' && now.text === was && (next === was || await file.write(next) === 'kept');
  }
  async function takesBack({ was, next }: { readonly was: string; readonly next: string }): Promise<boolean> { const isBack = await inTurn('computers', () => rewrites(next, was)); await tunes(); return isBack; }
  /** `takesBack`: what stood there before stands there again. */
  type Wrote = { takesBack(): Promise<boolean> };
  const NOTHING_WRITTEN: Wrote = { takesBack: async () => true };
  /**
   * What a person has said of rented ones in a command stands in the file too. Without the file the command says so, and nothing is different. Nothing else
   * in the file changes, whoever has just written it, and only what an entry needs to be one is added.
   */
  const writesRented = (numbers_: Readonly<Partial<Record<Money, number>>>, isOn = false) => inTurn('computers', async (): Promise<Wrote | 'computers-not-written' | NoFile> => {
    const now = await toWrite();
    // As long as the files of before hold, the state alone says it, and the new file is made from that.
    if (now === 'not yet') return NOTHING_WRITTEN;
    if (typeof now === 'string') return now;
    const { said } = now;
    const { wanted } = renter.state;
    const numbers = {
      ...!said.rented && wanted !== null && { most: wanted }, ...(!said.rented || (isOn && !said.rented.money)) && inDollars(), ...numbers_,
    };
    if (Object.keys(numbers).length === 0) return NOTHING_WRITTEN;
    const next = withRented(now.text, numbers);
    if (next === undefined || !await rewrites(now.text, next)) return 'computers-not-written';
    return { takesBack: () => takesBack({ was: now.text, next }) };
  });
  /** Dollars that are kept, as the file says them. */
  const inDollars = () => { const { limits } = renter.state; return limits && { day: limits.day / DOLLAR, month: limits.month / DOLLAR }; };
  /** Makes `computers.json` once, of what holds at that moment. As long as the files of before cannot be read, nothing is made of them. */
  const makes = () => inTurn('computers', async () => {
    if (good || !old || await file.read() !== 'absent') return;
    const { limits, wanted } = renter.state;
    const [{ most, emptyMinutes, waitSeconds }, money] = [rentTuned.tuning, inDollars()];
    const number = wanted ?? most;
    const all = made({
      tuned: old.tuned, written: old.written, gone: goneWays(old.written), wrong: [...old.tuned.wrong, ...rentTuned.wrong].map(({ path }) => path), computers: holding.state.computers.filter(({ name }) => !isRentedName(name)),
      rent: { most: number === TUNING.most ? null : number, day: limits && money ? money.day : null, month: limits && money ? money.month : null, empty_minutes: emptyMinutes, wait_seconds: waitSeconds === TUNING.waitSeconds ? null : waitSeconds },
    }, clock.now());
    // First what is said of it, so that whoever finds the new file finds its lines too. One that lies there is of a start that was cut off.
    const lines = `${JSON.stringify(writtenMoved({ ...all, at: clock.now() }), null, 2)}\n`;
    isStuck = (await movedFile.make(lines) !== 'kept' && await movedFile.write(lines) !== 'kept') || await file.make(all.text) !== 'kept';
    if (isStuck) return;
    says?.({ made: all });
    isMade = true;
  });
  let isMade = false;
  /** Numbers in the file that are higher than what holds, or lower than what was set without it. */
  let higher: Tuned['wrong'] = [];
  /**
   * Brings the file and the state together. Whichever of the two somebody has changed since they were compared last holds. When the state was changed without
   * the file, as by a version before 0.18, or nobody can tell, the lower number holds, because money never rises by itself. Without an entry none is rented.
   * `ordered`: what somebody has just set with a command.
   */
  async function rentsAsSaid(ordered: readonly Money[] = []): Promise<void> {
    higher = [];
    if (!good || unread !== null || renter.state.unread) return;
    const { said: { rented: its } } = good;
    const { limits, wanted, on } = renter.state;
    if (!its) { if (on) await renter.order({ do: 'off', now: false }); return; }
    const last = lies<{ readonly file: Numbers; readonly kept: Numbers; readonly passed?: Partial<Numbers> }>(COMPARED);
    const said: Numbers = { most: its.unsure_most ? null : its.most ?? TUNING.most, day: its.money && Math.round(its.money.day * DOLLAR), month: its.money && Math.round(its.money.month * DOLLAR) };
    const kept: Numbers = { most: wanted, day: limits?.day ?? null, month: limits?.month ?? null };
    const lower: Money[] = [];
    const holds = (what: Money): number | null => {
      const [written, set] = [said[what], kept[what]];
      if (written === null || set === null || written === set) return written ?? set;
      if (!last || last.kept[what] !== set) { lower.push(what); return Math.min(written, set); }
      return last.file[what] === written ? set : written;
    };
    const now: Numbers = { most: holds('most'), day: holds('day'), month: holds('month') };
    if (lower.length) says?.({ lower_holds: lower });
    /** Higher ones that were set without the file, as long as nobody has said another number since. */
    const passed: Partial<Record<Money, number>> = {};
    for (const what of MONEY) {
      const [written, set] = [said[what], lower.includes(what) ? kept[what] : last?.file[what] === said[what] && !ordered.includes(what) ? last.passed?.[what] : null];
      if (written !== null && set != null && now[what] === written && set > written) passed[what] = set;
    }
    if (now.most !== null && now.most !== wanted && (wanted !== null || its.most !== null)) await renter.order({ do: 'size', most: now.most });
    if (now.day !== null && now.month !== null && (limits ? limits.day !== now.day || limits.month !== now.month : await serviceKey() !== null)) await renter.order({ do: 'limit', limits: { day: now.day, month: now.month } });
    higher = MONEY.flatMap((what): Tuned['wrong'] => {
      const [written, number, set] = [said[what], now[what], passed[what]];
      const at = { path: ['computers', its.name, 'rented', what] as readonly string[] as Tuned['wrong'][number]['path'], line: its.lines[what] };
      const shown = (some: number) => what === 'most' ? some : some / DOLLAR;
      if (written === null || number === null) return [];
      return written > number ? [{ ...at, why: 'more-than-set', holds: shown(number) }] : set !== undefined ? [{ ...at, why: 'less-than-set', holds: shown(written), set: shown(set) }] : [];
    });
    const { limits: money, wanted: size } = renter.state;
    const compared = JSON.stringify({ file: { ...said, most: said.most ?? last?.file.most ?? null }, kept: { most: size, day: money?.day ?? null, month: money?.month ?? null }, ...Object.keys(passed).length > 0 && { passed } });
    if (holding.beside.get(COMPARED) !== compared) await holding.keep({ puts: new Map([[COMPARED, compared]]) });
  }
  /** What is wrong in the file, with what only the queue can tell: whether it knows a computer by its name, and which number holds. */
  function wrongsNow(): Tuned['wrong'] {
    if (!good) return [...wrongTuning, ...isStuck ? aboutFile('not-written') : []];
    if (!isThere) return wrongTuning;
    const { said: { names, rented: its } } = good;
    const known = new Set<Name | null>([self(), its?.name ?? null, ...holding.state.expects, ...holding.state.computers.map(({ name }) => name)]);
    return [
      ...wrongTuning.map((one) => one.keeps ? { ...one, holds: renter.state.wanted ?? rentTuned.tuning.most } : one),
      ...names.filter(({ name }) => !known.has(name)).map(({ path, line }) => ({ path, why: 'unknown-name' as const, holds: null, line })), ...higher,
    ].toSorted((a, b) => (a.line ?? 0) - (b.line ?? 0));
  }
  let [isOver, isClosed] = [false, false];

  async function move(happened: Happened, more?: Beside): Promise<Refusal | null> {
    const { refused } = await holding.move(happened, more);
    if (refused === 'another-holder') isOver = true;
    return refused && NOT_DONE[refused];
  }
  let setLies: { readonly text: string | undefined; readonly set: readonly Setting[] | undefined } = { text: undefined, set: undefined };
  const moment = (): Moment => ({ now: clock.now(), awake: holding.state.awake, key: '' });
  const writeOwed = () => inTurn('record', async () => {
    while (owed[0]) {
      const [{ job, usual, shares }, ...rest] = owed;
      const ended = holding.passes(() => endedOf(job, moment(), usual, shares, holding.state), null, job.number);
      if (ended && await writeDown(record, ended, clock.now()) === 'not kept') return;
      owed = rest;
    }
  });
  /** What was set when this was last looked at, so that a change is seen also when it was made while no queue ran. */
  const writesSettings = (word: (name: string) => Word | undefined = endedBy) => inTurn('record', async () => {
    // The names of some are new in the new file, and what they say is not.
    const [last, at] = [isMade ? undefined : setLast(), clock.now()];
    const now = settingsSet({ entries: tuned.entries, rent: rentTuned.tuning, limits: renter.state.limits, size: renter.state.wanted, computers: holding.state.computers.filter(({ name }) => !isRentedName(name)), on: { is: renter.state.on, until: renter.state.until }, ends: new Map(Object.keys(ends()).length ? [...holdsNow().ends].flatMap(([key, { until }]) => namesOf(key).map((name) => [name, until] as const)) : []) }, last ?? [], at);
    // The first look has nothing to compare with, and only what somebody sets just then is a change.
    const changes = changedIn(last ?? [], now, at, word).filter(({ name }) => last || word(name));
    if (last && changes.length === 0 && now.length === last.length) return;
    if (last) for (const one of changes) { const how = await record.changed(one); if (how !== 'kept') return; }
    if (await holding.keep(written(SET, withSets(last ?? [], now, changes))) === 'kept') isMade = false;
  });
  /** Nobody says a word when one of these ends at its own hour. */
  const endedBy = (name: string): Word | undefined => name.endsWith('.in_queue') || (name === 'rent.on' && renter.state.switched?.by === 'program') ? BY_ITSELF : undefined;
  const ends = () => (renter.owes?.puts?.has(ENDS) ? JSON.parse(renter.owes.puts.get(ENDS) ?? '{}') as Piles : lies<Piles>(ENDS)) ?? {};
  /** One that can be read now is there after the next start, whatever becomes of the file. */
  const keepsGood = async () => { if (good && holding.beside.get(GOOD) !== good.text) await holding.keep({ puts: new Map([[GOOD, good.text]]) }); };
  const seesOf = (from: Name): Sees => isRentedName(from) ? { self: from, areas: [], steers: false } : from === self() ? { self: from, areas: 'all', steers: true }
    : { self: from, areas: holding.state.computers.find(({ name }) => name === from)?.facts.areas ?? [], steers: false };
  /** Areas whose card on this computer lets work go to a rented one. The cards are read again now and then, and nobody waits for that. */
  let areas: readonly Name[] = [];
  async function readsAreas(): Promise<void> { const judged = await judge(); if (judged !== 'could not ask') areas = judged.rented; }
  /** What `shows` makes of how all stands. A job with which that cannot be done is left out, and when no job is the cause, hardly more is shown than that. */
  function standsNow<T>(shows: (stands: Stands) => T, lately: Lately | null = null): T | null {
    const now = moment();
    const whole = holding.looks((line) => {
      const tuning = settings();
      const told = [...new Set(line.jobs.map(({ asks }) => asks.typed_on))].flatMap((name) => holding.stands(line, name));
      const money = renter.state.limits && renter.now(tuning.everywhere.minutes);
      const jobs = money && (holding.looks((rest) => toRent(rest, now, tuning), 'reckons')?.is ?? []);
      return shows(standsOf(line, told, now, tuning, wrongsNow(), money && { now: money, jobs: jobs ?? [], areas, mends: renter.mends() }, lately, holding.faults));
    }, 'shows');
    return whole ? whole.is : holding.passes(() => shows(standsOf(newLine(null), [], now, DEFAULTS, [], null, null, holding.faults)), null);
  }
  async function statusFor(from: Name): Promise<{ readonly form: Uint8Array } | Refusal> {
    const form = standsNow((stands) => formOf(status(stands, seesOf(from))), await latelyOf(clock.now()));
    return form ? { form } : no('connection-ended');
  }
  /** What its receiver has to know of what is said of it here: with whom it shares its processor, for the time when this queue is silent, and for which programs it keeps memory. */
  const saidOf = (from: Name) => {
    const { places } = tuned, own_programs = good?.said.own_programs.get(from);
    const isPlaced = places && (places.inside.has(from) || [...places.inside.values()].includes(from));
    const group = isPlaced ? holding.state.computers.find(({ name }) => name === from)?.facts.group : null;
    return { ...group && { group: { name: group.name, cores: group.cores, alone: group.alone } }, ...own_programs && { own_programs } };
  };
  const typedOn = (from: Name, mark: Mark) => { const job = jobOf(holding.state, mark); return job?.asks.typed_on === from ? job : undefined; };
  /** The job of a run that this computer has, whether it counts or not. */
  function runOn(from: Name, run: Mark): { readonly job: Job; readonly its: Run } | undefined {
    for (const job of holding.state.jobs) { const its = runsOf(job).find((one) => one.run === run && one.on === from); if (its) return { job, its }; }
    return undefined;
  }
  /** The job for which a computer runs what it has got under this mark. When the first of several was taken back, the run is another one's. */
  function runsFor(from: Name, mark: Mark): Mark | undefined {
    if (jobOf(holding.state, mark)?.run?.on === from) return mark;
    const its = holding.state.computers.find(({ name }) => name === from)?.there.find((one) => one.mark === mark);
    const known = its && runOn(from, its.run);
    return known?.job.run === known?.its ? known?.job.asks.mark : undefined;
  }
  /** A run whose output this job may read: its own, or the one whose result it gets. */
  function readBy(job: Job, run: Mark): 'goes on' | 'is over' | undefined {
    if (job.over && readIn(job.over) === run) return 'is over';
    const main = job.with === null ? undefined : jobOf(holding.state, job.with);
    if (job.split?.run === run || main?.split?.run === run) return job.over ? 'is over' : 'goes on';
    const its = [...runsOf(job), ...main ? runsOf(main) : []].find((one) => one.run === run);
    return its && (its.end !== null || its.gone || job.over !== null ? 'is over' : 'goes on');
  }
  /** Of a client's code nothing stays for longer than a day, whoever has not spoken. */
  const isOld = ({ asks: { client }, over_at }: Job) => client && over_at !== null && clock.now() - over_at >= DAY_MS;
  /** Whether this is the run of a share of which nobody reads any more by itself: what it printed stands with that of the others, or its job is over. */
  function isTogether(run: Mark): boolean {
    const its = holding.state.jobs.find((job) => job.share && runsOf(job).some((one) => one.run === run));
    if (!its?.share) return false;
    const whole = wholeOf(holding.state, its);
    return !whole?.split || whole.over !== null || whole.split.got.includes(its.share.k);
  }
  /** Everybody who may read a run has heard the end of the job, so nothing more of it has to come here. */
  const isRead = (run: Mark) => isTogether(run) || holding.state.jobs.every((job) => !readBy(job, run) || (job.over !== null && (job.missed >= HOME_AFTER || isOld(job))));
  /** When each computer last asked for something of a run or stopped being sent a file of it, and how many are on their way there now. Whether it all arrived nobody says, and nothing of this is written down. */
  const asked = new Map<Mark, Map<Name, { at: number; going: number }>>();
  function askedNow(from: Name, run: Mark) {
    const all = asked.get(run) ?? new Map<Name, { at: number; going: number }>();
    const its = all.get(from) ?? { at: 0, going: 0 };
    its.at = clock.now();
    asked.set(run, all.set(from, its));
    return its;
  }
  /** Since when each computer is heard without a gap, on the clock on the wall, so that a sleep of this computer is a gap too. */
  const heardSince = new Map<Name, number>();
  const heardAt = (from: Name) => holding.state.computers.find(({ name }) => name === from)?.heard_at ?? -Infinity;
  /**
   * Whether a job has all that it gets of a run. A receiver that lacks something asks again each second, or once it has given a dead connection up.
   * So one that has heard the end, and was then heard for some minutes without a gap and wanted nothing, has it all, or has no room for it.
   */
  function isWith(job: Job, run: Mark): boolean {
    const { over, over_at, missed, asks: { typed_on, client } } = job;
    if (!readBy(job, run) || isOld(job)) return true;
    // Its files go to whoever gets those of all shares.
    if (job.share) { const split = wholeOf(holding.state, job)?.split; return !split || isHome(split.run); }
    if (!over || over_at === null || missed < HOME_AFTER) return false;
    if (readIn(over) !== run || !holding.state.computers.some(({ name }) => name === typed_on)) return true;
    const { at, going } = asked.get(run)?.get(typed_on) ?? { at: 0, going: 0 };
    return going === 0 && heardAt(typed_on) - Math.max(over_at, at, heardSince.get(typed_on) ?? Infinity) >= (client ? CLIENTS_STAY_MS : FILES_STAY);
  }
  const isHome = (run: Mark) => holding.state.jobs.every((job) => isWith(job, run));
  const stirReaders = (run: Mark) => { for (const job of holding.state.jobs) if (!job.share && readBy(job, run)) stir(job.asks.typed_on, 'output'); };
  /** What was set last. Every look at the settings asks for it, and it seldom changes. */
  function setLast(): readonly Setting[] | undefined {
    const text = holding.beside.get(SET);
    if (text !== setLies.text) setLies = { text, set: lies<readonly Setting[]>(SET) };
    return setLies.set;
  }
  function lies<T>(name: string): T | undefined { const text = holding.beside.get(name); return text === undefined ? undefined : JSON.parse(text) as T; }
  function workOf(mark: Mark): Lies | undefined {
    const its = lies<Kept>(beside.work(mark));
    return its?.place ? { ...its, place: its.place } : undefined;
  }
  /** A computer that says nothing of the area of a job has a history of its own for it, so nobody learns or gets what another one brought. */
  function placeOf(from: Name, { area, client, project }: Job['asks'], { work: { code }, in_repository }: Omit<Kept, 'place'>): Mark | null {
    const { areas } = seesOf(from);
    if (from !== self() && !holding.state.computers.some(({ name, heard, facts }) => name === from && (heard !== null || facts.areas !== null))) return null;
    const whose = JSON.stringify([areas === 'all' || (area !== null && areas.includes(area)) ? null : from, area, code.store]);
    // A folder is looked at more strictly, so it gets nothing that passed as a repository without an address.
    const place = `${client ? OF_CLIENT : ''}${store.called(liesIn(project, in_repository).isNameless ? `repository ${whose}` : whose)}`;
    if (!isMark(place)) throw fault('a store is called by no mark');
    return place;
  }
  const [began, began_at] = [clock.awake(), clock.now()];
  const mayCome = () => clock.awake() - began < MAY_COME_MS;
  /** Runs for which this queue could not give the code, and why. */
  const notGiven = new Map<Mark, 'full' | 'gone'>();
  /** The end of a run as it counts. Of one from before this start nobody knows any more what it was given here. */
  const endFor = ({ run, given_at }: Run, end: Ended['end']): Ended['end'] => {
    const at_queue = notGiven.get(run) ?? (given_at < began_at ? 'gone' : undefined);
    notGiven.delete(run);
    return end.how === 'no-code' ? { how: 'no-code', ...at_queue && { at_queue } } : end;
  };
  let isFull = false;
  const noRoom = () => { isFull = true; return no('no-room'); };
  /** Code on its way into a store. Whoever says it again meanwhile waits for the same answer. */
  const comes = new Map<Mark, Promise<Refusal | null>>();
  /** Places to which something is on its way. */
  const brings = new Set<{ readonly place: Mark }>();
  /** Places from which something goes just now. */
  const going = new Map<Mark, Promise<void>>();
  const isUsed = (does: (its: Lies) => boolean) => holding.state.jobs.some((job) => { const its = isDone(job) || isOld(job) ? undefined : workOf(job.asks.mark); return its !== undefined && does(its); });
  const isNeeded = (place: Mark) => isUsed((its) => its.place === place) || [...brings].some((one) => one.place === place);
  /** Lets go of something in a place that nobody needs. Whoever asks meanwhile what lies there waits until it is gone. */
  const empties = (place: Mark, does: () => Promise<void>, isFree = () => !isNeeded(place)) => inTurn(`place ${place}`, async () => {
    if (!isFree()) return false;
    const gone = does();
    going.set(place, gone);
    try { await gone; } finally { going.delete(place); }
    return true;
  });
  /** Jobs whose code is not wanted before this moment awake, or never, and why. */
  const closed = new Map<Mark, { readonly until: number; readonly because?: Refused }>();
  /** What is missing here of the code of a job, and which of it somebody should bring now. */
  async function lacks(mark: Mark, its: Lies): Promise<{ readonly isHere: boolean; readonly wants: readonly Parcel[] }> {
    await going.get(its.place);
    const [packages, judged] = [packagesAt(its), await judge()];
    const [hasCode, hasPackages] = [judged !== 'could not ask' && await store.holds(its.place, cameOf(its), judged.rules), !packages || await shelf.get(packages) !== 'nothing'];
    const wantsCode = !hasCode && judged !== 'could not ask' && !comes.has(mark) && clock.awake() >= (closed.get(mark)?.until ?? 0);
    return { isHere: hasCode && hasPackages, wants: isFull ? [] : [...wantsCode ? ['code' as const] : [], ...hasPackages ? [] : ['packages' as const]] };
  }
  async function takesCode({ asks }: Job, its: Lies, bytes: Bytes): Promise<Refusal | null> {
    const { mark, project, area } = asks;
    const came = await store.gather(mark, bytes);
    if (came !== 'whole') return came === 'gone' ? no('connection-ended') : noRoom();
    const judged = await judge();
    if (judged === 'could not ask') return no('not-kept');
    const seen: { verdict: Awaited<ReturnType<Judge['looks']>> } = { verdict: 'may leave' };
    const look: Looks = {
      rules: judged.rules, file: SETTINGS,
      async looks(part, text, printed, held) {
        seen.verdict = await judged.looks({ project, area, loose: part === 'brought' || liesIn(project, its.in_repository).isLoose, settings: text, held }, printed);
        return seen.verdict === 'may leave';
      },
    };
    const how = await inTurn(`place ${its.place}`, () => store.take(its.place, mark, cameOf(its), look));
    if (how === 'taken') return null;
    if (how === 'no room') return noRoom();
    if (how === 'lacks') return no('not-there');
    if (seen.verdict === 'could-not-look') { closed.set(mark, { until: clock.awake() + LOOKS_AGAIN_MS }); return no('not-kept'); }
    const because = BECAUSE[seen.verdict];
    closed.set(mark, { until: Infinity, because });
    return await move({ what: 'code-refused', mark, because }) ?? no('stays-home');
  }
  /** One thing at a time is laid in a place or taken from there. */
  const lays = async (place: string, bytes: Bytes): Promise<Refusal | null> => {
    const put = await inTurn(`place ${place}`, () => shelf.put(place, bytes));
    return put === 'kept' ? null : put === 'gone' ? no('connection-ended') : noRoom();
  };
  /**
   * Puts what each share that is over has printed behind what the others have, under a line of its own, and its files with theirs. The end that is kept
   * says how far that is certain: what a crash has left behind it is cut off, and the same comes there once more.
   */
  const gathers = (mark: Mark) => inTurn(`shares ${mark}`, async () => {
    for (;;) {
      const job = jobOf(holding.state, mark);
      if (!job?.split || job.over) return;
      const { run: all, got, n } = job.split;
      const [next] = sharesOf(holding.state, job).filter(({ share, run, over }) => share && run && over && 'exit' in over && !got.includes(share.k)).toSorted((a, b) => (a.over_at ?? 0) - (b.over_at ?? 0));
      if (!next?.share || !next.run || !next.over) return;
      const { share: { k }, run: { run, on, begun_at, ended_at }, over } = next;
      const [into, from] = [shelved.output(all), shelved.output(run)];
      const before = lies<AllPrinted>(beside.end(all)) ?? { printed: 0, files: { count: 0 } };
      const adds = async (side: From, bytes: Uint8Array) => await shelf.add(into, side, bytes) === 'no room';
      if (isAlmostFull(settings(), self(), await shelf.free())) { noRoom(); return; }
      if (await shelf.length(into) > before.printed && await shelf.cut(into, before.printed) === 'no room') { noRoom(); return; }
      const seconds = Math.max(0, Math.round(((ended_at ?? 0) - (begun_at ?? ended_at ?? 0)) / 1_000));
      if (await adds('programs', asNote({ note: 'share', k, n, on, ...'system' in over && over.system && { system: over.system }, seconds, red: isRed(next, over) }))) { noRoom(); return; }
      const open = new Set<From>();
      for (let at = 0, piece; (piece = await shelf.piece(from, at)) !== 'nothing'; at = piece.at + piece.bytes.length) {
        if (await adds(piece.from, piece.bytes)) { noRoom(); return; }
        if (piece.bytes.at(-1) === NEW_LINE) open.delete(piece.from); else open.add(piece.from);
      }
      // What the next one says begins at the left edge.
      for (const side of open) if (await adds(side, new Uint8Array([NEW_LINE]))) { noRoom(); return; }
      const its = lies<AllPrinted>(beside.end(run))?.files ?? null;
      const rows = its && 'count' in its ? Array.from({ length: its.count }, (_, nth) => lies<FileKept>(beside.file(run, nth))).filter((one) => one !== undefined) : [];
      const first = before.files && 'count' in before.files ? before.files.count : 0;
      const moved = rows.map((one, nth): FileKept => ({ ...one, run: all, nth: first + nth, name: `share-${k}/${one.name}` as FileName, of: { run, nth: one.nth } }));
      const left = [before.files, its].flatMap((one) => one && 'left' in one ? one.left : one?.behind ?? [])[0];
      const count = first + moved.length;
      const files: AllPrinted['files'] = !left ? { count } : count ? { count, behind: left } : { left };
      const puts = new Map([[beside.end(all), JSON.stringify({ printed: await shelf.length(into), files } satisfies AllPrinted)], ...moved.map((one) => [beside.file(all, one.nth), JSON.stringify(one)] as const)]);
      if (await move({ what: 'gathered', mark, k }, { puts })) return;
      stirReaders(all);
      await shelf.drop(from);
      await holding.keep({ drops: [...holding.beside.keys()].filter((name) => name.startsWith(`file ${run} `)) });
    }
  });
  const isWhole = async ({ run, printed, files }: Ended) => await shelf.length(shelved.output(run)) >= printed
    && (!files || !('count' in files) || Array.from({ length: files.count }, (_, nth) => nth).every((nth) => holding.beside.has(beside.file(run, nth))));

  async function orderNow(from: Name, order: Exclude<Order, Leave>, more?: Beside): Promise<Refusal | Done> {
    // What runs on a rented computer has its key too. Whose jobs are not taken speaks for no project either.
    if (isByHand(order) && (isRentedName(from) || hasLeft(from))) return no('may-not-steer');
    const happened = happens(from, order);
    if ('refused' in happened) return happened;
    const had = firstIn(holding.state);
    const refused = await move(happened, more);
    if (refused?.refused === 'of-group' && 'of' in happened) return { ...refused, group: meant(holding.state, happened.of)[0]?.facts.group?.name ?? null };
    if (refused) return refused;
    if (happened.what === 'out' && !holdsFor(holding.state, happened.of, happened.out.as)) return no('is-back');
    if (happened.what === 'project-first') return !happened.ends && had && had.project !== happened.project ? { whom: [], instead: seesProject(seesOf(from), had) ? had.project : null } : 'done';
    const named = happened.what === 'avoid' || happened.what === 'avoid-ends' ? namedBy(holding.state, happened.of) : 'of' in happened ? meant(holding.state, happened.of) : [];
    const [first] = named;
    const whom = happened.what === 'mode' && first ? holding.state.computers.filter((one) => processorOf(one) === processorOf(first)) : named;
    return whom.length < 2 ? 'done' : { whom: whom.map((one) => isSeen(from, one) ? one.name : null) };
  }
  const answers: AtQueue = {
    said: (from, said) => inTurn(`said ${from}`, async () => {
      if (hasLeft(from)) return no('unknown-computer');
      const { ended, meanwhile, ...look } = isRentedName(from) ? alone(said) : said;
      // Before anything else, because runs of it can be among those that ended.
      if (meanwhile.length) { const refused = await move({ what: 'meanwhile', computer: from, jobs: meanwhile }); if (refused) return refused; }
      let { there } = look;
      let isLate = false;
      for (const one of ended) {
        const known = runOn(from, one.run);
        if (!known) { isLate ||= mayCome(); continue; }
        const { job, its } = known;
        // Of a run that does not count nobody reads a word.
        const counts = (job.run === its || countsAgain(job, its)) && its.ends === null && !isRead(one.run);
        if (counts && !await isWhole(one)) {
          isLate = true;
          if (!there.some(({ run }) => run === its.run)) there = [...there, { run: its.run, mark: job.asks.mark, begun: its.begun !== null, cores: its.cores, alone: job.asks.alone, gpu: job.asks.gpu, most_seconds: 0, core_seconds: null, memory_mb: null }];
          continue;
        }
        const all: AllPrinted = { printed: one.printed, files: one.files };
        const refused = await move({ what: 'over', computer: from, run: one.run, end: endFor(its, one.end), used: one.used }, counts ? written(beside.end(one.run), all) : undefined);
        if (refused) return refused;
        stirReaders(one.run);
        if (job.share) void gathers(job.share.of);
      }
      if (!heardSince.has(from) || clock.now() - heardAt(from) > GAP_MS) heardSince.set(from, clock.now());
      const refused = await move({ what: 'said', computer: from, ...look, there });
      return refused ?? (isLate ? no('not-there') : 'kept');
    }),
    neighbours: (from) => holding.neighbours(from),
    howFar: (from) => ({ changes: holding.state.changes, highest: holding.state.count, nobody_after: nobodyAfter(settings(), from), ...saidOf(from) }),
    standing: async (from) => holding.standing(from).flatMap((tell) => holding.passes(() => tellFor(holding.state, seesOf(from), tell), null, 'number' in tell ? tell.number : null) ?? []),
    handIn: (from, { asks, work, in_repository }) => inTurn(`job ${asks.mark}`, async () => {
      if (isRentedName(from)) return no('may-not-steer');
      if (hasLeft(from)) return no('unknown-computer');
      const mark = asks.mark;
      const known = jobOf(holding.state, mark);
      if (known && known.asks.typed_on !== from) return no('unknown-job');
      if (!known && holding.state.jobs.filter(({ asks: { typed_on }, over, run, split, share }) => typed_on === from && !over && !run && !split && !share).length >= MOST_WAITING) return no('too-many');
      const goes = travels(asks) ? work : null;
      const refused = known ? null : await move({ what: 'handed-in', asks: { ...asks, typed_on: from }, code_here: !goes }, goes ? written(beside.work(mark), { work: goes, place: placeOf(from, asks, { work: goes, in_repository }), in_repository } satisfies Kept) : undefined);
      if (refused) return refused;
      const job = jobOf(holding.state, mark);
      if (!job) throw fault('a job that was kept is not there');
      const lying = job.over || job.code_here ? undefined : lies<Kept>(beside.work(mark));
      // Its first look makes the queue ask for the code again.
      const place = lying && (lying.place ?? placeOf(from, job.asks, lying));
      const its = lying && place ? { ...lying, place } : undefined;
      if (its && !lying?.place) { const how = await holding.keep(written(beside.work(mark), its satisfies Kept)); if (how !== 'kept') return NOT_DONE[how]; }
      if (!its) return { number: job.number, wants: [], has: [] };
      // The disk was full when its code was refused, or it shares the run of another job.
      const because = closed.get(mark)?.because;
      if (because) return await move({ what: 'code-refused', mark, because }) ?? { number: job.number, wants: [], has: [] };
      const { isHere, wants } = await lacks(mark, its);
      if (isHere) { const late = await move({ what: 'code-here', mark }); if (late) return late; }
      return { number: job.number, wants, has: wants.includes('code') ? await store.has(its.place, HAS_MOST) : [] };
    }),
    async work(from, mark) {
      const its = runsFor(from, mark);
      const job = its && jobOf(holding.state, its);
      const whole = job && wholeOf(holding.state, job);
      const kept = whole && lies<Kept>(beside.work(whole.asks.mark))?.work;
      const kind = holding.state.computers.find(({ name }) => name === from)?.facts.system;
      const all = kept && kind ? workOn(kept, kind) : kept;
      // What was typed is not what runs where the job has a way for each system.
      if (!job || !whole || !all || all.on) { if (job?.run) notGiven.set(job.run.run, 'gone'); return no('unknown-job'); }
      const { share } = job, { shares } = whole.asks;
      const work: Work = share && shares ? { ...all, job: { ...all.job, command: [...all.job.command, ...wordsOf(shares, share.k, share.n)] } } : all;
      if (!isRentedName(from)) return work;
      return mayHave(holding.state, job.asks, from) && await letsRentNow(job) && workThere(work) || no('not-there');
    },
    async codeUp(from, { mark, what }, bytes) {
      const job = typedOn(from, mark);
      if (!job) return no('unknown-job');
      if (job.asks.may_go === 'home' || (job.refused !== null && job.code_here)) return no('stays-home');
      if (job.over) return no('too-late');
      const its = workOf(mark);
      const place = its && packagesAt(its);
      if (!its || (what === 'packages' && !place)) return no('not-there');
      const brought = { place: its.place };
      brings.add(brought);
      let refused: Refusal | null;
      try {
        await going.get(its.place);
        if (what === 'packages') refused = await lays(place as string, bytes);
        else {
          const mine = comes.get(mark) ?? takesCode(job, its, bytes).finally(() => comes.delete(mark));
          comes.set(mark, mine);
          refused = await mine;
        }
      } finally { brings.delete(brought); }
      if (refused) return refused;
      return (await lacks(mark, its)).isHere ? await move({ what: 'code-here', mark }) ?? 'kept' : 'kept';
    },
    async codeDown(from, { mark, what, has }) {
      const now = runsFor(from, mark);
      const job = now && jobOf(holding.state, now);
      const whole = job && wholeOf(holding.state, job);
      const its = whole && workOf(whole.asks.mark);
      if (!its || !job) return no('unknown-job');
      // Its code can have been refused after it had got its place.
      if (!mayHave(holding.state, job.asks, from)) return no('not-there');
      if (isRentedName(from) && (what === 'packages' || !await letsRentNow(jobOf(holding.state, now)))) return no('not-there');
      const place = packagesAt(its);
      const bytes = what === 'code' ? await store.give(its.place, cameOf(its), has) : place ? await shelf.get(place) : 'nothing';
      const run = job.run?.run;
      if (run && typeof bytes === 'string') notGiven.set(run, bytes === 'no room' ? 'full' : 'gone'); else if (run) notGiven.delete(run);
      return bytes === 'nothing' ? no('not-there') : bytes === 'no room' ? noRoom() : { bytes };
    },
    outputUp: (from, piece, bytes) => inTurn(`run ${piece.run}`, async () => {
      if (!runOn(from, piece.run)) return no(mayCome() ? 'not-kept' : 'unknown-job');
      if (isRead(piece.run)) return no('unknown-job');
      const have = await shelf.length(shelved.output(piece.run));
      const fresh = follows(have, piece.at, bytes.length);
      if (fresh === 'gap' || fresh.skip === bytes.length) return { at: have };
      const now = isAlmostFull(settings(), self(), await shelf.free()) ? 'no room' : await shelf.add(shelved.output(piece.run), piece.from, bytes.subarray(fresh.skip));
      if (now === 'no room') return noRoom();
      stirReaders(piece.run);
      return now;
    }),
    async outputDown(from, { mark, run, at }) {
      const job = typedOn(from, mark);
      const its = job && readBy(job, run);
      if (!its) return no('unknown-job');
      // Asked before the piece, so that what comes in between is not cut off.
      // That of shares grows with each of them, and is the end with the last one.
      const end = job.over || ![job, jobOf(holding.state, job.with ?? job.asks.mark)].some((one) => one?.split?.run === run) ? lies<AllPrinted>(beside.end(run)) : undefined;
      const piece = await shelf.piece(shelved.output(run), at);
      askedNow(from, run);
      if (piece !== 'nothing') return { what: 'printed', run, ...piece };
      if (end) return { what: 'end', ...end };
      // It ended with all of its output here, so some of what lay here is lost.
      if (job.over && readIn(job.over) === run) return no('not-there');
      return its === 'is over' ? { what: 'end', printed: await shelf.length(shelved.output(run)), files: null } : { what: 'nothing yet' };
    },
    fileUp: (from, file, bytes) => inTurn(`run ${file.run}`, async () => {
      if (!runOn(from, file.run)) return no(mayCome() ? 'not-kept' : 'unknown-job');
      if (isRead(file.run)) return no('unknown-job');
      const { mark, run, nth: first, also = [] } = file;
      const parts = partsOf(file, also, bytes.size);
      if (!parts) return no('not-there');
      const all = parts.length;
      const refused = await lays(shelved.file(run, first, all), bytes);
      if (refused) return refused;
      const rows = parts.map(({ name, length, runs, at, size }, index): FileKept => ({ mark, run, nth: first + index, name, length, runs, ...all > 1 && { lies: { first, all, at, size } } }));
      const kept = await holding.keep({ puts: new Map(rows.map((one) => [beside.file(run, one.nth), JSON.stringify(one)])) });
      return kept === 'kept' ? kept : NOT_DONE[kept];
    }),
    async fileDown(from, { mark, run, nth, several = false }) {
      const job = typedOn(from, mark);
      if (!job || !readBy(job, run)) return no('unknown-job');
      const fits = roomTogether();
      const all: { readonly name: FileUp['name']; readonly length: number; readonly runs: boolean; readonly bytes: Bytes }[] = [];
      do {
        const file = lies<FileKept>(beside.file(run, nth + all.length));
        const bytes = file ? await shelf.get(liesAt(file), file.lies) : 'nothing';
        if (!file || bytes === 'nothing' || !fits({ name: file.name, size: bytes.size })) break;
        all.push({ name: file.name, length: file.length, runs: file.runs, bytes });
      } while (several);
      const [first, ...more] = all;
      const its = askedNow(from, run);
      if (!first) return no('not-there');
      const also = more.map(({ bytes: { size }, ...its }) => ({ ...its, size }));
      const whole = inOne(all.map(({ bytes }) => bytes));
      const bytes: Bytes = {
        size: whole.size,
        async *pieces() {
          its.going += 1;
          try { yield* whole.pieces(); } finally { its.going -= 1; its.at = clock.now(); }
        },
      };
      return { file: { mark, run, nth, name: first.name, length: first.length, runs: first.runs, ...also.length && { also } }, bytes };
    },
    async order(from, order) {
      if (order.do === 'leave') return inTurn(`said ${order.of ?? from}`, () => leaves(from, order));
      if (order.do === 'out' || order.do === 'in') return inTurn(SET, async () => { const how = await outOrIn(from, order); await writesSettings((name) => name.endsWith('.in_queue') ? { by: order.as === null ? 'person' : 'program', on: from, from: null } : endedBy(name)); return how; });
      return orderNow(from, order);
    },
    async rent(from, order) {
      const sees = seesOf(from);
      if (order) {
        const refused = sees.steers ? await orders(from, order) : no('may-not-steer');
        if (refused) return refused;
      }
      const { state: { limits, unread }, fault_at } = renter;
      if (sees.steers && unread && (order ? order.do === 'off' : !limits)) return no('rent-unknown');
      const shown = standsNow((stands) => sees.steers && limits && !stands.rented ? NOT_DONE.fault : rented(stands, sees, fault_at) ?? no('may-not-steer'));
      if (!shown) return NOT_DONE.fault;
      return 'refused' in shown ? shown : { form: formOf(shown) };
    },
    async settings(from, order) {
      if (isRentedName(from) || hasLeft(from)) return no('may-not-steer');
      await readsAreas();
      return { form: formOf(order ? await inTurn(SET, () => 'together' in order ? triesAll(from, order) : sets(from, order)) : settingsForm(listed(seesOf(from), holdsNow()), clock.now())) };
    },
    // What runs on a rented computer has its key too, so that one hears nothing of others here.
    status: async (from) => isRentedName(from) ? no('may-not-steer') : statusFor(from),
    /** One line for each job. */
    report: async (from, since) => isRentedName(from) ? no('may-not-steer') : ({ form: new TextEncoder().encode((await report(record, seesOf(from), since)).map((one) => `${JSON.stringify(one)}\n`).join('')) }),
  };
  /** All that can be set and how it stands now. */
  function holdsNow(): HoldsNow {
    const [now, tuning] = [clock.now(), holding.looks((line) => withRooms({ line, now: moment(), settings: settings() }), 'reckons')?.is ?? settings()];
    const { limits, on, until, wanted, computers } = renter.state;
    const money = limits && renter.now(tuning.everywhere.minutes);
    const idle = limits === null;
    const own = holding.state.computers.filter(({ name }) => !isRentedName(name));
    const known = new Map((setLast() ?? []).flatMap(({ name, set }) => set ? [[name, set]] : []));
    const saidUntil = (...path: readonly string[]) => tuned.entries.find((one) => one.path.join('\n') === path.join('\n'))?.until ?? null;
    const saidEnd = (id: SettingId, of: Name, until: number | null) => ({ until, then: until === null || !good ? null : inFile(good.text, id, of, until) });
    const ofOne = (one: InLine) => {
      const { person, gives } = tuning.computers.get(one.name) ?? {};
      const out = outUntil(one, now);
      // Inside another one nobody sits, and that one alone says how much of the processor jobs may have.
      const isInner = one.facts.group !== null && one.facts.group.alone !== one.name;
      return {
        in_queue: { value: out === undefined, until: out ?? null, then: true }, 'gives.shared': { value: gives?.shared ?? GIVES.shared, ...saidEnd('gives.shared', one.name, ahead(saidUntil('computers', one.name, 'gives', 'shared'), now)), idle: isInner || !tuning.rooms?.has(one.name), idle_for: isInner ? 'inside-another' : 'fixed-cores' },
        person: { value: person === 'never' ? 0 : person ?? PERSON_MINUTES, ...saidEnd('person', one.name, ahead(saidUntil('computers', one.name, 'person'), now)), idle: isInner },
      } satisfies Record<string, Holds>;
    };
    const all: Omit<HoldsNow, 'sets' | 'ends'> = {
      rented: { areas, holds: {
        'rent.on': { value: on, until, then: false, idle }, 'rent.most': { value: wanted ?? rentTuned.tuning.most, used: computers.length, idle },
        'rent.day': { value: limits && limits.day / DOLLAR, used: money ? money.today.spent / DOLLAR : null, idle }, 'rent.month': { value: limits && limits.month / DOLLAR, used: money ? money.month.spent / DOLLAR : null, idle },
        'rent.stays': { value: rentTuned.tuning.emptyMinutes === 0, idle },
      } },
      computers: own.map((one) => ({ name: one.name, areas: one.facts.areas ?? [], holds: ofOne(one) })),
      areas: [...new Set([...areas, ...own.flatMap(({ facts }) => facts.areas ?? [])])].toSorted().map((name) => ({ name, rented: areas.includes(name), unnamed: isUnnamed(name) })),
    };
    const keys = [...(['rent.on', 'rent.most', 'rent.day', 'rent.month', 'rent.stays'] as const).map((id) => keyOf(id, null)), ...own.flatMap(({ name }) => (['in_queue', 'gives.shared', 'person'] as const).map((id) => keyOf(id, name)))];
    return {
      ...all, ends: new Map(Object.entries(ends()).flatMap(([key, pile]) => { const end = pile.at(-1), one = nowOf(all, key); return end && one && one.value === end.value ? [[key, { until: end.until, then: thenOf(one.id, one.of, end.back, end.until) }] as const] : []; })),
      sets: new Map(keys.flatMap((key) => { const its = namesOf(key).flatMap((name) => known.get(name as Name) ?? []).toSorted((a, b) => b.since - a.since)[0]; return its ? [[key, its] as const] : []; })),
    };
  }
  /** One of them by its key, without its end. */
  function nowOf({ rented: money, computers }: Pick<HoldsNow, 'rented' | 'computers'>, key: string): { readonly id: SettingId; readonly of: Name | null; readonly value: SettingValue | null } | undefined {
    const all = [...Object.entries(money.holds).map(([id, { value }]) => ({ id: id as SettingId, of: null, value })), ...computers.flatMap(({ name, holds }) => Object.entries(holds).map(([id, { value }]) => ({ id: id as SettingId, of: name, value })))];
    return all.find((one) => keyOf(one.id, one.of) === key);
  }
  /** What such a file would say of it at that moment. */
  function inFile(text: string, id: SettingId, of: Name | null, at: number): SettingValue | null {
    const said = readComputers(text, clock.now());
    if (!('tuned' in said)) return null;
    if (id === 'rent.stays') return said.rented?.empty_minutes === 0;
    const { person, gives } = (of && settingsAt(said.tuned, at).computers.get(of)) || {};
    return id === 'person' ? person === 'never' ? 0 : person ?? PERSON_MINUTES : gives?.shared ?? GIVES.shared;
  }
  /** The value that holds from that moment on, once this is back. */
  function thenOf(id: SettingId, of: Name | null, back: Back, until: number): SettingValue | null {
    const lasts = (end: number | null) => end === null || end > until;
    if ('on' in back) return back.on && lasts(back.until);
    if ('outs' in back) return ![...back.outs, ...holding.state.computers.find(({ name }) => name === of)?.outs.filter((out) => !isOwn(out)) ?? []].some((out) => lasts(out.until));
    const way = wayOf(id, of);
    if (!way) return typeof back.written === 'number' ? back.written : null;
    const text = good && withField(good.text, way, back.written);
    return text ? inFile(text, id, of, until) : null;
  }
  /** Whoever keeps the queue sees all of them. */
  const allNow = () => new Map(listed({ self: self(), areas: 'all', steers: true }, holdsNow()).settings.map((one) => [keyOf(one.id, one.of), one]));
  /** These piles beside all others, as they are kept in one move with the value. Nothing when none of them is another one. */
  function besideOf(piles: Piles): Beside | undefined {
    const some = Object.fromEntries(Object.entries({ ...ends(), ...piles }).filter(([, pile]) => pile.length > 0));
    return JSON.stringify(some) === JSON.stringify(ends()) ? undefined : { ...written(ENDS, some), drops: [CHANGE] };
  }
  const isKept = async (beside: Beside | undefined): Promise<boolean> => !beside || await renter.keeps(beside) === 'kept';
  const DONE: Beside = { drops: [CHANGE] };
  /**
   * A value in the file and its end lie in two places, and the queue can stop between them. So the change is written down first, with the piles of before still
   * in their place, and `does` keeps the new ones with the last step. `settles` finds what is left of one.
   */
  async function asOne(to: Readonly<Record<string, SettingValue>>, next: Piles, does: (beside: Beside | undefined) => Promise<NotSet | null>): Promise<NotSet | null> {
    const beside = besideOf(next);
    if (!beside) return does(undefined);
    const all = allNow();
    const change: Change<Back> = { was: Object.fromEntries(Object.keys(to).map((key) => [key, all.get(key)?.value ?? null])), to, next };
    if (await renter.keeps(written(CHANGE, change)) !== 'kept') return 'not-kept';
    const refused = await does(beside);
    if (refused === 'not-kept') await renter.keeps(DONE);
    return refused;
  }
  /** Ends a change that was cut off: the piles of before or those after it, whichever belong to what holds. `false`: nobody can tell yet, or there is no room. */
  async function settles(): Promise<boolean> {
    const change = lies<Change<Back>>(CHANGE);
    if (!change) return true;
    if (renter.state.unread || unread !== null || (good && !isThere)) return false;
    const all = allNow();
    const now = (key: string) => all.get(key)?.value ?? null;
    const held = heldOf(change, now);
    if (held !== 'neither') return isKept(held === 'after' ? besideOf(change.next) ?? DONE : DONE);
    const none = besideOf(Object.fromEntries(Object.keys(change.to).map((key) => [key, []]))) ?? DONE;
    // What was said for good is the value under each pile. Of money the lowest of them holds, so that nothing that was meant for a while stays.
    const lowest = (key: string, one: number) => Math.min(one, ...[[ends()[key], change.was[key]], [change.next[key], change.to[key]]].flatMap(([pile, value]) => { const back = Array.isArray(pile) ? pile[0]?.back : undefined; const said = back && 'written' in back ? back.written : value; return typeof said === 'number' ? [said] : []; }));
    const numbers = Object.fromEntries(Object.keys(change.to).flatMap((key) => { const [what, one] = [MONEY.find((some) => key === `rent.${some}`), now(key)]; return what && typeof one === 'number' && lowest(key, one) < one ? [[what, lowest(key, one)]] : []; }));
    return Object.keys(numbers).length ? await putsMoney(numbers, none) === null : isKept(none);
  }
  /** What a person has said of that computer alone. */
  const isOwn = ({ as, of_group }: Pick<Out, 'as' | 'of_group'>) => as === null && !of_group;
  /** The command has the last word about the computers that it names. What a program says about its own pause changes only what comes back of that. */
  async function outOrIn(from: Name, order: Extract<Order, { readonly do: 'out' | 'in' }>): Promise<Refusal | Done> {
    const of = order.of ?? { itself: from };
    // To take a whole group out is another word than to take one of it out.
    const its = meant(holding.state, of).filter((one) => order.do === 'in' || order.as !== null || !isForGroup(one, of)).map(({ name }) => keyOf('in_queue', name));
    const beside = besideOf(Object.fromEntries(Object.entries(ends()).filter(([key]) => its.includes(key)).map(([key, pile]) => [key, order.as === null ? [] : pile.map((one) => 'outs' in one.back ? { ...one, back: { outs: one.back.outs.filter(({ as }) => as !== order.as) } } : one)])));
    return beside && renter.owes ? no('not-kept') : orderNow(from, order, beside && { puts: beside.puts ?? new Map() });
  }
  /** Brings up to date what a change is judged by. Whatever somebody has said since the last look at the clock ends what was set until an hour. */
  async function readies(): Promise<void> {
    await looksAtFile();
    await endsDue();
    await writesSettings();
  }
  const standingOf = (from: Name, { id, of }: Pick<SettingOrder, 'id' | 'of'>) => listed(seesOf(from), holdsNow()).settings.find((some) => id === some.id && some.of === (of ?? (some.row.of === 'computer' ? from : null)));
  /** What a change would leave, or why it is none. */
  function wouldBe(from: Name, order: SettingWish & Pick<SettingOrder, 'until'>): { readonly one: Standing; readonly key: string; readonly value: SettingValue; readonly pile: Pile<Back> } | { readonly refused: SetForm } {
    const one = standingOf(from, order);
    const was = 'held' in order ? { was: order.held.value, was_until: order.held.until } : { was: order.was };
    const may = judged(one, { value: order.value, until: order.until, ...was }, clock.now());
    if (!one || 'refused' in may) return { refused: notSetForm('refused' in may ? may.refused : 'unknown-setting', one) };
    const key = keyOf(one.id, one.of);
    return { one, key, value: may.value, pile: piled(ends()[key] ?? [], { value: may.value, until: order.until, back: backOf(one.id, one) }) };
  }
  /** What would follow if all of them were set at once. */
  async function triesAll(from: Name, { together, until }: SettingsTried): Promise<SetForm> {
    if (isClosed) return notSetForm('not-kept');
    await readies();
    const all: Exclude<ReturnType<typeof wouldBe>, { readonly refused: SetForm }>[] = [];
    for (const order of together) {
      const its = wouldBe(from, { ...order, until });
      if ('refused' in its) return its.refused;
      all.push(its);
    }
    return triedForm(all.some(({ one }) => one.row.of === 'rented') ? renter.expected(phasesWith(new Map(all.map(({ key, value, pile }) => [key, { value, pile }])))) : null, clock.now());
  }
  /** Sets one, in the turn of all that is set here, so that what was judged still holds. */
  async function sets(from: Name, order: SettingOrder | SettingHeld): Promise<SetForm> {
    if (isClosed) return notSetForm('not-kept');
    await readies();
    const its = wouldBe(from, order);
    if ('refused' in its) return its.refused;
    const { one, key, value, pile } = its, { id } = one, { until } = order;
    if (order.tries) {
      const stays = pile.at(-1)?.back;
      return triedForm(one.row.of === 'rented' ? renter.expected(phasesWith(new Map([[key, { value, pile }]]))) : null, clock.now(), until === null || !stays ? null : thenOf(id, one.of, stays, until));
    }
    if (value === one.value && until === one.until && isInFile(id, value)) return setForm(one, clock.now());
    const refused = await puts(one, value, until, seesOf(from).steers ? null : from, { [key]: pile });
    if (refused) return notSetForm(refused, standingOf(from, order));
    await writesSettings((name) => namesOf(key).includes(name) || (id === 'in_queue' && name.endsWith('.in_queue')) ? { by: 'person', on: from, from: order.through } : endedBy(name));
    return setForm(standingOf(from, order) ?? one, clock.now());
  }
  /** Whether the file says the number that holds too. A higher one there holds for nobody, and a lower one can have been set without it. */
  function isInFile(id: SettingId, value: SettingValue): boolean {
    const its = good?.said.rented;
    if (!its || (id !== 'rent.most' && id !== 'rent.day' && id !== 'rent.month')) return true;
    return value === (id === 'rent.most' ? its.most ?? TUNING.most : its.money?.[id === 'rent.day' ? 'day' : 'month']);
  }
  /** What would hold of renting one after the other, each with its own ends, if these were set. */
  function phasesWith(changed: ReadonlyMap<string, { readonly value: SettingValue; readonly pile: Pile<Back> }>): Parameters<HoldingRent['expected']>[0] {
    const all = allNow();
    const courses = new Map((['rent.on', 'rent.most', 'rent.day', 'rent.month'] as const).map((one) => [one, courseOf(changed.get(one)?.pile ?? ends()[one] ?? [], changed.get(one)?.value ?? all.get(one)?.value ?? null, (back, until) => thenOf(one, null, back, until))]));
    const cuts = [...new Set([...courses.values()].flat().flatMap(({ until }) => until ?? [])), Infinity].toSorted((a, b) => a - b);
    return cuts.map((to) => {
      const at = (one: SettingId) => courses.get(one as 'rent.on')?.find(({ until }) => until === null || until >= to)?.value ?? null;
      const [most, day, month] = [at('rent.most'), at('rent.day'), at('rent.month')];
      return { to, on: at('rent.on') === true, ...most !== null && { most: Number(most) }, ...day !== null && month !== null && { limits: { day: Math.round(Number(day) * DOLLAR), month: Math.round(Number(month) * DOLLAR) } } };
    });
  }
  /** The way to what the file says of it. */
  const wayOf = (id: SettingId, of: Name | null): readonly string[] | null => id === 'person' && of ? ['computers', of, 'person'] : id === 'gives.shared' && of ? ['computers', of, 'gives', 'shared'] : id === 'rent.stays' && good?.said.rented ? ['computers', good.said.rented.name, 'rented', 'empty_minutes'] : null;
  /** Of money and of the number that holds and not the one in the file, which can be a higher one that nobody has let hold. */
  function backOf(id: SettingId, one: Standing): Back {
    if (id === 'rent.on') return { on: renter.state.on, until: renter.state.until };
    if (id === 'in_queue') return { outs: holding.state.computers.find(({ name }) => name === one.of)?.outs.map(({ until, as, because, of_group }) => ({ until, as, because, of_group })) ?? [] };
    const way = wayOf(id, one.of);
    return { written: way ? good && fieldIn(good.text, way) : one.value };
  }
  /** Writes one field of the file, and then what is kept beside it. */
  async function writesField(id: SettingId, of: Name | null, value: unknown, beside: Beside | undefined): Promise<NotSet | null> {
    const wrote = await inTurn('computers', async () => {
      const now = await toWrite(), way = wayOf(id, of);
      const next = way && typeof now === 'object' ? withField(now.text, way, value) : undefined;
      return next !== undefined && typeof now === 'object' && isSettingsText(next) && await rewrites(now.text, next) ? { was: now.text, next } : null;
    });
    if (!wrote) return 'not-kept';
    await tunes();
    return await isKept(beside) ? null : await takesBack(wrote) ? 'not-kept' : 'may-still-hold';
  }
  async function putsMoney(numbers: Readonly<Partial<Record<Money, number>>>, beside: Beside | undefined): Promise<NotSet | null> {
    const wrote = await writesRented(numbers);
    const { limits } = renter.state;
    if (typeof wrote === 'string') return 'not-kept';
    if (!limits) return await wrote.takesBack() ? 'not-kept' : 'may-still-hold';
    await tunes();
    const how = await ordersMoney(numbers, limits, beside);
    if (how !== 'kept') return await wrote.takesBack() && how !== 'fault' ? 'not-kept' : 'may-still-hold';
    await rentsAsSaid(MONEY.filter((what) => what in numbers));
    return null;
  }
  const ordersMoney = ({ most, day, month }: Readonly<Partial<Record<Money, number>>>, limits: { readonly day: number; readonly month: number }, beside: Beside | undefined) =>
    renter.order(most !== undefined ? { do: 'size', most } : { do: 'limit', limits: { day: day === undefined ? limits.day : Math.round(day * DOLLAR), month: month === undefined ? limits.month : Math.round(month * DOLLAR) } }, beside);
  /** What a value means where it stands, with its piles. `undefined` takes the field away, so the file holds only what differs from the defaults. */
  async function puts({ id, of }: Pick<Standing, 'id' | 'of'>, value: SettingValue, until: number | null, by: Name | null, next: Piles): Promise<NotSet | null> {
    const field = (some: unknown) => asOne({ [keyOf(id, of)]: value }, next, (beside) => writesField(id, of, some, beside));
    const isFree = id === 'rent.on' || id === 'in_queue';
    if (!isFree && holding.beside.has(CHANGE)) return 'not-kept';
    switch (id) {
      case 'rent.on': {
        const wrote = value ? await writesRented({}, true) : NOTHING_WRITTEN;
        if (typeof wrote === 'string') return 'not-kept';
        await tunes();
        const how = await renter.order(value ? { do: 'on', until: null } : { do: 'off', now: false }, besideEnds(next));
        // Without room for it, off holds until the queue begins anew.
        return how === 'kept' ? null : await wrote.takesBack() && value && how !== 'fault' ? 'not-kept' : 'may-still-hold';
      }
      case 'rent.most': case 'rent.day': case 'rent.month': return asOne({ [id]: value }, next, (beside) => putsMoney({ [moneyOf(id)]: Number(value) }, beside));
      case 'rent.stays': {
        if (!good?.said.rented && typeof await writesRented({}) === 'string') return 'not-kept';
        await tunes();
        return field(value ? 0 : undefined);
      }
      case 'in_queue': {
        if (!of || renter.owes) return of ? 'not-kept' : 'unknown-setting';
        const refused = await move(value ? { what: 'in', of, as: null, by } : { what: 'out', of, by, out: { until, because: null, as: null } }, besideEnds(next));
        return !refused ? null : refused.refused === 'of-group' ? 'no-effect-now' : refused.refused === 'may-not-steer' ? 'may-not-steer' : 'not-kept';
      }
      case 'gives.shared': return field(value === GIVES.shared ? undefined : value);
      case 'person': return field(value === PERSON_MINUTES ? undefined : value === 0 ? 'never' : value);
      case 'rented': return 'card-says-no';
    }
  }
  const moneyOf = (id: 'rent.most' | 'rent.day' | 'rent.month'): Money => id === 'rent.most' ? 'most' : id === 'rent.day' ? 'day' : 'month';
  /** What is kept in one move with its value leaves the note of another change alone. */
  const besideEnds = (next: Piles): Beside | undefined => { const beside = besideOf(next); return beside?.puts && { puts: beside.puts }; };
  /** Puts back what stood there before, with the piles that are left. */
  async function putsBack(one: Standing, back: Back, next: Piles): Promise<NotSet | null> {
    const { id, of, value: held } = one;
    if ('on' in back) return !back.on || ahead(back.until, clock.now()) !== back.until ? puts(one, false, null, null, next) : await renter.order({ do: 'on', until: back.until }, besideEnds(next)) === 'kept' ? null : 'not-kept';
    if ('outs' in back) {
      if (renter.owes) return 'not-kept';
      const there = holding.state.computers.find(({ name }) => name === of)?.outs ?? [];
      const all = back.outs.filter((out) => (out.until === null || out.until > clock.now()) && (isOwn(out) || !there.some(({ as, of_group }) => as === out.as && of_group === out.of_group)));
      // The piles go with the last one. Each before it can be said twice.
      for (const out of all) if (of && await move({ what: 'out', of, by: null, out }, out === all.at(-1) ? besideEnds(next) : undefined)) return 'not-kept';
      return all.length || await isKept(besideEnds(next)) ? null : 'not-kept';
    }
    if (holding.beside.has(CHANGE)) return 'not-kept';
    const then = thenOf(id, of, back, clock.now()) ?? held;
    if (then === null) return 'not-kept';
    if (wayOf(id, of)) return asOne({ [keyOf(id, of)]: then }, next, (beside) => writesField(id, of, back.written, beside));
    if (id !== 'rent.most' && id !== 'rent.day' && id !== 'rent.month') return 'not-kept';
    const numbers = { [moneyOf(id)]: Number(back.written) };
    return asOne({ [id]: then }, next, async (beside) => {
      const how = await putsMoney(numbers, beside);
      const { limits } = renter.state;
      // While nobody can write the file a lower number holds all the same.
      return how === 'not-kept' && limits && Number(back.written) < Number(held) && await ordersMoney(numbers, limits, beside) === 'kept' ? null : how;
    });
  }
  /** Without the entry of the rented ones nothing of them comes back. */
  const isGone = (key: string) => key.startsWith(RENT) && good !== null && unread === null && !good.said.rented;
  /** Ends what was set until an hour that has come. Whatever somebody has said meanwhile holds. */
  async function endsDue(): Promise<void> {
    const isSettled = await settles();
    let all: ReturnType<typeof allNow> | null = null;
    for (const [key, pile] of Object.entries(ends())) {
      if (key.startsWith(RENT) && renter.state.unread) continue;
      const [one, last] = [(all ??= allNow()).get(key), pile.at(-1)];
      // Nobody can tell yet which of two piles belongs to what holds.
      if (!isSettled && one?.id !== 'in_queue' && one?.id !== 'rent.on') continue;
      // A computer that is out comes back by itself at the hour. The one that stays out after it is out again before that, so that no job begins there in between.
      const isOut = one?.id === 'in_queue' && last?.value === false;
      const due = isGone(key) ? 'drops' : dueIn(pile, one?.id === 'in_queue' ? last?.value ?? null : one?.value ?? null, clock.now() + (isOut ? TICK_MS : 0));
      if (due === 'nothing') continue;
      all = null;
      if (due !== 'drops' && one) {
        // What was changed by hand until now is no change of this one.
        await writesSettings();
        if (await putsBack(one, due.back, { [key]: due.rest })) continue;
      } else if (!await isKept(besideEnds({ [key]: [] }))) continue;
      await writesSettings((name) => due !== 'drops' && namesOf(key).includes(name) ? BY_ITSELF : endedBy(name));
    }
  }
  /** What a person orders about rented computers. The answer waits a moment for what the service says. */
  async function orders(from: Name, order: RentOrder): Promise<Refusal | null> {
    const refused = await inTurn(SET, () => ordersNow(from, order));
    if (refused) return refused;
    // What these two change shows at once, so nobody waits for the service.
    if (order.do === 'size' || (order.do === 'off' && !order.now)) return null;
    if (order.do !== 'off' || renter.state.unread) renter.asks();
    let calm = () => {};
    await Promise.race([Promise.all([renter.answers(), readsAreas()]), new Promise<void>((resolve) => { calm = clock.ring(SERVICE_MS, resolve); })]);
    calm();
    return null;
  }
  async function ordersNow(from: Name, order: RentOrder): Promise<Refusal | null> {
    if (isClosed) return no('not-kept');
    if (holding.beside.has(CHANGE) && (order.do === 'limit' || order.do === 'size')) { await looksAtFile(); if (!await settles()) return no('not-kept'); }
    const { limits, stopped } = renter.state;
    if (order.do === 'limit' && order.key === null && (await serviceKey() === null || stopped?.why === 'refuses-key')) return no('needs-key');
    if ((order.do === 'on' || order.do === 'size') && !limits) return no('no-limit');
    if (order.do !== 'off') { const may = await toWrite(); if (may === 'computers-not-there' || may === 'computers-unread') return no(may); }
    if (order.do === 'limit' && order.key !== null) { const kept = await writesKey(order.key); if (kept !== 'kept') return notOrdered(kept === 'no-room' ? kept : 'fault'); }
    // Whoever says it says so for good, also when it was so already.
    const to: Readonly<Record<string, SettingValue>> = order.do === 'limit' ? { 'rent.day': order.day / DOLLAR, 'rent.month': order.month / DOLLAR } : order.do === 'size' ? { 'rent.most': order.most } : { 'rent.on': order.do === 'on' };
    const next = Object.fromEntries(Object.keys(to).map((key) => [key, []]));
    let refused: Refusal | null = null;
    const does = async (beside: Beside | undefined): Promise<NotSet | null> => {
      let wrote: Awaited<ReturnType<typeof writesRented>> = NOTHING_WRITTEN;
      if (order.do !== 'off') {
        wrote = await writesRented(order.do === 'size' ? { most: order.most } : order.do === 'limit' ? { day: order.day / DOLLAR, month: order.month / DOLLAR } : {}, order.do === 'on');
        if (typeof wrote === 'string') { refused = no(wrote); return 'not-kept'; }
        await tunes();
      }
      const how = await renter.order(order.do === 'limit' ? { do: order.do, limits: { day: order.day, month: order.month } } : order, beside);
      if (how === 'kept') return null;
      const isBack = await wrote.takesBack();
      refused = isBack ? notOrdered(how) : no('rent-fault');
      return isBack ? 'not-kept' : 'may-still-hold';
    };
    const how = order.do === 'on' || order.do === 'off' ? await does(besideEnds(next)) : await asOne(to, next, does);
    if (how) return refused ?? no('not-kept');
    await rentsAsSaid(order.do === 'limit' ? ['day', 'month'] : order.do === 'size' ? ['most'] : []);
    // The service hears of it now, and not with the next look at the clock.
    await renter.tick();
    const names = order.do === 'on' || order.do === 'off' ? namesOf('rent.on') : order.do === 'size' ? namesOf('rent.most') : [...namesOf('rent.day'), ...namesOf('rent.month')];
    await writesSettings((name) => names.includes(name) ? { by: 'person', on: from, from: null } : endedBy(name));
    return null;
  }
  const seesOneOf = ({ areas: sees }: ReturnType<typeof seesOf>, areas: readonly (Name | null)[]) => sees === 'all' || areas.some((area) => area !== null && sees.includes(area));
  const isSeen = (from: Name, { name, facts }: InLine) => name === from || seesOneOf(seesOf(from), facts.areas ?? []);
  /** Those that are just leaving. What such a one says meanwhile would bring it back. */
  const leaving = new Set<Name>();
  const hasLeft = (from: Name) => !isRentedName(from) && (leaving.has(from) || !keyed.has(from));
  async function leaves(from: Name, { of }: Leave): Promise<Refusal | Done> {
    const name = of ?? from;
    const its = holding.state.computers.find((one) => one.name === name);
    if (isRentedName(name) || (name !== from && !(its ? isSeen(from, its) : seesOf(from).steers && keyed.has(name)))) return no('unknown-computer');
    if (name !== from && !seesOf(from).steers) return no('may-not-steer');
    if (name === self()) return no('keeps-queue');
    leaving.add(name);
    try {
      const asked = name === from ? 'there' : 'at-queue';
      const stays = mayNotLeave(holding.state, name, asked, moment(), settings());
      if (stays) return stays === 'has-jobs' ? { refused: stays, jobs: jobsWith(holding.state, name, asked).length } : no(stays);
      // With its key it would be back with its next look. Without its key nothing else can bring it back, so that goes first.
      if (await keyed.drops(name) !== 'gone') return no('not-kept');
      const out = ({ computers }: Line) => computers.filter(({ outs }) => outs.length);
      // Once it has left nobody knows any more what it may see.
      const were = out(holding.state).map((one) => ({ name: one.name, shown: isSeen(from, one) ? one.name : null }));
      const refused = await move({ what: 'leaves', computer: name, asked: null });
      if (refused) return refused;
      const still = out(holding.state);
      const whom = were.filter((one) => !still.some((other) => other.name === one.name));
      return whom.length ? { whom: whom.map(({ shown }) => shown) } : 'done';
    } finally { leaving.delete(name); }
  }
  /** Of a job or a computer that this one may not see it hears that there is none. */
  function happens(from: Name, order: Exclude<Order, Leave>): Happened | Refusal {
    const sees = seesOf(from), by = sees.steers ? null : from;
    if ('which' in order) {
      const { which } = order;
      const job = holding.state.jobs.find(({ asks, number }) => 'mark' in which ? asks.mark === which.mark : number === which.number);
      return job && (job.asks.typed_on === from || seesOneOf(sees, [job.asks.area])) ? { what: order.do, mark: job.asks.mark, by } : no('unknown-job');
    }
    if (order.do === 'pause') return { what: 'pause', until: order.until, because: order.because, by };
    if (order.do === 'go-on') return { what: 'go-on', by };
    if (order.do === 'project-first') return { what: 'project-first', project: order.project, until: order.until, ends: order.ends, by, typed_on: from, lies_here: order.lies_here };
    const of = order.of ?? { itself: from };
    if (!meant(holding.state, of).some((one) => isSeen(from, one))) return no('unknown-computer');
    if (order.do === 'avoid') { const { do: what, ...its } = order; return { what, ...its, by, typed_on: from }; }
    if (order.do === 'avoid-ends') { const { do: what, ...its } = order; return { what, ...its, by }; }
    if (order.do === 'mode') return { what: 'mode', of: order.of, is: order.is, until: order.until, by };
    if (order.do === 'in') return { what: 'in', of, as: order.as, by };
    return { what: 'out', of, by, out: { until: order.until, because: order.because, as: order.as } };
  }

  /** What the line could not keep when the code was refused is said to it again. */
  async function refuses(): Promise<void> {
    for (const [mark, { because }] of closed) {
      const job = because && jobOf(holding.state, mark);
      if (job && !job.over && job.refused === null) await move({ what: 'code-refused', mark, because });
    }
  }
  /** Runs of which nothing is left here. */
  const left = new Set<Mark>();
  /** Runs of clients that may have left something here. A job can leave the line before its output does. */
  const ofClients = new Set<Mark>();
  /** Lets go of a result that everybody has, and says whether nothing of it is left. Before that nobody new may be given it, and somebody may have been just now. */
  async function letsGo(run: Mark, inLine: boolean, isFree: (run: Mark) => boolean): Promise<boolean> {
    if (!isFree(run) || (inLine && await move({ what: 'let-go', run })) || !isFree(run)) return false;
    await inTurn(`run ${run}`, () => shelf.drop(`runs/${run}`));
    const drops = [...holding.beside.keys()].filter((name) => name.split(' ')[1] === run);
    for (const one of new Set(drops.flatMap((name) => name.startsWith('file ') ? lies<FileKept>(name)?.of?.run ?? [] : []))) await inTurn(`run ${one}`, () => shelf.drop(`runs/${one}`));
    return !drops.length || await holding.keep({ drops }) === 'kept';
  }
  /** What the files of each run take that is home. No more come then, so each is measured once. */
  const weighed = new Map<Mark, number>();
  async function takes(run: Mark): Promise<number> {
    const known = weighed.get(run);
    if (known !== undefined) return known;
    const rows = [...holding.beside.keys()].flatMap((name) => name.startsWith(`file ${run} `) ? lies<FileKept>(name) ?? [] : []);
    const sizes = await Promise.all([...new Set(rows.map(liesAt))].map(async (name) => { const one = await shelf.get(name); return one === 'nothing' ? 0 : one.size; }));
    const bytes = sizes.reduce((sum, one) => sum + one, 0);
    weighed.set(run, bytes);
    return bytes;
  }
  /** Files that are home stay only for whoever types the same once more, so they may take no more than this, and nothing while the disk has little room. Output alone is small, and stays its day. */
  async function fits(): Promise<void> {
    const kept = new Set([...holding.beside.keys()].flatMap((name) => { const [what, run] = name.split(' '); return what === 'file' ? [run] : []; }));
    for (const all of [asked, weighed]) for (const run of all.keys()) if (!kept.has(run) && !ofClients.has(run) && !holding.state.jobs.some((job) => readBy(job, run) === 'goes on')) all.delete(run);
    const home = new Map<Mark, number>(), waits = new Set<Mark>();
    for (const job of holding.state.jobs) {
      const run = job.over && readIn(job.over);
      if (!run || !kept.has(run)) continue;
      const { over_at } = job;
      if (isWith(job, run)) home.set(run, Math.max(home.get(run) ?? 0, over_at ?? 0)); else waits.add(run);
    }
    for (const run of waits) home.delete(run);
    if (!home.size) return;
    const most = ((await shelf.free()) ?? Infinity) < TIGHT_ROOM ? 0 : RESULTS_BYTES_MOST;
    let bytes = 0;
    for (const run of home.keys()) bytes += await takes(run);
    for (const [run] of [...home].toSorted(([, one], [, other]) => one - other)) {
      if (bytes <= most) return;
      const its = await takes(run);
      if (its > 0 && await letsGo(run, true, isHome)) bytes -= its;
    }
  }
  /** Lets go of the code of a client whose jobs are over, and of a result that everybody has. */
  async function forgets(): Promise<void> {
    const clients = holding.state.jobs.filter(({ asks }) => asks.client);
    const inLine = new Set(clients.flatMap((job) => [...runsOf(job).map((one) => one.run), ...job.split ? [job.split.run] : [], ...job.over && 'run' in job.over ? [job.over.run] : []]));
    for (const run of inLine) if (!left.has(run)) ofClients.add(run);
    for (const run of ofClients) if (await letsGo(run, inLine.has(run), isHome)) { left.add(run); ofClients.delete(run); }
    for (const job of clients) {
      const { mark } = job.asks;
      const its = job.over ? lies<Kept>(beside.work(mark)) : undefined;
      const { place } = its ?? {};
      if (its && (!place || await empties(place, async () => { await store.drop(place); await shelf.drop(packagesOf(place)); }))) await holding.keep({ drops: [beside.work(mark)] });
    }
  }
  /** Lets go of what no job of the line needs any more. A job leaves the line a day after its end. */
  async function tidy(): Promise<void> {
    const { jobs } = holding.state;
    const runs = new Set(jobs.flatMap((job): readonly string[] => [...runsOf(job).map(({ run }) => run), ...job.split ? [job.split.run] : [], ...job.over && 'run' in job.over ? [job.over.run] : []]));
    const drops = [...holding.beside.keys()].filter((name) => { const [what, of = ''] = name.split(' '); return what === RENT || what === SET || what === GOOD || what === COMPARED || what === ENDS || what === CHANGE ? false : what === 'work' ? !jobs.some(({ asks }) => asks.mark === of) : !runs.has(of); });
    if (drops.length) await holding.keep({ drops });
    // After a lost state it may be of a job that somebody will still tell of.
    const isPast = (changed: number, most = DAY_MS) => clock.now() - changed > most;
    const stays = (place: string) => isOfClient(place) ? DAY_MS : STAYS_MS;
    for (const { name, changed } of await shelf.list('runs')) if (!runs.has(name) && isPast(changed)) await shelf.drop(`runs/${name}`);
    for (const mark of closed.keys()) if (!jobs.some(({ asks }) => asks.mark === mark)) closed.delete(mark);
    for (const run of left) if (!runs.has(run)) left.delete(run);
    for (const { store: place, used, parts } of await store.list()) if (isFull || parts >= PARTS_MOST || isPast(used, stays(place))) await empties(place, () => store.drop(place));
    await store.tidy(clock.now() - READY_MS);
    for (const { name: of } of await shelf.list('packages')) if (isMark(of)) for (const { name, changed } of await shelf.list(packagesOf(of))) {
      const place = `${packagesOf(of)}/${name}`;
      if (isFull || isPast(changed, stays(of))) await empties(of, () => shelf.drop(place), () => !isUsed((its) => packagesAt(its) === place) && ![...brings].some((one) => one.place === of));
    }
  }
  /** The first round comes at once: a job can have left the line while nobody was here. */
  let [tidied, read] = [-Infinity, -Infinity];
  async function tidyNow(): Promise<void> {
    if (clock.awake() - tidied < (isFull ? MINUTE_MS : TIDY_MS)) return;
    tidied = clock.awake();
    await tidy();
    isFull = false;
  }

  const done = holding.state.jobs.filter((job) => !job.share && isDone(job));
  const known = new Set(done.length ? (await record.since(Math.min(...done.map(({ over_at }) => over_at ?? 0)) - DAY_MS)).map(({ job }) => `${job}`) : []);
  owed = [...done.filter(({ number }) => !known.has(number)).map((job) => ({ job, usual: usualOf(holding.state, job), ...job.split && { shares: sharesOf(holding.state, job) } })), ...owed];
  await writeOwed();
  const looksAtFile = async () => { await makes(); await tunes(); await rentsAsSaid(); await keepsGood(); };
  await looksAtFile(); await endsDue();
  return {
    answers, rentedKey: (name) => renter.keyOf(name),
    async tick() {
      await inTurn(SET, async () => { await looksAtFile(); await endsDue(); });
      if (renter.state.limits && clock.awake() - read >= (cards ? TIDY_MS : MINUTE_MS)) { read = clock.awake(); void readsAreas(); }
      await movesKey();
      if (await renter.tick() === 'another-holder') isOver = true;
      await move({ what: 'time' }); await writeOwed(); await writesSettings();
      if (isNews) { isNews = false; for (const { name } of holding.state.computers) { const its = JSON.stringify(saidOf(name)); if (its !== (heard.get(name) ?? '{}')) stir(name, 'tells'); heard.set(name, its); } }
      for (const { split, over, asks: { mark } } of holding.state.jobs) if (split && !over) await gathers(mark);
      await refuses(); await forgets(); await fits();
      await tidyNow();
      return isOver ? 'another-holder' : 'goes on';
    },
    // A change under way goes to its end, and whatever waits behind it is refused.
    close: () => inTurn(SET, async () => { isClosed = true; await holding.close(); }),
  };
}

export type WrongHere = Wrong | Keys['wrong'][number] | { readonly file: 'computer.json' | 'keys'; readonly why: Extract<Computer, string> | NoKey };
export type AtDoor = Omit<Around, 'expects' | 'judge' | 'self' | 'keyed'> & {
  readonly wire: Wire;
  /** The door for whoever sits at this computer. It opens for orders about renting and to let go of a computer, also when `computer.json` names no queue. */
  readonly here: Here;
  /** The disk and the cards of the computer on which this runs, for whoever looks at code. Its name counts when `computer.json` says none. */
  readonly code: Pick<Parameters<typeof judgeBy>[0], 'folder' | 'here'> & { cards(secrets: readonly WholePath[]): Parameters<typeof judgeBy>[0]['cards'] };
  /** `computer.json`, the same file that the receiver on this computer reads. Whoever has a key in the folder `keys_in` gets an answer, and nobody else. Both are read again with each tick. */
  readonly computer: SettingsFile; readonly keys: KeyFiles; readonly keys_in: WholePath;
};
/** Keeps the queue until somebody closes it, or another program has taken the line. */
export async function queue({ wire, here, computer, keys, keys_in, code, ...around }: AtDoor): Promise<{ close(): Promise<void>; readonly over: Promise<'another-holder'>; readonly computers: readonly Name[]; readonly wrong: readonly WrongHere[] } | Exclude<Awaited<ReturnType<typeof holdLine>>, AtLine> | 'could not ask'> {
  const { clock, chance } = around;
  let open: OpenWire | undefined;
  let its = COMPUTER_DEFAULTS;
  let known: Keys['keys'] = new Map();
  const inTurn = turns();
  /** What is wrong with the file and the keys. Of a wrong file the last good one holds. A folder of keys that cannot be used lets nobody in. */
  async function reads(): Promise<readonly WrongHere[]> {
    const said = await computer.read();
    const now = said === 'could not ask' ? 'wrong-file' : readComputer(said === 'absent' ? said : said.text, code.here.home, its);
    if (typeof now !== 'string') its = now.settings;
    const all = await inTurn('keys', async () => { const lie = await keys.all(keys_in); known = typeof lie === 'string' ? new Map() : lie.keys; return lie; });
    return [...typeof now === 'string' ? [{ file: 'computer.json', why: now } as const] : now.wrong, ...typeof all === 'string' ? [{ file: 'keys', why: all } as const] : all.wrong];
  }
  const wrong = await reads();
  const computers = [...known.keys()].filter(isName);
  let asked: Promise<Judge | 'could not ask'> | undefined;
  let until = Infinity;
  const judge = () => {
    if (asked && clock.awake() < until) return asked;
    until = Infinity;
    asked = judgeBy({ folder: code.folder, cards: code.cards(its.secret_files), clock, here: code.here }).then((said) => { until = said === 'could not ask' ? 0 : clock.awake() + JUDGES_MS; return said; });
    return asked;
  };
  const self = () => its.name ?? code.here.name;
  const keyed: Around['keyed'] = {
    has: (name) => known.has(name),
    drops: (name) => inTurn('keys', async () => {
      const how = await keys.drop(keys_in, name);
      if (how === 'gone') known = new Map([...known].filter(([one]) => one !== name));
      return how;
    }),
  };
  const held = await holdLine({ ...around, judge, self, keyed, expects: computers }, (of, what) => open?.stir(of, what));
  if (typeof held === 'string') return held;
  const keyFor = (name: string) => {
    if (!isName(name) || !isRentedName(name)) return known.get(name);
    const key = held.rentedKey(name);
    return key && { bytes: () => key };
  };
  const opened = await openWire(wire, clock, chance, keyFor, held.answers);
  if (opened === 'could not ask') { await held.close(); return opened; }
  open = opened;
  const no = async () => ({ refused: 'may-not-steer' } as const);
  const door = await openHere(here, clock, { handIn: no, follow: no, order: (order) => order.do === 'leave' ? held.answers.order(self(), order) : no(), red: no, report: no, guard: no, guardEnded: no, makeWay: no, settings: (order) => held.answers.settings(self(), order), rent: (order) => held.answers.rent(self(), order),
    async status() { const came = await held.answers.status(self()); return 'refused' in came ? came : { ...came, own: [], trouble: null, waits_to_change: false }; },
  })
    .catch(() => { /* A full disk can keep it shut, and the queue does all its other work without it. */ return 'could not ask' as const; });
  const over = Promise.withResolvers<'another-holder'>();
  let calm = () => {};
  const shut = () => { open = undefined; calm(); opened.close(); if (door !== 'could not ask') door(); };
  const waits = () => {
    calm = clock.ring(TICK_MS, () => void reads().then(() => held.tick()).then((how) => {
      if (how === 'another-holder') { shut(); over.resolve(how); } else if (open) waits();
    }));
  };
  waits();
  return { computers, wrong, over: over.promise, async close() { shut(); await held.close(); } };
}

export type Starts = { readonly folder: WholePath; readonly line: WholePath; readonly tuning: WholePath; readonly computers: WholePath; readonly moved: WholePath; readonly computer: WholePath; readonly keys_in: WholePath; readonly service_key: WholePath; readonly host: string; readonly port: number; readonly system: Name };
/**
 * What the program was started with: the folder of what it keeps, and the address and the port of its door. What a person writes lies in
 * the same place as on every other computer, below `home`. `system` is what the system calls this computer.
 */
export function startsWith([folder = '', host = '', port = '', ...more]: readonly string[], home: WholePath, called: string): Starts | 'wrong arguments' {
  const [line, tuning, computers, moved, computer, keys_in, service_key, system] = [`${folder}/line`, `${home}/.oma/engine-room/config/tuning.json`, `${home}/.oma/engine-room/config/computers.json`, `${home}/.oma/engine-room/config/computers.made.json`, `${home}/.oma/engine-room/config/computer.json`, `${home}/.oma/engine-room/config/keys`, `${home}/.oma/engine-room/config/boat-key`, called.split('.')[0] || 'this computer'];
  if (!isWholePath(folder) || !isWholePath(line) || !isWholePath(tuning) || !isWholePath(computers) || !isWholePath(moved) || !isWholePath(computer) || !isWholePath(keys_in) || !isWholePath(service_key) || !host || !/^\d{1,5}$/.test(port) || +port > 65_535 || !isName(system) || more.length) return 'wrong arguments';
  return { folder, line, host, port: +port, system, tuning, computers, moved, computer, keys_in, service_key };
}
