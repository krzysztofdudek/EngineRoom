// The renting service, invented. It keeps its own count of what everything really costs, whatever it tells.
import type { Listed, NoStarts, NotDone, Offer, Renting } from '../../../src/rent/offers.ts';
import type { Mark, Name } from '../../../src/shared/domain/texts.ts';

export const OFFER: Offer = { currency: 'USD', sizes: { default: { cores: 4, memory_mb: 7168, per_minute: 30_000 }, large: { cores: 8, memory_mb: 16_384, per_minute: 60_000 } } };
export type Box = { readonly called: Mark; readonly size: keyof Offer['sizes']; readonly from: number; goes_at: number; ended: number | null; readonly comes_as: { readonly name: Name; readonly key: () => Uint8Array } };
const MONTH_MS = 30 * 86_400_000;
type Word = 'rent' | 'longer' | 'end' | 'list' | 'spent';
/** What happens to one word. `lost`: it is done, and the answer never comes. `unheard`: it is not done, and nobody knows. */
export type Fate = 'done' | 'lost' | 'unheard' | 'refuses-key' | 'no-starts' | 'no-room';

export function invented({ now, fate = () => 'done', waits = async () => {}, bills_at: bills = null, old = () => 0, price = () => 1 }: {
  now(): number;
  fate?: (word: Word) => Fate;
  /** How long a word and its answer are on their way. */
  waits?: (word: Word) => Promise<void>;
  bills_at?: number | null | (() => number | null);
  /** So old, in milliseconds, is what it tells just now of its computers and of the money. */
  old?: () => number;
  /** So many times what stands in its list of prices it asks now. */
  price?: () => number;
}) {
  const boxes: Box[] = [];
  const goneAt = (one: Box) => Math.min(one.goes_at, one.ended ?? Infinity);
  const isThere = (one: Box, at = now()) => one.from <= at && at < goneAt(one);
  const costs = (one: Box, at = now()) => Math.max(0, Math.min(at, goneAt(one)) - one.from) / 60_000 * OFFER.sizes[one.size].per_minute;
  const find = (called: Mark) => boxes.find((one) => one.called === called);
  const forgotten = new Set<Mark>();
  /** What the account may rent. */
  const plan = { large: true, /** What a new one begins from. */ from: 'picture one' as Name | 'could not ask', /** What it says of its starts, when it says anything. */ starts: null as null | { readonly left?: number; readonly full?: NoStarts } };
  const said: string[] = [];
  /** From now on it hears nothing. */
  let deaf = false;

  async function speaks<T>(word: Word, does: () => T | NotDone): Promise<T | NotDone> {
    said.push(word);
    await waits(word);
    const how = deaf ? 'unheard' : fate(word);
    if (how === 'unheard') return 'could not ask';
    if (how !== 'done' && how !== 'lost') return how;
    const answer = does();
    await waits(word);
    return how === 'lost' ? 'could not ask' : answer;
  }
  const renting: Renting = {
    offer: OFFER,
    begins_from: async () => plan.from,
    rent: ({ called, size, goes_at, comes_as }) => speaks<'done' | 'not-there' | 'no-large' | NoStarts>(comes_as ? 'rent' : 'longer', () => {
      const one = find(called);
      if (one) { if (!isThere(one)) return 'not-there'; one.goes_at = Math.max(one.goes_at, goes_at); return 'done'; }
      if (!comes_as) return 'not-there';
      if (plan.starts?.full) return plan.starts.full;
      if (size === 'large' && !plan.large) return 'no-large';
      boxes.push({ called, size, from: now(), goes_at, ended: null, comes_as });
      return 'done';
    }),
    list: () => speaks<readonly Listed[]>('list', () => { const at = now() - old(); return boxes.filter((one) => isThere(one, at) && !forgotten.has(one.called)).map(({ called, goes_at }) => ({ called, goes_at })); }),
    end: (called) => speaks<'done' | 'not-there'>('end', () => {
      const one = find(called);
      if (!one || !isThere(one) || forgotten.has(called)) return 'not-there';
      one.ended = now();
      return 'done';
    }),
    spent: () => speaks('spent', () => {
      const at = now() - old();
      const bills_at = typeof bills === 'function' ? bills() : bills;
      const isAfter = bills_at !== null && at >= bills_at;
      return { spent: Math.floor(boxes.reduce((sum, one) => sum + costs(one, at) - (isAfter ? costs(one, bills_at) : 0), 0) * price()), ends_at: isAfter ? bills_at + MONTH_MS : bills_at, ...plan.starts?.left !== undefined && { starts_left: plan.starts.left } };
    }),
  };
  return {
    set deaf(now: boolean) { deaf = now; },
    renting, boxes, said, plan, isThere, costs, goneAt,
    /** It is there and costs money, and the service does not know it any more. */
    forgets(called: Mark) { forgotten.add(called); },
    /** One that nobody has asked for here. */
    has(called: string, goes_at: number, comes: string) { boxes.push({ called: called as Mark, size: 'default', from: now(), goes_at, ended: null, comes_as: { name: comes as Name, key: () => new Uint8Array(32) } }); },
  };
}
