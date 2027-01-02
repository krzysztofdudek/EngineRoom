// Holds renting beside the line: each step is kept first, and only then the service hears of it.
import { atRented, freeName, isRentedName, tooLargeThere, toRent, type Beside, type Holding, type Line, type Moment, type Rents, type Settings } from '../../line/offers.ts';
import { fault } from '../../shared/domain/fault.ts';
import { isMark, type Mark, type Name } from '../../shared/domain/texts.ts';
import type { Chance } from '../../shared/ports/chance.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import { NOTHING_RENTED, type Around, type Does, type Happened, type Order, type Sees, type State, type Wanting } from '../domain/state.ts';
import { AGAIN_MS, asksFor, rentsFor, step } from '../domain/step.ts';
import { rentedNow, type Rented } from '../domain/stands.ts';
import type { Phase } from '../domain/bill.ts';
import { expectedWith, mendsOf, type Expected, type Mend, type Other } from '../domain/what-if.ts';
import { read, written } from '../forms/state.ts';
import type { Renting } from '../ports/renting.ts';

export type HoldsRent = {
  readonly holding: Holding; readonly clock: Clock; readonly chance: Chance; readonly renting: Renting;
  tuning(): Wanting;
  /** Those of the line, with what this says of rented computers. */
  settings(): Settings;
  /** Which jobs of the line may go to a rented computer by the cards here. */
  lets(): Rents['lets'];
};
export type Kept = Awaited<ReturnType<Holding['keep']>>;
export type HoldingRent = {
  readonly state: State;
  /** When something in here last went wrong that nobody has foreseen. */
  readonly fault_at: number | null;
  /** What the line hears before each of its moves. */
  rents(): Rents | null;
  /** How it stands. `minutes`: the limit of a job that says none. */
  now(minutes: number): Rented | null;
  /** What a person could set otherwise so that another one comes. */
  mends(): readonly Mend[];
  /** What would follow if a person set something otherwise. Nothing changes. */
  expected(others: readonly Phase<Other>[]): Expected | null;
  /** The key of a rented computer that may speak now. */
  keyOf(name: string): Uint8Array | undefined;
  /** Has to come every few seconds. It waits for no answer of the service. */
  tick(): Promise<Kept>;
  /** `fault`: nobody knows whether it was kept. */
  order(order: Order, beside?: Beside): Promise<Kept | 'fault'>;
  /** Keeps something in one move with the state of renting, also one that had no room until now. */
  keeps(beside: Beside): Promise<Kept | 'fault'>;
  /** What was to be kept in one move with a word that holds already, and had no room yet. */
  readonly owes: Beside | null;
  /** Asks the service at once what is there and what it has cost. */
  asks(): void;
  /** All that the service was asked and has not answered. */
  answers(): Promise<void>;
};

const [STATE, KEY] = ['rent', 'rent key '];
const parsed = (text: string): unknown => { try { return JSON.parse(text); } catch (error) { if (error instanceof SyntaxError) return undefined; throw error; } };

/** The border of renting. The ordinary queue needs nothing of it, so whatever happens in here ends here, and only its moment is left. */
function borderOf(clock: Clock) {
  let fault_at: number | null = null;
  const notes = () => { try { fault_at = clock.now(); } catch { /* Without a clock there is no moment to name. */ } };
  return {
    get fault_at() { return fault_at; },
    calmly<T>(does: () => T, otherwise: T): T { try { return does(); } catch { /* Without renting the queue does its work. */ notes(); return otherwise; } },
    async calmlyDone<T, O = T>(does: () => Promise<T>, otherwise: O): Promise<T | O> { try { return await does(); } catch { /* The same. The next look begins with what was kept. */ notes(); return otherwise; } },
  };
}
type Border = ReturnType<typeof borderOf>;

