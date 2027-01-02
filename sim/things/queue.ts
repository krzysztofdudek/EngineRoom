// The program that keeps the queue on an invented computer, and plain computers that ask it: each types jobs, runs what it is told
// to, and reads what its own jobs print. They are simpler than a receiver, and say everything again until they have an answer.
import { holdLine, queue, startsWith, type Around, type AtDoor } from '../../src/apps/queue.ts';
import type { Judge } from '../../src/code/offers.ts';
import type { Facts } from '../../src/line/offers.ts';
import { isMark, isName, type FileName, type Mark, type Name, type ServiceKey, type WholePath } from '../../src/shared/domain/texts.ts';
import { asksOf, forQueue, toQueue, type AllPrinted, type Ended, type FileUp, type HandIn, type Kept, type KeyFiles, type Look, type No, type OpenWire, type Refusal, type ToComputer, type Work } from '../../src/talk/offers.ts';
import { keysOf } from '../../src/talk/domain/key.ts';
import { cardsIn } from '../ports/code/cards.ts';
import { folderOn } from '../ports/code/folder.ts';
import { keysFrom } from '../ports/shared/chance.ts';
import { clockOf } from '../ports/shared/clock.ts';
import { shelfForState } from '../ports/shared/keeper.ts';
import { inventedShelf } from '../ports/shared/shelf.ts';
import { inventedStore } from '../ports/shared/store.ts';
import { inventedDoorway } from '../ports/talk/here.ts';
import { inventedSettings } from '../ports/talk/settings.ts';
import { inventedNetwork } from '../ports/talk/wire.ts';
import { inventedRecord } from '../ports/telling/record.ts';
import { chanceOf } from './chance.ts';
import type { Clock } from './clock.ts';
import { invented } from '../ports/rent/renting.ts';
import { inventedServiceKey } from '../ports/rent/service-key.ts';
import { given } from '../worlds/one-job.ts';
import { personOf } from './person.ts';
import { allOf, inPieces } from './talking.ts';
import type { Ways } from './way.ts';

