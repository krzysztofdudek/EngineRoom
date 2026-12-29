// Whether a computer has a Docker that works is found out by its receiver, and nobody else says it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { ANVIL, HERON } from '../../../sim/worlds/two-computers.ts';
import { isContainerNumber, isVolumeName } from '../../../src/shared/domain/texts.ts';
import { KNOWS_VOLUMES, volumesIn, withVolumes } from '../../../src/shared/domain/volumes.ts';
import { COMPUTES, its, networkless, SCRIPT, two, typed } from '../../driver/two.ts';

const MINUTE = 60_000;
const dockered = (mark = 'a1') => { const job = typed(mark); return { ...job, found: { ...job.found, needs: { ...job.found.needs, docker: true }, job: { ...job.found.job, docker: true } } }; };
const [NONE, WORKS, BROKEN] = [{ answers: false, starts: false }, { answers: true, starts: true }, { answers: true, starts: false }];
type World = Awaited<ReturnType<typeof two>>;
const last = { facts: { ...COMPUTES, last: true } };
const wait = async ({ clock }: World, until: () => boolean) => { for (let looks = 0; !until(); looks += 1) { assert.ok(looks < 3_000, 'it never comes'); await passes(clock, 100); } };

test('a job that needs Docker runs where there is one, and nobody starts a container for that before the job', async () => {
  const world = await two({ anvil: { docker: () => WORKS } });
  const over = await passing(world.clock, world.heron.types(dockered()).over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  assert.deepEqual([over.how, over.on, world.anvil.trials], ['ran', ANVIL, []]);
});

test('a computer says by itself that it knows the volumes of a project, and their names come there with the job', async () => {
  const world = await two({ anvil: { docker: () => WORKS } });
  const job = dockered();
  const { needs } = job.found;
  const names = [given(isVolumeName, 'store')];
  const over = await passing(world.clock, world.heron.types({ ...job, found: { ...job.found, needs: { ...needs, programs: [{ name: KNOWS_VOLUMES, least: null }] }, job: { ...job.found.job, variables: withVolumes([], names) } } }).over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  assert.deepEqual([over.how, over.on], ['ran', ANVIL]);
  const laid = world.place.state.rows.get('beside work a1') ?? '';
  assert.deepEqual(volumesIn(JSON.parse(laid).work.job.variables), names);
});

test('a computer without one gets no such job, and the job waits for a Docker that comes later', async () => {
  let now = NONE;
  const world = await two({ anvil: { docker: () => now } });
  const job = world.heron.types(dockered());
  await passes(world.clock, 10 * MINUTE);
  const waits = job.said.flatMap((said) => 'what' in said && said.what === 'waits' ? said.reasons : []);
  assert.deepEqual([world.anvil.really.size, waits.some(({ on, why }) => on === ANVIL && why === 'docker'), world.anvil.trials], [0, true, []]);
  now = WORKS;
  const from = world.clock.now();
  await wait(world, () => job.states().includes('begun'));
  assert.ok(world.clock.now() - from < MINUTE + 10_000, `${world.clock.now() - from}`);
});

test('a computer that has just begun finds a Docker that comes up after it within seconds, and later within a minute', async () => {
  let now = NONE;
  const world = await two({ anvil: { docker: () => now } });
  const job = world.heron.types(dockered());
  await passes(world.clock, 90_000);
  now = WORKS;
  const from = world.clock.now();
  await wait(world, () => job.states().includes('begun'));
  assert.ok(world.clock.now() - from < 15_000, `${world.clock.now() - from}`);
});

test('once Docker is gone no such job comes any more', async () => {
  let now = WORKS;
  const world = await two({ anvil: { docker: () => now } });
  await passing(world.clock, world.heron.types(dockered()).over);
  now = NONE;
  await passes(world.clock, MINUTE + 10_000);
  const job = world.heron.types(dockered('a2'));
  await passes(world.clock, 5 * MINUTE);
  assert.deepEqual([world.anvil.really.size, job.states().includes('begun')], [1, false]);
});

test('after a job that could start no container only one that starts counts, also for a receiver that begins anew', async () => {
  let now: ReturnType<NonNullable<Computer['docker']>> = BROKEN;
  const world = await two({ script: SCRIPT, anvil: { docker: () => now, script: { ...SCRIPT, notReady: 'no-docker' } }, heron: { ...last, docker: () => NONE } });
  const { clock, heron, anvil, place } = world;
  heron.types(dockered());
  await wait(world, () => its(place)[0]?.before.length === 1);
  await passes(clock, 5 * MINUTE);
  assert.deepEqual([anvil.really.size, anvil.trials.length > 2, its(place)[0].run], [1, true, null], 'it answers, and that is not enough');
  anvil.receivers.at(-1)?.end();
  const before = anvil.trials.length;
  await passes(clock, 5 * MINUTE);
  assert.equal(anvil.really.size, 1, 'the next one has not forgotten it');
  assert.ok(anvil.trials.length - before <= 6, `a container starts once a minute at the most, and not ${anvil.trials.length - before} times`);
  const { length } = anvil.trials;
  now = WORKS;
  await wait(world, () => anvil.really.size === 2);
  await passes(clock, 5 * MINUTE);
  assert.ok(anvil.trials.length > length);
});

test('a computer in no queue finds its Docker before its first job waits for it', async () => {
  const clock = inventedClock();
  const heron = computerIn(networkless, clock, HERON, { facts: { ...COMPUTES, areas: null }, script: SCRIPT, alone: true, docker: () => ({ ...WORKS, after: 200 }) });
  const job = heron.types(dockered());
  const over = await passing(clock, job.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
  assert.ok(!job.states().includes('waits'), job.states().join());
});

test('a job with Docker is over only when its containers were asked for, because no program shows them', async () => {
  const container = given(isContainerNumber, 'c1'.repeat(32));
  const table = [
    ['it names Docker', dockered(), [{ rest: 10_000 }], true], ['it does not', typed('a1'), [{ rest: 10_000 }], false],
    ['it does not, and has cleared up itself', typed('a1'), [{ container }, { rest: 10_000 }], false],
    ['it does not, and was cut beside its container', typed('a1'), [{ container }, { rest: Infinity }], true], ['it was cut, and never had one', typed('a1'), [{ rest: Infinity }], false],
  ] as const;
  for (const [what, job, steps, isHeld] of table) {
    const cleared = Promise.withResolvers<void>();
    let [isMeant, isOver] = [false, false];
    const { clock, heron, anvil } = await two({ script: { ...SCRIPT, steps }, anvil: { docker: () => WORKS, clearing: async () => { if (isMeant) await cleared.promise; } } });
    await passes(clock, 1_000);
    isMeant = true;
    const { over } = heron.types(job);
    void over.then(() => { isOver = true; });
    await passes(clock, 45 * MINUTE);
    assert.deepEqual([anvil.really.size, anvil.clears.length, isOver], [1, 2, !isHeld], what);
    cleared.resolve();
    await passing(clock, over);
  }
});
