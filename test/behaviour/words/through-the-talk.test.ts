// The command with the talk itself: a door, a receiver behind it, and a connection that breaks.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedDoorway } from '../../../sim/ports/talk/here.ts';
import { playing, receivingDisk, type Play } from '../../../sim/things/talking.ts';
import { FOUND, nameOf, types } from '../../../sim/things/typing.ts';
import type { Way } from '../../../sim/things/way.ts';
import { BEGUN, GIVEN, OVER, RUN, WAITS } from '../../../sim/worlds/two-computers.ts';
import { openHere, toReceiver, type Order } from '../../../src/talk/offers.ts';
import { WORDS } from '../../driver/evening.ts';

const LINES = Array.from({ length: 20 }, (_, nth) => `ok ${nth}\n`);
const PLAY: Play = [WAITS, 61_000, GIVEN, BEGUN, ...LINES.flatMap((prints) => [{ prints, run: RUN }, 500]), OVER];
const SHOWN = `lease: job 412 is number 1 in the queue, takes the first free computer, usually runs 6 min. When this command is cut: lease wait 412
lease: job 412 waits for 4 free cores on Anvil. There: job 410 on 6 cores, for 13 min. Heron is too hot. When a place comes free is not known. This command ends with the result
lease: job 412 runs
${LINES.join('')}lease: the files it brought back are in ~
lease: job 412 ran on Anvil
`.replace('~', '/home/alice/.cache/lease/results/412');

const evening = (ways: (nth: number) => Way) => {
  const disk = receivingDisk();
  return {
    disk,
    typed: (line: readonly string[], then: Parameters<typeof types>[1] = {}) => types(line, {
      ...then,
      receiver(world, clock) {
        const doorway = inventedDoorway({ clock: world, ways, starts: (holder) => { void openHere(doorway.receiver(holder), clock, playing(world, PLAY, disk, nameOf('412'))); } });
        return toReceiver(doorway.command, clock);
      },
    }),
  };
};

test('a job goes through the door to a receiver and all of it comes back', async () => {
  const { disk, typed } = evening(() => 'whole');
  const { exit, screen } = await typed(WORDS);
  assert.deepEqual([exit, disk.jobs.length], [0, 1]);
  assert.equal(screen.shown, SHOWN);
});
test('a connection that breaks shows nowhere', async () => {
  for (const after of [300, 900, 2_500, 4_000]) {
    const { disk, typed } = evening((nth) => nth < 2 ? { cut: 'down', after } : 'whole');
    const { exit, screen } = await typed(WORDS);
    assert.deepEqual([exit, disk.jobs.length, screen.shown], [0, 1, SHOWN], String(after));
  }
});
test('a job that is kept and then breaks off without a word goes on without its command', async () => {
  const { disk, typed } = evening((nth) => ({ cut: 'down', after: nth === 0 ? 300 : 1 }));
  const { exit, screen } = await typed(WORDS);
  assert.deepEqual([exit, disk.jobs.length], [75, 1]);
  assert.match(screen.shown, /does not answer\. The job is not lost\. Go on with: lease wait 412\n$/);
});
test('a command runs its work alone only when its job went to nobody', async () => {
  const nobody = evening(() => 'nobody');
  const alone = await nobody.typed(WORDS, { does: { exit: 0 } });
  assert.deepEqual([alone.exit, alone.ran, nobody.disk.jobs.length], [0, [['npm', 'test']], 0]);
  assert.match(alone.screen.shown, /^lease: !!! THE LINE IS BROKEN: .* WITHOUT A QUEUE/);
  const unheard = evening(() => ({ cut: 'down', after: 1 }));
  const lost = await unheard.typed(WORDS, { found: { ...FOUND, system: 'any' }, does: { exit: 0 } });
  assert.deepEqual([lost.exit, lost.ran, unheard.disk.jobs.length], [75, [], 1], 'the receiver has it, and runs it');
  assert.match(lost.screen.shown, /does not answer, so nobody can say whether it has the job\. Look with: lease status\n$/);
});
test('a tied job that is cut is withdrawn at the receiver', async () => {
  const { disk, typed } = evening(() => 'whole');
  const { exit, screen } = await typed(WORDS, { own: { title: null, tied: true, inside: false, result: null, session: null }, then: [{ at: 70_000, does: (one) => one.cuts('SIGTERM') }] });
  assert.equal(exit, 143);
  assert.deepEqual(disk.orders, disk.jobs.map(({ mark }): Order => ({ do: 'cancel', which: { mark } })));
  assert.match(screen.shown, /and its job ends with it\n$/);
});
