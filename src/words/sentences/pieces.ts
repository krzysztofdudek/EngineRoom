// Pieces that several sentences share: numbers, moments and lists as a person reads them.
import type { System } from '../../code/offers.ts';

/** Why nobody knows under which name the settings of a project outside of it stand. */
export const BEHIND_FOLDER = 'its origin is a folder and no address';
/** What is free, in whole gigabytes and never more than there is. */
export const inGigabytes = (mb: number): string => mb < 1024 ? 'less than 1 GB' : `${Math.floor(mb / 1024)} GB`;
export const gigabytes = (mb: number): string => `${inGigabytes(mb)} ${mb < 2048 ? 'is' : 'are'}`;
export const many = (count: number, one: string, more = `${one}s`): string => `${count} ${count === 1 ? one : more}`;
export const listed = (all: readonly string[], last = 'and'): string =>
  all.length < 3 ? all.join(` ${last} `) : `${all.slice(0, -1).join(', ')}, ${last} ${all.at(-1)}`;
/** The same for whole clauses. */
export const joined = (all: readonly string[]): string => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')}, and ${all.at(-1)}`;
/** At the beginning of a sentence: `This computer`. */
export const begun = (says: string): string => says.slice(0, 1).toUpperCase() + says.slice(1);
/** `50 s`, `6 min`, `2 h 5 min`. */
export function long(seconds: number): string {
  if (seconds < 90) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 120 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
}
/** `3 of 8 shares over, 1 red, 1 did not run`. */
export const sharesOver = ({ of, done, red, did_not_run }: { readonly of: number; readonly done: number; readonly red: number; readonly did_not_run: number }): string => `${done} of ${of} shares over${red ? `, ${red} red` : ''}${did_not_run ? `, ${did_not_run} did not run` : ''}`;
const two = (count: number) => String(count).padStart(2, '0');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthOf = (at: number): string => MONTHS[new Date(at).getMonth()] ?? '';
export const day = (at: number): string => `${new Date(at).getDate()} ${monthOf(at)}`;
export const clock = (at: number): string => { const date = new Date(at); return `${two(date.getHours())}:${two(date.getMinutes())}`; };
/** `at 10:12`, and with the day when it is another one than that of `now`. */
export function atTime(at: number, now: number): string {
  const same = new Date(at).toDateString() === new Date(now).toDateString();
  return `${same ? '' : `on ${day(at)} `}at ${clock(at)}`;
}
/** ` on 20 April` behind a time, when it is another day than that of `now`. */
export const dayAfter = (at: string, now: number): string => new Date(at).toDateString() === new Date(now).toDateString() ? '' : ` on ${day(Date.parse(at))}`;
/** `since 09:12`, or `since 20 April 03:00`. */
export function sinceTime(at: number | null, now: number): string {
  if (at === null) return '';
  const same = new Date(at).toDateString() === new Date(now).toDateString();
  return ` since ${same ? '' : `${day(at)} `}${clock(at)}`;
}
export const called = (system: Exclude<System, 'any'>): string => system === 'linux' ? 'Linux' : 'macOS';
/** The computer, and the system of it where a job has a way for each. */
export const placed = (on: string, system: Exclude<System, 'any'> | undefined): string => system === undefined ? on : `${on} (${called(system)})`;
/** `Heron is free and runs macOS`. */
export const areFree = (on: readonly string[], has: Exclude<System, 'any'>): string => `${listed(on)} ${on.length === 1 ? 'is free and runs' : 'are free and run'} ${called(has)}`;
/** Below the home folder of a person, as everybody writes it. */
export const short = (path: string): string => path.replace(/^\/(?:home|Users)\/[^/]+(?=\/)/, '~');
/** A word as somebody would type it in a shell. A sign that would move the cursor is shown as a question mark. */
export function quoted(word: string): string {
  const shown = word.replace(/[\0-\x1f\x7f-\x9f]/g, '?');
  return /^[\w./@%+=:,-]+$/.test(shown) ? shown : `'${shown.replaceAll("'", "'\\''")}'`;
}
/** A path as somebody at this computer would type it in a shell. */
export function typedPath(path: string, home: string): string {
  const [front, rest] = path.startsWith(`${home}/`) ? ['~/', path.slice(home.length + 1)] : ['', path];
  return `${front}${quoted(rest)}`;
}
export const IN_FOLDER = 'it then runs in your folder';
/** ` until 18:00`, or ` until 00:00 on 2 January`. */
export function untilTime(until: string | number | null | undefined, now: number): string {
  if (until === null || until === undefined) return '';
  const at = new Date(until);
  return ` until ${clock(at.getTime())}${dayAfter(at.toISOString(), now)}`;
}
