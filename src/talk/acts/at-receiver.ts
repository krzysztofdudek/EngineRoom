import type { End } from '../../passage/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { GuardOrder, Order, RentOrder, SettingAsked } from '../domain/asked.ts';
import type { HandIn } from '../domain/handed.ts';
import type { Trouble } from '../domain/key.ts';
import { isDone, type DoneHere, type From, type KeptFor, type Over, type OwnJob, type Refusal, type Repeats, type State, type Which } from '../domain/told.ts';
import { spoken } from '../domain/spoken.ts';
import { ANSWERS, FORM, LARGEST, QUESTIONS, readHead } from '../forms/here.ts';
import type { Here } from '../ports/here.ts';
import { bytesOf, clean, hear, letGo, patient, say } from './message.ts';
import type { Kept, Printed } from './to-receiver.ts';

/** `gone`: the command is not there any more, so nothing more has to be said to it. */
export type Says = (said: Kept | State | Printed | Over) => Promise<'said' | 'gone'>;
/** What the receiver answers. Each may be asked twice, and the second time means the same as once. */
export type AtReceiver = {
  /** Comes back when the job is on the disk, and with the same number when it was there already. `follow` is asked after it by itself. */
  handIn(job: HandIn): Promise<{ readonly number: Name | null } | Refusal>;
  /**
   * Says where the job stands, then what it prints from there on, and last how it ended. Comes back after that, or once `says` was
   * answered with `gone`. When `from` names a run that does not count any more, it begins with `back` and the new run at 0.
   * Begins with `kept` while nobody knows yet where the job stands, because a command ends a receiver that says nothing.
   */
  follow(which: Which, from: From | null, says: Says): Promise<Refusal | void>;
  order(order: Order): Promise<DoneHere | Refusal>;
  red(which: Which): Promise<Repeats | Refusal>;
  /** Says how renting stands, after the order when there is one. */
  rent(order: RentOrder | null): Promise<{ readonly form: Uint8Array } | Refusal>;
  settings(order: SettingAsked | null): Promise<{ readonly form: Uint8Array } | Refusal>;
  /** Says how the guard of this computer stands, after the order when there is one. */
  guard(how: GuardOrder): Promise<{ readonly form: Uint8Array } | Refusal>;
  /** What the guard has just ended of this session and could not say there, in the form of `guard`. Only the first who asks hears it. */
  guardEnded(session: Name): Promise<{ readonly form: Uint8Array } | Refusal>;
  /** `own` are the jobs typed here that have a number and no end yet. `trouble`: why the queue does not let this computer in, when that is known. `waits_to_change`: a person has changed what makes it another computer, and that counts once nothing waits or runs here. `kept_for`: programs of the person that run here, and the memory that is kept for them. */
  status(): Promise<{ readonly form: Uint8Array; readonly own: readonly OwnJob[]; readonly trouble: Trouble | null; readonly waits_to_change: boolean; readonly kept_for?: readonly KeptFor[] } | Refusal>;
  report(since: number): Promise<{ readonly form: Uint8Array } | Refusal>;
  /** The receiver of the service waits for the line. `done`: this one goes as soon as nothing waits or runs, unless `left` comes before that. */
  makeWay(left: Promise<void>): Promise<'done' | Refusal>;
};

const NOTHING = new Uint8Array(0);
/** So long nothing may move while a command asks, and so long it may take to go. */
const PATIENCE = 30_000;
const PIECE = 1_000;

