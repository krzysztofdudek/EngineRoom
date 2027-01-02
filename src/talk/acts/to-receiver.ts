import type { End } from '../../passage/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { GuardOrder, Order, RentOrder, SettingAsked } from '../domain/asked.ts';
import type { HandIn } from '../domain/handed.ts';
import type { Trouble } from '../domain/key.ts';
import { follows } from '../domain/output.ts';
import type { DoneHere, From, KeptFor, Over, OwnJob, Piece, Refusal, Repeats, State, Which } from '../domain/told.ts';
import { ANSWERS, FORM, LARGEST, QUESTIONS } from '../forms/here.ts';
import type { Here, Holder } from '../ports/here.ts';
import { clean, gathered, hear, patient, pause, say, within, type Heard } from './message.ts';

/** The receiver has the job on its disk. The number is `null` until a line has given one. */
export type Kept = { readonly what: 'kept'; readonly number: Name | null };
/** `at` begins at 0 with each run, and no byte is missing or comes twice. */
export type Printed = Piece & { readonly what: 'printed'; readonly bytes: Uint8Array };
/** The next piece comes when this one was dealt with. */
export type Hears = (said: Kept | State | Printed) => void | Promise<void>;

/** It was said and no answer came, so a receiver may have it. Then one refused without looking for it, or nobody came any more. */
export type Unsure = { readonly unsure: Refusal | null };
/** The end of a command. `no answer`: no receiver has heard it, or it has the job and says no more of it. */
export type ToReceiver = {
  /** Comes back when the job is over. A connection that breaks is taken up again where it broke, also with another receiver. */
  handIn(job: HandIn, hears: Hears): Promise<Over | Refusal | Unsure | 'no answer'>;
  follow(which: Which, from: From | null, hears: Hears): Promise<Over | Refusal | 'no answer'>;
  order(order: Order): Promise<DoneHere | Refusal | Unsure | 'no answer'>;
  red(which: Which): Promise<Repeats | Refusal | 'no answer'>;
  /** Says how renting stands, after the order when there is one. */
  rent(order: RentOrder | null): Promise<{ readonly form: Uint8Array } | Refusal | Unsure | 'no answer'>;
  settings(order: SettingAsked | null): Promise<{ readonly form: Uint8Array } | Refusal | Unsure | 'no answer'>;
  /** Says how the guard of this computer stands, after the order when there is one. */
  guard(how: GuardOrder): Promise<{ readonly form: Uint8Array } | Refusal | Unsure | 'no answer'>;
  /** The forms of `telling`, as it wrote them. `since` is a moment of the wall clock. */
  status(): Promise<{ readonly form: Uint8Array; readonly own: readonly OwnJob[]; readonly trouble: Trouble | null; readonly waits_to_change: boolean; readonly kept_for?: readonly KeptFor[] } | Refusal | 'no answer'>;
  report(since: number): Promise<{ readonly form: Uint8Array } | Refusal | 'no answer'>;
};

/** A receiver confirms at once that it has heard. After so long without a word it is ended, and another one is started. */
const [HEARS_WITHIN, EARLY] = [30_000, 1_000];
/** So long a new receiver may take to open its door, the one before it may still be ending. */
const OPENS_WITHIN = 30_000;
const LOOKS_EVERY = 100;
/** So long the service may take to begin again. After that a command goes on without it. */
const SERVICE_WITHIN = 15_000;
/** So often nothing at all comes back before a command gives up. */
const TRIES = 4;
const NO_SERVICES = { refused: 'cannot-begin', why: 'no-services', field: null } as const;

type No = Refusal | 'no answer';
/** Whoever refuses with one of these has not looked whether it has what was said before. */
const LOOKED_NOT: readonly Refusal['refused'][] = ['too-far-apart', 'cannot-begin'];
const unsureOf = (before: boolean, no: No): No | Unsure => !before ? no : no === 'no answer' ? { unsure: null } : LOOKED_NOT.includes(no.refused) ? { unsure: no } : no;
/** For whoever only asks: nothing changes by it, heard or not. */
const sure = <T extends object | string>(came: T | Unsure): T | No => typeof came === 'object' && 'unsure' in came ? came.unsure ?? 'no answer' : came;

