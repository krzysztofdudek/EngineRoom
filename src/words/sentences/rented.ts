// What is said of rented computers and their money.
import type { RentForm, Status } from '../../telling/offers.ts';
import { isRentedName } from '../../line/offers.ts';
import type { Says } from '../domain/says.ts';
import { atTime, clock, day, dayAfter, listed, many, monthOf, sinceTime } from './pieces.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;
type Rented = NonNullable<RentForm['rented']>;
type Run = NonNullable<Status['rented']>['runs'][number];

const [DOT, DAY_MS] = [' \u00b7 ', 86_400_000];
const SET_ONE = 'lease rent limit <day> <month>';
export const money = (amount: number) => amount > 0 && amount < 0.01 ? 'under $0.01' : `$${amount.toFixed(2)}`;
const spent = (amount: number, limit: number | null) => `${money(amount)}${limit === null ? '' : ` of ${money(limit)}`}`;
const NUMBERS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = (count: number) => NUMBERS[count] ?? String(count);

export const spentLine = ({ on, spent_today, limit_day, spent_month, limit_month }: Pick<Rented, 'on' | 'spent_today' | 'limit_day' | 'spent_month' | 'limit_month'>, until: string | null = null): string =>
  `rented: ${on ? 'on' : 'off'}${on && until !== null ? ` until ${clock(Date.parse(until))}` : ''}${DOT}today ${spent(spent_today, limit_day)}, this month ${spent(spent_month, limit_month)}`;
/** Each share on a rented computer stands there by itself. */
export const sharesAt = (runs: readonly Run[]): readonly Run[] => runs.flatMap((one) => one.shares ? one.shares.running.filter(({ on }) => on !== null && isRentedName(on)).map(({ on, since, cores }) => ({ ...one, on, since, cores })) : [one]);
export const runLines = (runs: readonly Run[], now: number): readonly string[] =>
  sharesAt(runs).map((one) => `${one.on}${one.project === null ? '' : ` (${one.project})`}: runs: ${one.shares ? 'a share of ' : ''}job ${one.number} of ${one.typed_on}${one.title === null ? '' : ` "${one.title}"`} since ${clock(Date.parse(one.since))}${dayAfter(one.since, now)}`);

type WhyNoMore = NonNullable<NonNullable<Status['rented']>['no_more']> & Pick<Rented, 'spent_today' | 'limit_day' | 'spent_month' | 'limit_month' | 'computers' | 'wanted' | 'each'>;
function untilGone({ must_go: must, computers }: WhyNoMore): string {
  if (must === null) return 'now';
  if (computers === 1) return 'until the one that is there has ended';
  if (must === computers && computers === 2) return 'until both have ended';
  return must === computers ? `until all ${inWords(computers)} have ended` : `until ${inWords(must)} of the ${inWords(computers)} ${must === 1 ? 'has' : 'have'} ended`;
}
function goesOn(at: string | null, now: number): string[] {
  if (at === null) return [];
  const then = Date.parse(at);
  return [then - now <= DAY_MS ? `renting goes on at ${clock(then)}` : `renting goes on from ${day(then)}`];
}
const usedUp = (left: number, cost: number, when: string) =>
  `nothing more is rented ${when}: ${left > 0 ? `${money(left)} is left, and the next job may cost ${money(cost)}` : 'nothing is left'}`;
const tries = (at: string | null) => at === null ? '' : `, and the next try is at ${clock(Date.parse(at))}`;

