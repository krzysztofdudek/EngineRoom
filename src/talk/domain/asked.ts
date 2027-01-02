// What is asked beside handing in and looking: to steer, to fetch and to bring.
import { isCommitNumber, isFileName, isMark, isName, isServiceKey, type CommitNumber, type FileName, type Mark, type Name, type ServiceKey } from '../../shared/domain/texts.ts';
import { MODES, type Mode } from '../../line/offers.ts';
import type { Also } from '../../shared/domain/together.ts';
import { amount, count, either, listOf, oneOf, orNull, record, text, withLater, yesOrNo, type Read } from './fields.ts';
import { readFiles, readWhich, type Files, type Piece, type Which } from './told.ts';

/** What a person types to steer. `of` names a computer or a group, and is `null` for the computer where it was typed. */
export type Order =
  | { readonly do: 'cancel' | 'first'; readonly which: Which }
  /** `until` is a moment of the wall clock. `as` is the program that does it, and it ends only its own. A person has none, and ends all. */
  | { readonly do: 'out'; readonly of: Name | null; readonly until: number | null; readonly as: Name | null; readonly because: Name | null }
  | { readonly do: 'in'; readonly of: Name | null; readonly as: Name | null }
  /** A computer leaves the queue for good. Its own person says so there, or somebody at the queue of one that is silent. */
  | { readonly do: 'leave'; readonly of: Name | null }
  | ByHand;
/** What holds for a while on the word of a person: a pause of all work, how much of a processor jobs may use, which project goes first, and which one keeps off a computer. `is`: `null` ends the word. */
export type ByHand =
  | { readonly do: 'pause'; readonly until: number | null; readonly because: Name | null }
  | { readonly do: 'go-on' }
  | { readonly do: 'mode'; readonly of: Name; readonly is: Mode | null; readonly until: number | null }
  /** `ends`: it goes first no more. `lies_here`: it was typed in the code of that project. */
  | { readonly do: 'project-first'; readonly project: Name; readonly until: number | null; readonly ends: boolean; readonly lies_here: boolean }
  /** `of`: a computer, or a group for all of it. `anyway`: also when no other computer could run the jobs of that project. */
  | { readonly do: 'avoid'; readonly of: Name; readonly project: Name; readonly until: number; readonly because: Name; readonly anyway: boolean; readonly lies_here: boolean }
  | { readonly do: 'avoid-ends'; readonly of: Name; readonly project: Name; readonly lies_here: boolean };
export const isByHand = (order: Order): order is ByHand => order.do === 'pause' || order.do === 'go-on' || order.do === 'mode' || order.do === 'project-first' || order.do === 'avoid' || order.do === 'avoid-ends';
export type OutOrIn = Extract<Order, { readonly do: 'out' | 'in' }>;
export type Leave = Extract<Order, { readonly do: 'leave' }>;

/** What a person types about rented computers. */
export type RentOrder =
  /** Money in millionths of a dollar. The key of the renting service comes along when the queue has said that it needs one. */
  | { readonly do: 'limit'; readonly day: number; readonly month: number; readonly key: ServiceKey | null }
  /** `until` is a moment of the wall clock. */
  | { readonly do: 'on'; readonly until: number | null }
  /** `now`: their jobs go back into the queue. */
  | { readonly do: 'off'; readonly now: boolean }
  /** So many rented computers at once. */
  | { readonly do: 'size'; readonly most: number };

/** What a setting can be: a number, a switch or one of a few words. Money is in dollars there, as people type it. */
export type SettingValue = number | boolean | Name;
/** One setting to change. `value`: `null` puts back what holds without a word. `until` is a moment of the wall clock. `was`: only while this holds. `tries`: nothing changes. `through`: what the program calls itself that asks. */
export type SettingOrder = { readonly id: Name; readonly of: Name | null; readonly value: SettingValue | null; readonly until: number | null; readonly was: SettingValue | null; readonly tries: boolean; readonly through: Name | null };
/**
 * The same only while that value holds until that moment, or for good with `null`. It has no `was`, so that a queue that would pass over
 * the moment refuses the order and does not make the end of a limit go away.
 */
export type SettingHeld = Omit<SettingOrder, 'was'> & { readonly held: { readonly value: SettingValue; readonly until: number | null } };
/** What is wanted of one of them, without all that is said once for several. */
export type SettingWish = Pick<SettingOrder, 'id' | 'of' | 'value' | 'was'> | Pick<SettingHeld, 'id' | 'of' | 'value' | 'held'>;
/** What would follow if all of these were set as one change. Nothing changes. */
export type SettingsTried = { readonly together: readonly SettingWish[]; readonly until: number | null };
export type SettingAsked = SettingOrder | SettingHeld | SettingsTried;

/** What a person types about the guard of this computer. `only-says`: it notes what it would end, and ends nothing. Nothing: it only asks. */
export type GuardOrder = 'on' | 'only-says' | 'off' | null;

/** More than anybody rents, so a slip of the finger is caught. */
export const SIZE_MOST = 100;
/** A list with something in it. */
const someOf = <T>(read: Read<T>): Read<readonly T[]> => (some) => { const all = listOf(read)(some); return all?.length ? all : undefined; };
const size: Read<number> = (some) => { const its = count(some); return its !== undefined && its <= SIZE_MOST ? its : undefined; };

