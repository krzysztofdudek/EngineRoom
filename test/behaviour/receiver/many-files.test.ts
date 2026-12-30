// Many files of a job that ran elsewhere: how they come home, and what becomes of them when a computer or a connection fails.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import type { Computer } from '../../../sim/things/receiving.ts';
import type { Way } from '../../../sim/things/way.ts';
import { packedOf, SCRIPT, two, typed } from '../../driver/two.ts';

const MADE = Array.from({ length: 60 }, (_, nth) => ({ name: `report/deep/${nth}.html`, packed: 40 + nth, length: 100 + nth, runs: nth % 7 === 0, meant: true }));
const MANY = { ...SCRIPT, made: MADE };

type Asked = { up: number; down: number };
/** The job from its typing to its end: what came home, and how often the queue was asked for files. */
async function brought({ heron = {}, anvil = {}, script = MANY, harms }: { readonly heron?: Partial<Computer>; readonly anvil?: Partial<Computer>; readonly script?: typeof MANY; readonly harms?: (world: Awaited<ReturnType<typeof two>>, run: string) => Promise<void> } = {}) {
  const asked: Asked = { up: 0, down: 0 };
  const world = await two({
    script, heron: { ...heron, ...harms && { suffers: 'loss' }, async refuses(word) { if (word === 'fileDown') { asked.down += 1; if (asked.down === 1) await harms?.(world, [...world.anvil.really.keys()][0] as string); } return null; } },
    anvil: { ...anvil, refuses: (word) => { if (word === 'fileUp') asked.up += 1; return null; } },
  });
  await passes(world.clock, 5_000);
  const over = await passing(world.clock, world.heron.types(typed('j1')).over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  const folder = over.files && 'folder' in over.files ? over.files.folder : '';
  const home = script.made.flatMap(({ name }, nth) => { const file = world.heron.disk.get(`${folder}/${name}`); return file ? [{ nth, isRight: file.text === packedOf(script, nth) }] : []; });
  return { asked, over, home, world };
}
const whole = ({ home, over }: Awaited<ReturnType<typeof brought>>, what: string) => {
  assert.deepEqual([home.length, home.filter(({ isRight }) => !isRight), over.lacks, over.files && 'count' in over.files && over.files.count], [MADE.length, [], null, MADE.length], what);
};

test('many small files come home in a few requests, each with its own bytes', async () => {
  const all = await brought();
  whole(all, 'all of one version');
  // The first one goes up alone, because only its answer says that the queue takes several.
  assert.deepEqual(all.asked, { up: 2, down: 1 });
});

test('with a queue or a computer of before each file goes by itself, and all come', async () => {
  for (const [what, some, asked] of [
    ['the one that runs it is older', { anvil: { oneByOne: true } }, { up: 60, down: 1 }], ['the one where it was typed is older', { heron: { oneByOne: true } }, { up: 2, down: 60 }],
    ['the queue is older', { anvil: { oneByOne: true }, heron: { oneByOne: true } }, { up: 60, down: 60 }], ['its worker is older', { script: { ...MANY, speaks: 1 } }, { up: 2, down: 1 }],
  ] as const) {
    const all = await brought(some);
    whole(all, what);
    assert.deepEqual(all.asked, asked, what);
  }
});

test('all files come when connections break again and again', async () => {
  for (const at of ['heron', 'anvil'] as const) for (const after of [300, 900, 2_500]) whole(await brought({ [at]: { ways: (nth: number): Way => nth % 3 === 1 ? { cut: at === 'heron' ? 'down' : 'up', after } : 'whole', suffers: 'disturbed' } }), `${at}, cut after ${after} bytes`);
});

test('all files come when a receiver vanishes in the middle of them', async () => {
  for (const at of ['heron', 'anvil'] as const) {
    const calm = await brought({ [at]: { suffers: 'disturbed' } });
    const steps = calm.world[at].receivers[0]?.steps() ?? 0;
    assert.ok(steps > 30);
    for (let step = Math.max(1, steps - 60); step <= steps; step += 3) whole(await brought({ [at]: { vanishes: [step], suffers: 'disturbed' } }), `${at} vanished at ${step} of ${steps}`);
  }
});

test('files that are lost at the queue are missing, and all others come', async () => {
  const lost = await brought({ harms: async ({ place }, run) => { for (const name of place.shelf.names()) if (name.startsWith(`runs/${run}/files/1-`)) await place.shelf.drop(name); } });
  assert.deepEqual([lost.home, lost.over.lacks], [[{ nth: 0, isRight: true }], 'files']);
});

test('files that cannot be laid are missing, and the receiver goes on', async () => {
  const world = await two({ script: MANY, heron: { suffers: 'loss' } });
  const { clock, heron } = world;
  const puts = heron.disk.set.bind(heron.disk);
  heron.disk.set = (at, file) => { if (/\/(3|17)\.html$/.test(at)) throw new Error('the disk is broken'); return puts(at, file); };
  const over = await passing(clock, heron.types(typed('j1')).over);
  assert.ok(typeof over === 'object' && 'what' in over && over.files && 'folder' in over.files, JSON.stringify(over));
  assert.deepEqual([over.how, over.lacks, over.files.count], ['ran', 'files', MADE.length - 2]);
  assert.ok([...heron.disk.keys()].every((at) => at.startsWith(`${over.files && 'folder' in over.files ? over.files.folder : ''}/`)), 'nothing lies beside the result');
});
test('a run that goes from the queue while its files are on their way ends nobody', async () => {
  let isGone = false;
  const all = await brought({ harms: async ({ place }, run) => {
    const get = place.shelf.get;
    place.shelf.get = async (name, part) => { const bytes = await get(name, part); if (!isGone && part) { isGone = true; await place.shelf.drop(`runs/${run}/files`); } return bytes; };
  } });
  assert.deepEqual([isGone, all.over.how, all.over.lacks], [true, 'ran', 'files']);
  assert.equal(typeof await passing(all.world.clock, all.world.heron.types(typed('j2')).over), 'object');
});
