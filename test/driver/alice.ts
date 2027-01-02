// Alice's computers on the day of docs/design.md, parts 14 and 15, at 14:10, as the queue knows them.
import { isCommitNumber, isMark, isName, isSum, type Name } from '../../src/shared/domain/texts.ts';
import type { Sees } from '../../src/telling/domain/sees.ts';
import type { Computer, Group, Job, Runs, Stands, Waits } from '../../src/telling/domain/stands.ts';
import { given } from '../../sim/worlds/one-job.ts';

export const name = (text: string): Name => given(isName, text);
export const at = (time: string): number => Date.parse(`2027-04-14T${time}Z`);
const OWN = { area: name('Own work'), outside: 'counts' } as const;
export const CLIENT = { area: name('Osprey Ferries'), outside: 'counts' } as const;
export const TILL = { area: name('Till'), outside: 'counts' } as const;
export const [TREE, COMMAND] = [given(isCommitNumber, '5e0b7c41'.repeat(5)), given(isSum, '0c1d22e8'.repeat(8))];

const [BOOK, HARBOUR, TIDES, WAVES] = ['brook/tidebook', 'brook/harbour', 'Tides page', 'Harbour waves'].map(name) as [Name, Name, Name, Name];
export const job = (number: number, typedOn: string, project: Name | null, title: Name | null, typedAt: string, more: Partial<Job> = {}): Job =>
  ({ number, typedOn: name(typedOn), project, title, typedAt: at(typedAt), system: 'linux', gpu: false, landing: false, stays: false, tree: TREE, commandSum: COMMAND, ...OWN, ...more });
export const runs = (one: Job, on: string, began: string, cores: number, usualSeconds: number | null = null): Runs => ({ ...one, run: given(isMark, `r${one.number}`), on: name(on), cores, givenAt: at(began) - 5_000, beganAt: at(began), usualSeconds, fewerCores: false, expectedSeconds: usualSeconds, state: 'runs' });
export const waits = (one: Job, ahead: number, more: Partial<Waits> = {}): Waits => ({ ...one, why: 'no-free-cores', on: null, ahead, notRented: null, neverRented: null, startsAbout: null, sinceAt: one.typedAt, usualSeconds: null, onlyRented: false, mayBeRented: false, reasons: [], ...more });
export const computer = (called: string, area: Name | null, loadPercent = 71): Computer => ({ name: name(called), areas: area === null ? [] : [area], state: 'works', since: null, loadPercent, diskFreeMb: 210_000, memoryFreeMb: 9_200, gpu: null, noCores: null });
export const alone = (one: Computer, cores: number): Group => ({ name: one.name, cores, held: [], limits: [], onlyOwnJobs: false, brake: null, memoryBrake: null, lastResort: null, whole: { processors: 12, ceiling: cores, used: { of: one.name, cores: 9.7, jobs: 1.2, at: at('12:09:50') } }, mode: null, computers: [one] });

export const STANDS: Stands = {
  faults: [],
  at: at('12:10:00'),
  groups: [
    alone(computer('Anvil', OWN.area), 8), alone({ ...computer('Heron', OWN.area), gpu: 'free' }, 6), alone(computer('Gable', CLIENT.area), 4), alone(computer('Skiff', TILL.area), 4),
    alone(computer('Kettle', null), 0),
  ],
  runs: [
    runs(job(478, 'Heron', BOOK, TIDES, '12:06:00'), 'Anvil', '12:06:05', 4, 360),
    runs(job(469, 'Anvil', HARBOUR, WAVES, '11:50:00'), 'Anvil', '11:50:05', 2),
    runs(job(470, 'Heron', BOOK, TIDES, '12:01:00', { system: 'macos' }), 'Heron', '12:01:05', 3),
    runs(job(480, 'Gable', name('osprey/booking'), name('Booking form'), '12:07:00', CLIENT), 'Gable', '12:07:05', 2),
    runs(job(476, 'Skiff', name('till/figures'), name('Figures'), '12:05:00', TILL), 'Skiff', '12:05:05', 2),
    runs(job(472, 'Anvil', HARBOUR, WAVES, '12:02:00'), 'Rented 1', '12:03:00', 4, 540),
    runs(job(473, 'Anvil', HARBOUR, WAVES, '12:02:00'), 'Rented 2', '12:03:00', 4, 540),
    runs(job(475, 'Anvil', HARBOUR, WAVES, '12:02:00'), 'Rented 3', '12:04:00', 4, 540),
  ],
  waits: [
    waits(job(481, 'Anvil', BOOK, name('Timetable import'), '12:08:00'), 0, { notRented: 'project-says-no' }),
    waits(job(483, 'Anvil', HARBOUR, WAVES, '12:09:00'), 1, { notRented: 'too-large' }),
    waits(job(484, 'Skiff', name('till/figures'), name('Figures'), '12:09:30', TILL), 2),
  ],
  rented: {
    areas: [OWN.area], on: true, works: 3, spentToday: 4.65, limitDay: 6, spentMonth: 21.4, limitMonth: 40, currency: 'USD', endsAt: at('12:58:00'), whyNotMore: 'money-set-aside', priceHour: 1.8, switched: { on: true, by: 'person', since: at('08:00:00') },
    more: { until: null, aside: 1.2, monthEnds: Date.parse('2027-04-27T09:00:00Z'), isBilled: true, moneyEnds: at('12:58:00'), moneyOf: 'day', whyNot: 'money-set-aside', nextCost: 0.63, mustGo: 2, goesOnAt: null, stopped: null, stoppedAt: null, isAwaited: false, there: ['Rented 1', 'Rented 2', 'Rented 3'].map(name),
      wanted: 3, hoursMonth: 12.5, each: ['Rented 1', 'Rented 2', 'Rented 3'].map((one) => ({ name: name(one), state: 'runs', leaves: false })),
    },
  },
  unusual: [{ what: 'money-ends', computer: null, since: at('12:09:00') }],
  pause: null, pauses: [], first: null, avoids: [], typed: [], lately: null, wrongTuning: [],
};

/** Front Desk, with the key of part 15. */
export const DESK: Sees = { self: null, areas: [OWN.area], steers: true };
export const GABLE: Sees = { self: name('Gable'), areas: [CLIENT.area], steers: false };
