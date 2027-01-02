import assert from 'node:assert/strict';
import test from 'node:test';
import { clockOf, sleepingClock } from '../../../sim/ports/shared/clock.ts';
import { inventedDoorway } from '../../../sim/ports/talk/here.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { inventedClock, stoppedClock } from '../../../sim/things/clock.ts';
import { passing } from '../../../sim/things/passing.ts';
import { hearing, playing, receivingDisk, type Play, type Remembered } from '../../../sim/things/talking.ts';
import type { Way } from '../../../sim/things/way.ts';
import { BEGUN, GIVEN, HANDED, JOB, name, OVER, RUN, WAITS } from '../../../sim/worlds/two-computers.ts';
import { openHere, toOwnQueue, toReceiver, type AtReceiver, type Holder, type Refusal } from '../../../src/talk/offers.ts';

const LINES = Array.from({ length: 40 }, (_, nth) => `line ${nth} of the tests\n`);
const PLAY: Play = [WAITS, 60_000, GIVEN, BEGUN, ...LINES.flatMap((prints) => [{ prints, run: RUN }, 1_000]), OVER];

/** So long a knock is under way on a computer that is about to sleep. After that a program hears its alarms before what others have said. */
const KNOCKS = 150;
/** A computer on which a receiver starts whenever a command asks for one. */
function computer({ ways, play = PLAY, hangs = () => false, refuses = () => null, seed, anew, sleep }: { ways?: (nth: number) => Way; play?: Play; hangs?: (nth: number) => boolean; /** What it says to the first, the second, … job or order that it hears. */ refuses?: (nth: number) => Refusal | null; seed?: number; anew?: boolean; sleep?: { from: number; until: number; /** The command stands still, and nobody else. */ alone?: boolean } }) {
  const clock = inventedClock();
  const port = clockOf(clock);
  const dice = seed === undefined ? undefined : chanceOf(seed);
  const disk: Remembered = receivingDisk();
  const [started, ended]: [Holder[], Holder[]] = [[], []];
  let heard = 0;
  function answers(): AtReceiver {
    const plays = playing(clock, play, disk, name('412'), anew);
    return { ...plays, handIn: async (job) => refuses(heard += 1) ?? plays.handIn(job), order: async (order) => refuses(heard += 1) ?? plays.order(order) };
  }
  // Both ends are on this computer, so in its sleep they stand still together.
  const doorway = inventedDoorway({
    clock: sleep && !sleep.alone ? stoppedClock(clock, sleep) : clock, ...ways && { ways }, ...dice && { cut: (most: number) => 1 + dice(most) },
    starts(holder) {
      started.push(holder);
      const here = doorway.receiver(holder);
      if (hangs(started.length)) void here.hang(() => {}); else void openHere(here, port, answers());
    },
    ends(holder) { ended.push(holder); },
  });
  return { clock, disk, started, ended, command: toReceiver(sleep ? { ...doorway.command, async knock() { await stoppedClock(clock, sleep).until(clock.now() + KNOCKS); await clock.until(clock.now() + 1); return doorway.command.knock(); } } : doorway.command, sleep ? sleepingClock(clock, sleep) : port) };
}

test('a command starts a receiver, hands its job in once and hears all of it in its order', async () => {
  const { clock, disk, started, ended, command } = computer({});
  const heard = hearing();
  assert.deepEqual(await passing(clock, command.handIn(HANDED, heard.hears)), OVER);
  assert.deepEqual([heard.said[0], heard.states()], [{ what: 'kept', number: '412' }, ['waits', 'given', 'begun']]);
  assert.equal(heard.text(RUN), LINES.join(''));
  assert.deepEqual([disk.jobs, disk.handIns, started.length, ended.length], [[HANDED], 1, 1, 0]);
});

test('wherever the connection breaks, no byte is missing, none comes twice, and the job is one', async () => {
  for (let after = 0; after < 6_000; after += 97) for (const cut of ['up', 'down'] as const) {
    const { clock, disk, command } = computer({ ways: (nth) => nth < 3 ? { cut, after: after * (nth + 1) } : 'whole', seed: after + 1 });
    const heard = hearing();
    assert.deepEqual(await passing(clock, command.handIn(HANDED, heard.hears)), OVER, `${cut} ${after}`);
    assert.equal(heard.text(RUN), LINES.join(''), `${cut} ${after}`);
    assert.equal(disk.jobs.length, 1);
    assert.deepEqual(heard.states(), (['waits', 'given', 'begun'] as const).filter((state) => heard.states().includes(state)), `${cut} ${after}`);
  }
});

