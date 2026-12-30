// The renting service as its public pages describe it: JSON over HTTPS, with one key.
import { readFile } from 'node:fs/promises';
import { count, either, flag, list, one, orNull, shape, text } from '../../../line/offers.ts';
import { isMark, isName, type Mark } from '../../../shared/domain/texts.ts';
import type { NoStarts, NotDone, Offer } from '../../domain/state.ts';
import type { Clock } from '../../../shared/ports/clock.ts';
import type { Renting } from '../../ports/renting.ts';
import { THERE } from './ssh.ts';
import { holdsWays, type Opens, type WayIn } from './ways.ts';

/** 1 dollar is 1 000 000. The prices of a minute stand in its list of prices: 0.036 and 0.072 dollars an hour. */
export const OFFER: Offer = { currency: 'USD', sizes: { default: { cores: 4, memory_mb: 7168, per_minute: 600 }, large: { cores: 8, memory_mb: 15_360, per_minute: 1200 } } };
/** Each computer carries its name for the queue under this label. What has no such label is somebody else's. */
const LABEL = 'engine-room';
const PLACE = 'https://boat.dev/api/v1';
/** What a new computer runs once: `rented/begin` of the newest release, which brings Engine Room and starts its receiver. */
const BEGINS = 'set -o pipefail\ncurl -fsSL --retry 5 --retry-all-errors https://github.com/krzysztofdudek/EngineRoom/releases/latest/download/begin | bash\n';
/** With a kept picture, what lies in it: a copy of a release, and `begin` and `install` there take it from there. */
const BEGINS_THERE = 'bash "$HOME/.oma/engine-room/rented/begin"\n';
/** `wrong`: something is said there that is no name. `could not ask`: the file is there and cannot be read. Either rents nothing. */
export type Picture = string | null | 'wrong' | 'could not ask';
/** The one line of the file at `path` names the kept picture. Without the file there is none. */
export const pictureIn = (path: string) => async (): Promise<Picture> => {
  try {
    const [, name] = /^([A-Za-z0-9._-]{1,100})\r?\n?$/.exec(await readFile(path, 'utf8')) ?? [];
    return name ?? 'wrong';
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    return 'could not ask';
  }
};
/** So it says that the plan of the account has no computer of that size. */
const NO_LARGE = ['machine_class_plan_required', 'plan_required', 'trial_machine_class_not_allowed'];
const [ANSWERS_MS, RENTS_MS] = [20_000, 60_000];

type How = { readonly method: string; readonly headers: Readonly<Record<string, string>>; readonly body?: string; readonly redirect: 'error'; readonly signal: AbortSignal };
/** `fetch`, or an invented service in its place. */
export type Asks = (where: string, how: How) => Promise<{ readonly status: number; json(): Promise<unknown> }>;