export type Parcel = 'code' | 'packages';
/** The queue has kept the job. `wants` is what it lacks of its code, and `has` are commits of that store which need not come along. */
export type Kept = { readonly number: Name; readonly wants: readonly Parcel[]; readonly has: readonly CommitNumber[] };
/** One of the two that come with a job, for `mark`. */
export type CodeUp = { readonly mark: Mark; readonly what: Parcel };
export type CodeDown = CodeUp & { readonly has: readonly CommitNumber[] };
/** A piece of the output of a run. */
export type OutputUp = Piece & { readonly mark: Mark };
export type OutputDown = { readonly mark: Mark; readonly run: Mark; readonly at: number };
/** Nothing comes after the end. Before it the run may still print. */
export type AllPrinted = { readonly printed: number; readonly files: Files | null };
/** One file of a result, packed with gzip. `nth` counts from 0. `length` is that of the unpacked file, and `runs` whether it can be run. Those in `also` have the next numbers, and their bytes come behind it. `several`: whoever sends it could send more at once. */
export type FileUp = { readonly also?: readonly Also[]; readonly several?: boolean; readonly mark: Mark; readonly run: Mark; readonly nth: number; readonly name: FileName; readonly length: number; readonly runs: boolean };
/** `several`: whoever asks takes the files behind it too, as many as go together. A queue that does not know the word sends one. */
export type FileDown = { readonly several?: boolean; readonly mark: Mark; readonly run: Mark; readonly nth: number };

const mark = text(isMark), name = text(isName), of = orNull(name), has = listOf(text(isCommitNumber));
export const readOutOrIn: Read<OutOrIn> = either(
  record<Extract<Order, { do: 'out' }>>({ do: oneOf('out'), of, until: orNull(amount), as: orNull(name), because: orNull(name) }),
  record<Extract<Order, { do: 'in' }>>({ do: oneOf('in'), of, as: orNull(name) }),
);
export const readOrder: Read<Order> = either(record<{ readonly do: 'cancel' | 'first'; readonly which: Which }>({ do: oneOf('cancel', 'first'), which: readWhich }), readOutOrIn, record<Leave>({ do: oneOf('leave'), of }),
  record<Extract<Order, { do: 'pause' }>>({ do: oneOf('pause'), until: orNull(amount), because: orNull(name) }), record<Extract<Order, { do: 'go-on' }>>({ do: oneOf('go-on') }),
  record<Extract<Order, { do: 'mode' }>>({ do: oneOf('mode'), of: name, is: orNull(oneOf(...MODES)), until: orNull(amount) }),
  record<Extract<Order, { do: 'project-first' }>>({ do: oneOf('project-first'), project: name, until: orNull(amount), ends: yesOrNo, lies_here: yesOrNo }),
  record<Extract<Order, { do: 'avoid' }>>({ do: oneOf('avoid'), of: name, project: name, until: amount, because: name, anyway: yesOrNo, lies_here: yesOrNo }),
  record<Extract<Order, { do: 'avoid-ends' }>>({ do: oneOf('avoid-ends'), of: name, project: name, lies_here: yesOrNo }));
export const readRentOrder: Read<RentOrder> = either(
  record<Extract<RentOrder, { do: 'limit' }>>({ do: oneOf('limit'), day: count, month: count, key: orNull(text(isServiceKey)) }),
  record<Extract<RentOrder, { do: 'on' }>>({ do: oneOf('on'), until: orNull(amount) }),
  record<Extract<RentOrder, { do: 'off' }>>({ do: oneOf('off'), now: yesOrNo }),
  record<Extract<RentOrder, { do: 'size' }>>({ do: oneOf('size'), most: size }),
);
const settingValue: Read<SettingValue> = either(amount, yesOrNo, name);
const wanted = { id: name, of, value: orNull(settingValue) }, was = { was: orNull(settingValue) };
const held = { held: record<SettingHeld['held']>({ value: settingValue, until: orNull(amount) }) };
const how = { until: orNull(amount), tries: yesOrNo, through: orNull(name) };
const readWish: Read<SettingWish> = either(record<Extract<SettingWish, { was: unknown }>>({ ...wanted, ...was }), record<Extract<SettingWish, { held: unknown }>>({ ...wanted, ...held }));
export const readSettingAsked: Read<SettingAsked> = either(record<SettingOrder>({ ...wanted, ...was, ...how }), record<SettingHeld>({ ...wanted, ...held, ...how }),
  record<SettingsTried>({ together: someOf(readWish), until: orNull(amount) }));
export const readGuardOrder: Read<GuardOrder> = orNull(oneOf('on', 'only-says', 'off'));
const what = oneOf('code', 'packages');
export const readKept = record<Kept>({ number: name, wants: listOf(what), has });
export const readCodeUp = record<CodeUp>({ mark, what });
export const readCodeDown = record<CodeDown>({ mark, what, has });
export const readOutputUp = record<OutputUp>({ mark, run: mark, from: oneOf('out', 'err', 'prepare', 'programs', 'files'), at: count });
export const readOutputDown = record<OutputDown>({ mark, run: mark, at: count });
export const readAllPrinted = record<AllPrinted>({ printed: count, files: orNull(readFiles) });
const file = { name: text(isFileName), length: count, runs: yesOrNo };
export const readFileUp: Read<FileUp> = withLater(record<Omit<FileUp, 'also' | 'several'>>({ mark, run: mark, nth: count, ...file }), { also: listOf(record<Also>({ ...file, size: count })), several: yesOrNo });
export const readFileDown: Read<FileDown> = withLater(record<Omit<FileDown, 'several'>>({ mark, run: mark, nth: count }), { several: yesOrNo });
