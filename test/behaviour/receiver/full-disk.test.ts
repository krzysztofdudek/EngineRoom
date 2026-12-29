// Output without an end: whoever keeps it takes no more of it once its disk is almost full.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes } from '../../../sim/things/passing.ts';
import { computerIn } from '../../../sim/things/receiving.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import type { Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { COMPUTES, its, networkless, printedBy, SCRIPT, two, typed as typedJob } from '../../driver/two.ts';

const GB = 1_073_741_824;
const [ALMOST, ENOUGH] = [2 * GB - 1, 2 * GB];
const ENDLESS = { ...SCRIPT, exit: 143, steps: Array.from({ length: 900 }, (_, nth) => [{ print: 'out', text: `line ${nth}\n` }, { rest: 1_000 }] as const).flat() };
const QUICK = { ...SCRIPT, prepares: { ...SCRIPT.prepares, prints: '' }, steps: [{ print: 'out', text: 'the only line\n' }] as const };
type Heard = Over | Refusal | Unsure | 'no answer';
function isEnded(over: Heard, how: string, on: string | null, said: string): asserts over is Over {
  assert.ok(typeof over === 'object' && 'what' in over, `${said}: ${JSON.stringify(over)}`);
  assert.deepEqual([over.how, over.on], [how, on], said);
}
function alone(script: typeof ENDLESS | typeof QUICK, vanishes: readonly number[] = []) {
  const clock = inventedClock();
  return { clock, anvil: computerIn(networkless, clock, ANVIL, { facts: { ...COMPUTES, areas: null }, script, alone: true, vanishes }) };
}
/** What a command hears within two minutes. A job that nobody ends would print for a quarter of an hour. */
async function soon<T>(clock: Parameters<typeof passes>[0], over: Promise<T>): Promise<T | 'no answer'> {
  let said: { readonly is: T } | undefined;
  void over.then((is) => { said = { is }; });
  for (const last = clock.now() + 120_000; !said && clock.now() < last;) await passes(clock, 1_000);
  return said ? said.is : 'no answer';
}
const runIn = (really: ReadonlyMap<unknown, unknown>) => [...really.keys()].at(-1) as never;

test('a job that prints without an end is ended once less than 2 GB are free, and what it printed can be read', async () => {
  const { clock, anvil } = alone(ENDLESS);
  const typed = anvil.types(typedJob('a1'));
  for (const left of [ENOUGH, null]) {
    anvil.shelf.leaves(left);
    await passes(clock, 20_000);
    assert.deepEqual([typed.states().at(-1), anvil.groups.size], ['begun', 1], `with ${left} free it goes on`);
  }
  const since = clock.now();
  anvil.shelf.leaves(ALMOST);
  const over = await soon(clock, typed.over);
  isEnded(over, 'full-disk', ANVIL, 'alone');
  assert.ok(clock.now() - since < 10_000, `it took ${clock.now() - since}`);
  const run = runIn(anvil.really);
  const text = typed.text(run);
  assert.match(text, /line 5\n/);
  assert.ok(printedBy(ENDLESS).startsWith(text.replace(ENDLESS.left, '')));
  assert.equal(anvil.groups.size, 0);
  const later = anvil.command.follow({ mark: typedJob('a1').mark }, null, () => {});
  isEnded(await soon(clock, later), 'full-disk', ANVIL, 'asked for later');
});

test('of what its worker still holds then nothing goes onto the disk, also after a new receiver', async () => {
  const LOUD = { ...ENDLESS, left: 'x'.repeat(3_000_000) };
  const all = async (vanishes: readonly number[]) => {
    const { clock, anvil } = alone(LOUD, vanishes);
    const typed = anvil.types(typedJob('a1'));
    await passes(clock, 30_000);
    anvil.shelf.leaves(ALMOST);
    const over = await soon(clock, typed.over);
    isEnded(over, 'full-disk', ANVIL, `vanishes at ${vanishes}`);
    const kept = typed.text(runIn(anvil.really)).length;
    assert.ok(kept < 70_000, `${kept} bytes were kept, vanishes at ${vanishes}`);
    assert.deepEqual([over.exit, anvil.groups.size], [143, 0], `vanishes at ${vanishes}`);
    return anvil.receivers[0]?.steps() ?? 0;
  };
  const steps = await all([]);
  await all([steps - 60]);
});

