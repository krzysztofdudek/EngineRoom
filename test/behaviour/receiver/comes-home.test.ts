// What a job printed and made comes to whoever typed it, or its end says that something is missing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

const RESTS = { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 30_000 }, { print: 'out' as const, text: 'low tide at 10:31\n' }] };
type World = Awaited<ReturnType<typeof two>>;
/** Heron is without its network while the job ends on Anvil, and something happens to what lies at the queue. */
async function ends(harms: null | ((world: World, run: string) => void | Promise<void>), script = RESTS, asks = typed('j1')) {
  let isAway = false;
  const world = await two({ script, heron: { ways: () => isAway ? 'nobody' : 'whole', ...harms && { suffers: 'loss' } } });
  const { clock, heron, anvil, place } = world;
  await passes(clock, 5_000);
  const job = heron.types(asks);
  while (!job.states().includes('begun')) await passes(clock, 100);
  await passes(clock, 1_000);
  isAway = true;
  await passes(clock, 90_000);
  const run = [...anvil.really.keys()][0] as string;
  assert.ok(place.state.rows.has(`beside end ${run}`), 'the queue has all of it');
  await harms?.(world, run);
  isAway = false;
  const over = await passing(clock, job.over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  return { ...over, isAll: job.text(run as never) === printedBy(script) };
}

test('a result whose output or files are not whole at the queue says so, and any other one says nothing', async () => {
  const none = await ends(null);
  assert.deepEqual([none.how, none.exit, none.isAll, none.lacks, none.files && 'count' in none.files && none.files.count], ['ran', 3, true, null, 2]);
  const torn = await ends(({ place }, run) => { place.shelf.tears(`runs/${run}/output`); });
  assert.deepEqual([torn.how, torn.exit, torn.isAll, torn.lacks], ['ran', 3, false, 'output']);
  for (const nth of [0, 1]) {
    const file = await ends(async ({ place }, run) => { await place.shelf.drop(`runs/${run}/files/${nth}`); });
    assert.deepEqual([file.how, file.isAll, file.lacks, file.files && 'count' in file.files && file.files.count], ['ran', true, 'files', 1]);
  }
  const both = await ends(async ({ place }, run) => { for (const nth of [0, 1]) await place.shelf.drop(`runs/${run}/files/${nth}`); });
  assert.deepEqual([both.isAll, both.lacks, both.files], [true, 'files', null]);
});

test('a result of whose output the queue no longer knows the end says so, also when it was ended for its time', async () => {
  const loses = async ({ place, queue }: World, run: string) => {
    await queue.close();
    place.state.puts(new Map([...place.state.rows].filter(([name]) => name !== `beside end ${run}`)));
    assert.equal(typeof await place.begin(), 'object');
  };
  const over = await ends(loses);
  assert.deepEqual([over.how, over.exit, over.lacks, over.files], ['ran', 3, 'output', null]);
  const job = typed('j1');
  const late = { ...RESTS, steps: [...RESTS.steps, { rest: 600_000 }] };
  const ended = await ends(loses, late, { ...job, found: { ...job.found, limits: { ...job.found.limits, minutes: 1 } } });
  assert.deepEqual([ended.how, ended.lacks], ['too-long', 'output']);
});

test('a job that made no files lacks nothing', async () => {
  const over = await ends(null, { ...RESTS, made: [] });
  assert.deepEqual([over.isAll, over.lacks, over.files], [true, null, null]);
});

test('a job takes as long beside another one of the same computer as alone', async () => {
  const lone = await two();
  await passes(lone.clock, 5_000);
  const took = async ({ clock, heron }: World, mark: string) => { const from = clock.now(); await heron.types(typed(mark)).over; return clock.now() - from; };
  const alone = await passing(lone.clock, took(lone, 'j1'));
  for (const apart of [3_000, 8_000, 11_000]) {
    const world = await two();
    await passes(world.clock, 5_000);
    const first = took(world, 'j1');
    await passes(world.clock, apart);
    assert.deepEqual(await passing(world.clock, Promise.all([first, took(world, 'k1')])), [alone, alone], `${apart} ms apart`);
  }
});

/** Away for longer than the minute after which the queue gives a silent computer up. A new queue goes on from what the last one kept. */
const AWAY = {
  'the computer that runs it': 2_000, 'the computer where it was typed': 8_000, 'the queue': 8_000,
} as const;
for (const [who, every] of Object.entries(AWAY)) for (const [when, rests] of [['goes on', 120_000], ['is over', 30_000]] as const) test(`${who} is away for a minute and a half: when it is back the job ${when}, and all comes home`, async () => {
  const script = { ...SCRIPT, steps: [...SCRIPT.steps, { rest: rests }, { print: 'out' as const, text: 'low tide at 10:31\n' }, { rest: rests / 4 }, { print: 'out' as const, text: 'done\n' }] };
  let backs = 0;
  for (let from = 0; from <= 40_000; from += every) {
    let isAway = false;
    const ways = () => isAway ? 'nobody' as const : 'whole' as const;
    const { clock, heron, anvil, queue, place } = await two({ script, ...who === 'the computer that runs it' ? { anvil: { ways }, heron: { suffers: 'disturbed' } } : { heron: { ways } } });
    await passes(clock, 5_000);
    const job = heron.types(typed('j1'));
    await passes(clock, from);
    if (who === 'the queue') await queue.close(); else isAway = true;
    await passes(clock, 90_000);
    if (who === 'the queue') assert.equal(typeof await place.begin(), 'object'); else isAway = false;
    let isOver = false;
    void job.over.then(() => { isOver = true; });
    while (![...anvil.really.keys()].some((run) => job.text(run as never).includes('low tide'))) await passes(clock, 100);
    if (when === 'goes on') assert.equal(isOver, false, `from ${from}: what it prints comes while it goes on`);
    const over = await passing(clock, job.over);
    assert.ok(typeof over === 'object' && 'what' in over && over.files && 'count' in over.files, `from ${from}: ${JSON.stringify(over)}`);
    const runs = [...anvil.really].filter(([, { began }]) => began > 0);
    assert.deepEqual([over.how, over.exit, over.files.count, over.lacks, runs.length, job.text(runs[0]?.[0] as never)], ['ran', 3, 2, null, 1, printedBy(script)], `from ${from}`);
    if (job.states().includes('back')) backs += 1;
  }
  assert.equal(backs > 15, who === 'the computer that runs it', `${backs}`);
});
