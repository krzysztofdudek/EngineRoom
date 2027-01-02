// The end of a command at the queue that the same account keeps on the same computer.
import type { Clock } from '../../shared/ports/clock.ts';
import type { Order, RentOrder, SettingOrder } from '../domain/asked.ts';
import type { Refusal } from '../domain/told.ts';
import { ANSWERS, FORM, LARGEST, QUESTIONS } from '../forms/here.ts';
import type { Here } from '../ports/here.ts';
import { type Unsure } from './to-receiver.ts';
import { clean, gathered, hear, patient, say, within, type Heard } from './message.ts';

export type ToOwnQueue = {
  /** Asked once. `nobody`: no queue was ever kept here. `connection-ended`: it has not heard the order. */
  rent(order: RentOrder | null): Promise<{ readonly form: Uint8Array } | Refusal | Unsure | 'nobody'>;
  settings(order: SettingOrder | null): Promise<{ readonly form: Uint8Array } | Refusal | Unsure | 'nobody'>;
  order(order: Order): Promise<'done' | Refusal | Unsure | 'nobody'>;
  /** A queue before 0.20.0 refuses it. */
  status(): Promise<{ readonly form: Uint8Array } | Refusal | Unsure | 'nobody'>;
};
const PATIENCE = 30_000;
const SILENT = { refused: 'connection-ended' } as const satisfies Refusal;

/** Unlike a receiver, a queue that says nothing is neither ended nor started from here: other computers need it, and its service sees to it. */
export function toOwnQueue(here: Here, clock: Clock): ToOwnQueue {
  /** `takes` says what an answer means, and nothing when it is none. */
  async function ask<T>(word: 'rent' | 'settings' | 'order' | 'status', said: object, takes: (heard: Heard) => Promise<T | undefined>): Promise<T | Refusal | Unsure | 'nobody'> {
    const raw = await within(clock, PATIENCE, here.knock(), (late) => { if (typeof late !== 'string') late.close(); });
    if (raw === 'nobody' && await here.holder() === 'nobody') return raw;
    if (raw === undefined || typeof raw === 'string') return SILENT;
    const end = patient(raw, clock, PATIENCE);
    const went = await say(end, {}, word, { form: FORM, ...said });
    const heard = went === 'said' ? await hear(end, LARGEST) : 'gone';
    const came = typeof heard === 'string' ? undefined : heard.word === 'refused' ? ANSWERS.refused(heard.json) : await takes(heard);
    end.close();
    return came ?? { unsure: null };
  }
  const form = async ({ word, bytes }: Heard) => { const all = word === 'form' || word === 'status' ? await gathered(bytes) : 'gone'; return all === 'gone' ? undefined : { form: all }; };
  return {
    settings: (order) => ask('settings', clean(QUESTIONS.settings, { order }), form),
    async rent(order) {
      const came = await ask('rent', clean(QUESTIONS.rent, { order }), form);
      return order === null && typeof came === 'object' && 'unsure' in came ? SILENT : came;
    },
    status: () => ask('status', clean(QUESTIONS.status, { form: FORM }), form),
    order: (order) => ask('order', clean(QUESTIONS.order, { order }), async ({ word }) => word === 'done' ? 'done' as const : undefined),
  };
}