/** What keeps the next computer away. */
function why(rented: WhyNoMore, now: number): readonly string[] {
  const { why_not, aside, next_cost, goes_on_at, computers, stopped, stopped_at, must_go, each } = rented;
  const givesWay = must_go === null && each?.some(({ state, leaves }) => state === 'free' && !leaves);
  switch (why_not) {
    case null: return [];
    case 'off': return !computers ? [] : [computers === 1 ? 'the one that is there goes when its job has ended' : `the ${inWords(computers)} that are there go when their jobs have ended`];
    case 'unknown-money': return ['nothing is rented until the renting service says what was spent this month'];
    case 'stopped': {
      const since = `nothing is rented${sinceTime(stopped_at === null ? null : Date.parse(stopped_at), now)}`;
      return [stopped === 'refuses-key' ? `${since}: the renting service refuses the key. Somebody has to look at the account there, or give another key with: ${SET_ONE}`
        : `${since}: five computers in a row did not come up, or could run nothing. One is tried every half hour, and at once after: lease rent on`];
    }
    // The queue has one code for both.
    case 'pause': return [`nothing is rented just now, because the last computer did not come up or could run nothing, or because the renting service starts no more for now${tries(goes_on_at)}`];
    case 'starts-of-the-day': return [`the renting service starts no more computers today without more money${tries(goes_on_at)}`];
    case 'over-the-limit': {
      const [day, month] = [rented.limit_day ?? 0, rented.limit_month ?? 0];
      return [`nothing is rented for the next job: it may cost ${money(next_cost)}, and the limit of a whole ${day <= month ? 'day' : 'month'} is ${money(Math.min(day, month))}. Set a higher one with: ${SET_ONE}`];
    }
    // With none wanted the line of the numbers says it.
    case 'most-at-once': return rented.wanted === 0 ? [] : givesWay ? ['no more are rented at once, and an empty one goes for a job that needs its place'] : [`no more are rented at once, so nothing more is rented ${untilGone(rented)}`];
    case 'money-set-aside': return [givesWay ? `${money(aside)} more is set aside for what is there, and an empty one goes for a job that needs its money` : `${money(aside)} more is set aside for what runs, so nothing more is rented ${untilGone(rented)}`];
    case 'money-of-the-day': return [usedUp((rented.limit_day ?? 0) - rented.spent_today, next_cost, 'today'), ...goesOn(goes_on_at, now)];
    case 'money-of-the-month': return [usedUp((rented.limit_month ?? 0) - rented.spent_month, next_cost, 'this month'), ...goesOn(goes_on_at, now)];
    default: return ['nothing more is rented now'];
  }
}
/** The line of the money in `lease status`, once. That renting has stopped stands there as something unusual. */
export function rentedLine(rented: NonNullable<Status['rented']>, now: number): string {
  const { no_more, computers = 0 } = rented;
  return [spentLine(rented), ...no_more && no_more.why_not !== 'stopped' ? why({ ...rented, ...no_more, computers }, now) : []].join(DOT);
}
const ends = ({ money_ends, money_of, each }: Rented, now: number): readonly string[] => money_ends === null ? []
  : [`${each?.some(({ empty }) => empty) ? 'as it goes now' : 'at the rate of the last hour'} renting ends for ${money_of === 'month' ? 'this month' : 'today'} at about ${clock(Date.parse(money_ends))}${dayAfter(money_ends, now)}`];

const hours = (some: number) => some > 0 && some < 0.1 ? 'under 0.1 hours' : `${Number(some.toFixed(1))} ${Number(some.toFixed(1)) === 1 ? 'hour' : 'hours'}`;
/** The numbers, and each computer that runs no job that is shown. An older queue says none of this. */
function computerLines({ wanted, hours_month, each, runs }: Rented, now: number): readonly string[] {
  if (wanted === undefined || hours_month === undefined || each === undefined) return runLines(runs, now);
  return [
    `up to ${wanted}${DOT}there: ${each.length}${DOT}${hours(hours_month)} of rented computers used this month`,
    ...each.flatMap(({ name, state, leaves, empty }) => {
      const after = leaves ? ', and goes then' : '';
      const shown = runLines(sharesAt(runs).filter(({ on }) => on === name), now);
      if (shown.length) return shown.map((line) => `${line}${after}`);
      if (empty && !leaves) {
        const [since, until] = [empty.since, empty.until].map((at) => at === null ? null : `${clock(Date.parse(at))}${dayAfter(at, now)}`);
        return [`${name} (${empty.project}): empty since ${since}, stays${until === null ? '' : ` until ${until}${empty.money_ends ? ', then the money is used up' : ''}`} (empty_minutes ${empty.minutes})`];
      }
      return [`${name}: ${state === 'runs' ? `runs: a job of another computer${after}` : leaves ? 'goes' : state === 'comes' ? 'is coming up' : 'free'}`];
    }),
  ];
}
export function rented({ form: { rented: its, fault_at }, now }: Of<'rented'>): string {
  const fault = fault_at === null ? [] : [`renting had a fault ${atTime(Date.parse(fault_at), now)}`];
  if (!its) return [`rented: nothing, because no limit is set. Set one with: ${SET_ONE}`, ...fault].join(DOT);
  return [[spentLine(its, its.until), ...why(its, now), ...ends(its, now), ...fault].join(DOT), ...computerLines(its, now)].join('\n');
}
const allows = (areas: readonly string[]) => !areas.length ? 'no card allows it' : `the ${areas.length === 1 ? 'card' : 'cards'} of ${listed(areas)} ${areas.length === 1 ? 'allows' : 'allow'} it`;
export function rentLimit({ rented: its }: Of<'rent-limit'>): string {
  const { limit_day, limit_month, spent_today, spent_month, month_ends, month_is_billed, why_not, areas, on } = its;
  const at = Date.parse(month_ends);
  const month = month_is_billed ? `This month ends on ${day(at)}, as on the bill` : `This month ends with ${monthOf(at - 1)}`;
  const so_far = why_not === 'unknown-money' ? 'the renting service has not said yet what is spent' : `${money(spent_month)} is spent, today ${spent_today ? money(spent_today) : 'nothing'}`;
  return `Rented computers may cost ${money(limit_day ?? 0)} a day and ${money(limit_month ?? 0)} a month. ${month}: ${so_far}.
Work goes there when the card of its area has "rented": true, and then every command of its projects may go. The card of a client never allows it. Now ${allows(areas)}.${on ? '' : '\nRenting is off. Switch it on with: lease rent on'}`;
}
export const rentOn = ({ until }: Of<'rent-on'>): string => until === null ? 'Computers are rented from now on, as long as the money lasts.'
  : `Computers are rented until ${clock(until)}. Then the last one goes, and a job that still runs there goes back into the queue.`;