type Said = { readonly job: HandIn } | { readonly which: Which; readonly from: From | null } | { readonly order: Order | RentOrder | SettingAsked | null } | { readonly how: GuardOrder } | { readonly since: number } | Record<never, never>;

export function toReceiver(here: Here, clock: Clock): ToReceiver {
  /** Whether it was awake for so long since then. An alarm can ring a moment early. */
  const isSilence = (asked: number) => clock.awake() - asked >= HEARS_WITHIN - EARLY;

  /** Knocks until somebody opens. When nobody is there it has a receiver started, once by the service and, when that one does not come, once by itself. */
  async function open(): Promise<{ readonly end: End; readonly holder: Holder | undefined } | Refusal | 'no answer'> {
    const until = clock.awake() + OPENS_WITHIN;
    for (let [started, asked_at]: [boolean, number | null] = [false, null]; ;) {
      // Read before the question: a newer one that another command has started meanwhile must not be ended for the silence of this one.
      const holder = await here.holder();
      const asked = clock.awake();
      const end = await within(clock, HEARS_WITHIN, here.knock(), (late) => { if (typeof late !== 'string') late.close(); });
      if (end !== undefined && typeof end !== 'string') return { end, holder: typeof holder === 'string' ? undefined : holder };
      // Whoever was held still has heard nothing, and that is no silence of the receiver.
      if (end === undefined && !isSilence(asked)) continue;
      if (end === undefined) { if (typeof holder !== 'string') await here.end(holder); [started, asked_at] = [false, null]; }
      const alone = asked_at !== null && clock.awake() - asked_at >= SERVICE_WITHIN;
      if ((!started || alone) && end !== 'could not ask') {
        const how = await here.start(alone);
        if (how === 'no-services') return NO_SERVICES;
        started = how !== 'could not ask';
        asked_at = how === 'asked' ? clock.awake() : null;
      }
      if (clock.awake() >= until) return 'no answer';
      await pause(clock, LOOKS_EVERY);
    }
  }

  /** Asks, and hands over the first answer with the connection on which more can come. */
  async function ask(word: keyof typeof QUESTIONS, said: Said): Promise<{ readonly end: End; readonly first: Heard; readonly stays: () => void; /** Whether it was said before, and no answer came. */ readonly before: boolean } | No | Unsure> {
    for (let tries = 0; tries < TRIES; tries += 1) {
      const door = await open();
      if (door === 'no answer' || 'refused' in door) return unsureOf(tries > 0, door);
      const asked = clock.awake();
      const end = patient(door.end, clock, HEARS_WITHIN);
      const went = await say(end, {}, word, { form: FORM, ...said });
      const first = went === 'said' ? await hear(end, LARGEST) : 'gone';
      if (typeof first !== 'string') return { end, first, stays: () => end.waitsForEver(), before: tries > 0 };
      end.close();
      if (isSilence(asked)) { if (door.holder) await here.end(door.holder); } else await pause(clock, LOOKS_EVERY);
    }
    return { unsure: null };
  }

  async function once<T>(word: 'order' | 'red' | 'rent' | 'settings' | 'guard' | 'status' | 'report', said: Said, takes: (heard: Heard) => Promise<T | undefined>): Promise<T | No | Unsure> {
    const came = await ask(word, said);
    if (came === 'no answer' || !('end' in came)) return came;
    const refusal = came.first.word === 'refused' ? ANSWERS.refused(came.first.json) : undefined;
    const out = refusal ? unsureOf(came.before, refusal) : await takes(came.first);
    came.end.close();
    return out ?? { unsure: null };
  }
  const form = async (heard: Heard): Promise<{ readonly form: Uint8Array } | undefined> => {
    const bytes = ['form', 'status'].includes(heard.word) ? await gathered(heard.bytes) : 'gone';
    return bytes === 'gone' ? undefined : { form: bytes };
  };

  /** Follows a job over as many connections as it takes. `job` is there until the receiver has said that it has it. */
  async function through(job: HandIn | undefined, which: Which, from: From | null, hears: Hears): Promise<Over | No | Unsure> {
    let [kept, at, state, empty, again, before] = [!job, from, '', 0, false, false];
    /** What the receiver has kept is no question any more. */
    const no = (came: No | Unsure) => kept ? sure(came) : typeof came === 'object' && 'unsure' in came ? came : unsureOf(before, came);
    for (;;) {
      const came = await ask(kept || !job ? 'follow' : 'hand-in', kept || !job ? { which, from: at } : { job });
      if (came === 'no answer' || !('end' in came)) return no(came);
      const { end } = came;
      before ||= came.before;
      came.stays();
      let moved = false;
      for (let heard: Heard | 'wrong' | 'gone' = came.first; typeof heard !== 'string'; heard = await hear(end, LARGEST)) {
        const { word, json } = heard;
        if (word === 'refused') {
          const refusal = ANSWERS.refused(json);
          // The line of this computer was lost with its file. The command has the job still, and hands it in once more.
          if (refusal?.refused === 'unknown-job' && job && kept && !again) { [kept, again, moved] = [false, true, true]; break; }
          end.close();
          return no(refusal ?? { refused: 'other' });
        }
        if (word === 'over') {
          const over = ANSWERS.over(json);
          if (!over) break;
          end.close();
          return over;
        }
        if (word === 'kept') {
          const said = ANSWERS.kept(json);
          if (!said) break;
          // From here on the job goes its way without this command, and only a worker that this command has started has its folder and variables.
          if (!kept && job && !job.picture) await here.startsWorker(job.mark);
          if (!kept && !again) await hears(said);
          [moved, kept] = [moved || !kept, true];
        } else if (word === 'state') {
          const said = ANSWERS.state(json);
          if (!said) break;
          if (said.what === 'begun' && at?.run !== said.run) at = { run: said.run, at: 0 };
          // After a break the receiver says once more where the job stands.
          if (JSON.stringify(said) !== state) { state = JSON.stringify(said); moved = true; await hears(said); }
        } else if (word === 'printed') {
          const piece = ANSWERS.printed(json);
          const bytes = await gathered(heard.bytes);
          if (!piece || bytes === 'gone') break;
          const have = at?.run === piece.run ? at.at : 0;
          const fresh = follows(have, piece.at, bytes.length);
          if (fresh === 'gap') break;
          at = { run: piece.run, at: have + bytes.length - fresh.skip };
          if (fresh.skip === bytes.length) continue;
          moved = true;
          await hears({ what: 'printed', run: piece.run, from: piece.from, at: have, bytes: bytes.subarray(fresh.skip) });
        } else break;
      }
      end.close();
      before = true;
      empty = moved ? 0 : empty + 1;
      if (empty >= TRIES) return no('no answer');
      await pause(clock, LOOKS_EVERY);
    }
  }

  return {
    handIn: (job, hears) => { const its = clean(QUESTIONS['hand-in'], { job }).job; return through(its, { mark: its.mark }, null, hears); },
    follow: async (which, from, hears) => sure(await through(undefined, clean(QUESTIONS.follow, { which, from }).which, from, hears)),
    order: (order) => once('order', clean(QUESTIONS.order, { order }), async ({ word, json }): Promise<DoneHere | undefined> => { const said = word === 'done' ? ANSWERS.done(json) : undefined; return said && (said.whom ? { whom: said.whom, ...said.later && { later: true as const }, ...said.instead !== undefined && { instead: said.instead } } : said.later ? 'later' : 'done'); }),
    red: async (which) => sure(await once('red', { which, from: null }, async ({ word, json }) => word === 'repeats' ? ANSWERS.repeats(json) : undefined)),
    rent: async (order) => { const came = await once('rent', clean(QUESTIONS.rent, { order }), form); return order ? came : sure(came); },
    settings: async (order) => { const came = await once('settings', clean(QUESTIONS.settings, { order }), form); return order ? came : sure(came); },
    guard: async (how) => { const came = await once('guard', clean(QUESTIONS.guard, { how }), form); return how ? came : sure(came); },
    status: async () => sure(await once('status', {}, async (heard) => {
      const its = heard.word === 'status' ? ANSWERS.status(heard.json) : undefined, came = its && await form(heard);
      return came && { ...came, ...its };
    })),
    report: async (since) => sure(await once('report', { since }, form)),
  };
}
