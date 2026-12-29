import type { End } from '../../passage/offers.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import { FORM, LARGEST } from '../forms/here.ts';
import { hear, patient, say } from './message.ts';

const HEARS_WITHIN = 30_000;
/**
 * Asks a receiver that has the line to make way, and waits until it is gone, however long its jobs take. `stays`: it was not started by a
 * command, so it goes for nobody. `gone`: it went, or it has not understood.
 */
export async function makesWay(raw: End, clock: Clock): Promise<'went' | 'stays' | 'gone'> {
  const end = patient(raw, clock, HEARS_WITHIN);
  const heard = await say(end, {}, 'make-way', { form: FORM }) === 'said' ? await hear(end, LARGEST) : 'gone';
  if (typeof heard === 'string' || heard.word !== 'done') { end.close(); return typeof heard === 'string' ? 'gone' : 'stays'; }
  end.waitsForEver();
  while (await end.some(1) !== 'gone');
  end.close();
  return 'went';
}
