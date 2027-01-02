// Days on which some jobs make the line itself fail for a while, in the queue and on the computers. Nobody else may notice.
import assert from 'node:assert/strict';
import test from 'node:test';
import { days, type Day, type DayAsk } from '../../../sim/worlds/queue-days.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { faulty } from '../../driver/faulty.ts';

const FILES = ['bars', 'view', 'ways', 'rents', 'tell', 'room', 'starts', 'step', 'life', 'shares', 'give', 'follow'].map((file) => `line/domain/${file}.ts`);
const [HOURS, JOBS, PASSED] = [1, 12, 2_400];
/** Without what this is about two jobs stay aside for ever on the first one, and on the second one a healthy job waits beside an empty computer. */
const SEEDS = [13, 16];
/** A job begins once more only when its computer, or the one on which it was typed, had no network in between. */
function beganTwice({ runs }: Day, { planned }: Pick<DayAsk, 'planned'>, typedOn: ReadonlyMap<string, string>): readonly string[] {
  return runs.flatMap((one, at) => {
    const before = runs.slice(0, at).findLast(({ mark }) => mark === one.mark);
    if (!before) return [];
    const isCut = planned?.cuts?.some(({ on, from, to }) => (on === before.on || on === one.on || on === typedOn.get(one.mark)) && from <= one.second && to + 60 >= before.second);
    return isCut ? [] : [`${one.mark} on ${before.on} at ${before.second} and on ${one.on} at ${one.second}`];
  });
}

test('on random days with jobs that bring a fault no job runs twice for it, no place is given twice, all others end, and when it has passed nobody is set aside', async () => {
  let met = 0;
  for (const seed of SEEDS) {
    const dice = chanceOf(seed + 50);
    const cuts = ['Anvil', 'Heron', 'Gable'].map((on) => { const from = 600 + dice(2_000); return { on, from, to: from + 120 + dice(500) }; });
    const planned = { cuts, restarts: seed % 2 ? [1_000 + dice(2_000)] : [] };
    const typedOn = new Map<string, string>();
    const day = async (isBad: boolean) => {
      const fault = faulty();
      for (let nth = 0; nth < 4; nth += 1) fault.only.add(`j${dice(JOBS).toString(36)}`);
      const from = 300 + dice(1_200);
      const files = FILES.filter(() => dice(3) === 0);
      const its = await days({
        seed, jobs: JOBS, hours: HOURS, mishaps: {}, planned,
        hands: (asks) => { typedOn.set(asks.mark, asks.typed_on); return isBad ? fault.asks(asks, true) : asks; },
        begins: (second) => { if (second === from - from % 15) fault.in(...files); if (second === PASSED) { met += fault.met; fault.in(); } },
      });
      return { its, bad: [...fault.only], says: `seed ${seed}, ${[...fault.only]} in ${files} from ${from}` };
    };
    const calm = await day(false), { its, bad, says } = await day(true);
    for (const one of [calm.its, its]) {
      // One that brings a fault may wait for longer. Nobody else may.
      const wrong = one.wrong.filter((what) => !bad.some((mark) => what.startsWith(`${mark} waits at`)));
      assert.deepEqual([wrong, one.typed, one.ended.never ?? 0, one.aside, beganTwice(one, { planned }, typedOn)], [[], JOBS, 0, [], []], says);
    }
  }
  assert.ok(met > 0, 'the fault was there');
});