test('after a break a command asks from where it was, and what it hears a second time it leaves out', async () => {
  for (const anew of [false, true]) {
    const { clock, disk, command } = computer({ ways: (nth) => nth === 0 ? { cut: 'down', after: 3_000 } : 'whole', anew });
    const heard = hearing();
    const before: number[] = [];
    assert.deepEqual(await passing(clock, command.handIn(HANDED, (said) => { if (disk.froms.length === 1 && said.what === 'printed') before.push(said.bytes.length); heard.hears(said); })), OVER);
    assert.equal(heard.text(RUN), LINES.join(''));
    assert.ok(before.length > 0);
    assert.deepEqual(disk.froms, [null, { run: RUN, at: before.reduce((sum, size) => sum + size, 0) }]);
  }
});

test('a receiver that says nothing for 30 seconds is ended, and another one gets the job', async () => {
  const { clock, disk, started, ended, command } = computer({ hangs: (nth) => nth === 1 });
  const heard = hearing();
  const begins = clock.now();
  let kept = 0;
  const over = await passing(clock, command.handIn(HANDED, (said) => { if (said.what === 'kept') kept = clock.now() - begins; heard.hears(said); }));
  assert.deepEqual([over, started.length, ended], [OVER, 2, [started[0]]]);
  assert.ok(kept >= 30_000 && kept < 31_000, String(kept));
  assert.equal(disk.jobs.length, 1);
});

test('a receiver that has confirmed is never ended, however long it is silent after that', async () => {
  const { clock, ended, command } = computer({ play: [WAITS, 3 * 3_600_000, BEGUN, OVER] });
  assert.deepEqual(await passing(clock, command.handIn(HANDED, () => {})), OVER);
  assert.deepEqual(ended, []);
});

test('a computer that sleeps, or somebody who holds the command still, ends no receiver, whenever that begins', async () => {
  for (const alone of [false, true]) for (let from = 0; from <= 4_000; from += 100) {
    const { clock, started, ended, command } = computer({ ways: () => ({ slow: 1_000 }), sleep: { from, until: 8 * 3_600_000, alone } });
    const heard = hearing();
    assert.deepEqual(await passing(clock, command.handIn(HANDED, heard.hears)), OVER);
    assert.deepEqual([started.length, ended, heard.text(RUN)], [1, [], LINES.join('')], `${alone ? 'the command alone' : 'both'} from ${from}`);
  }
});

test('a command gives up when no receiver can be started', async () => {
  const clock = inventedClock();
  const command = toReceiver(inventedDoorway({ clock }).command, clockOf(clock));
  assert.equal(await passing(clock, command.handIn(HANDED, () => {})), 'no answer');
  assert.ok(clock.now() >= 30_000 && clock.now() < 40_000);
});

test('what was said and got no answer may have been heard, and only what nobody heard is known to be undone', async () => {
  const LOST = { refused: 'too-far-apart' } as const, BUSY = { refused: 'no-room' } as const, GONE = { refused: 'too-late' } as const;
  const cancel = { do: 'cancel', which: { number: name('412') } } as const;
  const limit = { do: 'off', now: true } as const;
  const deaf = () => computer({ ways: () => ({ cut: 'down', after: 1 }) });
  const [job, order, rent, asks, status] = [deaf(), deaf(), deaf(), deaf(), deaf()];
  assert.deepEqual([await passing(job.clock, job.command.handIn(HANDED, () => {})), job.disk.jobs.length], [{ unsure: null }, 1]);
  assert.deepEqual([await passing(order.clock, order.command.order(cancel)), order.disk.orders.length > 0], [{ unsure: null }, true]);
  assert.deepEqual([await passing(rent.clock, rent.command.rent(limit)), rent.disk.rents.length > 0], [{ unsure: null }, true]);
  assert.equal(await passing(asks.clock, asks.command.rent(null)), 'no answer', 'whoever only asks changes nothing');
  assert.equal(await passing(status.clock, status.command.status()), 'no answer');
  const [sets, lists] = [deaf(), deaf()];
  assert.deepEqual([await passing(sets.clock, sets.command.settings({ id: name('rent.most'), of: null, value: 2, until: null, was: null, tries: false, through: null })), await passing(lists.clock, lists.command.settings(null))], [{ unsure: null }, 'no answer'], 'and so with a setting');
  // The first receiver heard it, and the one after it refuses. Only a refusal by somebody who has looked says what became of it.
  for (const [refusal, comes] of [[LOST, { unsure: LOST }], [BUSY, BUSY], [GONE, GONE]] as const) {
    for (const cut of [true, false]) {
      const { clock, command } = computer({ ways: (nth) => cut && nth === 0 ? { cut: 'down', after: 1 } : 'whole', refuses: (nth) => !cut || nth > 1 ? refusal : null });
      assert.deepEqual(await passing(clock, command.handIn(HANDED, () => {})), cut ? comes : refusal, `${refusal.refused} ${cut}`);
    }
    const { clock, command } = computer({ ways: (nth) => nth === 0 ? { cut: 'down', after: 1 } : 'whole', refuses: (nth) => nth > 1 ? refusal : null });
    assert.deepEqual(await passing(clock, command.order(cancel)), comes, refusal.refused);
  }
  const nobody = computer({ ways: () => 'nobody' });
  assert.equal(await passing(nobody.clock, nobody.command.order(cancel)), 'no answer');
  // It heard the job and went, and no other one comes.
  const alone = computer({ ways: (nth) => nth === 0 ? { cut: 'down', after: 1 } : 'nobody' });
  assert.deepEqual(await passing(alone.clock, alone.command.handIn(HANDED, () => {})), { unsure: null });
});

