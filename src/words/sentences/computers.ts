// What holds for each computer and where that is said, for whoever looks after the queue.
import type { Computers, OfOne, OfQueue, SaidNow } from '../domain/computers.ts';
import { joined, listed, long, many, untilTime } from './pieces.ts';
import { tuning } from './status.ts';

const FILE = 'computers.json';
const ways = (all: readonly string[]) => listed(all.map((one) => `"${one}"`));
const DEFAULTS = 'where nothing else is said, a computer takes the jobs of every area whose card lets it. Where "room" is "by-use", jobs get at most 70 % of its cores while somebody is there, and nobody is after 10 minutes without a touch. Elsewhere the limits hold, also those in its own computer.json';
const LIMITS = ['cores', 'jobs', 'leaveCores', 'outsideMinutes', 'guessCores', 'briefSeconds', 'briefCores'];

/** As far as a person would say it in words. The rest is named as it stands there. */
function phrase({ what, value, until }: SaidNow, now: number): string {
  const then = untilTime(until, now);
  switch (what) {
    case 'last': return `takes a job only when no other computer could run it${then}`;
    case 'takes': return value === 'own' ? `takes only what is typed there${then}` : value === 'bound' ? `takes only landings and what can run nowhere else${then}` : `takes the jobs of others too${then}`;
    case 'person': return value === 'never' ? `counts as one where nobody ever is${then}` : `counts as left by its person after ${many(Number(value), 'minute')} without a touch${then}`;
    case 'gives.shared': return `gives jobs at most ${value} % of its cores while somebody is there${then}`;
    case 'gives.full': return `gives jobs at most ${value} % of its cores while nobody is there${then}`;
    case 'room': return `${value === 'by-use' ? 'gives cores by what is really used' : 'gives cores by the limits that are set'}${then}`;
  }
  if (what === 'cores' && value === 0) return `gives no cores to jobs${then}`;
  if (what === 'lastMemoryGb' && value === 0) return `never ends a job for its memory${then}`;
  return `"${LIMITS.includes(what) || what.startsWith('setAside.') ? 'limits' : 'older'}.${what}" is ${value}${then}`;
}
function rented({ rented: its }: OfOne): readonly string[] {
  if (!its) return [];
  const { most, money, empty_minutes: empty } = its;
  const stays = empty === null ? '' : empty === 0 ? ', and an empty one stays' : `, and an empty one stays for ${long(empty * 60)}`;
  return [`stands for the rented ones: at most ${most ?? 3} at once, ${money ? `for at most $${money.day} a day and $${money.month} a month` : 'and no limits of money are said here'}${stays}`];
}
function one(its: OfOne, now: number): string {
  const { name, line, shut, inside, around, only_for, programs, says } = its;
  const all = [
    ...inside ? [`runs inside ${inside} and shares its cores`] : [], ...around.length ? [`has ${listed(around)} inside it`] : [], ...only_for.length ? [`takes only jobs of ${listed(only_for)}`] : [],
    ...says.map((said) => phrase(said, now)), ...programs.length ? [`keeps memory for ${listed(programs.map(({ program, memory_gb }) => `${program} (${memory_gb} GB)`))}`] : [], ...rented(its),
  ];
  const where = line === null ? `${name} has no entry` : `${name}, line ${line}`;
  if (shut) return `${where}: gets nothing until the mistake is mended${all.length ? `. Apart from that it ${joined(all)}` : ''}`;
  return `${where}: ${all.length ? joined(all) : 'the defaults hold'}`;
}
function stands({ all, each, wrong, idle }: Computers, now: number): readonly string[] {
  return [
    `what ${FILE} says of each computer, and the line where its entry begins:`, ...all.length ? [`every computer: ${joined(all.map((said) => phrase(said, now)))}`] : [],
    ...each.map((its) => one(its, now)), DEFAULTS, ...wrong.map(tuning),
    ...idle.length ? [`${FILE}: ${ways(idle.map((name) => `limits.${name}`))} ${idle.length === 1 ? 'has' : 'have'} no effect where "room" is "by-use"`] : [],
  ];
}
const FROM = { tuning: 'from tuning.json', computer: 'from the computer.json of that computer', renting: 'from what was set for rented computers' } as const;
const WHY = { gone: 'it has no meaning any more', default: 'it says what holds without it', wrong: 'it was a mistake and had no effect', later: 'a command has set another number since' } as const;
/** What whoever goes back to the version before has to know, and for a day each line of the first start. */
function since({ made, isNew, changed, hasOld }: OfQueue): readonly string[] {
  return [
    ...made && isNew ? [
      `the first start made ${FILE}:`, ...made.wrote.map(({ path, from }) => `wrote "${path.join('.')}", ${FROM[from]}`), ...made.dropped.map(({ path, why }) => `left out "${path.join('.')}" of tuning.json: ${WHY[why]}`),
    ] : [],
    ...hasOld ? ['tuning.json has no effect any more. It stays for the way back to a version before 0.18'] : [],
    ...changed.length ? [`changed in ${FILE} since it was made, and unknown to a version before 0.18: ${ways(changed)}`] : [],
  ];
}
export function computersSaid(queue: OfQueue): readonly string[] {
  const its = queue.stands;
  if (its === 'absent') return [queue.made ? `${FILE} is not there. What it said before holds until somebody writes it again`
    : queue.runs ? `${FILE} is not there, though the queue runs. Either nobody can write into ~/.oma/engine-room/config, or nobody can read tuning.json, or the queue has not started anew since this version came. What was said before holds`
    : `${FILE} is not there yet. The queue makes it when it starts`];
  if ('unread' in its) return [`${FILE}${its.unread === null ? ': nobody can read it' : ` line ${its.unread}: from here on nobody can read it`}. What it said before holds. If it said nothing before, nothing begins on any computer until that is mended`, ...since(queue)];
  return [...stands(its, queue.now), ...since(queue)];
}