/** The invented renting service lets in nobody else. */
export const SERVICE_KEY = 'service-key-EXAMPLE' as ServiceKey;
/** Where a queue is kept: its disk and its door stay when the program goes. */
export function placeForQueue(clock: Clock, { expects = [], self = null, cut, real, service = invented({ now: clock.now }) }: { /** A store on this disk in place of the invented one, and who looks at what it takes. */ readonly real?: Pick<Around, 'store' | 'judge'>; readonly expects?: readonly Name[]; readonly self?: Name | null; readonly cut?: (most: number) => number; readonly service?: ReturnType<typeof invented> } = {}) {
  const port = clockOf(clock);
  const [state, shelf, store, record, net] = [shelfForState(), inventedShelf(clock.now), inventedStore(clock.now), inventedRecord(), inventedNetwork(clock, cut)];
  const doorway = inventedDoorway({ clock });
  let begins = 0;
  let judge: Around['judge'] = async () => ({ rented: [], letsRent: () => true, letsRentNow: async () => true, rules: given(isMark, 'none'), looks: async () => 'may leave' });
  const starts = startsWith(['/home/alice/.oma/engine-room/data/queue', '127.0.0.1', '4600'], '/home/alice' as WholePath, 'gable.example');
  if (starts === 'wrong arguments') throw new Error(starts);
  const [KEYS, COMPUTER, TUNING] = ['keys', 'computer.json', 'tuning.json'].map((name) => `/home/alice/.oma/engine-room/config/${name}`) as [WholePath, WholePath, WholePath];
  const service_key = inventedServiceKey();
  const files = new Map<WholePath, string>();
  let [hasKeys, isFixed, isLocked] = [true, false, false];
  /** What somebody writes by hand once the file was read so many times more. */
  let byHand: { readonly written: string; after: number } | null = null;
  const reads = (path: WholePath) => { const now = files.get(path) ?? 'absent'; if (path === starts.computers && byHand && (byHand.after -= 1) === 0) { files.set(path, byHand.written); byHand = null; } return now; };
  /** The next writes of the queue into its state and `computers.json`, counted. `stops`: the program is gone right after so many. `fails`: the one after them fails, and `full`: all after them. */
  let writes: { left: number; readonly then: 'stops' | 'fails' | 'full' } | null = null;
  let isGone = { now: false };
  let release = given(isName, '1.0.0');
  const logged: object[] = [];
  const counts = async <T>(program: typeof isGone, does: () => Promise<T>, gone: T, failed: T): Promise<T> => {
    if (program.now) return gone;
    if (!writes) return does();
    if (writes.left > 0) { writes.left -= 1; return does(); }
    if (writes.then === 'stops') { program.now = true; return gone; }
    if (writes.then === 'fails') writes = null;
    return failed;
  };
  const counted = (program: typeof isGone): Around['keeper'] => ({ async open() {
    const kept = await state.keeper.open();
    return typeof kept === 'string' ? kept : { ...kept, keep: (change) => counts(program, () => kept.keep(change), 'another-holder' as const, 'no-room' as const), close: async () => { if (!program.now) await kept.close(); } };
  } });
  const countedFile = (program: typeof isGone, its: ReturnType<typeof settingsAt>): typeof its => ({ ...its, write: (text) => counts(program, () => its.write(text), 'could not ask' as const, 'could not ask' as const) });
  const settingsAt = (path: WholePath) => ({ ...inventedSettings(() => reads(path), (text) => { files.set(path, text); }), ...isLocked && { write: async () => 'could not ask' as const, make: async () => 'could not ask' as const } });
  const listed = new Set(expects);
  const keys: KeyFiles = { one: async () => 'absent', all: async (folder) => folder !== KEYS || !hasKeys ? 'absent' : keysOf([...listed].map((name) => ({ name, key: net.keyOf(name) }))), drop: async (_, name) => { if (isFixed) return 'could not ask'; listed.delete(name); return 'gone'; } };
  const renting: Around['renting'] = (key) => {
    const lets = async <T>(does: () => Promise<T>) => await key() === SERVICE_KEY ? does() : 'refuses-key';
    const { offer, ...its } = service.renting;
    return { offer, begins_from: its.begins_from, rent: (one) => lets(() => its.rent(one)), list: () => lets(its.list), end: (called) => lets(() => its.end(called)), spent: () => lets(its.spent) };
  };
  /** Those that have lost their key with their place. */
  const dropped = new Set<Name>();
  const around = (): Around => ({ renting, service_key: service_key.file, store: real?.store ?? store, judge: () => (real?.judge ?? judge)(), keeper: counted(isGone), release, says: (what) => { logged.push(what); }, clock: port, chance: keysFrom(chanceOf(begins += 1)), tuning: settingsAt(starts.tuning), computers: countedFile(isGone, settingsAt(starts.computers)), moved: settingsAt(starts.moved), expects, shelf, record, self: () => self, keyed: { has: (name) => !dropped.has(name), drops: async (name) => { dropped.add(name); return 'gone'; } } });
  /** The disk of whoever sits at the computer of the queue. Its cards lie in `/home/alice/cards`. */
  const person = personOf();
  const code: AtDoor['code'] = { folder: folderOn(person), cards: (secrets) => cardsIn(person, { areas: ['/home/alice/cards'], projects: '/home/alice/projects', secrets }), here: { name: self ?? starts.system, system: 'linux', several: true, home: '/home/alice' as WholePath, temporary: ['/tmp' as WholePath] } };
  const atDoor = (): AtDoor => { const { expects: _, judge: __, self: ___, keyed: ____, ...more } = around(); return { ...more, code, wire: net.queue, here: doorway.receiver(doorway.next()), keys, keys_in: starts.keys_in, computer: settingsAt(starts.computer) }; };
  return { person, service, service_key, state, shelf, store, record, net, around, port, /** The file of before 0.18, and the one that holds since. */ tunes(written: string) { files.set(TUNING, written); }, sets(written: string) { files.set(starts.computers, written); }, /** The same after so many looks at the file, so between two steps of the queue. */ setsAfter(after: number, written: string) { byHand = { written, after }; }, lies: (name: 'computers' | 'moved' | 'tuning') => files.get(starts[name]), removes(name: 'computers' | 'moved' | 'tuning') { files.delete(starts[name]); }, /** From its next start on the queue cannot write into the folder of its settings. */ locks(is = true) { isLocked = is; },
    /** The next program there is of this version. */
    releases(next: string) { release = given(isName, next); },
    /** What the log of the program says. */
    logged: logged as readonly object[],
    /** Lets so many writes through. Nothing counts any more with `null`. */
    afterWrites(left: number | null, then: 'stops' | 'fails' | 'full' = 'stops') { writes = left === null ? null : { left, then }; },
    /** So many of those are still let through. Nothing when the one to fail has come, or when nothing counts. */
    get lets() { return isGone.now ? null : writes?.left ?? null; },
    /** Who looks at code from now on. */
    judges(next: Judge | 'could not ask') { judge = async () => next; },
    begin: (more: Partial<AtDoor> = {}) => queue({ ...atDoor(), ...more }),
    /** For whoever types a command there. */
    here: doorway.command,
    /** Gives a computer a key at the queue, which sees it with its next tick. `writes` is for its file, and `loses` takes the whole folder of the keys away. */
    lists(name: Name) { listed.add(name); }, unlists(name: Name) { listed.delete(name); }, loses() { hasKeys = false; }, /** The disk with the keys takes no change. */ fixes() { isFixed = true; }, keyed: (): readonly Name[] => [...listed], writes(text: string) { files.set(COMPUTER, text); },
    /** The same without a connection: its answers, and what it stirs. */
    async holds(stir: OpenWire['stir'] = () => {}) {
      // Whoever was gone holds nothing any more.
      if (isGone.now) { state.vanishes(); writes = null; }
      isGone = { now: false };
      const held = await holdLine(around(), stir);
      if (typeof held === 'string') throw new Error(held);
      return held;
    } };
}
export type Place = ReturnType<typeof placeForQueue>;