test('an order that the own queue has perhaps heard is told from one that it never heard', async () => {
  const off = { do: 'off', now: true } as const;
  const asks = async (order: typeof off | null, way: Way) => {
    const clock = inventedClock(), port = clockOf(clock), disk = receivingDisk();
    const doorway = inventedDoorway({ clock, ways: () => way });
    await openHere(doorway.receiver(doorway.next()), port, playing(clock, PLAY, disk, null));
    return [await passing(clock, toOwnQueue(doorway.command, port).rent(order)), disk.rents.length];
  };
  assert.deepEqual(await asks(off, { cut: 'down', after: 1 }), [{ unsure: null }, 1]);
  assert.deepEqual(await asks(null, { cut: 'down', after: 1 }), [{ refused: 'connection-ended' }, 1], 'whoever only asks changes nothing');
  assert.deepEqual(await asks(off, 'nobody'), [{ refused: 'connection-ended' }, 0]);
});

test('a job that is refused after it was kept ends with that refusal, and is not handed in again', async () => {
  const { clock, disk, command } = computer({ play: [{ refused: 'not-for-here' }] });
  const heard = hearing();
  assert.deepEqual(await passing(clock, command.handIn(HANDED, heard.hears)), { refused: 'not-for-here' });
  assert.deepEqual([heard.said, disk.handIns], [[{ what: 'kept', number: '412' }], 1]);
});

test('whoever follows from a place hears only what comes after it, and an unknown job is refused', async () => {
  const { clock, disk, command } = computer({});
  assert.deepEqual(await passing(clock, command.follow({ mark: JOB }, null, () => {})), { refused: 'unknown-job' });
  disk.jobs.push(HANDED);
  const heard = hearing();
  const at = LINES.slice(0, 10).join('').length + 3;
  assert.deepEqual(await passing(clock, command.follow({ mark: JOB }, { run: RUN, at }, heard.hears)), OVER);
  assert.equal(heard.text(RUN), LINES.join('').slice(at));
});

test('an order, the status and the report come back as they were said', async () => {
  const { clock, disk, command } = computer({});
  const order = { do: 'cancel', which: { number: name('412') } } as const;
  assert.equal(await passing(clock, command.order(order)), 'done');
  assert.deepEqual(disk.orders, [order]);
  const rent = { do: 'limit', day: 6_000_000, month: 40_000_000, key: null } as const;
  for (const one of [rent, null]) assert.deepEqual(await passing(clock, command.rent(one)), { form: new TextEncoder().encode('{"form":1}') });
  assert.deepEqual(disk.rents, [rent, null]);
  const setting = { id: name('gives.shared'), of: name('Anvil'), value: 50, until: null, was: 70, tries: true, through: name('page') };
  for (const one of [setting, null]) assert.deepEqual(await passing(clock, command.settings(one)), { form: new TextEncoder().encode('{"form":1}') });
  assert.deepEqual(disk.settings, [setting, null]);
  disk.jobs.push(HANDED);
  const [status, report] = [await passing(clock, command.status()), await passing(clock, command.report(17))];
  assert.ok(typeof status === 'object' && 'form' in status && typeof report === 'object' && 'form' in report);
  assert.equal(new TextDecoder().decode(status.form), '{"form":1}');
  assert.deepEqual(status.own, [{ number: '412', state: 'runs', whole: HANDED.typed.whole, folder: HANDED.typed.folder, run: null, session: HANDED.typed.session, title: HANDED.typed.title }]);
  assert.equal(new TextDecoder().decode(report.form), '{"form":1,"since":17}');
});
