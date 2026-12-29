// Random days with jobs of many widths, of which most take longer or shorter than they usually do. A job whose place is kept waits for
// those that were there and are in its way, and for no more than one short one behind them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chanceOf } from '../../../sim/things/chance.ts';
import { called, facts, hand } from '../../../sim/things/queued.ts';
import { DEFAULTS, type Facts } from '../../../src/line/offers.ts';

const DESK = { name: called('Desk'), cores: 10, alone: called('Heron') };
const PLACES: readonly Readonly<Record<string, Facts>>[] = [
  { Anvil: facts({ cores: 10 }) },
  { Anvil: facts({ cores: 8, group: DESK }), Heron: facts({ cores: 8, system: 'macos', group: DESK }) },
  { Anvil: facts({ cores: 8 }), Gable: facts({ cores: 8 }) },
];
const STEP = 60;
const [HOURS, TYPED] = [7 * 3600, 5 * 3600];
const pick = <T>(dice: (sides: number) => number, all: readonly T[]) => all[dice(all.length)] as T;

/** What the first of those that have waited for half an hour waits for: until `most` the runs that were there, and behind them `short`. */
type First = { readonly mark: string; readonly from: number; readonly most: number; short: number; until: number | null };

function day(seed: number): readonly First[] {
  const [dice, its, queue] = [chanceOf(seed), PLACES[seed % PLACES.length] ?? {}, hand()];
  const [real, left, firsts] = [new Map<string, number>(), new Map<string, number>(), new Map<string, First>()];
  const here = (name: string) => queue.state.jobs.flatMap((job) => job.run && !job.over && job.run.on === name ? [{ mark: job.asks.mark, run: job.run, left: left.get(job.asks.mark) ?? 0 }] : []);
  const says = () => { for (const [name, one] of Object.entries(its)) queue.says(name, one, here(name).map(({ mark }) => queue.there(mark))); };
  /** So long until the runs that are there now leave it enough cores, one after the other. */
  function free(name: string, needs: number) {
    const all = Object.keys(its).filter((one) => one === name || (its[one]?.group && its[name]?.group)).flatMap((one) => here(one).map((its) => ({ ...its, isHere: one === name })));
    const cores = (some: typeof all) => some.reduce((sum, { run }) => sum + run.cores, 0);
    const own = its[name]?.cores ?? 0;
    return [0, ...all.map((one) => one.left).sort((a, b) => a - b)].find((at) => {
      const stay = all.filter((one) => one.left > at);
      return Math.min(own - cores(stay.filter(({ isHere }) => isHere)), (its[name]?.group?.cores ?? own) - cores(stay)) >= Math.min(needs, own);
    }) ?? 0;
  }
  queue.begins(...Object.keys(its));
  says();
  for (let second = 0; second < HOURS; second += STEP) {
    for (const [mark, seconds] of left) if (seconds <= STEP) { queue.ends(mark); left.delete(mark); } else left.set(mark, seconds - STEP);
    if (second < TYPED && dice(3) === 0) {
      const [mark, usual] = [`job ${second}`, pick(dice, [30, 60, 100, 200, 300, 600, 900, 1800, 5400])];
      real.set(mark, usual * pick(dice, [0.6, 0.9, 1, 1, 1.1, 1.5, 3]));
      queue.hands(mark, {
        command: mark, project: `brook/${second}`, system: its.Heron ? pick(dice, ['any', 'linux', 'macos']) : 'any',
        measured: { cores: pick(dice, [1, 1, 2, 2, 3, 4, 6, 8]), memory_mb: null, seconds: dice(6) > 0 ? usual : null },
      });
    }
    for (const { asks: { mark }, run, over } of queue.state.jobs) {
      if (!run || over || left.has(mark)) continue;
      const seconds = (real.get(mark) ?? 0) * Math.max(1, run.wants / run.cores);
      queue.starts(mark);
      left.set(mark, seconds);
      for (const first of firsts.values()) if (first.mark === mark) first.until = second; else if (first.until === null && run.fills) first.short = Math.max(first.short, seconds);
    }
    const [oldest] = queue.state.jobs.filter(({ run, over, since }) => !run && !over && queue.awake - since >= DEFAULTS.agedMinutes * 60_000).sort((a, b) => a.since - b.since);
    if (oldest && !firsts.has(oldest.asks.mark)) {
      const { mark, system, measured } = oldest.asks;
      const most = Math.max(...Object.keys(its).filter((name) => system === 'any' || its[name]?.system === system).map((name) => free(name, measured?.cores ?? 0)));
      firsts.set(mark, { mark, from: second, most, short: 0, until: null });
    }
    queue.pass(STEP);
    says();
  }
  return [...firsts.values()];
}

test('on random days a job that has waited for half an hour waits only for those that are in its way, and for one short one', () => {
  let seen = 0;
  for (const seed of [4, 9, 23, 33]) for (const { mark, from, most, short, until } of day(seed)) {
    const latest = from + most + short + 2 * STEP;
    if (latest >= HOURS) continue;
    seen += 1;
    assert.ok(until !== null && until <= latest, `day ${seed}, ${mark}: first at ${from}, began at ${until}, and ${latest} was the latest`);
  }
  assert.ok(seen > 20, `${seen}`);
});
