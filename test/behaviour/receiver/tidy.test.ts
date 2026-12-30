// What a receiver deletes by itself, and what it still knows after that. A receiver that goes when idle lets days pass in no time.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import type { Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { COMPUTES, networkless, SCRIPT, two, typed } from '../../driver/two.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const RESULTS = '/home/alice/.oma/engine-room/cache/results';
function alone(more: Partial<Computer> = {}) {
  const clock = inventedClock();
  return { clock, anvil: computerIn(networkless, clock, ANVIL, { facts: { ...COMPUTES, areas: null }, script: SCRIPT, alone: true, leaves: true, ...more }) };
}
type Alone = ReturnType<typeof alone>;
const saidOf = (over: Over | Refusal | Unsure | 'no answer') => typeof over === 'string' ? over : 'what' in over ? over.how : 'refused' in over ? over.refused : 'unsure';
/** Nobody works and every computer sleeps, so this takes no time. */
async function later(clock: Alone['clock'], ms: number): Promise<void> { clock.sleeps(ms); await passes(clock, 20_000); }
const kindsOf = ({ state }: { readonly state: { readonly rows: ReadonlyMap<string, string> } }) => [...state.rows.keys()].filter((name) => /^beside [a-z]+\//.test(name)).map((name) => name.split(/[ /]/)[1]).sort();
/** A command asks for the first job, and so there is a receiver for a minute. */
const asks = ({ clock, anvil }: Alone) => passing(clock, anvil.command.follow({ number: '1' as never }, null, () => {}));

test('output goes after a day, files that came back after three, and the line about a job after ninety', async () => {
  const world = alone();
  const { clock, anvil } = world;
  assert.equal(saidOf(await passing(clock, anvil.types(typed('a1')).over)), 'ran');
  await later(clock, 23 * HOUR);
  assert.equal(saidOf(await asks(world)), 'ran');
  assert.deepEqual([anvil.shelf.names().length > 0, kindsOf(anvil)], [true, ['taken', 'typed', 'watched']]);
  await later(clock, 7 * HOUR);
  const gone = await asks(world);
  assert.ok(typeof gone === 'object' && 'refused' in gone && gone.refused === 'output-gone', JSON.stringify(gone));
  assert.deepEqual([gone.number, gone.how, gone.exit, gone.on], ['1', 'ran', 3, ANVIL]);
  await passes(clock, 10_000);
  assert.deepEqual([anvil.shelf.names(), kindsOf(anvil), anvil.disk.size], [[], ['left'], 2]);
  await later(clock, 41 * HOUR);
  assert.deepEqual([await asks(world), await passes(clock, 10_000), anvil.disk.size], [gone, undefined, 2], 'not yet three days');
  await later(clock, 7 * HOUR);
  assert.deepEqual([await asks(world), await passes(clock, 10_000), anvil.disk.size], [gone, undefined, 0]);
  await later(clock, 86 * DAY);
  assert.deepEqual([await asks(world), await passes(clock, 10_000), kindsOf(anvil)], [gone, undefined, ['left']]);
  await later(clock, 2 * DAY);
  await asks(world);
  await passes(clock, 10_000);
  assert.deepEqual([kindsOf(anvil), saidOf(await asks(world))], [[], 'unknown-job']);
});
test('above 3 GB together the oldest files go soon after more have come, and each folder is measured once', async () => {
  const measured: string[] = [];
  const folderTakes = async (at: string) => { measured.push(at.slice(RESULTS.length + 1)); return 1.4 * 1024 ** 3; };
  const { clock, anvil } = alone({ folderTakes });
  const lies = () => [...new Set([...anvil.disk.keys()].map((at) => at.slice(RESULTS.length + 1).split('/')[0]))].sort();
  for (const [mark, stays] of [['a1', ['1']], ['a2', ['1', '2']], ['a3', ['2', '3']]] as const) {
    await passing(clock, anvil.types(typed(mark)).over);
    await passes(clock, 20_000);
    assert.deepEqual(lies(), stays, mark);
    await later(clock, 2 * HOUR);
  }
  await later(clock, 7 * HOUR);
  await passing(clock, anvil.command.status());
  await passes(clock, 20_000);
  assert.deepEqual([lies(), measured.toSorted()], [['2', '3'], ['1', '2', '3']]);
});
test('a job that is only a line any more is neither run once more nor withdrawn', async () => {
  const world = alone();
  const { clock, anvil } = world;
  await passing(clock, anvil.types(typed('a1')).over);
  await later(clock, 2 * DAY);
  await asks(world);
  await passes(clock, 10_000);
  const again = anvil.types(typed('a1'));
  assert.equal(saidOf(await passing(clock, again.over)), 'output-gone');
  assert.deepEqual(await passing(clock, anvil.command.order({ do: 'cancel', which: { number: '1' as never } })), { refused: 'too-late' });
  assert.deepEqual([...anvil.really.values()].map(({ began }) => began), [1]);
});
test('it tidies once in six hours, however often a command starts it, and leaves the code of whoever has no end yet', async () => {
  const { clock, anvil } = alone({ script: { ...SCRIPT, steps: [{ rest: 60_000 }] }, facts: { ...COMPUTES, cores: 1, areas: null } });
  const long = typed('a1');
  void anvil.types(long);
  await passes(clock, 20_000);
  assert.deepEqual(anvil.tidied, [[]]);
  await later(clock, 6 * HOUR);
  assert.deepEqual(anvil.tidied, [[], [long.picture?.mark]]);
  assert.equal(anvil.tidiedCopies.length, 2, 'the copies go then too, although no job has ended');
  await passes(clock, 300_000);
  await later(clock, 5 * HOUR);
  const { length } = anvil.tidied;
  for (let nth = 0; nth < 5; nth += 1) { await passing(clock, anvil.command.status()); await passes(clock, 120_000); }
  assert.deepEqual([anvil.receivers.length > 5, anvil.tidied.length - length], [true, 0]);
});
test('files of a job that had the same number before the line was lost do not mix with those of the next one', async () => {
  const { clock, anvil } = alone();
  await passing(clock, anvil.types(typed('a1')).over);
  await passes(clock, 120_000);
  const before = new Map(anvil.disk);
  anvil.state.puts(new Map());
  const over = await passing(clock, anvil.types(typed('a2')).over);
  assert.ok(typeof over === 'object' && 'what' in over);
  assert.deepEqual([over.number, over.files], ['1', { count: 2, folder: `${RESULTS}/1-a2` }]);
  assert.deepEqual([anvil.disk.size, [...before].every(([at, one]) => anvil.disk.get(at) === one)], [4, true]);
});
test('in a queue both computers let go after a day, and a run that is forgotten never starts again, whichever older copy of the queue is put back', async () => {
  const copies = async (world: Awaited<ReturnType<typeof two>>) => {
    const all = new Map<string, ReadonlyMap<string, string>>();
    const job = world.heron.types(typed('j1'));
    while (!world.anvil.groups.size) { await passes(world.clock, 10); all.set(JSON.stringify([...world.place.state.rows]), new Map(world.place.state.rows)); }
    assert.equal(saidOf(await passing(world.clock, job.over)), 'ran');
    return [...all.values()];
  };
  // Over a slow way each move of the queue is seen by itself, also that a run is given and not yet heard.
  let isAway = false;
  const begins = () => { isAway = false; return two({ heron: { ways: () => isAway ? 'nobody' : { slow: 20 } }, anvil: { ways: () => ({ slow: 20 }) } }); };
  const { length } = await copies(await begins());
  assert.ok(length > 3, `${length} copies`);
  for (let nth = 0; nth < length; nth += 1) {
    const world = await begins();
    const { clock, place, heron, anvil } = world;
    const older = (await copies(world))[nth];
    assert.ok(older);
    await passes(clock, 20_000);
    for (const hours of [25, 7]) await later(clock, hours * HOUR);
    assert.deepEqual([heron.shelf.names(), anvil.shelf.names(), kindsOf(heron), kindsOf(anvil), heron.disk.size], [[], [], ['left'], ['ran'], 2]);
    await world.queue.close();
    place.state.puts(older);
    // Whoever typed it is away, so nobody says that it is over long since.
    isAway = true;
    await place.begin();
    await passes(clock, 5 * 60_000);
    assert.ok([...anvil.really.values()].every(({ began }) => began === 1), `copy ${nth}: a run began twice`);
    // One that the queue had given and nobody had heard is given to the job once more, under another name.
    const isGiven = [...older].some(([row, text]) => row.startsWith('job ') && JSON.parse(text).run?.heard === false);
    assert.equal(anvil.really.size, isGiven ? 2 : 1, `copy ${nth}`);
  }
});
test('output stays for a day after it came home, also when the line has long let go of the job', async () => {
  let isAway = false;
  // One file at a time, so that the second is still to come when the way breaks.
  const { clock, heron } = await two({ heron: { oneByOne: true, ways: () => isAway ? 'nobody' : { slow: 200 } } });
  const job = heron.types(typed('j1'));
  const jobIn = () => heron.state.rows.get('job j1');
  while (JSON.parse(jobIn() ?? '{}').over_at === undefined || JSON.parse(jobIn() ?? '{}').over_at === null) await passes(clock, 20);
  // The queue has said that it is over, and the rest of its result comes only when the computer is back.
  isAway = true;
  await passes(clock, 60_000);
  await later(clock, 20 * HOUR);
  isAway = false;
  assert.equal(saidOf(await passing(clock, job.over)), 'ran');
  await later(clock, 19 * HOUR);
  const { length } = heron.tidied;
  assert.deepEqual([length > 1, jobIn(), heron.shelf.names().length], [true, undefined, 2]);
  assert.equal(saidOf(await passing(clock, heron.command.follow({ number: '1' as never }, null, () => {}))), 'ran');
  await later(clock, 7 * HOUR);
  assert.deepEqual(heron.shelf.names(), []);
});
test('output of an earlier try stays as long as its job, also when that run is forgotten', async () => {
  const { clock, anvil } = alone({ leaves: false, suffers: 'disturbed', script: { ...SCRIPT, steps: [{ print: 'out', text: 'first\n' }, { rest: 600_000 }] } });
  const job = typed('a1');
  const typing = anvil.types({ ...job, found: { ...job.found, limits: { minutes: 6_000, quiet_minutes: null } } });
  await passes(clock, 60_000);
  const [[first, programs] = assert.fail('nothing runs')] = anvil.groups;
  for (const ends of [...programs]) ends();
  await passes(clock, 60_000);
  assert.deepEqual(typing.states(), ['given', 'begun', 'back', 'given', 'begun']);
  for (const hours of [20, 7]) await later(clock, hours * HOUR);
  assert.deepEqual([kindsOf(anvil), anvil.shelf.names().includes(`runs/${first}/output`)], [['taken', 'typed', 'watched'], true]);
  await passing(clock, typing.over);
  for (const hours of [25, 7]) await later(clock, hours * HOUR);
  assert.deepEqual([kindsOf(anvil), anvil.shelf.names()], [['left'], []]);
});
test('a job stays while the queue has not heard of the end of its run, however long that takes', async () => {
  let isAway = true;
  const { clock, heron } = await two({ heron: { facts: COMPUTES, ways: () => isAway ? 'nobody' : { slow: 20 } } });
  assert.equal(saidOf(await passing(clock, heron.types(typed('j1')).over)), 'ran');
  for (let days = 0; days < 3; days += 1) { await later(clock, DAY); assert.deepEqual(kindsOf(heron), ['taken', 'typed', 'watched'], `after ${days + 1} days`); }
  isAway = false;
  await passes(clock, 60_000);
  for (const hours of [25, 7]) await later(clock, hours * HOUR);
  assert.deepEqual([kindsOf(heron), [...heron.really.values()].map(({ began }) => began)], [['left', 'ran'], [1]]);
});
