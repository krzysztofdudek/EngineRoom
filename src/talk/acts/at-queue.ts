import type { End } from '../../passage/offers.ts';
import { fault } from '../../shared/domain/fault.ts';
import { isMark, type Bytes, type Mark, type Name } from '../../shared/domain/texts.ts';
import { partsOf } from '../../shared/domain/together.ts';
import type { Chance } from '../../shared/ports/chance.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { CodeDown, CodeUp, FileDown, FileUp, Kept, Order, OutputDown, OutputUp, RentOrder, SettingAsked } from '../domain/asked.ts';
import type { HandUp, Work } from '../domain/handed.ts';
import type { Beside, HowFar, Look, ToComputer } from '../domain/said.ts';
import { newer, type Latest, type Place } from '../domain/latest.ts';
import { spoken } from '../domain/spoken.ts';
import type { Done, Refusal } from '../domain/told.ts';
import { ANSWERS, FORM, LARGEST, QUESTIONS, readHead } from '../forms/wire.ts';
import type { KeyOf, Wire } from '../ports/wire.ts';
import { bytesOf, clean, gathered, hear, letGo, patient, say, type Heard } from './message.ts';
import type { Output } from './to-queue.ts';

/** What the queue answers to the computer `from`. Whatever it says is kept on the disk before. */
export type AtQueue = {
  /** Keeps everything that a computer says of itself. A look that comes late, after a newer one, never gets here. */
  said(from: Name, look: Look): Promise<'kept' | Refusal>;
  /** All that this computer has to know now. */
  standing(from: Name): Promise<readonly ToComputer[] | Refusal>;
  /** What the others with its processor run. It goes with `standing`. */
  neighbours(from: Name): Beside;
  howFar(from: Name): HowFar;
  /** The same mark twice is the same job. */
  handIn(from: Name, job: HandUp): Promise<Kept | Refusal>;
  work(from: Name, mark: Mark): Promise<Work | Refusal>;
  /** `bytes` are read once. When their last piece is `gone` they came half, and must not be kept. Whatever this says then, nobody hears it. */
  codeUp(from: Name, what: CodeUp, bytes: Bytes): Promise<'kept' | Refusal>;
  codeDown(from: Name, what: CodeDown): Promise<{ readonly bytes: Bytes } | Refusal>;
  /** Adds what is new of a piece, and says how many bytes there are now. `follows` says what is new of it. */
  outputUp(from: Name, piece: OutputUp, bytes: Uint8Array): Promise<{ readonly at: number } | Refusal>;
  /** Asked again after each `stir`, until 20 seconds have passed. */
  outputDown(from: Name, what: OutputDown): Promise<Output | Refusal>;
  fileUp(from: Name, file: FileUp, bytes: Bytes): Promise<'kept' | Refusal>;
  fileDown(from: Name, file: FileDown): Promise<{ readonly file: FileUp; readonly bytes: Bytes } | Refusal>;
  order(from: Name, order: Order): Promise<Done | Refusal>;
  /** Says how renting stands, after the order when there is one. */
  rent(from: Name, order: RentOrder | null): Promise<{ readonly form: Uint8Array } | Refusal>;
  /** What can be set, or what came of an order to set one. A refusal of the order itself stands in the form. */
  settings(from: Name, order: SettingAsked | null): Promise<{ readonly form: Uint8Array } | Refusal>;
  status(from: Name): Promise<{ readonly form: Uint8Array } | Refusal>;
  report(from: Name, since: number): Promise<{ readonly form: Uint8Array } | Refusal>;
};
export type OpenWire = {
  /** Something is new for this computer, so its open question is answered at once: `tells` for a tell of the line, `output` for bytes or an end that it waits for. */
  stir(of: Name, what: 'tells' | 'output'): void;
  close(): void;
};

/** So long a question waits for something new. */
const HOLDS = 20_000;
/** So long nothing may move while somebody asks, and so long whoever has the answer may take to go. */
const PATIENCE = 30_000;

