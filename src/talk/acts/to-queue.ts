import type { End } from '../../passage/offers.ts';
import { isMark, type Bytes, type Mark, type Name } from '../../shared/domain/texts.ts';
import { fault } from '../../shared/domain/fault.ts';
import type { Chance } from '../../shared/ports/chance.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { AllPrinted, CodeDown, CodeUp, FileDown, FileUp, Kept, Order, OutputDown, OutputUp, RentOrder, SettingOrder } from '../domain/asked.ts';
import { writeHandUp, type HandUp, type Work } from '../domain/handed.ts';
import type { Read } from '../domain/fields.ts';
import type { Trouble } from '../domain/key.ts';
import type { Place } from '../domain/latest.ts';
import type { Beside, HowFar, Look, ToComputer } from '../domain/said.ts';
import type { Done, Piece, Refusal } from '../domain/told.ts';
import { ANSWERS, FORM, LARGEST, QUESTIONS } from '../forms/wire.ts';
import type { Wire } from '../ports/wire.ts';
import { bytesOf, clean, gathered, hear, patient, say, within, type Heard } from './message.ts';

/** `no answer`: nobody knows whether the queue has heard it. Say it again, as it was. */
export type No = Refusal | 'no answer';
export type Output = ({ readonly what: 'printed'; readonly bytes: Uint8Array } & Piece) | ({ readonly what: 'end' } & AllPrinted) | { readonly what: 'nothing yet' };

/** Asking again changes nothing about these. A queue that answers so is as good as silent, or a job here would wait for it for ever. */
const FOR_GOOD = ['other-name', 'too-far-apart'] as const;

/** The end of a receiver. Each question goes over a connection of its own, so several can be under way. Each may be asked again. */
export type ToQueue = {
  /**
   * Says all that this computer is and has, and hears all that it has to know. After an answer the queue has kept everything that
   * was said. It comes at once when something is new, else after 20 seconds. A second one ends the first, which then has `no answer`.
   * `isTaken`: whether the caller has used every answer until now. One that it passed over is new again.
   */
  look(look: Look, isTaken?: boolean): Promise<{ readonly tells: readonly ToComputer[]; readonly beside: Beside } & HowFar | No>;
  /**
   * Milliseconds awake since the queue has last answered anything but a refusal for good, or since this end was made. After `SILENT_AFTER` it is
   * `silent`. A sleep does not count.
   */
  silentFor(): number;
  /** Why the last question had no answer, or a refusal for good. Nothing when it had one, or when nobody knows more than that there was none. */
  trouble(): Trouble | null;
  handIn(job: HandUp): Promise<Kept | No>;
  /** What a `start` needs beside itself. */
  work(mark: Mark): Promise<Work | No>;
  /** Whole or not at all. */
  codeUp(what: CodeUp, bytes: Bytes): Promise<'kept' | No>;
  /** The code is whole only when its last piece is not `gone`. No bytes when nothing is missing. */
  codeDown(what: CodeDown): Promise<{ readonly bytes: Bytes } | No>;
  /** Says how many bytes of the run the queue has now. Go on from there, whatever was sent: of a large piece only the first million bytes go. */
  outputUp(piece: OutputUp, bytes: Uint8Array): Promise<{ readonly at: number } | No>;
  /** The next piece from `at` on. It comes at once when there is one, else after 20 seconds. */
  outputDown(from: OutputDown): Promise<Output | No>;
  /** `takes several`: it is kept, and the next ones may come together. It says so only to whoever has said `several`. */
  fileUp(file: FileUp, bytes: Bytes): Promise<'kept' | 'takes several' | No>;
  fileDown(file: FileDown): Promise<{ readonly file: FileUp; readonly bytes: Bytes } | No>;
  /** One after the other, in the order in which they were given. */
  order(order: Order): Promise<Done | No>;
  /** An order takes its turn among the others. */
  rent(order: RentOrder | null): Promise<{ readonly form: Uint8Array } | No>;
  settings(order: SettingOrder | null): Promise<{ readonly form: Uint8Array } | No>;
  status(): Promise<{ readonly form: Uint8Array } | No>;
  report(since: number): Promise<{ readonly form: Uint8Array } | No>;
};
export const SILENT_AFTER = 30_000;

