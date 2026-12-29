import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { ANVIL, HANDED, JOB } from '../../../sim/worlds/two-computers.ts';
import type { Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import type { Way } from '../../../sim/things/way.ts';
import { COMPUTES, packedOf, printedBy, SCRIPT, two, typed as typedJob } from '../../driver/two.ts';

const FOLDER = '/home/alice/.oma/engine-room/cache/results/1';
type Two = Awaited<ReturnType<typeof two>>;
/** Whatever went wrong on the way: one run counts, all that it printed was heard once and in its order, and its files lie there. */
function isWhole({ heron, anvil }: Two, typed: ReturnType<Two['heron']['types']>, over: Over | Refusal | Unsure | 'no answer', said: string) {
  assert.ok(typeof over === 'object' && 'what' in over, `${said}: ${JSON.stringify(over)}`);
  assert.deepEqual([over.how, over.exit, over.on, over.files], ['ran', 3, ANVIL, { count: 2, folder: FOLDER }], said);
  const run = [...anvil.really.keys()].at(-1);
  assert.ok(run, said);
  assert.equal(typed.text(run), printedBy(SCRIPT), said);
  assert.equal([...anvil.really.values()].reduce((sum, { began }) => sum + began, 0), 1, `${said}: it began more than once`);
  assert.deepEqual([...heron.disk.keys()], [`${FOLDER}/report/1.html`, `${FOLDER}/logs-1/deep/.trace`], said);
  assert.deepEqual([anvil.groups.size, heron.really.size, heron.stopped, anvil.stopped], [0, 0, [], []], said);
}

test('a job typed on one computer runs on another one, and its output, its files and its exit code come back', async () => {
  const { clock, heron, anvil } = await two();
  const typed = heron.types(typedJob('j1'));
  const over = await passing(clock, typed.over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  const [[run, did] = []] = [...anvil.really];
  assert.ok(run && did);
  assert.deepEqual([over.how, over.exit, over.on, over.elsewhere, over.files], ['ran', 3, ANVIL, true, { count: 2, folder: FOLDER }]);
  assert.equal(typed.text(run), printedBy(SCRIPT));
  assert.deepEqual(typed.states(), ['waits', 'given', 'begun']);
  assert.deepEqual(Object.fromEntries([...heron.disk].map(([at, { text, runs }]) => [at, [text, runs]])), { [`${FOLDER}/report/1.html`]: [packedOf(SCRIPT, 0), false], [`${FOLDER}/logs-1/deep/.trace`]: [packedOf(SCRIPT, 2), true] });
  assert.deepEqual([did.began, anvil.groups.size, heron.really.size], [1, 0, 0]);
});

test('a receiver that vanishes at any of its steps, on either computer, loses nothing and starts nothing twice', async () => {
  for (const which of ['heron', 'anvil'] as const) {
    const whole = await two();
    await passing(whole.clock, whole.heron.types(typedJob('j1')).over);
    const steps = whole[which].receivers[0]?.moments() ?? [];
    assert.ok(steps.length > 40, `${which} did only ${steps.length} steps`);
    for (const step of steps) {
      const world = await two({ [which]: { vanishes: [step] }, ...which === 'anvil' && { heron: { suffers: 'disturbed' as const } } });
      const typed = world.heron.types(typedJob('j1'));
      isWhole(world, typed, await passing(world.clock, typed.over), `${which} vanishes at ${step}`);
    }
  }
});

test('whatever connection breaks, slows down or says things twice, the job runs once and nothing of its result is missing', async () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const dice = chanceOf(seed);
    const way = (): Way => {
      const kind = dice(10);
      if (kind === 0) return 'nobody';
      if (kind === 1) return { cut: 'up', after: dice(3_000) };
      if (kind === 2) return { cut: 'down', after: dice(600) };
      if (kind === 3) return { slow: 1 + dice(400) };
      if (kind === 4) return { again: dice(40_000) };
      return 'whole';
    };
    const world = await two({ seed, heron: { ways: way }, anvil: { ways: way } });
    const typed = world.heron.types(typedJob('j1'));
    isWhole(world, typed, await passing(world.clock, typed.over), `seed ${seed}`);
  }
});

test('a job that is withdrawn ends on both computers, whenever the word comes', async () => {
  for (const after of [0, 50, 3_000, 9_000, 15_000, 18_000]) {
    const { clock, heron, anvil, place } = await two({ script: { ...SCRIPT, steps: [{ rest: 600_000 }] } });
    const job = typedJob('j1');
    const typed = heron.types(job);
    while (typed.said[0]?.what !== 'kept') await passes(clock, 1);
    await passes(clock, after);
    assert.equal(await passing(clock, heron.command.order({ do: 'cancel', which: { mark: job.mark } })), 'done');
    const over = await passing(clock, typed.over);
    assert.ok(typeof over === 'object' && 'what' in over && over.how === 'withdrawn', `after ${after}: ${JSON.stringify(over)}`);
    await passes(clock, 5_000);
    assert.deepEqual([anvil.groups.size, heron.disk.size], [0, 0], `after ${after}`);
    assert.ok([...place.state.rows].filter(([name]) => name.startsWith('job ')).every(([, text]) => JSON.parse(text).over?.how === 'withdrawn'), `after ${after}`);
  }
});

test('a job whose code stays at home runs where it was typed, and nothing of it but numbers reaches the queue', async () => {
  const { clock, heron, anvil, place } = await two({ heron: { facts: COMPUTES } });
  const { found, picture, ...rest } = typedJob('h1');
  const typed = heron.types({ ...rest, found: { ...found, may_go: 'home' }, picture: picture && { ...picture, may_go: 'home' } });
  const over = await passing(clock, typed.over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  assert.deepEqual([over.how, over.exit, over.elsewhere, over.files], ['ran', 3, false, { count: 2, folder: FOLDER }]);
  assert.equal(typed.text([...heron.really.keys()][0] ?? JOB), printedBy(SCRIPT));
  assert.deepEqual([anvil.really.size, place.shelf.names()], [0, []]);
  const all = [...place.state.rows.values()].join();
  for (const name of [HANDED.found.project, HANDED.typed.title, 'npm test', HANDED.typed.folder]) assert.ok(name && !all.includes(name), `${name} reached the queue`);
});

test('a job that cannot be kept is refused, and one that was kept waits until there is room again', async () => {
  const { clock, heron, anvil } = await two();
  await passes(clock, 1_000);
  heron.state.isFull(true);
  assert.deepEqual(await passing(clock, heron.types(typedJob('j1')).over), { refused: 'no-room' });
  heron.state.isFull(false);
  anvil.state.isFull(true);
  const typed = heron.types(typedJob('j2'));
  await passes(clock, 60_000);
  assert.equal(anvil.really.size, 0, 'nothing starts that could not be kept');
  anvil.state.isFull(false);
  const over = await passing(clock, typed.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
});