export function holdRent(holds: HoldsRent): HoldingRent {
  const border = borderOf(holds.clock);
  const { calmly, calmlyDone } = border;
  const its = keepsRent(holds, border);
  return {
    get state() { return its.state; },
    get fault_at() { return border.fault_at; },
    rents: () => calmly(its.rents, null),
    now: (minutes) => calmly(() => its.now(minutes), null),
    mends: () => calmly(its.mends, []),
    expected: (others) => calmly(() => its.expected(others), null),
    keyOf: (name) => calmly(() => its.keyOf(name), undefined),
    tick: () => calmlyDone(its.tick, 'kept'),
    order: (order, beside) => calmlyDone(() => its.order(order, beside), 'fault'),
    keeps: (beside) => calmlyDone(() => its.keeps(beside), 'fault'),
    get owes() { return its.owes; },
    asks: () => calmly(its.asks, undefined),
    answers: () => calmlyDone(its.answers, undefined),
  };
}
function keepsRent({ holding, clock, chance, renting, tuning, settings, lets }: HoldsRent, { calmlyDone }: Border): Omit<HoldingRent, 'fault_at'> {
  const lay = holding.beside.get(STATE);
  const found = lay === undefined ? undefined : read(parsed(lay));
  let state: State = found ?? { ...NOTHING_RENTED, unread: lay === undefined ? null : { since: clock.now(), lists: 0 } };
  // A queue that rents nothing keeps nothing of it.
  let lies = lay === undefined ? JSON.stringify(written(NOTHING_RENTED)) : found ? lay : undefined;
  let turn: Promise<unknown> = Promise.resolve();
  const underWay = new Map<string, Promise<unknown>>();
  /** Those whose end could not be kept, and when the service was asked for it. */
  const unkept = new Map<Mark, number>();
  /** What a new one begins from, as far as it was known last. */
  let from: Name | null = null;
  const asked: Record<'list' | 'spent', number> = { list: -Infinity, spent: -Infinity };

  const around = (): Around => ({ now: clock.now(), offer: renting.offer, tuning: tuning() });
  const moment = (): Moment => ({ now: clock.now(), awake: holding.state.awake, key: '' });
  const rentsWith = (some: State) => { const its = rentsFor(some, around()); return its && { ...its, lets: lets() }; };
  const rents = () => rentsWith(state);
  const tooLarge = (line: Line) => { const { large, passed } = tooLargeThere(line); return { too_large: large, passed }; };
  const sees = (some: State = state): Sees => {
    const its: Settings = { ...settings(), rents: rentsWith(some) };
    const seen = holding.looks((line): Sees => ({
      listens: line.listens !== null, waits: toRent(line, moment(), its), rented: atRented(line, moment(), its), ...tooLarge(line), paused: line.pause !== null, taken: (names) => freeName(holding.state, names),
    // With other limits than those that hold nobody is set aside.
    }), some === state ? 'reckons' : 'supposes');
    if (!seen) throw fault('nobody can tell what the line has for rented computers');
    return seen.is;
  };
  const newMark = (): Mark => { const mark = chance.key().slice(0, 20); if (!isMark(mark)) throw fault('a new name is no mark'); return mark; };
  const keyLying = (called: Mark) => holding.beside.get(`${KEY}${called}`);
  const bytesOf = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (two) => parseInt(two, 16));

  const inTurn = <T>(does: () => Promise<T>): Promise<T> => { const mine = turn.then(does); turn = mine.then(() => undefined, () => undefined); return mine; };
  /** Asks the service, and nothing a second time while it has not answered. */
  function asks<T>(what: string, does: () => Promise<T>, then: (answer: T) => Happened): void {
    if (underWay.has(what)) return;
    underWay.set(what, calmlyDone(async () => { await happens(then(await does())); }, undefined).finally(() => underWay.delete(what)));
  }
  function says(one: Does): void {
    switch (one.do) {
      case 'rent': {
        const { called, size, goes_at, name } = one.one;
        const key = keyLying(called);
        if (key === undefined) throw fault('a computer is rented without a key');
        return asks(`rent ${called}`, () => renting.rent({ called, size, goes_at, comes_as: { name, key: () => bytesOf(key) } }), (how) => ({ what: 'rented', called, how }));
      }
      case 'longer': {
        const { called, goes_at } = one;
        const size = state.computers.find((its) => its.called === called)?.size ?? 'default';
        return asks(`longer ${called}`, () => renting.rent({ called, size, goes_at, comes_as: null }), (how) => ({ what: 'longer', called, goes_at, how }));
      }
      case 'end': return asks(`end ${one.called}`, () => renting.end(one.called), (how) => ({ what: 'ended', called: one.called, how }));
    }
  }
  /** What is to go costs money for as long as it is there, so it is ended also when the disk is full. Twice does no harm. */
  function givesBack(next: State, does: readonly Does[]): void {
    const all = new Set([...next.computers.flatMap(({ phase, called }) => phase === 'goes' ? [called] : []), ...does.flatMap((one) => one.do === 'end' ? [one.called] : [])]);
    for (const [called, at] of unkept) if (clock.awake() - at >= AGAIN_MS) unkept.delete(called);
    for (const called of all) if (!unkept.has(called)) { unkept.set(called, clock.awake()); says({ do: 'end', called }); }
  }
  let owes: Beside | null = null;
  const happens = (happened: Happened | null, beside?: Beside): Promise<Kept> => inTurn(async () => {
    const { state: next, does } = happened ? step(state, happened, around()) : { state, does: [] };
    const text = JSON.stringify(written(next));
    const more: Beside | null = beside || owes ? { puts: new Map([...owes?.puts ?? [], ...beside?.puts ?? []]), drops: [...owes?.drops ?? [], ...beside?.drops ?? []].filter((name) => !beside?.puts?.has(name)) } : null;
    if (text !== lies || more) {
      const puts = new Map([...more?.puts ?? [], [STATE, text] as const]);
      for (const one of does) if (one.do === 'rent') puts.set(`${KEY}${one.one.called}`, `${chance.key()}${chance.key()}`.slice(0, 64));
      const drops = [...more?.drops ?? [], ...[...holding.beside.keys()].filter((name) => name.startsWith(KEY) && !next.computers.some(({ called, phase }) => phase !== 'goes' && name === `${KEY}${called}`))];
      const how = await holding.keep({ puts, drops });
      if (how === 'no-room') {
        givesBack(next, does);
        // What stops renting, or says that one is gone, holds from now on and is kept as soon as there is room.
        if (happened?.what === 'ended') state = next;
        if (happened?.what === 'ordered' && happened.order.do === 'off') [state, owes] = [next, more];
      }
      if (how !== 'kept') return how;
      [lies, owes] = [text, null];
    }
    state = next;
    for (const one of does) says(one);
    return 'kept';
  });
  /** Whatever ran on one that is gone, or is to go, runs elsewhere again. */
  async function leaves(): Promise<Kept> {
    for (const { name } of holding.state.computers) {
      if (!isRentedName(name) || state.computers.some((one) => one.name === name && one.phase !== 'goes')) continue;
      const { refused } = await holding.move({ what: 'leaves', asked: null, computer: name });
      if (refused === 'no-room' || refused === 'another-holder') return refused;
    }
    return 'kept';
  }
  function looks(isDue: (what: 'list' | 'spent', every: number) => boolean): void {
    const every = asksFor(state, clock.now());
    const [awake, asked_at] = [clock.awake(), clock.now()];
    if (every && isDue('list', every.list_every)) { asked.list = awake; asks('list', () => renting.list(), (all) => ({ what: 'listed', asked_at, all })); }
    if (every && isDue('spent', every.spent_every)) { asked.spent = awake; asks('spent', () => renting.spent(), (said) => ({ what: 'spent', said })); }
  }
  return {
    get state() { return state; },
    rents,
    now: (minutes) => rentedNow(state, sees(), around(), minutes),
    mends: () => mendsOf(state, sees, around()),
    expected: (others) => expectedWith(state, others, sees, around()),
    keyOf(name) {
      const one = state.computers.find((its) => its.name === name && its.phase !== 'goes');
      const key = one && keyLying(one.called);
      return key === undefined ? undefined : bytesOf(key);
    },
    async tick() {
      if (state.limits) { const its = await renting.begins_from(); from = its === 'could not ask' ? null : its; }
      const how = await happens({ what: 'time', sees: sees(), mark: newMark(), from });
      looks((what, every) => clock.awake() - asked[what] >= every);
      return how === 'kept' ? await leaves() : how;
    },
    get owes() { return owes; },
    keeps: (beside) => happens(null, beside),
    async order(order, beside) {
      const how = await happens({ what: 'ordered', order }, beside);
      return how === 'kept' ? await leaves() : how;
    },
    asks: () => looks(() => true),
    async answers() { while (underWay.size) await Promise.all(underWay.values()); },
  };
}
