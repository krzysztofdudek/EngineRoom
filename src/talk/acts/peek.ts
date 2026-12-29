// Asks a receiver how things stand, only when one is there. Nothing is started, and nothing is ended that does not answer.
import type { Clock } from '../../shared/ports/clock.ts';
import type { Trouble } from '../domain/key.ts';
import { ANSWERS, FORM, LARGEST, QUESTIONS } from '../forms/here.ts';
import type { Here } from '../ports/here.ts';
import { clean, hear, patient, say, within, type Heard } from './message.ts';

const PATIENCE = 30_000;
/** `queue`: whether the queue that the receiver asks answered it, and nothing when it asks none. `number` is that of its program. */
export type Peeked = 'nobody' | 'silent' | 'cannot-begin' | { readonly number: number | null; readonly trouble: Trouble | null; readonly queue: 'answers' | 'silent' | null };
export type Peek = (asksQueue: boolean) => Promise<Peeked>;

export function peeksAt(here: Here, clock: Clock): Peek {
  async function ask(word: 'status' | 'report', said: object): Promise<Heard | 'nobody' | 'silent'> {
    const raw = await within(clock, PATIENCE, here.knock(), (late) => { if (typeof late !== 'string') late.close(); });
    if (raw === 'nobody') return raw;
    if (raw === undefined || typeof raw === 'string') return 'silent';
    const end = patient(raw, clock, PATIENCE);
    const went = await say(end, {}, word, { form: FORM, ...said });
    const heard = went === 'said' ? await hear(end, LARGEST) : 'gone';
    end.close();
    return typeof heard === 'string' ? 'silent' : heard;
  }
  return async (asksQueue) => {
    const heard = await ask('status', clean(QUESTIONS.status, { form: FORM }));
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
    if (!asksQueue) return { number, trouble: said.trouble, queue: null };
    // Of all that is only asked, the record is what a receiver always fetches from its queue.
    const report = await ask('report', clean(QUESTIONS.report, { since: clock.now() }));
    return { number, trouble: said.trouble, queue: typeof report !== 'string' && report.word === 'form' ? 'answers' : 'silent' };
  };
}