const any = (some: unknown): some is string => typeof some === 'string';
const dollars = (some: unknown): number | undefined => typeof some === 'number' && Number.isFinite(some) && some >= 0 ? some : undefined;
const moment = (some: unknown): number | undefined => { const at = typeof some === 'string' ? Date.parse(some) : NaN; return Number.isNaN(at) ? undefined : at; };
/** A number is seconds since 1970, or milliseconds when it would lie thousands of years ahead. */
const inSeconds = (some: unknown): number | undefined => typeof some === 'number' && Number.isFinite(some) && some > 0 ? some < 1e11 ? some * 1000 : some : undefined;
const labelled = shape<{ labels: { [LABEL]: Mark } }>({ labels: shape({ [LABEL]: text(isMark) }) });
const listed = shape<{ id: string; state: string; archiveAfter: number | null }>({ id: text(any), state: text(any), archiveAfter: orNull(moment) });
const readPage = shape<{ sandboxes: readonly unknown[]; pageInfo: { hasMore: boolean; nextCursor: string | null } }>({ sandboxes: list((some) => some), pageInfo: shape({ hasMore: flag, nextCursor: orNull(text(any)) }) });
const readMade = shape<{ sandbox: { id: string; state: string } }>({ sandbox: shape({ id: text(any), state: text(any) }) });
const readLimits = shape<{ canStart: boolean; nextStartDollars: number | null }>({ canStart: flag, nextStartDollars: orNull(dollars) });
/** What its pages do not list, or list as nothing, may come in any form, and what cannot be read is as if it had said nothing. */
const orElse = <T>(read: (some: unknown) => T | undefined) => (some: unknown): T | null => read(some) ?? null;
const WINDOWS = ['day', 'hour', 'minute'] as const;
const left = orElse(shape({ remaining: count }));
const readStarts = shape({
  starts: orElse(shape<Readonly<Record<typeof WINDOWS[number], { readonly remaining: number } | null>>>({ day: left, hour: left, minute: left })),
  startWindowFull: orElse(shape({ window: orElse(one(...WINDOWS)), freesAt: orElse(either(moment, inSeconds)) })),
});
/** The longest window that is full holds for the longest time. */
function noStartsIn(json: unknown): NoStarts | 'no-starts' {
  const { starts = null, startWindowFull: its = null } = readStarts(json) ?? {};
  const [full, frees_at] = [its?.window ?? WINDOWS.find((window) => starts?.[window]?.remaining === 0) ?? null, its?.freesAt ?? null];
  return full === null && frees_at === null ? 'no-starts' : { full, frees_at };
}
const readPeriod = shape<{ planIncluded: { periodEnd: number | null } | null }>({ planIncluded: orNull(shape({ periodEnd: orNull(moment) })) });
const readUsage = shape<{ groups: readonly { value: string | null; dollars: number }[] }>({ groups: list(shape({ value: orNull(text(any)), dollars })) });
/** The words go to a program, so none of them may look like an option of it. */
const [HOST, ADDRESS, USER, HOST_KEY] = [/^[\w:][\w.:-]*$/, /^([\w][\w.-]*|\[[\da-f:]+\]):(\d{1,5})$/i, /^\w[\w-]*$/, /^(?:ssh|ecdsa)-[\w-]+ [A-Za-z0-9+/=]+$/];
const like = (what: RegExp) => (some: unknown): some is string => typeof some === 'string' && what.test(some);
const readWayIn = shape<{ machineIp: string | null; sshEndpoint: string | null; sshUser: string; hostKey: string }>({ machineIp: orNull(text(like(HOST))), sshEndpoint: orNull(text(like(ADDRESS))), sshUser: text(like(USER)), hostKey: text(like(HOST_KEY)) });
function wayInOf(some: unknown): WayIn | undefined {
  const its = readWayIn(some);
  if (!its) return undefined;
  const [, host = its.machineIp, port = '22'] = ADDRESS.exec(its.sshEndpoint ?? '') ?? [];
  return host === null ? undefined : { host: host.replace(/^\[|\]$/g, ''), port: Number(port), user: its.sshUser, host_key: its.hostKey };
}
const readRefusal = shape<{ error: { code: string } }>({ error: shape({ code: text(any) }) });

/** In every other state, also in one that nobody knows yet, it can cost money. */
const isGone = (state: string) => ['archiving', 'archived', 'cancelled'].includes(state);
/** The same day of the month before, or the last day of a shorter one. */
function monthBefore(ends_at: number): number {
  const end = new Date(ends_at);
  const [year, month] = [end.getUTCFullYear(), end.getUTCMonth()];
  const day = Math.min(end.getUTCDate(), new Date(Date.UTC(year, month, 0)).getUTCDate());
  return Date.UTC(year, month - 1, day, end.getUTCHours(), end.getUTCMinutes(), end.getUTCSeconds());
}

/**
 * `key` is asked before each word, so another key counts at once. `starts_from` is asked before each renting: a kept picture of
 * a computer on which Engine Room is there already, or nothing. Then it is the newest release, of which `release` is the best guess:
 * the one that keeps the queue.
 */
