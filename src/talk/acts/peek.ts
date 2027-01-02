// Asks a receiver how things stand, only when one is there. Nothing is started, and nothing is ended that does not answer.
import type { Name } from '../../shared/domain/texts.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { Trouble } from '../domain/key.ts';
import { ANSWERS, FORM, LARGEST, QUESTIONS } from '../forms/here.ts';
import type { Here } from '../ports/here.ts';
import { clean, gathered, hear, patient, say, within, type Heard } from './message.ts';

const PATIENCE = 30_000;
/** `queue`: whether the queue that the receiver asks answered it, and nothing when it asks none. `number` is that of its program. `status`: what it said of how things stand. */
export type Peeked = 'nobody' | 'silent' | 'cannot-begin' | { readonly number: number | null; readonly trouble: Trouble | null; readonly queue: 'answers' | 'silent' | null; readonly status?: Uint8Array };
export type Peek = (asksQueue: boolean) => Promise<Peeked>;

/** What the guard has just ended of a session, in the form that it keeps. Nothing, when no receiver is there, or one that does not say so. */
export type SeesEnded = (session: Name) => Promise<Uint8Array | null>;

/** `takes` reads the answer while the connection is still there. */
async function ask<T>(here: Here, clock: Clock, word: 'status' | 'report' | 'guard-ended', said: object, takes: (heard: Heard) => Promise<T>): Promise<T | 'nobody' | 'silent'> {
  const raw = await within(clock, PATIENCE, here.knock(), (late) => { if (typeof late !== 'string') late.close(); });
  if (raw === 'nobody') return raw;
  if (raw === undefined || typeof raw === 'string') return 'silent';
  const end = patient(raw, clock, PATIENCE);
  const went = await say(end, {}, word, { form: FORM, ...said });
  const heard = went === 'said' ? await hear(end, LARGEST) : 'gone';
  const out = typeof heard === 'string' ? 'silent' : await takes(heard);
  end.close();
  return out;
}

export function seesEnded(here: Here, clock: Clock): SeesEnded {
  return async (session) => {
    const came = await ask(here, clock, 'guard-ended', clean(QUESTIONS['guard-ended'], { session }), async (heard) => heard.word === 'form' ? gathered(heard.bytes) : 'gone');
    return typeof came === 'string' ? null : came;
  };
}
export function peeksAt(here: Here, clock: Clock): Peek {
  const asks = (word: 'status' | 'report', said: object) => ask(here, clock, word, said, async (heard) => ({ ...heard, whole: word === 'status' && heard.word === 'status' ? await gathered(heard.bytes) : 'gone' as const }));
  return async (asksQueue) => {
    const heard = await asks('status', clean(QUESTIONS.status, { form: FORM }));
    if (typeof heard === 'string') return heard;
    const holder = await here.holder();
    const number = typeof holder === 'string' ? null : holder.number;
    if (heard.word === 'refused') {
      const why = ANSWERS.refused(heard.json)?.refused;
      if (why === 'cannot-begin') return 'cannot-begin';
      return why === 'too-far-apart' ? { number, trouble: why, queue: null } : why === 'connection-ended' ? { number, trouble: null, queue: 'silent' } : 'silent';
    }
    const said = heard.word === 'status' ? ANSWERS.status(heard.json) : undefined;
    if (!said) return 'silent';
    const status = heard.whole === 'gone' ? {} : { status: heard.whole };
    if (!asksQueue) return { number, trouble: said.trouble, queue: null, ...status };
    // Of all that is only asked, the record is what a receiver always fetches from its queue.
    const report = await asks('report', clean(QUESTIONS.report, { since: clock.now() }));
    return { number, trouble: said.trouble, queue: typeof report !== 'string' && report.word === 'form' ? 'answers' : 'silent', ...status };
  };
}