test('a disk that takes nothing at all ends it too, and does not wait ten minutes for room', async () => {
  const { clock, anvil } = alone(ENDLESS);
  const typed = anvil.types(typedJob('a1'));
  await passes(clock, 30_000);
  const since = clock.now();
  anvil.shelf.full(true);
  isEnded(await soon(clock, typed.over), 'full-disk', ANVIL, 'full');
  assert.ok(clock.now() - since < 40_000, `it took ${clock.now() - since}`);
  assert.equal(anvil.groups.size, 0);
});

test('a job that ends by itself keeps its result, however little room there is', async () => {
  const { clock, anvil } = alone(QUICK);
  anvil.shelf.leaves(ALMOST);
  const typed = anvil.types(typedJob('a1'));
  const over = await soon(clock, typed.over);
  isEnded(over, 'ran', ANVIL, 'quick');
  assert.deepEqual([over.exit, typed.text(runIn(anvil.really))], [3, 'the only line\n']);
});

/** The disk of the queue fills up after a while. */
async function atQueue(fills: (shelf: Awaited<ReturnType<typeof two>>['place']['shelf']) => void, vanishes: readonly number[] = []) {
  const { clock, place, heron, anvil } = await two({ script: ENDLESS, anvil: { vanishes } });
  const typed = heron.types(typedJob('j1'));
  await passes(clock, 30_000);
  fills(place.shelf);
  const since = clock.now();
  const over = await soon(clock, typed.over);
  const text = [...anvil.really.keys()].map((run) => typed.text(run)).join('');
  return { over, took: clock.now() - since, text, left: anvil.groups.size, jobs: its(place).map((one) => one.over.how), steps: anvil.receivers[0]?.steps() ?? 0 };
}
test('the queue takes no more either, and the job ends on the computer where it runs', async () => {
  for (const [said, fills, files] of [
    ['almost full', (shelf) => shelf.leaves(ALMOST), { count: 2, folder: '/home/alice/.oma/engine-room/cache/results/1' }], ['full', (shelf) => shelf.full(true), { left: 'no-room' }],
  ] as readonly (readonly [string, Parameters<typeof atQueue>[0], Over['files']])[]) {
    const { over, took, text, left, jobs } = await atQueue(fills);
    isEnded(over, 'full-queue', ANVIL, said);
    assert.ok(took < 30_000, `${said}: it took ${took}`);
    assert.match(text, /line 5\n/, said);
    assert.ok(printedBy(ENDLESS).startsWith(text), said);
    assert.deepEqual([over.files, left, jobs], [files, 0, ['full-queue']], said);
  }
});

test('it ends in the same way when the receiver vanishes while that happens', async () => {
  const { steps } = await atQueue((shelf) => shelf.full(true));
  for (let step = steps - 24; step <= steps; step += 2) {
    const { over, text, left } = await atQueue((shelf) => shelf.full(true), [step]);
    isEnded(over, 'full-queue', ANVIL, `vanishes at ${step}`);
    assert.ok(text.includes('line 5\n') && printedBy(ENDLESS).startsWith(text) && left === 0, `vanishes at ${step}`);
  }
});

test('the computer where it was typed takes no more either, and says that it was its own disk', async () => {
  const { clock, heron, anvil } = await two({ script: ENDLESS });
  const typed = heron.types(typedJob('j1'));
  await passes(clock, 30_000);
  heron.shelf.leaves(ALMOST);
  const since = clock.now();
  isEnded(await soon(clock, typed.over), 'full-disk', null, 'at home');
  assert.ok(clock.now() - since < 30_000, `it took ${clock.now() - since}`);
  assert.match(typed.text(runIn(anvil.really)), /line 5\n/);
  await passes(clock, 90_000);
  assert.equal(anvil.groups.size, 0);
});