/** What a job does on each computer: rests in milliseconds, what it prints, the files that it brings, and how it ends. */
export type Does = { readonly steps: readonly (number | string)[]; readonly files?: readonly (readonly [name: FileName, bytes: Uint8Array])[]; readonly exit: number };
type Doing = { readonly run: Mark; readonly mark: Mark; begun: boolean; readonly cores: number; work?: Work; code?: Uint8Array; ended?: Ended; stopped: boolean };
/** All that a command heard of its job. */
export type Heard = { readonly tells: ToComputer[]; readonly output: Map<Mark, Uint8Array>; readonly ends: Map<Mark, AllPrinted>; readonly files: Map<Mark, { readonly file: FileUp; readonly bytes: Uint8Array }[]>; readonly over: Promise<Extract<ToComputer, { tell: 'over' }>> };

type Its = Heard & { readonly ends_: (over: Extract<ToComputer, { tell: 'over' }>) => void; readonly handed: Promise<Name>; /** Hands it in and brings its code, one time after the other. */ carry(): Promise<Name> };

const REST = 1_000;
const joined = (a: Uint8Array, b: Uint8Array) => Uint8Array.from([...a, ...b]);
const isNo = (some: object | string): some is No => some === 'no answer' || (typeof some === 'object' && 'refused' in some);

