// Days on which some jobs make the line itself fail for a while, in the queue and on the computers. Nobody else may notice.
import assert from 'node:assert/strict';
import test from 'node:test';
import { days, type Day, type DayAsk } from '../../../sim/worlds/queue-days.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { rentDay } from '../../../sim/worlds/rent-days.ts';
import type { Handed } from '../../../src/line/offers.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
import { faulty } from '../../driver/faulty.ts';
import { unharmed } from '../../driver/unharmed.ts';

const FILES = ['bars', 'view', 'ways', 'rents', 'tell', 'room', 'starts', 'step', 'life', 'shares', 'give', 'follow'].map((file) => `line/domain/${file}.ts`);
const [HOURS, JOBS, PASSED] = [1, 12, 2_400];
/** On each of them a run was told to end for a fault once, and on the first two a healthy job waited beside an empty computer too. */
const [SEEDS, RENTED] = [[7, 68], [3]];
/** A job begins once more only when its computer, or the one on which it was typed, had no network in between. */
function beganTwice({ runs }: Day, { planned }: Pick<DayAsk, 'planned'>, typedOn: ReadonlyMap<string, string>): readonly string[] {
  return runs.flatMap((one, at) => {
    const before = runs.slice(0, at).findLast(({ mark }) => mark === one.mark);
    if (!before) return [];
    const isCut = planned?.cuts?.some(({ on, from, to }) => (on === before.on || on === one.on || on === typedOn.get(one.mark)) && from <= one.second && to + 60 >= before.second);
    return isCut ? [] : [`${one.mark} on ${before.on} at ${before.second} and on ${one.on} at ${one.second}`];
  });
}

/** What is typed on a random day: some are twins of an earlier one, some work in the folder of a person. */
function typing(dice: ReturnType<typeof chanceOf>) {
  const all: Handed[] = [];
  return (asks: Handed): Handed => {
    const [kind, twin] = [dice(6), all[dice(Math.max(1, all.length))]];
    const its: Handed = kind < 2 && twin ? { ...twin, mark: asks.mark, typed_on: asks.typed_on, same: asks.same, exactly: twin.exactly ?? `t${twin.mark}` as Mark }
      : kind === 2 ? { ...asks, runs: 'asked', no_job: true } : { ...asks, exactly: asks.exactly ?? `t${asks.mark}` as Mark };
    all.push(its);
    return its;
  };
}
/** Half of them bring the fault, so that several run and wait at once. */
const someOf = (dice: ReturnType<typeof chanceOf>) => Array.from({ length: JOBS }, (_, nth) => `j${nth.toString(36)}`).filter(() => dice(2) === 0);

test('on random days with jobs that bring a fault no job runs twice for it, no run is told to end for it, no healthy job waits beside an empty computer, no place is given twice, all others end, and when it has passed nobody is set aside', async () => {
  let met = 0;
  for (const seed of SEEDS) {
    const dice = chanceOf(seed + 50);
    const cuts = ['Anvil', 'Heron', 'Gable'].map((on) => { const from = 600 + dice(2_000); return { on, from, to: from + 120 + dice(500) }; });
    const planned = { cuts, restarts: seed % 2 ? [1_000 + dice(2_000)] : [] };
    const [typedOn, exactly] = [new Map<string, string>(), new Map<string, string | null>()];
    const [bad, from, files] = [someOf(dice), 300 + dice(1_200), FILES.filter(() => dice(3) === 0)];
    const says = `seed ${seed}, ${bad} in ${files} from ${from}`;
    for (const isBad of [false, true]) {
      const [fault, types] = [faulty(), typing(chanceOf(seed + 60))];
      for (const one of bad) fault.only.add(one);
      const { watch, wrong: harmed } = unharmed(fault.only);
      const its = await days({
        seed, jobs: JOBS, hours: HOURS, mishaps: {}, planned, watch,
        hands: (asks) => { const one = types(asks); typedOn.set(one.mark, one.typed_on); exactly.set(one.mark, one.exactly ?? one.mark); return isBad ? fault.asks(one, true) : one; },
        begins: (second) => { if (second === from - from % 15) fault.in(...files); if (second === PASSED) { met += fault.met; fault.in(); } },
      });
      // One that brings a fault may wait for longer, and so may whoever waits for its run. Nobody else may.
      const slow = new Set([...exactly].flatMap(([mark, one]) => bad.some((other) => exactly.get(other) === one) ? [mark] : []));
      const wrong = its.wrong.filter((what) => ![...slow].some((mark) => what.startsWith(`${mark} waits at`)));
      assert.deepEqual([wrong, harmed(), its.typed, its.ended.never ?? 0, its.aside, beganTwice(its, { planned }, typedOn)], [[], [], JOBS, 0, [], []], says);
    }
  }
  assert.ok(met > 0, 'the fault was there');
});

test('on random days of a queue that rents the same holds, and nothing costs more than was set aside', async () => {
  let [met, rented] = [0, 0];
  for (const seed of RENTED) {
    const dice = chanceOf(seed + 50);
    const [bad, from, files] = [someOf(dice), 300 + dice(1_200), [...FILES, 'line/domain/renting.ts'].filter(() => dice(3) === 0)];
    const [fault, types] = [faulty(), typing(chanceOf(seed + 60))];
    for (const one of bad) fault.only.add(one);
    const { watch, wrong: harmed } = unharmed(fault.only);
    const its = await rentDay({
      seed, jobs: JOBS, hours: HOURS, watch, hands: (asks) => fault.asks(types(asks), true),
      begins: (second) => { if (second === from - from % 10) fault.in(...files); if (second === PASSED) { met += fault.met; fault.in(); } },
    });
    rented += its.starts;
    assert.deepEqual([its.wrong, harmed(), Object.keys(its.ends).length], [[], [], JOBS], `seed ${seed}, ${bad} in ${files} from ${from}`);
  }
  assert.ok(met > 0 && rented > 0, 'the fault was there, and so were rented computers');
});