type Word = keyof typeof ANSWERS;
type Said = { readonly [W in Word]: NonNullable<ReturnType<(typeof ANSWERS)[W]>> };
type Came<W extends Word> = { readonly [One in W]: { readonly word: One; readonly said: Said[One]; readonly heard: Heard } }[W];

export function toQueue(wire: Wire, of: Name, clock: Clock, chance: Chance): ToQueue {
  const series = chance.key().slice(0, 16);
  if (!isMark(series)) throw fault('a key is no beginning of a mark');
  const at = { look: 0, order: 0 };
  const next = (kind: 'look' | 'order'): Place => ({ series, at: at[kind] += 1 });
  let answered = clock.awake();
  let trouble: Trouble | null = null;
  let [seen, given]: [Place | null, Place | null] = [null, null];
  let looks: { away: boolean; end?: End } | undefined;
  let orders: Promise<unknown> = Promise.resolve();

  /** One question on a connection of its own. The answer has to be one of `words`. Whoever takes its bytes calls `end.close` at the end of them. */
  async function ask<const W extends Word>(word: keyof typeof QUESTIONS, said: object, words: readonly W[], bytes?: Bytes, opened: (end: End) => void = () => {}): Promise<(Came<W> & { readonly end: End }) | No> {
    const raw = await within(clock, SILENT_AFTER, wire.knock(), (late) => { if (typeof late !== 'string') late.close(); });
    if (raw === undefined || typeof raw === 'string') { trouble = raw === undefined || raw === 'could not ask' ? null : raw; return 'no answer'; }
    const end = patient(raw, clock, SILENT_AFTER);
    opened(end);
    const nothing = () => { end.close(); return 'no answer' as const; };
    // The queue can refuse what is still on its way up, so the answer is listened to from the beginning.
    const heard = hear(end, LARGEST.down);
    if (await Promise.race([say(end, LARGEST.up, word, { form: FORM, computer: of, ...said }, bytes), heard.then(() => 'heard')]) === 'short') return nothing();
    const came = await heard;
    if (typeof came === 'string') return nothing();
    if (came.word === 'refused') {
      const refusal = ANSWERS.refused(came.json);
      if (refusal) { trouble = FOR_GOOD.find((one) => one === refusal.refused) ?? null; if (!trouble) answered = clock.awake(); }
      end.close();
      return refusal ?? 'no answer';
    }
    const its = words.find((one) => one === came.word);
    const read = its && (ANSWERS[its] as Read<Said[W]>)(came.json);
    if (read === undefined) return nothing();
    [answered, trouble] = [clock.awake(), null];
    return { word: its, said: read, heard: came, end } as Came<W> & { readonly end: End };
  }
  const isNo = (came: object | 'no answer'): came is No => came === 'no answer' || 'refused' in came;
  /** For an answer without bytes. */
  async function plain<const W extends Word, T>(word: keyof typeof QUESTIONS, said: object, words: readonly W[], takes: (came: Came<W>) => T, bytes?: Bytes): Promise<T | No> {
    const came = await ask(word, said, words, bytes);
    if (isNo(came)) return came;
    came.end.close();
    return takes(came);
  }
  /** For an answer with few bytes. When they come half there was no answer. */
  async function small<const W extends Word, T>(word: keyof typeof QUESTIONS, said: object, words: readonly W[], takes: (came: Came<W>, bytes: Uint8Array) => T): Promise<T | No> {
    const came = await ask(word, said, words);
    if (isNo(came)) return came;
    const bytes = await gathered(came.heard.bytes);
    came.end.close();
    return bytes === 'gone' ? 'no answer' : takes(came, bytes);
  }
  /** The bytes of a large answer, whose connection closes behind the last one. */
  const until = ({ heard, end }: { readonly heard: Heard; readonly end: End }): Bytes => {
    if (heard.bytes.size === 0) end.close();
    return { size: heard.bytes.size, async *pieces() { try { yield* heard.bytes.pieces(); } finally { end.close(); } } };
  };

  return {
    silentFor: () => clock.awake() - answered,
    trouble: () => trouble,
    async look(look, isTaken = true) {
      if (isTaken) seen = given;
      if (looks) { looks.away = true; looks.end?.close(); }
      const mine: NonNullable<typeof looks> = looks = { away: false };
      const came = await ask('look', { place: next('look'), seen, look: clean(QUESTIONS.look, { place: { series, at: 0 }, seen: null, look }).look }, ['look'], undefined, (end) => { mine.end = end; if (mine.away) end.close(); });
      if (looks === mine) looks = undefined;
      if (isNo(came)) return came;
      came.end.close();
      if (mine.away) return 'no answer';
      given = came.said.now;
      const { tells, beside, changes, highest, nobody_after, group, own_programs } = came.said;
      return { tells, beside, changes, highest, nobody_after, ...group && { group }, ...own_programs && { own_programs } };
    },
    handIn: (job) => plain('hand-in', { job: writeHandUp(job) }, ['kept'], ({ said }) => said),
    work: (mark) => plain('work', { mark }, ['work'], ({ said }) => said),
    codeUp: (what, bytes) => plain('code-up', clean(QUESTIONS['code-up'], what), ['done'], () => 'kept' as const, bytes),
    async codeDown(what) {
      const came = await ask('code-down', clean(QUESTIONS['code-down'], what), ['code']);
      return isNo(came) ? came : { bytes: until(came) };
    },
    outputUp: (piece, bytes) => plain('output-up', clean(QUESTIONS['output-up'], piece), ['have'], ({ said }) => said, bytesOf(bytes.subarray(0, LARGEST.up['output-up']))),
    outputDown: (from) => small('output-down', clean(QUESTIONS['output-down'], from), ['printed', 'end', 'nothing'], (came, bytes): Output =>
      came.word === 'printed' ? { what: 'printed', ...came.said, bytes } : came.word === 'end' ? { what: 'end', ...came.said } : came.said),
    fileUp: (file, bytes) => plain('file-up', clean(QUESTIONS['file-up'], file), ['done'], ({ said: { several } }) => several ? 'takes several' as const : 'kept' as const, bytes),
    async fileDown(file) {
      const came = await ask('file-down', clean(QUESTIONS['file-down'], file), ['file']);
      return isNo(came) ? came : { file: came.said, bytes: until(came) };
    },
    order(order) {
      const mine = orders.then(() => plain('order', { place: next('order'), order: clean(QUESTIONS.order, { place: { series, at: 0 }, order }).order }, ['done'], ({ said: { whom, instead } }): Done => whom ? { whom, ...instead !== undefined && { instead } } : 'done'));
      orders = mine;
      return mine;
    },
    rent(order) {
      const asks = (place: Place | null) => small('rent', clean(QUESTIONS.rent, { place, order }), ['form'], (_, form) => ({ form }));
      if (!order) return asks(null);
      const mine = orders.then(() => asks(next('order')));
      orders = mine;
      return mine;
    },
    settings(order) {
      const asks = (place: Place | null) => small('settings', clean(QUESTIONS.settings, { place, order }), ['form'], (_, form) => ({ form }));
      if (!order) return asks(null);
      const mine = orders.then(() => asks(next('order')));
      orders = mine;
      return mine;
    },
    status: () => small('status', {}, ['form'], (_, form) => ({ form })),
    report: (since) => small('report', { since }, ['form'], (_, form) => ({ form })),
  };
}