export function plainComputer(place: Pick<Place, 'net' | 'port' | 'lists'>, clock: Clock, name: Name, { facts, does, ways, seed = 9, pieces = 1_000 }: { readonly facts: Facts; readonly does?: Does; readonly ways?: Ways; readonly seed?: number; readonly pieces?: number }) {
  place.lists(name);
  const queueOf = toQueue(place.net.from(name, ways), name, place.port, keysFrom(chanceOf(seed)));
  const there = new Map<Mark, Doing>();
  const jobs = new Map<Mark, Its>();
  const refusals: Refusal['refused'][] = [];
  let [isOff, changed] = [false, Promise.withResolvers<void>()];
  let its = facts;
  const changes = () => { changed.resolve(); changed = Promise.withResolvers(); };
  const rest = (long = REST) => clock.until(clock.now() + long);

  /** Asks until there is an answer. A refusal is one only when `takes` says so. */
  async function sure<T extends object | string>(ask: () => Promise<T | No>, takes: (refused: Refusal['refused']) => boolean = () => false): Promise<T | null> {
    while (!isOff) {
      const answer = await ask();
      if (!isNo(answer)) return answer;
      if (answer !== 'no answer') { refusals.push(answer.refused); if (takes(answer.refused)) return null; }
      await rest();
    }
    return new Promise(() => {});
  }
  async function runs(one: Doing): Promise<void> {
    const work = await sure(() => queueOf.work(one.mark), (refused) => refused === 'unknown-job');
    if (!work || one.stopped) return;
    one.work = work;
    const code = await sure(async () => { const came = await queueOf.codeDown({ mark: one.mark, what: 'code', has: [] }); if (isNo(came)) return came; const all = await allOf(came.bytes); return all === 'gone' ? 'no answer' : all; }, () => true);
    if (!code || one.stopped) return;
    one.code = code;
    one.begun = true;
    changes();
    let printed = new Uint8Array(0);
    let sent = 0;
    const send = async () => { while (sent < printed.length && !one.stopped) { const from = sent; const have = await sure(() => queueOf.outputUp({ mark: one.mark, run: one.run, from: 'out', at: from }, printed.subarray(from, from + pieces)), () => true); if (!have) return; sent = have.at; } };
    for (const step of does?.steps ?? []) {
      if (one.stopped) return;
      if (typeof step === 'number') await rest(step); else { printed = joined(printed, new TextEncoder().encode(step)) as Uint8Array<ArrayBuffer>; await send(); }
    }
    const files = does?.files ?? [];
    for (const [nth, [called, bytes]] of files.entries()) await sure(() => queueOf.fileUp({ mark: one.mark, run: one.run, nth, name: called, length: bytes.length, runs: false }, inPieces(bytes)), () => true);
    if (one.stopped) return;
    one.ended = { run: one.run, end: { how: 'ran', exit: does?.exit ?? 0 }, used: { core_seconds: 60, memory_mb: 900, still_seconds: null }, printed: printed.length, files: files.length ? { count: files.length } : null };
    changes();
  }
  const pulls = new Map<string, Promise<void>>();
  function reads(mark: Mark, run: Mark): Promise<void> {
    const pull = pulls.get(`${mark} ${run}`) ?? pulled(mark, run);
    pulls.set(`${mark} ${run}`, pull);
    return pull;
  }
  async function pulled(mark: Mark, run: Mark): Promise<void> {
    const heard = jobs.get(mark);
    if (!heard) return;
    let have = new Uint8Array(0);
    heard.output.set(run, have);
    for (;;) {
      const at = have.length;
      const out = await sure(() => queueOf.outputDown({ mark, run, at }), () => true);
      if (!out) return;
      if (out.what === 'printed') { have = joined(have, out.bytes) as Uint8Array<ArrayBuffer>; heard.output.set(run, have); }
      if (out.what === 'end') {
        const files = [];
        if (out.files && 'count' in out.files) for (let nth = 0; nth < out.files.count; nth += 1) {
          const came = await sure(async () => { const file = await queueOf.fileDown({ mark, run, nth }); if (isNo(file)) return file; const bytes = await allOf(file.bytes); return bytes === 'gone' ? 'no answer' : { file: file.file, bytes }; }, () => true);
          if (came) files.push(came);
        }
        heard.files.set(run, files);
        heard.ends.set(run, out);
        return;
      }
    }
  }
  /** Until the queue wants no more of it. */
  async function carries(job: HandIn, code: Uint8Array, typed_at: number): Promise<Name> {
    for (;;) {
      const kept = await sure(() => queueOf.handIn(forQueue(job, asksOf(job, name, typed_at, null)))) as Kept;
      const ups = [];
      for (const what of kept.wants) ups.push(await sure(() => queueOf.codeUp({ mark: job.mark, what }, inPieces(code)), (refused) => refused !== 'connection-ended'));
      if (ups.every((how) => how === 'kept')) return kept.number;
      await rest();
    }
  }
  const looks = (): Look => ({
    facts: its, open: [...jobs].filter(([mark]) => !overs.has(mark)).map(([mark]) => mark), highest: 0, knows: [], changes: null, had: null, meanwhile: [], ended: [...there.values()].flatMap(({ ended }) => ended ?? []),
    there: [...there.values()].filter(({ ended }) => !ended).map(({ run, mark, begun, cores }) => ({ run, mark, begun, cores, alone: false, gpu: false, most_seconds: 1_800, core_seconds: null, memory_mb: null })),
  });
  const overs = new Set<Mark>();
  function hears(tell: ToComputer): void {
    if (tell.tell === 'start') {
      if (there.has(tell.run)) return;
      const one: Doing = { run: tell.run, mark: tell.mark, begun: false, cores: tell.cores, stopped: false };
      there.set(tell.run, one);
      changes();
      void runs(one);
      return;
    }
    if (tell.tell === 'end') { const one = there.get(tell.run); if (one) { one.stopped = true; there.delete(tell.run); changes(); } return; }
    if (tell.tell === 'look-for' || tell.tell === 'what-ended' || tell.to === null) return;
    const heard = jobs.get(tell.mark);
    if (!heard) return;
    if (JSON.stringify(heard.tells.at(-1)) !== JSON.stringify(tell)) heard.tells.push(tell);
    if (tell.tell === 'hand-in' || tell.tell === 'code') void heard.carry();
    if (tell.tell === 'begun') void reads(tell.mark, tell.run);
    if (tell.tell === 'over') {
      heard.ends_(tell);
      // A job is one of the open ones until all of its result is here.
      void ('run' in tell.over ? reads(tell.mark, tell.over.run) : Promise.resolve()).then(() => { overs.add(tell.mark); changes(); });
    }
  }
  async function goes(): Promise<void> {
    while (!isOff) {
      const said = looks();
      const news = changed.promise;
      const answer = await Promise.race([queueOf.look(said), news.then(() => 'changed' as const)]);
      if (isOff) return;
      if (answer === 'changed') continue;
      if (isNo(answer)) { if (answer !== 'no answer') refusals.push(answer.refused); await rest(); continue; }
      for (const { run } of said.ended) there.delete(run);
      for (const tell of answer.tells) hears(tell);
    }
  }
  void goes();
  return {
    queue: queueOf, there, jobs, refusals,
    /** Hands a job in, brings its code when somebody wants it, and reads what becomes of it. */
    types(job: HandIn, code: Uint8Array = new Uint8Array(0), typed_at = clock.now()) {
      const { promise: over, resolve: ends_ } = Promise.withResolvers<Extract<ToComputer, { tell: 'over' }>>();
      let going: Promise<Name> | undefined;
      const carry = () => going ??= carries(job, code, typed_at).finally(() => { going = undefined; });
      const handed = carry();
      const heard: Its = { carry, tells: [], output: new Map(), ends: new Map(), files: new Map(), over, ends_, handed };
      jobs.set(job.mark, heard);
      changes();
      return heard;
    },
    is(more: Partial<Facts>) { its = { ...its, ...more }; changes(); },
    /** Its receiver is gone, and with it all that it ran. */
    falls() { isOff = true; for (const one of there.values()) one.stopped = true; changes(); },
  };
}