export function rentSize({ most, rented: { each = [], on } }: Of<'rent-size'>): string {
  const goes = each.filter(({ leaves }) => leaves).length;
  return [
    most === 0 ? 'No computer is rented from now on.' : `Up to ${many(most, 'rented computer')} from now on, when jobs wait and the money lasts.`,
    ...goes ? [`${goes} of those that are there ${goes === 1 ? 'goes' : 'go'}: an empty one at once, a busy one when its job has ended.`] : [],
    ...on ? [] : ['Renting is off. Switch it on with: lease rent on'],
  ].join(' ');
}
export function rentOff({ now, there }: Of<'rent-off'>): string {
  const computers = there.length;
  if (now && computers) return `Nothing is rented any more, but the renting service has not said yet that ${listed(there)} ${computers === 1 ? 'is' : 'are'} gone. Type it again in a minute.`;
  if (now) return 'Nothing is rented any more. What was rented goes now, and a job that still ran there goes back into the queue.';
  return computers ? `Nothing new is rented. ${many(computers, 'rented computer')} ${computers === 1 ? 'goes when its job has' : 'go when their jobs have'} ended.` : 'Nothing new is rented, and no rented computer is there.';
}
export const rentNotKept = ({ off }: Of<'rent-not-kept'>): string => `lease: the disk is full, so the order could not be kept. ${off === null ? 'Nothing changed'
  : `Until the queue begins anew it holds all the same: nothing new is rented, and what was rented goes ${off === 'now' ? 'now' : 'when its jobs have ended'}. Make room, and type it again`}`;
const NOT_WRITTEN = {
  'computers-not-there': ['computers.json is not there', 'Write the file again, then type the order again'],
  'computers-unread': ['nobody can read computers.json', 'lease check says where the mistake is. Mend it, then type the order again'],
  'computers-not-written': ['nobody can write computers.json', 'Look whether the disk is full, or whether its folder takes a change'],
} as const;
export const rentNotWritten = ({ why }: Of<'rent-not-written'>): string => `lease: ${NOT_WRITTEN[why][0]}, so the order could not be kept. ${NOT_WRITTEN[why][1]}. Nothing changed`;
export const rentAlone = (): string => 'lease: with one computer nothing is rented. Renting needs a queue, and is switched on the computer that keeps it. Nothing changed';
export const onlyQueueRents = (): string => 'lease: what rented computers cost is said and switched only on the computer that keeps the queue. Nothing changed';
export const asksKey = (): string => 'Computers are rented at boat.dev. Paste the key of your account there; it is not shown: ';
export const noKey = ({ why: code }: Of<'no-key'>): string => code === 'nobody'
  ? `lease: renting needs the key of an account at boat.dev, and only a person at a terminal can give it. Type this there. Nothing changed`
  : `lease: ${code === 'cut' ? 'no key was given' : 'that is no key'}. Nothing changed`;