export function rentingAt({ place = PLACE, key, clock, starts_from, release = 'public', ways, asks = fetch }: {
  readonly place?: string; readonly key: () => Promise<string | null>; readonly clock: Clock; readonly starts_from: () => Promise<Picture>; readonly release?: string;
  /** How a way is opened, and the key that has to be let in for it. */
  readonly ways: { readonly opens: Opens; key(): Promise<string | 'could not ask'> };
  readonly asks?: Asks;
}): Renting {
  const { now } = clock;
  type Answer = { readonly status: number; readonly json: unknown; readonly code: string };
  const ids = new Map<Mark, string>();
  /** A list that was asked before can still name them. */
  const ended = new Set<Mark>();

  async function says(method: string, where: string, { body, headers = {}, limit = ANSWERS_MS }: { body?: unknown; headers?: Readonly<Record<string, string>>; limit?: number } = {}): Promise<Answer | 'refuses-key' | 'could not ask'> {
    const word = await key();
    if (word === null) return 'refuses-key';
    let answer: Answer;
    try {
      const its = await asks(`${place}${where}`, {
        method, redirect: 'error', signal: AbortSignal.timeout(limit),
        headers: { authorization: `Bearer ${word}`, accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const json = await its.json();
      answer = { status: its.status, json, code: readRefusal(json)?.error.code ?? '' };
    } catch { return 'could not ask'; }
    // It refuses other things too with 403, and those say nothing of the key.
    return answer.status === 401 || answer.code.startsWith('api_key_') ? 'refuses-key' : answer;
  }
  const isRight = ({ status }: Answer) => status >= 200 && status < 300;

  async function pages(filter: string): Promise<readonly { readonly called: Mark; readonly id: string; readonly goes_at: number }[] | NotDone> {
    const all: { called: Mark; id: string; goes_at: number }[] = [];
    let cursor: string | null = null;
    do {
      const answer = await says('GET', `/sandboxes?limit=200&state=${encodeURIComponent('!archived')}${filter}${cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`}`);
      if (typeof answer === 'string') return answer;
      const page = isRight(answer) ? readPage(answer.json) : undefined;
      if (!page || (page.pageInfo.hasMore && page.pageInfo.nextCursor === null)) return 'could not ask';
      for (const some of page.sandboxes) {
        const called = labelled(some)?.labels[LABEL];
        if (!called) continue;
        const one = listed(some);
        if (!one) return 'could not ask';
        ids.set(called, one.id);
        if (!isGone(one.state)) all.push({ called, id: one.id, goes_at: one.archiveAfter ?? Number.MAX_SAFE_INTEGER });
      }
      cursor = page.pageInfo.hasMore ? page.pageInfo.nextCursor : null;
    } while (cursor !== null);
    return all;
  }
  /** Its number at the service. After a new start of the queue only the service knows it. */
  async function idOf(called: Mark): Promise<{ readonly id: string } | 'not-there' | NotDone> {
    const known = ids.get(called);
    if (known !== undefined) return { id: known };
    const all = await pages(`&label=${encodeURIComponent(`${LABEL}=${called}`)}`);
    if (typeof all === 'string') return all;
    const its = all.find((one) => one.called === called);
    return its ? { id: its.id } : 'not-there';
  }
  /** Something said to one that is there. */
  async function tells(called: Mark, does: (id: string) => Promise<Answer | 'refuses-key' | 'could not ask'>): Promise<'done' | 'not-there' | NotDone> {
    const its = await idOf(called);
    if (typeof its === 'string') return its;
    const answer = await does(its.id);
    if (typeof answer === 'string') return answer;
    return answer.status === 404 ? 'not-there' : isRight(answer) ? 'done' : 'could not ask';
  }
  async function letsIn(id: string): Promise<WayIn | 'not-there' | 'not yet'> {
    const its = await ways.key();
    if (its === 'could not ask') return 'not yet';
    const answer = await says('POST', `/sandboxes/${encodeURIComponent(id)}/sshkey`, { body: { key: its } });
    if (typeof answer === 'string') return 'not yet';
    return answer.status === 404 ? 'not-there' : (isRight(answer) ? wayInOf(answer.json) : undefined) ?? 'not yet';
  }
  const open = holdsWays({ clock, lets: letsIn, opens: ways.opens });
  const secondsTo = (goes_at: number) => Math.max(1, Math.floor((goes_at - now()) / 1000));

  return {
    offer: OFFER,
    async begins_from() {
      const from = await starts_from();
      if (from === 'wrong' || from === 'could not ask') return 'could not ask';
      const called = from === null ? `release ${release}` : `picture ${from}`;
      return isName(called) ? called : 'could not ask';
    },
    async rent({ called, size, goes_at, comes_as }) {
      if (!comes_as) {
        // The service lets one that has stopped have more time and answers with its state.
        const how = await tells(called, async (id) => {
          const answer = await says('PATCH', `/sandboxes/${encodeURIComponent(id)}`, { body: { ttlSeconds: secondsTo(goes_at), extendOnly: true } });
          return typeof answer !== 'string' && isGone(readMade(answer.json)?.sandbox.state ?? '') ? { ...answer, status: 404 } : answer;
        });
        const id = ids.get(called);
        if (how === 'done' && id !== undefined) open.holds(called, id, goes_at);
        return how;
      }
      const from = await starts_from();
      // Nothing was asked for, so there is none; and the public release is no stand-in for a picture that was meant.
      if (from === 'wrong' || from === 'could not ask') return 'no-room';
      // Above the starts that are paid for, the service takes money for each more, and that money is in no sum of the queue.
      const limits = await says('GET', '/limits');
      if (limits === 'refuses-key') return limits;
      // Nothing was asked for yet, so there is none.
      if (limits === 'could not ask') return 'no-room';
      const allowed = isRight(limits) ? readLimits(limits.json) : undefined;
      if (!allowed) return 'no-room';
      if (!allowed.canStart || allowed.nextStartDollars !== 0) return noStartsIn(limits.json);
      const answer = await says('POST', '/sandboxes', {
        limit: RENTS_MS, headers: { 'idempotency-key': called },
        body: {
          ...(from === null ? {} : { from }), type: size, ttlSeconds: secondsTo(goes_at), failFast: true, noEnv: true, monitoring: false, snapshots: false,
          labels: { [LABEL]: called }, setupScript: from === null ? BEGINS : BEGINS_THERE, env: { ENGINE_ROOM_NAME: comes_as.name, ENGINE_ROOM_KEY: Buffer.from(comes_as.key()).toString('hex'), ENGINE_ROOM_QUEUE: `${THERE.host}:${THERE.port}` },
        },
      });
      if (typeof answer === 'string') return answer;
      if (isRight(answer)) {
        const made = readMade(answer.json)?.sandbox;
        if (!made) return 'could not ask';
        ids.set(called, made.id);
        if (isGone(made.state)) return 'not-there';
        open.holds(called, made.id, goes_at);
        return 'done';
      }
      if (size === 'large' && NO_LARGE.includes(answer.code)) return 'no-large';
      if (answer.status === 402 || answer.status === 429) return 'no-starts';
      if (answer.code === 'no_ready_machine') return 'no-room';
      // The same name a second time, or a fault of the service: only the list knows whether there is one.
      return answer.status === 409 || answer.status >= 500 ? 'could not ask' : 'no-room';
    },
    async list() {
      const all = await pages('');
      if (typeof all === 'string') return all;
      // Also after a new start of the queue, which knows no way any more.
      for (const { called, id, goes_at } of all) if (!ended.has(called)) open.holds(called, id, goes_at);
      return all.map(({ called, goes_at }) => ({ called, goes_at }));
    },
    async end(called) {
      const how = await tells(called, (id) => says('DELETE', `/sandboxes/${encodeURIComponent(id)}`, { headers: { 'x-ascii-confirm-delete': id } }));
      if (how === 'done' || how === 'not-there') { ended.add(called); open.drops(called); }
      return how;
    },
    async spent() {
      const limits = await says('GET', '/limits');
      if (typeof limits === 'string') return limits;
      const period = isRight(limits) ? readPeriod(limits.json) : undefined;
      if (!period) return 'could not ask';
      const ends_at = period.planIncluded?.periodEnd ?? null;
      const answer = await says('GET', `/usage?groupBy=${encodeURIComponent(`label:${LABEL}`)}${ends_at === null ? '' : `&since=${Math.floor(monthBefore(ends_at) / 1000)}`}`);
      if (typeof answer === 'string') return answer;
      const usage = isRight(answer) ? readUsage(answer.json) : undefined;
      if (!usage) return 'could not ask';
      const sum = usage.groups.reduce((all, one) => one.value === null ? all : all + one.dollars, 0);
      const starts_left = readStarts(limits.json)?.starts?.day?.remaining;
      return { spent: Math.ceil(Number((sum * 1_000_000).toFixed(3))), ends_at, ...starts_left !== undefined && { starts_left } };
    },
  };
}
