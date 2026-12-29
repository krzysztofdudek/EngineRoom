// Part 5 of docs/design.md, letter by letter, as the queue, the receivers and the command that ship say it together.
import assert from 'node:assert/strict';
import test from 'node:test';
import { placeForQueue } from '../../../sim/things/queue.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { LONE, types, type Evening } from '../../../sim/things/typing.ts';
import type { Clock } from '../../../sim/things/clock.ts';
import type { Script, Step } from '../../../sim/worlds/one-job.ts';
import { ANVIL, HERON } from '../../../sim/worlds/two-computers.ts';
import type { ToReceiver } from '../../../src/talk/offers.ts';
import { COMPUTES, networkless, SCRIPT } from '../../driver/two.ts';

const scriptOf = (exit: number, steps: readonly Step[], more: Partial<Script> = {}): Script => ({ ...SCRIPT, prepares: { prints: '', exit: 0, rest: 1_000 }, steps, exit, made: [], ...more });
/** Types it on the one of these computers that stands first. With one alone there is no queue. */
function typedOn(line: readonly string[], [here, ...others]: readonly [Partial<Computer>, ...Partial<Computer>[]], evening: Evening = {}) {
  const isLone = others.length === 0;
  const computer = (world: Clock, place: Parameters<typeof computerIn>[0], nth: number, its: Partial<Computer>) => computerIn(place, world, [HERON, ANVIL][nth] ?? ANVIL, { facts: { ...COMPUTES, ...isLone && { areas: null } }, script: SCRIPT, alone: isLone, ...its });
  return types(line, {
    ...evening, ...isLone && { mine: LONE },
    receiver(world) {
      const begins = async () => {
        const place = isLone ? networkless : placeForQueue(world, { expects: [HERON, ANVIL] });
        if ('begin' in place) await (place as ReturnType<typeof placeForQueue>).begin();
        return [here, ...others].map((its, nth) => computer(world, place, nth, its))[0] as ReturnType<typeof computerIn>;
      };
      const begun = begins();
      const asks = <K extends keyof ToReceiver>(what: K) => (async (...given: unknown[]) => ((await begun).command[what] as (...all: unknown[]) => unknown)(...given)) as unknown as ToReceiver[K];
      return { handIn: asks('handIn'), follow: asks('follow'), order: asks('order'), rent: asks('rent'), guard: asks('guard'), status: asks('status'), report: asks('report') };
    },
  });
}
const WORDS = ['cpu', '--', 'npm', 'test'];
/** What stands before the output. */
const RUNS = 'job 1 runs, on commit 3f9c21d8 of main with 2 uncommitted files, as the folder was at 10:12 (tree 5e0b7c41d9a2)\n';
const FIRST = `lease: job 1 is number 1 in the queue, takes the first free computer, is ended after 30 min. When this command is cut: lease wait 1\nlease: ${RUNS}`;
const FIRST_ALONE = `lease: job 1 has its place. When this command is cut: lease wait 1\nlease: ${RUNS}`;

const IDLE: Partial<Computer> = {
  uses: () => [{ of: 'worker', processor: 0, memory: 1_000_000, still: null }],
  script: scriptOf(0, [{ print: 'out', text: 'waiting for the server on port 8080\n' }, { rest: 3_600_000 }], { left: 'npm test -- test/live.test.js\nnode --test test/live.test.js\n' }),
};
const HUNG = (on: string) => `waiting for the server on port 8080
still running: npm test -- test/live.test.js
still running: node --test test/live.test.js
lease: the command hung: for 5 minutes it did no work (under 2 % of one core) and printed nothing, so it was ended. What it still ran stands above. If this command only waits for something, its project's settings can allow longer ("quietMinutes")
lease: job 1 was ended on ${on}
`;
test('it hangs, on another computer and on a laptop alone', async () => {
  const [far, alone] = [await typedOn(WORDS, [{ facts: { ...COMPUTES, cores: 0 } }, IDLE]), await typedOn(WORDS, [IDLE])];
  assert.deepEqual([far.screen.shown, far.exit], [`${FIRST}${HUNG('Anvil')}`, 124]);
  assert.deepEqual([alone.screen.shown, alone.exit], [`${FIRST_ALONE}${HUNG('this computer')}`, 124]);
});