/** Opens the door to the commands. The function that comes back closes it, and whoever is inside hears the rest. */
export async function openHere(here: Here, clock: Clock, answers: AtReceiver): Promise<(() => void) | 'could not ask'> {
  async function serve(raw: End): Promise<void> {
    const end = patient(raw, clock, PATIENCE);
    const heard = await hear(end, {});
    const head = typeof heard === 'string' ? undefined : readHead(heard.json);
    if (typeof heard === 'string' || !head) { end.close(); return; }
    if (spoken(FORM, head.form) === undefined) { await last(end, 'refused', { refused: 'too-far-apart' }); return; }
    // A command that reads slowly, or whose terminal stands still, is still there.
    end.waitsForEver();
    switch (heard.word) {
      case 'hand-in': {
        const said = QUESTIONS['hand-in'](heard.json);
        if (!said) break;
        const kept = await answers.handIn(said.job);
        if ('refused' in kept) { await refuse(end, kept); return; }
        if (await tell(end, 'kept', clean(ANSWERS.kept, { what: 'kept', ...kept })) === 'gone') break;
        await follow(end, { mark: said.job.mark }, null, true);
        return;
      }
      case 'follow': {
        const said = QUESTIONS.follow(heard.json);
        if (!said) break;
        await follow(end, said.which, said.from);
        return;
      }
      case 'order': {
        const said = QUESTIONS.order(heard.json);
        if (!said) break;
        const done = await answers.order(said.order);
        if (isDone(done)) await last(end, 'done', typeof done === 'object' ? done : done === 'later' ? { later: true } : {}); else await refuse(end, done);
        return;
      }
      case 'red': {
        const said = QUESTIONS.red(heard.json);
        if (!said) break;
        const came = await answers.red(said.which);
        if ('refused' in came) await refuse(end, came); else await last(end, 'repeats', clean(ANSWERS.repeats, came));
        return;
      }
      case 'rent': {
        const said = QUESTIONS.rent(heard.json);
        if (!said) break;
        const came = await answers.rent(said.order);
        if ('refused' in came) await refuse(end, came); else await last(end, 'form', {}, came.form);
        return;
      }
      case 'settings': {
        const said = QUESTIONS.settings(heard.json);
        if (!said) break;
        const came = await answers.settings(said.order);
        if ('refused' in came) await refuse(end, came); else await last(end, 'form', {}, came.form);
        return;
      }
      case 'guard': {
        const said = QUESTIONS.guard(heard.json);
        if (!said) break;
        const came = await answers.guard(said.how);
        if ('refused' in came) await refuse(end, came); else await last(end, 'form', {}, came.form);
        return;
      }
      case 'guard-ended': {
        const said = QUESTIONS['guard-ended'](heard.json);
        if (!said) break;
        const came = await answers.guardEnded(said.session);
        if ('refused' in came) await refuse(end, came); else await last(end, 'form', {}, came.form);
        return;
      }
      case 'status': case 'report': {
        const since = heard.word === 'report' ? QUESTIONS.report(heard.json)?.since : null;
        if (since === undefined) break;
        const came = await (since === null ? answers.status() : answers.report(since));
        if ('refused' in came) await refuse(end, came);
        else if ('own' in came) await last(end, 'status', clean(ANSWERS.status, came), came.form);
        else await last(end, 'form', {}, came.form);
        return;
      }
      case 'make-way': {
        if (!QUESTIONS['make-way'](heard.json)) break;
        const left = Promise.withResolvers<void>();
        const goes = await answers.makeWay(left.promise);
        if (goes !== 'done') { await refuse(end, goes); return; }
        if (await tell(end, 'done', {}) === 'said') while (await end.some(PIECE) !== 'gone');
        left.resolve();
        break;
      }
    }
    end.close();
  }

  async function follow(end: End, which: Which, from: From | null, hasKept = false): Promise<void> {
    let over = false;
    const refused = await answers.follow(which, from, async (said) => {
      if (over) return 'gone';
      if (said.what === 'over') { over = true; await last(end, 'over', clean(ANSWERS.over, said)); return 'said'; }
      if (said.what === 'kept') return hasKept ? 'said' : tell(end, 'kept', clean(ANSWERS.kept, said));
      if (said.what !== 'printed') return tell(end, 'state', clean(ANSWERS.state, said));
      for (let at = 0; at < said.bytes.length; at += LARGEST.printed) {
        const piece = said.bytes.subarray(at, at + LARGEST.printed);
        if (await tell(end, 'printed', clean(ANSWERS.printed, { ...said, at: said.at + at }), piece) === 'gone') return 'gone';
      }
      return 'said';
    });
    if (over) return;
    if (refused) await refuse(end, refused); else end.close();
  }
  const refuse = (end: End, refusal: Refusal) => last(end, 'refused', clean(ANSWERS.refused, refusal));
  const tell = async (end: End, word: keyof typeof ANSWERS, said: object, bytes: Uint8Array = NOTHING): Promise<'said' | 'gone'> =>
    await say(end, LARGEST, word, { form: FORM, ...said }, bytesOf(bytes)) === 'said' ? 'said' : 'gone';
  async function last(end: End, word: keyof typeof ANSWERS, said: object, bytes?: Uint8Array): Promise<void> {
    if (await tell(end, word, said, bytes) === 'said') await letGo(end, clock, PATIENCE); else end.close();
  }
  return here.hang((end) => void serve(end));
}
