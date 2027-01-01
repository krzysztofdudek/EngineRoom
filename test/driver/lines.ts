// A line by hand: computers and jobs as the queue holds them, with only what a test is about written out.
import { DEFAULTS, NO_USE, NOTHING_KNOWN, type Computer, type Facts, type Handed, type Job, type Line, type Moment, type Run, type Tell } from '../../src/line/offers.ts';
import { isFresh, isMark, type Mark } from '../../src/shared/domain/texts.ts';
import { given } from '../../sim/worlds/one-job.ts';
import { at, name, TREE } from './alice.ts';

export const mark = (text: string): Mark => given(isMark, text);
export const SETTINGS = DEFAULTS;
/** The line of the queue has been awake for an hour. */
export const NOW: Moment = { now: at('12:10:00'), awake: 3_600_000, key: given(isFresh, '0'.repeat(40)) };
/** So many seconds ago, on the wall and in the time of the line. */
export const ago = (seconds: number) => ({ wall: NOW.now - seconds * 1_000, line: NOW.awake - seconds * 1_000 });

export const FACTS: Facts = {
  ...NOTHING_KNOWN, system: 'linux', cores: 8, processors: 12, areas: [name('Own work')], docker: true,
  memory_mb: 32_000, memory_free_mb: 9_200, disk_free_mb: 210_000, load_percent: 71,
};
export const computer = (called: string, facts: Partial<Facts> = {}, more: Partial<Computer> = {}): Computer =>
  ({ name: name(called), facts: { ...FACTS, ...facts }, heard: ago(2).line, heard_at: ago(2).wall, back: null, steady_since: null, inside_worked: null, there: [], short_from: null, short_since: null, no_card_since: null, old_since: null, outs: [], ended: [], knows: [], owes: false, outside: NO_USE, inside: NO_USE, used: NO_USE, lately: [], on_card: [], ...more });
export const ASKS: Handed = {
  mark: mark('m1'), typed_on: name('Heron'), typed_at: ago(600).wall, gpu: false, project: name('brook/tidebook'), command: null, entry: null, title: name('Tides page'), what: null, folder: null, tree: TREE,
  area: name('Own work'), client: false, may_go: { computers: [name('Anvil'), name('Heron')], rented: false }, seen_outside: 'counts', runs: 'copy', system: 'any',
  needs: { programs: [], arm: false, memory: false, docker: false }, limits: { minutes: 30, quiet_minutes: null }, rent: 'no', gap: null, same: mark('s1'), exactly: null,
  landing: false, short: false, alone: false, pair: null, again: false, now: false, no_job: false, agent: null, measured: null,
};
export const run = (called: string, on: string, givenAgo: number, more: Partial<Run> = {}): Run => ({
  run: mark(called), on: name(on), cores: 4, wants: 4, told: 4, given_at: ago(givenAgo).wall, given: ago(givenAgo).line, begun_at: ago(givenAgo - 5).wall, begun: ago(givenAgo - 5).line, ended_at: null, ended: null,
  heard: true, asked: ago(givenAgo).line, fills: false, ends: null, end: null, used: null, gone: false, ...more,
});
export const job = (number: string, asks: Partial<Handed> = {}, more: Partial<Job> = {}): Job => ({
  number: name(number), asks: { ...ASKS, mark: mark(`m${number.toLowerCase().replace(/\W/g, '')}`), ...asks }, since: ago(600).line, code_here: true, code_since: ago(600).line, refused: null, first: null, with: null, run: null, missed: 0, before: [], also_needs: [],
  waited: [], notes: [], over: null, over_at: null, let_go: false, ...more,
});
export const line = (computers: readonly Computer[], jobs: readonly Job[] = [], more: Partial<Line> = {}): Line =>
  ({ holder: 1, of: null, count: 500, counted: 0, changes: 0, knew: 0, had: [], awake: NOW.awake, listens: null, computers, expects: [], jobs, known: [], brakes: [], shortages: [], pause: null, modes: [], pauses: [], first: null, avoids: [], queue: null, ...more });
/** What the line tells of a job that waits. */
export const waits = ({ asks, number, waited }: Job, place: number): Tell => ({
  tell: 'waits', to: asks.typed_on, mark: asks.mark, number, place, after: null, lone: false, system: asks.system, usual_seconds: null, minutes: 30, stays: null, why: waited.at(-1)?.why ?? 'no-free-cores', reasons: [], with: null, renting: null, never_rented: null,
});
