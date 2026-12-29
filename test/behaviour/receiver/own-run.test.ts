// A job that runs where it was typed, when its computer hears of the place before it may start: all of the job is there, once.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chanceOf } from '../../../sim/things/chance.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import type { Computer } from '../../../sim/things/receiving.ts';
import { ANVIL, HERON, name } from '../../../sim/worlds/two-computers.ts';
import { COMPUTES, printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

const JOB = typed('j1');
const STAYS = { ...JOB, found: { ...JOB.found, may_go: 'home' as const }, picture: JOB.picture && { ...JOB.picture, may_go: 'home' as const } };
const LONG = { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 90_000 }, { print: 'out' as const, text: 'low tide at 10:31\n' }] };
/** The end of a job is always there before the queue says anything about its output. */
const LATE = 300;
type World = Awaited<ReturnType<typeof two>>;
const inGroup = (alone: typeof ANVIL): Computer['facts'] => ({ ...COMPUTES, group: { name: name('the desk'), cores: 8, alone } });

async function isWhole({ clock, heron }: World, job: ReturnType<World['heron']['types']>, script = SCRIPT) {
  const over = await passing(clock, job.over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  await passes(clock, 5_000);
  const runs = [...heron.really];
  assert.deepEqual([over.how, over.exit, over.lacks, over.files && 'count' in over.files && over.files.count, heron.disk.size, runs.map(([, { began }]) => began)], ['ran', 3, null, 2, 2, [1]]);
  assert.equal(job.text(runs[0]?.[0] as never), printedBy(script));
}

for (const [who, alone] of [['another one', ANVIL], ['this one', HERON]] as const) for (const [how, script] of [['short', SCRIPT], ['long', LONG]] as const) {
  test(`a ${how} job that runs where it was typed, in a group for which ${who} goes on alone, has its output and its files there`, async () => {
    const world = await two({ script, heron: { facts: inGroup(alone), outputAfter: LATE }, anvil: { facts: inGroup(alone) } });
    await passes(world.clock, 5_000);
    await isWhole(world, world.heron.types(STAYS), script);
  });
}

test('the same without a group, when the disk has no room for a moment and the job cannot be taken in at once', async () => {
  const world = await two({ heron: { facts: COMPUTES, outputAfter: LATE }, anvil: { facts: COMPUTES } });
  const { clock, heron } = world;
  await passes(clock, 5_000);
  heron.state.lacksRoomFor('taken/');
  const job = heron.types(STAYS);
  while (!job.states().includes('given')) await passes(clock, 100);
  await passes(clock, 2_000);
  assert.equal(heron.really.size, 0, 'it cannot start yet');
  heron.state.lacksRoomFor(null);
  await isWhole(world, job);
});

test('a receiver that begins again while such a job runs brings the same', async () => {
  const world = await two({ script: LONG, heron: { facts: inGroup(ANVIL), outputAfter: LATE }, anvil: { facts: inGroup(ANVIL) } });
  const { clock, heron } = world;
  await passes(clock, 5_000);
  const job = heron.types(STAYS);
  while (!job.states().includes('begun')) await passes(clock, 100);
  heron.receivers.at(-1)?.end();
  await isWhole(world, job, LONG);
  assert.equal(heron.receivers.length, 2);
});

test('two computers of a group that both type and both compute lose nothing, in whatever order they hear of it', async () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const dice = chanceOf(seed);
    const its = (): Partial<Computer> => ({ facts: inGroup(HERON), ways: () => ({ slow: dice(4) * 100 }), outputAfter: dice(3) * 1_000 });
    const { clock, heron, anvil } = await two({ seed, script: { ...SCRIPT, steps: [{ rest: 1_000 }, ...SCRIPT.steps] }, heron: its(), anvil: its() });
    await passes(clock, 5_000);
    const jobs: ReturnType<World['heron']['types']>['over'][] = [];
    for (let nth = 0; nth < 6; nth += 1) {
      jobs.push((dice(2) ? heron : anvil).types(typed(`j${nth}`)).over);
      await passes(clock, dice(4) * 1_000);
    }
    // Whoever types a job looks itself whether anything of it is missing.
    const ends = await passing(clock, Promise.all(jobs));
    assert.deepEqual(ends.map((over) => typeof over === 'object' && 'what' in over && over.how), jobs.map(() => 'ran'), `seed ${seed}`);
    assert.deepEqual([...heron.really.values(), ...anvil.really.values()].map(({ began }) => began), jobs.map(() => 1), `seed ${seed}`);
  }
});
