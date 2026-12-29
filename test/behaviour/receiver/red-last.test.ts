// What was red goes first: a runner of tests says the names, and the next run of the same command finds them, wherever it runs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { given, type Script } from '../../../sim/worlds/one-job.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { SCRIPT, two, typed } from '../../driver/two.ts';

const printing = (exit: number, ...prints: readonly (readonly ['out' | 'err', string])[]): Script => ({ ...SCRIPT, steps: prints.map(([print, text]) => ({ print, text })), exit, made: [] });
const RED = printing(1, ['out', 'LEASE_RED: low tide\nok 2\nLEASE_RED: hi'], ['err', 'a warning\n'], ['out', 'gh tide\n']);
type World = Awaited<ReturnType<typeof two>>;
/** The same command again, in the same folder unless it says otherwise. */
const again = (mark: string, more: Partial<ReturnType<typeof typed>['typed']> = {}, same = 'same1') => { const job = typed(mark); return { ...job, typed: { ...job.typed, ...more }, found: { ...job.found, same: given(isMark, same) } }; };
async function runs({ clock, heron }: World, job: ReturnType<typeof again>) {
  const over = await passing(clock, heron.types(job).over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
}
/** What the computer that ran them was given with each run. */
const givenTo = ({ anvil }: World) => [...anvil.state.rows].filter(([name]) => name.includes('taken/')).map(([, text]) => JSON.parse(text)).sort((one, other) => one.start.given_at - other.start.given_at)
  .map(({ work }) => work.job.variables.filter((one: string) => one.startsWith('LEASE_RED_LAST=')).map((one: string) => one.split('=')[1]?.split('\n')));

test('the next run of the same command in the same folder has the names of what was red, and no other one has', async () => {
  const world = await two({ script: RED });
  await runs(world, again('a1'));
  await runs(world, again('a2'));
  await runs(world, again('a3', {}, 'other'));
  await runs(world, again('a4', { again: true }));
  await runs(world, again('a5', { alone: true }));
  assert.deepEqual(givenTo(world), [[], [['low tide', 'high tide']], [], [], []]);
});

test('after a green run nothing goes first, also when the project calls its exit code green', async () => {
  for (const exit of [0, 9]) {
    const world = await two({ script: { ...RED, exit } });
    const green = (mark: string) => { const job = again(mark); return { ...job, found: { ...job.found, gap: 9 } }; };
    await runs(world, green('a1'));
    await runs(world, green('a2'));
    assert.deepEqual(givenTo(world), [[], []]);
  }
});

test('after a day nothing goes first, also while the job is still known', async () => {
  for (const [hours, names] of [[23, [['low tide', 'high tide']]], [25, []]] as const) {
    const world = await two({ script: RED });
    await runs(world, again('a1'));
    // It is tidied every six hours only, so a job stays for longer than its day.
    world.clock.sleeps(hours * 3_600_000);
    await passes(world.clock, 0);
    assert.ok(world.heron.state.rows.has('job a1'), `${hours}`);
    await runs(world, again('a2'));
    assert.deepEqual(givenTo(world).at(-1), names, `${hours}`);
  }
});