/** Nothing of what this remembers has to outlive the program: a message that is late cannot come through a connection to the one before. */
export async function openWire(wire: Wire, clock: Clock, chance: Chance, keyOf: KeyOf, answers: AtQueue): Promise<OpenWire | 'could not ask'> {
  const series = chance.key().slice(0, 16);
  if (!isMark(series)) throw fault('a key is no beginning of a mark');
  const latest = new Map<Name, Latest>();
  const stirred = { tells: new Map<Name, number>(), output: new Map<Name, number>() };
  const waiting = { tells: new Map<Name, Set<() => void>>(), output: new Map<Name, Set<() => void>>() };
  const nowOf = (what: 'tells' | 'output', of: Name) => stirred[what].get(of) ?? 0;

  /** Whether this message is the newest of its kind. One that is not gets no answer. */
  function counts(from: Name, kind: 'look' | 'order', place: Place): boolean {
    const now = newer(latest.get(from), kind, place);
    if (now) latest.set(from, now);
    return now !== undefined;
  }
  /** Waits until somebody stirs after `before`, the time is over, or nobody waits any more. */
  const news = (what: 'tells' | 'output', of: Name, before: number, until: number, gone: Promise<unknown>): Promise<void> => new Promise((resolve) => {
    if (nowOf(what, of) !== before || clock.awake() >= until) { resolve(); return; }
    const all = waiting[what].get(of) ?? new Set();
    waiting[what].set(of, all);
    // Whoever has gone wakes it a second time, and by then others may wait under this name.
    const wake = () => { if (!all.delete(wake)) return; calm(); if (!all.size) waiting[what].delete(of); resolve(); };
    const calm = clock.ring(until - clock.awake(), wake);
    all.add(wake);
    void gone.then(wake);
  });

  async function serve(raw: End, of: Name): Promise<void> {
    const end = patient(raw, clock, PATIENCE);
    const heard = await hear(end, LARGEST.up);
    const head = typeof heard === 'string' ? undefined : readHead(heard.json);
    // A stranger hears nothing, not even that the message was wrong.
    if (typeof heard === 'string' || !head || !Object.hasOwn(QUESTIONS, heard.word)) { end.close(); return; }
    if (head.computer !== of) { await answer(end, 'refused', { refused: 'other-name' }); return; }
    if (spoken(FORM, head.form) === undefined) { await answer(end, 'refused', { refused: 'too-far-apart' }); return; }
    const left = { promise: undefined as Promise<unknown> | undefined, is: false };
    /** Nobody says a second thing before the answer, so whoever does is taken for gone. */
    const leaves = () => left.promise ??= raw.some(1).then(() => { left.is = true; });
    const said = await asked(of, heard, { leaves, left: () => left.is });
    if (said === 'nothing') { end.close(); return; }
    if ('refused' in said) { await answer(end, 'refused', clean(ANSWERS.refused, said), undefined, left.promise); return; }
    // What came half was not heard, whatever became of it.
    if (await heard.rest() === 'gone') { end.close(); return; }
    await answer(end, said.word, said.said, said.bytes, left.promise);
  }
  async function answer(end: End, word: keyof typeof ANSWERS, said: object, bytes?: Bytes, leaves?: Promise<unknown>): Promise<void> {
    if (await say(end, LARGEST.down, word, { form: FORM, ...said }, bytes) !== 'said') { end.close(); return; }
    await letGo(end, clock, PATIENCE, leaves);
  }

  type Answer = { readonly word: keyof typeof ANSWERS; readonly said: object; readonly bytes?: Bytes };
  /** `nothing`: the question was none, came late, or nobody waits for the answer. */
  async function asked(from: Name, heard: Heard, whoever: { leaves(): Promise<unknown>; left(): boolean }): Promise<Answer | Refusal | 'nothing'> {
    const { json, bytes } = heard;
    const done = (kept: 'kept' | Done | Refusal): Answer | Refusal => typeof kept === 'string' ? { word: 'done', said: {} } : 'whom' in kept ? { word: 'done', said: kept } : kept;
    const form = (came: { readonly form: Uint8Array } | Refusal): Answer | Refusal => 'refused' in came ? came : { word: 'form', said: {}, bytes: bytesOf(came.form) };
    switch (heard.word as keyof typeof QUESTIONS) {
      case 'look': {
        const said = QUESTIONS.look(json);
        if (!said || !counts(from, 'look', said.place)) return 'nothing';
        const until = clock.awake() + HOLDS;
        const kept = await answers.said(from, said.look);
        if (kept !== 'kept') return kept;
        const known = said.seen?.series === series ? said.seen.at : -1;
        await news('tells', from, known, until, whoever.leaves());
        if (whoever.left()) return 'nothing';
        const now = { series, at: nowOf('tells', from) };
        const tells = await answers.standing(from);
        return 'refused' in tells ? tells : { word: 'look', said: clean(ANSWERS.look, { now, tells, beside: answers.neighbours(from), ...answers.howFar(from) }) };
      }
      case 'hand-in': {
        const said = QUESTIONS['hand-in'](json);
        if (!said || said.job.asks.typed_on !== from) return 'nothing';
        const kept = await answers.handIn(from, said.job);
        return 'refused' in kept ? kept : { word: 'kept', said: clean(ANSWERS.kept, kept) };
      }
      case 'work': {
        const said = QUESTIONS.work(json);
        const work = said && await answers.work(from, said.mark);
        return !work ? 'nothing' : 'refused' in work ? work : { word: 'work', said: clean(ANSWERS.work, work) };
      }
      case 'code-up': {
        const said = QUESTIONS['code-up'](json);
        return said ? done(await answers.codeUp(from, said, bytes)) : 'nothing';
      }
      case 'code-down': {
        const said = QUESTIONS['code-down'](json);
        const code = said && await answers.codeDown(from, said);
        return !code ? 'nothing' : 'refused' in code ? code : { word: 'code', said: {}, bytes: code.bytes };
      }
      case 'output-up': {
        const said = QUESTIONS['output-up'](json);
        const piece = await gathered(bytes);
        if (!said || piece === 'gone') return 'nothing';
        const have = await answers.outputUp(from, said, piece);
        return 'refused' in have ? have : { word: 'have', said: clean(ANSWERS.have, have) };
      }
      case 'output-down': {
        const said = QUESTIONS['output-down'](json);
        if (!said) return 'nothing';
        const until = clock.awake() + HOLDS;
        for (;;) {
          const before = nowOf('output', from);
          const out = await answers.outputDown(from, said);
          if (whoever.left()) return 'nothing';
          if ('refused' in out) return out;
          if (out.what === 'printed') return { word: 'printed', said: clean(ANSWERS.printed, out), bytes: bytesOf(out.bytes.subarray(0, LARGEST.down.printed)) };
          if (out.what === 'end') return { word: 'end', said: clean(ANSWERS.end, out) };
          if (clock.awake() >= until) return { word: 'nothing', said: out };
          await news('output', from, before, until, whoever.leaves());
        }
      }
      case 'file-up': {
        const said = QUESTIONS['file-up'](json);
        if (!said || !partsOf(said, said.also ?? [], bytes.size)) return 'nothing';
        const kept = done(await answers.fileUp(from, said, bytes));
        return said.several && 'word' in kept ? { ...kept, said: { several: true } } : kept;
      }
      case 'file-down': {
        const said = QUESTIONS['file-down'](json);
        const file = said && await answers.fileDown(from, said);
        return !file ? 'nothing' : 'refused' in file ? file : { word: 'file', said: clean(ANSWERS.file, file.file), bytes: file.bytes };
      }
      case 'order': {
        const said = QUESTIONS.order(json);
        return said && counts(from, 'order', said.place) ? done(await answers.order(from, said.order)) : 'nothing';
      }
      case 'rent': {
        const said = QUESTIONS.rent(json);
        return said && (!said.order || (said.place && counts(from, 'order', said.place))) ? form(await answers.rent(from, said.order)) : 'nothing';
      }
      case 'settings': {
        const said = QUESTIONS.settings(json);
        return said && (!said.order || (said.place && counts(from, 'order', said.place))) ? form(await answers.settings(from, said.order)) : 'nothing';
      }
      case 'status': return form(await answers.status(from));
      case 'report': {
        const said = QUESTIONS.report(json);
        return said ? form(await answers.report(from, said.since)) : 'nothing';
      }
    }
  }

  const shut = await wire.hang(keyOf, (end, of) => void serve(end, of));
  if (shut === 'could not ask') return shut;
  return {
    stir(of, what) {
      stirred[what].set(of, nowOf(what, of) + 1);
      for (const wake of [...waiting[what].get(of) ?? []]) wake();
    },
    close: shut,
  };
}
