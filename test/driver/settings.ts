// What can be set on a day in April, with Alice at the computer that keeps the queue.
import type { HoldsNow } from '../../src/telling/offers.ts';
import type { Sees } from '../../src/telling/domain/sees.ts';
import { at, name } from './alice.ts';

const OWN = name('Own work'), FERRIES = name('Osprey Ferries');
export const STEERS: Sees = { self: name('Anvil'), areas: 'all', steers: true };
const one = (called: string, area: typeof OWN, more: Partial<HoldsNow['computers'][number]['holds']> = {}): HoldsNow['computers'][number] =>
  ({ name: name(called), areas: [area], holds: { in_queue: { value: true }, 'gives.shared': { value: 70, idle: true, idle_for: 'fixed-cores' }, person: { value: 10 }, ...more } });
export const HOLDS: HoldsNow = {
  rented: { areas: [OWN], holds: { 'rent.on': { value: true }, 'rent.most': { value: 3, used: 3 }, 'rent.day': { value: 6, used: 4.65 }, 'rent.month': { value: 40, used: 21.4 }, 'rent.stays': { value: false } } },
  computers: [one('Anvil', OWN)], areas: [{ name: OWN, rented: true }],
  sets: new Map([['rent.month', { by: 'person', on: name('Anvil'), from: name('page'), since: at('07:30:00') - 2 * 86_400_000 }]]), ends: new Map(),
};
/** With another area, a computer that takes no jobs until the evening, and one whose share counts. */
export const MORE: HoldsNow = {
  ...HOLDS, computers: [...HOLDS.computers, one('Heron', FERRIES, { in_queue: { value: false, until: at('18:00:00'), then: true }, 'gives.shared': { value: 50 }, person: { value: 0 } })],
  areas: [...HOLDS.areas, { name: FERRIES, rented: false }], ends: new Map([['rent.month', { until: at('22:00:00'), then: 30 }]]),
};
