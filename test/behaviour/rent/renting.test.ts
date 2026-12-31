// What is rented, for whom, and when it goes. The numbers of the mistakes are those of the queue before this one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { read } from '../../../src/rent/forms/state.ts';
import { readTuning, TUNING } from '../../../src/rent/offers.ts';
import { savedOf } from '../../driver/saved.ts';
import { desk, AFTERNOON } from '../../driver/renting.ts';

const MINUTE = 60_000;

test('without a limit nobody asks the service for anything', async () => {
  const queue = await desk({ limits: null });
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(300, 'Anvil');
  assert.deepEqual([queue.service.said, queue.state.computers], [[], []]);
});

test('a computer is rented when a job waits for a minute, works for its project, and goes a quarter of an hour after the last one', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.hands('b', { project: 'brook/harbour' });
  await queue.goes(50, 'Anvil');
  assert.deepEqual(queue.phases, {});
  await queue.goes(20, 'Anvil');
  assert.deepEqual(queue.phases, { 'Rented 1': 'rented', 'Rented 2': 'rented' });
  const [one] = queue.state.computers;
  assert.equal((one?.paid_until ?? 0) - (one?.asked_at ?? 0), 25 * MINUTE, 'the limit of the job, and five minutes until it begins');
  await queue.goes(20, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.on('a'), queue.on('b')], ['Rented 1', null], 'nothing of another project goes there');
  await queue.starts('a');
  await queue.hands('c', { measured: { cores: 4, memory_mb: 100, seconds: 300 } });
  await queue.goes(30, 'Anvil', 'Rented 1');
  await queue.ends('a');
  await queue.goes(20, 'Anvil', 'Rented 1');
  assert.equal(queue.on('c'), 'Rented 1', 'the next one of the project takes the place');
  await queue.starts('c');
  await queue.ends('c');
  await queue.withdraws('b');
  await queue.goes(900, 'Anvil', 'Rented 1');
  assert.deepEqual(queue.phases, { 'Rented 1': 'up' });
  await queue.goes(30, 'Anvil', 'Rented 1');
  assert.deepEqual(queue.phases, {});
  assert.equal(queue.service.boxes.filter((box) => queue.service.isThere(box)).length, 0);
  assert.ok(!queue.line.computers.some(({ name }) => name === 'Rented 1'));
});

test('the card decides, a command that cannot work there stays away, and nothing else does', async () => {
  const cases = {
    'nothing said': {}, 'the card says no': { may_go: 'home' }, 'the project says no': { rent: 'no', to_rented: 'no' }, 'an older version typed it': { rent: 'no' }, 'nobody knows its settings': { rent: 'no', to_rented: 'unknown' }, 'the project says nothing': { rent: 'no', to_rented: 'default' }, 'a Mac': { system: 'macos' }, short: { short: true }, 'in a few seconds': { measured: { cores: 4, memory_mb: 100, seconds: 40 } },
    'a graphics card': { gpu: true }, 'too much memory': { measured: { cores: 4, memory_mb: 9000, seconds: 300 } }, large: { rent: 'large', measured: { cores: 4, memory_mb: 9000, seconds: 300 } },
  } as const;
  const rented: Record<string, string | undefined> = {};
  for (const [what, some] of Object.entries(cases)) {
    const queue = await desk();
    await queue.isFull();
    // A Mac is there, or the job would end at once.
    await queue.says('Heron', { system: 'macos', gpu: true });
    await queue.hands('a', { typed_on: 'Anvil', may_go: ['Anvil', 'Heron'], ...some });
    await queue.goes(120, 'Anvil');
    rented[what] = queue.state.computers[0]?.size;
  }
  assert.deepEqual(rented, { 'nothing said': 'default', 'the card says no': undefined, 'the project says no': undefined, 'an older version typed it': undefined, 'nobody knows its settings': undefined, 'the project says nothing': 'default', 'a Mac': undefined, short: undefined, 'in a few seconds': undefined, 'a graphics card': undefined, 'too much memory': undefined, large: 'large' });
});

/** Anvil is full, and `most` computers are there for one project, which has more jobs than that. Each job there runs until the test ends it. */
async function taken(most: number, jobs = 8) {
  const queue = await desk({ tuning: { most }, limits: { day: 60_000_000, month: 400_000_000 } });
  await queue.isFull();
  const long = { limits: { minutes: 60, quiet_minutes: null }, measured: { cores: 4, memory_mb: 100, seconds: 3000 } };
  for (let nth = 0; nth < jobs; nth += 1) await queue.hands(`a${nth}`, long);
  const names = Array.from({ length: most }, (_, nth) => `Rented ${nth + 1}`);
  const starts = async () => { for (const { asks: { mark }, run } of queue.line.jobs) if (run?.begun === null) await queue.starts(mark); };
  /** Everybody speaks, and whatever has a place begins. */
  const goes = async (seconds: number) => { for (let at = 0; at < seconds; at += 10) { await queue.goes(10, 'Anvil', ...names.filter((name) => queue.service.boxes.some((box) => box.comes_as.name === name && queue.service.isThere(box) && queue.now() - box.from >= 20_000))); await starts(); } };
  const projects = () => queue.state.computers.filter(({ phase }) => phase !== 'goes' && phase !== 'empties').map(({ project }) => String(project).split('/')[1]).sort();
  const leaves = () => queue.state.computers.filter(({ phase }) => phase === 'empties').map(({ name }) => name);
  const runningOn = (name: string) => queue.line.jobs.find(({ run }) => run?.on === name && !run.gone)?.asks.mark;
  await goes(150);
  return { queue, long, goes, projects, leaves, runningOn };
}

test('the project with the fewest rented computers gets the next one, and among equals the job that stands first', async () => {
  const queue = await desk({ tuning: { most: 4 } });
  await queue.isFull();
  for (const mark of ['a', 'b', 'c', 'd', 'e']) await queue.hands(mark);
  await queue.hands('x', { project: 'brook/harbour' });
  await queue.hands('y', { project: 'oduya/kiln-log' });
  await queue.goes(110, 'Anvil');
  const count = Object.groupBy(queue.state.computers, ({ project }) => project);
  assert.deepEqual(Object.fromEntries(Object.entries(count).map(([project, all]) => [project, all?.length])), { 'brook/tidebook': 2, 'brook/harbour': 1, 'oduya/kiln-log': 1 });
});

test('when all that are wanted are there, a project with several gives one up for one that has none and has waited: no job is cut off', async () => {
  const { queue, long, goes, projects, leaves, runningOn } = await taken(3);
  assert.deepEqual(projects(), ['tidebook', 'tidebook', 'tidebook'], 'one project alone may have all');
  await goes(700);
  await queue.hands('x', { ...long, project: 'brook/harbour' });
  await goes(120);
  assert.deepEqual(leaves(), [], 'its job has not waited for long');
  await goes(80);
  const [name] = leaves();
  assert.ok(name && leaves().length === 1);
  const last = runningOn(name);
  assert.ok(last);
  await goes(300);
  assert.deepEqual([leaves(), runningOn(name), queue.ended], [[name], last, []], 'what runs there goes on');
  await queue.ends(last);
  await goes(60);
  assert.deepEqual([projects(), queue.on('x') !== null], [['harbour', 'tidebook', 'tidebook'], true]);
  await goes(1500);
  assert.deepEqual([projects(), leaves(), queue.service.boxes.length], [['harbour', 'tidebook', 'tidebook'], [], 4], 'and there it stays');
});

test('two projects that wait get one each, and projects with one each leave each other alone', async () => {
  const { queue, long, goes, projects, leaves } = await taken(3);
  await goes(700);
  for (const [mark, project] of [['x', 'brook/harbour'], ['y', 'oduya/kiln-log'], ['z', 'oduya/glaze']] as const) await queue.hands(mark, { ...long, project });
  await goes(200);
  assert.equal(leaves().length, 2, 'the first project keeps one');
  for (const name of leaves()) { const mark = queue.line.jobs.find(({ run }) => run?.on === name)?.asks.mark; if (mark) await queue.ends(mark); }
  await goes(1500);
  assert.deepEqual([projects(), leaves(), queue.on('z')], [['harbour', 'kiln-log', 'tidebook'], [], null]);
});

test('a computer that has just come is not given up, and none is when nothing could come in its place', async () => {
  const young = await taken(2);
  await young.queue.hands('x', { ...young.long, project: 'brook/harbour' });
  await young.goes(300);
  assert.deepEqual(young.leaves(), [], 'it has not been worth its start');
  await young.goes(260);
  assert.equal(young.leaves().length, 1);
  const poor = await taken(2);
  await poor.goes(700);
  await poor.queue.hands('x', { ...poor.long, project: 'brook/harbour' });
  await poor.queue.rent.order({ do: 'limit', limits: { day: 4_000_000, month: 400_000_000 } });
  await poor.goes(400);
  assert.deepEqual(poor.leaves(), [], 'the money would not do for another one');
});

test('one is given up only when the money and the hour still do once its job may be over at the latest: whenever one is given up, another one comes', async () => {
  const comes = async (day: number, until: number | null) => {
    const { queue, long, goes, leaves, runningOn } = await taken(2);
    await goes(700);
    await queue.hands('x', { ...long, project: 'brook/harbour' });
    await queue.rent.order({ do: 'limit', limits: { day, month: 400_000_000 } });
    if (until !== null) await queue.rent.order({ do: 'on', until: queue.now() + until * MINUTE });
    await goes(210);
    const [name] = leaves();
    if (name === undefined) return 'nothing given up';
    // Its job takes all of its time, and the other one takes the next job meanwhile.
    const [last, other] = [runningOn(name), ['Rented 1', 'Rented 2'].filter((one) => one !== name).map(runningOn)[0]];
    await goes(1500);
    if (other) await queue.ends(other);
    await goes(1200);
    if (last && !queue.over(last)) await queue.ends(last);
    await goes(120);
    return queue.state.computers.some(({ project }) => project === 'brook/harbour') ? 'another one came' : `nobody came, ${day} ${until}`;
  };
  const seen = [];
  for (const day of [4_900_000, 5_600_000, 6_400_000, 7_200_000, 9_000_000]) seen.push(await comes(day, null));
  assert.deepEqual([seen.filter((one) => one.startsWith('nobody')), seen[1], seen.at(-1)], [[], 'nothing given up', 'another one came']);
  assert.deepEqual([await comes(60_000_000, 25), await comes(60_000_000, 240)], ['nothing given up', 'another one came']);
});

const BRIEF = { measured: { cores: 4, memory_mb: 100, seconds: 20 } };
test('a job of a few seconds brings a computer once it has waited for three minutes, one typed with --short too', async () => {
  for (const some of [BRIEF, { short: true }]) {
    const queue = await desk();
    await queue.isFull();
    await queue.hands('a', some);
    await queue.goes(170, 'Anvil');
    assert.equal(queue.service.boxes.length, 0);
    await queue.goes(20, 'Anvil');
    assert.equal(queue.service.boxes.length, 1);
    await queue.goes(10, 'Anvil', 'Rented 1');
    assert.equal(queue.on('a'), 'Rented 1');
  }
});

test('several of them that would keep a computer busy for two minutes bring one, and not one each', async () => {
  const cases: readonly (readonly [string, number, object, number])[] = [
    ['100 seconds', 5, {}, 0], ['two minutes', 6, {}, 1], ['two minutes on a quarter of its cores', 6, { measured: { cores: 1, memory_mb: 100, seconds: 20 } }, 0], ['four minutes', 12, {}, 2],
  ];
  for (const [what, many, some, boxes] of cases) {
    const queue = await desk();
    await queue.isFull();
    for (let nth = 0; nth < many; nth += 1) await queue.hands(`a${nth}`, { ...BRIEF, ...some });
    await queue.goes(120, 'Anvil');
    assert.equal(queue.service.boxes.length, boxes, what);
  }
  const apart = await desk();
  await apart.isFull();
  for (let nth = 0; nth < 8; nth += 1) await apart.hands(`a${nth}`, { ...BRIEF, project: `brook/${nth % 2 ? 'one' : 'two'}` });
  await apart.goes(120, 'Anvil');
  assert.equal(apart.service.boxes.length, 0, 'those of two projects never share one');
});

test('one computer does the short jobs of its project one after the other, also when all of them have waited for long', async () => {
  const queue = await desk();
  await queue.isFull();
  for (let nth = 0; nth < 6; nth += 1) await queue.hands(`a${nth}`, BRIEF);
  for (let look = 0; look < 60; look += 1) {
    await queue.goes(10, 'Anvil', ...queue.service.boxes.filter((box) => queue.service.isThere(box) && queue.now() - box.from >= 120_000).map((box) => String(box.comes_as.name)));
    for (const { asks: { mark }, run, over } of queue.line.jobs) if (run && !over && run.on !== 'Anvil') if (run.begun === null) await queue.starts(mark); else if (queue.now() - (run.begun_at ?? 0) >= 20_000) await queue.ends(mark);
  }
  assert.deepEqual([queue.service.boxes.length, queue.ended.length], [1, 6]);
});

test('a job that says no in its card runs on no rented computer that is there', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.hands('home', { may_go: 'home' });
  await queue.hands('no', { rent: 'no', to_rented: 'no' });
  await queue.goes(20, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.hands('small', { short: true });
  await queue.ends('a');
  await queue.goes(10, 'Anvil', 'Rented 1');
  assert.deepEqual(['home', 'no', 'small'].map(queue.on), [null, null, 'Rented 1'], 'a small one may take a place that is there');
});

test('no more are there at once than the tuning allows, and jobs that fit together share one', async () => {
  const queue = await desk();
  await queue.isFull();
  for (const [nth, project] of ['one', 'two', 'three', 'four', 'five'].entries()) await queue.hands(`a${nth}`, { project: `brook/${project}` });
  for (const mark of ['b', 'c']) await queue.hands(mark, { project: 'brook/six', measured: { cores: 2, memory_mb: 100, seconds: 300 } });
  await queue.goes(400, 'Anvil', 'Rented 1', 'Rented 2', 'Rented 3');
  assert.equal(queue.service.boxes.length, 3);
  const small = await desk();
  await small.isFull();
  for (const mark of ['b', 'c']) await small.hands(mark, { measured: { cores: 2, memory_mb: 100, seconds: 300 } });
  await small.goes(120, 'Anvil');
  assert.equal(small.service.boxes.length, 1);
});

test('the name is kept before anybody is asked, and one that the queue does not know is ended', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(50, 'Anvil');
  const opens = queue.holds();
  await queue.goes(20, 'Anvil');
  const [one] = queue.state.computers;
  assert.ok([...queue.shelf.rows].some(([name, text]) => name === 'beside rent' && one && text.includes(one.called)), 'kept while the service has heard nothing');
  assert.equal(queue.service.boxes.length, 0);
  opens();
  await queue.rent.answers();
  queue.service.has('stranger', AFTERNOON + 60 * MINUTE, 'Rented 9');
  await queue.goes(620, 'Anvil', 'Rented 1');
  assert.ok(queue.service.boxes.every((box) => box.called !== 'stranger' || box.ended !== null));
});

test('with a full disk nothing is rented', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(50, 'Anvil');
  queue.shelf.isFull(true);
  await queue.goes(60, 'Anvil');
  assert.equal(queue.service.boxes.length, 0);
});

test('a lost answer rents no second one: the list says whether it is there', async () => {
  for (const [fate, isThere] of [['lost', true], ['unheard', false]] as const) {
    const queue = await desk();
    await queue.isFull();
    await queue.hands('a');
    queue.fates.rent = fate;
    await queue.goes(70, 'Anvil');
    delete queue.fates.rent;
    assert.deepEqual([queue.phases, queue.service.boxes.length], [{ 'Rented 1': 'asked' }, isThere ? 1 : 0]);
    await queue.goes(60, 'Anvil');
    assert.equal(queue.phases['Rented 1'], isThere ? 'rented' : 'asked');
    await queue.goes(120, 'Anvil');
    assert.equal(queue.service.boxes.length, 1, 'and only then another one');
  }
});

test('one whose answer comes after the queue has given it up is ended', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(50, 'Anvil');
  const opens = queue.holds();
  await queue.goes(20, 'Anvil');
  await queue.rent.order({ do: 'off', now: true });
  opens();
  await queue.goes(60, 'Anvil');
  assert.deepEqual([queue.service.boxes.length, queue.service.boxes.some((box) => queue.service.isThere(box)), queue.phases], [1, false, {}]);
});

test('one is ended too when its answer comes after its time is over', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(50, 'Anvil');
  const opens = queue.holds();
  await queue.goes(20, 'Anvil');
  await queue.withdraws('a');
  queue.pass(3600);
  await queue.tick();
  assert.deepEqual(queue.phases, {});
  const before = queue.service.said.length;
  opens();
  await queue.rent.answers();
  await queue.rent.answers();
  assert.ok(queue.service.said.slice(before).includes('end'), 'the clock of the service may go otherwise');
});

test('one that nobody needs gets nothing new first, and goes with the next look', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.ends('a');
  await queue.goes(900, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.phases, queue.service.boxes[0]?.ended], [{ 'Rented 1': 'empties' }, null]);
  await queue.hands('b');
  assert.equal(queue.on('b'), null);
  await queue.goes(10, 'Anvil', 'Rented 1');
  assert.ok(queue.service.boxes[0]?.ended);
});

test('a computer that falls silent is ended, and its job runs elsewhere', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.goes(90, 'Anvil');
  assert.ok(queue.service.boxes[0]?.ended);
  assert.equal(queue.on('a'), null);
  await queue.goes(60, 'Anvil');
  assert.equal(queue.service.boxes.length, 2);
});

test('one that never comes up is given back after ten minutes, and after five nothing is rented for half an hour (mistake 9)', async () => {
  const queue = await desk({ limits: { day: 60_000_000, month: 90_000_000 }, tuning: { most: 1 } });
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(700, 'Anvil');
  assert.equal(queue.service.boxes[0]?.ended, AFTERNOON + 660_000);
  await queue.goes(4000, 'Anvil');
  assert.deepEqual([queue.service.boxes.length, queue.state.stopped?.why], [5, 'does-not-start']);
  await queue.goes(Math.floor(((queue.state.pause?.until ?? 0) - queue.now()) / 1000) - 10, 'Anvil');
  assert.equal(queue.service.boxes.length, 5);
  await queue.goes(30, 'Anvil');
  assert.equal(queue.service.boxes.length, 6, 'one more is tried');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.goes(10, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.state.stopped, queue.state.failed, queue.on('a')], [null, 0, 'Rented 1']);
});

test('when the service refuses the key nothing is rented until it takes it again (mistake 7)', async () => {
  const queue = await desk();
  await queue.isFull();
  queue.fates.rent = 'refuses-key'; queue.fates.spent = 'refuses-key'; queue.fates.list = 'refuses-key';
  await queue.hands('a');
  await queue.goes(600, 'Anvil');
  assert.deepEqual([queue.state.stopped?.why, queue.state.computers, queue.service.said.filter((word) => word === 'rent').length], ['refuses-key', [], 1]);
  for (const word of ['rent', 'spent', 'list']) delete queue.fates[word];
  await queue.goes(90, 'Anvil');
  assert.equal(queue.service.boxes.length, 1);
});

test('after five that failed one is tried alone, and nobody pays for a second one before it has run something', async () => {
  const queue = await desk({ limits: { day: 60_000_000, month: 90_000_000 } });
  await queue.isFull();
  for (const project of ['tidebook', 'harbour']) await queue.hands(project, { project: `brook/${project}` });
  await queue.goes(4000, 'Anvil');
  assert.equal(queue.state.stopped?.why, 'does-not-start');
  await queue.goes(Math.floor(((queue.state.pause?.until ?? 0) - queue.now()) / 1000) - 10, 'Anvil');
  const failed = queue.service.boxes.length;
  await queue.goes(300, 'Anvil');
  assert.equal(queue.service.boxes.length, failed + 1);
  await queue.goes(10, 'Anvil', 'Rented 1');
  const mark = queue.on('tidebook') ? 'tidebook' : 'harbour';
  await queue.starts(mark);
  await queue.goes(20, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.state.stopped, queue.service.boxes.length], [null, failed + 2]);
});

test('while the service refuses the key no computer steps back for one that will not come', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(20, 'Anvil');
  const may = () => (queue.rent.rents()?.pays?.now.default ?? 0) > 0;
  assert.equal(may(), true);
  queue.fates.rent = 'refuses-key';
  await queue.goes(100, 'Anvil');
  assert.deepEqual([queue.state.stopped === null, may()], [false, false]);
  delete queue.fates.rent;
  await queue.goes(1900, 'Anvil');
  assert.deepEqual([queue.service.boxes.length > 0, queue.state.stopped], [true, null]);
});

test('when the service has no starts left it is asked again after half an hour', async () => {
  const queue = await desk();
  await queue.isFull();
  queue.fates.rent = 'no-starts';
  await queue.hands('a');
  await queue.goes(600, 'Anvil');
  assert.equal(queue.service.said.filter((word) => word === 'rent').length, 1);
  delete queue.fates.rent;
  await queue.goes(1300, 'Anvil');
  assert.equal(queue.service.boxes.length, 1);
});

test('after it has lost its state the queue rents nothing until the service has said what is there and what it has cost', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  assert.equal(queue.service.boxes.length, 1);
  await queue.restarts(true);
  await queue.rent.order({ do: 'limit', limits: { day: 6_000_000, month: 40_000_000 } });
  queue.fates.spent = 'no-room';
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(200, 'Anvil');
  assert.deepEqual([queue.service.boxes.length, queue.service.boxes[0]?.ended !== null], [1, true], 'the one that it does not know any more is ended');
  delete queue.fates.spent;
  await queue.goes(120, 'Anvil');
  assert.equal(queue.service.boxes.length, 2);
});

test('after a restart it knows its computers, and those with their runs go on', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  const key = queue.rent.keyOf('Rented 1');
  assert.deepEqual(key, queue.service.boxes[0]?.comes_as.key());
  await queue.restarts();
  assert.deepEqual(queue.rent.keyOf('Rented 1'), key);
  await queue.goes(70, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.on('a'), queue.phases], ['Rented 1', { 'Rented 1': 'up' }]);
  await queue.ends('a');
  await queue.goes(930, 'Anvil', 'Rented 1');
  assert.equal(queue.rent.keyOf('Rented 1'), undefined, 'its key is good until it goes');
});

test('a command that needed more memory than a rented computer has goes to none for two weeks', async () => {
  const queue = await desk({ limits: { day: 60_000_000, month: 90_000_000 } });
  await queue.isFull();
  await queue.hands('a', { command: 'make charts' });
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.ends('a', { how: 'no-memory' });
  await queue.goes(300, 'Anvil');
  await queue.hands('again', { command: 'make charts' });
  await queue.goes(300, 'Anvil');
  assert.deepEqual([queue.service.boxes.length, queue.on('a')], [1, null]);
  await queue.withdraws('a'); await queue.withdraws('again');
  queue.pass(13 * 86_400);
  await queue.isFull();
  await queue.hands('later', { command: 'make charts' });
  await queue.goes(120, 'Anvil');
  assert.equal(queue.service.boxes.length, 1);
  queue.pass(86_400);
  await queue.goes(120, 'Anvil');
  assert.equal(queue.service.boxes.length, 2);
});

test('without a large one in the plan the usual size is rented, and nobody asks for a large one before the next day or the next limit', async () => {
  const queue = await desk({ from: new Date(2027, 3, 14, 23, 0).getTime() });
  queue.service.plan.large = false;
  await queue.isFull();
  const asked = () => queue.service.said.filter((word) => word === 'rent').length;
  const large = async (mark: string) => {
    const before = asked();
    await queue.hands(mark, { rent: 'large' });
    await queue.goes(80, 'Anvil');
    const sizes = queue.service.boxes.filter((box) => queue.service.isThere(box)).map(({ size }) => size);
    await queue.withdraws(mark);
    await queue.clears();
    return [sizes, asked() - before];
  };
  assert.deepEqual(await large('a'), [['default'], 2]);
  assert.deepEqual([queue.state.failed, queue.state.pause, queue.state.stopped], [0, null, null], 'that is no failed start');
  assert.deepEqual(await large('b'), [['default'], 1]);
  await queue.restarts();
  await queue.isFull();
  assert.deepEqual(await large('c'), [['default'], 1], 'it is kept');
  await queue.rent.order({ do: 'limit', limits: { day: 6_000_000, month: 40_000_000 } });
  assert.deepEqual(await large('d'), [['default'], 2]);
  queue.pass(3600);
  await queue.isFull();
  queue.service.plan.large = true;
  assert.deepEqual(await large('e'), [['large'], 1]);
});

test('one that stands empty although a job waits for it is not kept', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  for (let at = 0; at < 200; at += 10) { await queue.says('Rented 1', { memory_free_mb: 0, outside_memory_mb: 7000 }); await queue.goes(10, 'Anvil'); }
  assert.ok(queue.service.boxes[0]?.ended);
});

test('how many and how soon can be tuned, and money cannot', () => {
  assert.deepEqual(readTuning(undefined), { tuning: { most: 3, waitSeconds: 20, emptyMinutes: null }, wrong: [] });
  const { tuning } = readTuning({ most: 5 });
  assert.deepEqual(tuning, { most: 5, waitSeconds: 20, emptyMinutes: null });
  assert.deepEqual(readTuning({ most: 'all', waitSeconds: 40, day: 100 }, tuning), { tuning: { most: 5, waitSeconds: 40, emptyMinutes: null }, wrong: [{ path: ['rent', 'most'], why: 'wrong-value', holds: 5 }, { path: ['rent', 'day'], why: 'unknown-field', holds: null }] });
  assert.deepEqual(readTuning([], tuning).tuning, tuning);
  assert.deepEqual(readTuning({}, tuning).tuning, TUNING, 'without a word the default holds, and nothing that held long ago');
});

test('renting as the first version kept it is read again to the last field, and what cannot be read is nothing', () => {
  const kept = JSON.parse(savedOf('rent/state', 1)) as Record<string, unknown>;
  const { form, ...state } = kept;
  const computers = (state.computers as object[]).map((one) => ({ ...one, ran: true, unseen: null, passed_since: null, ends_since: null, from: null }));
  const went = (state.went as object[]).map((one) => ({ ...one, name: null }));
  assert.deepEqual(read(kept), { ...state, computers, went, wanted: null, no_large_at: null, in_vain: [], took: [], grown: null, starts_left: null, lacks: [], unread: null, switched: null }, 'a field that came later is empty');
  const later = { no_large_at: 7, in_vain: [{ job: 'a1', times: 2, on: 'Rented 1', at: 7 }], took: [{ project: 'brook/tidebook', minutes: 3 }], grown: { from: 7, spent: 8 }, unread: { since: 7, lists: 1 }, wanted: 2, starts_left: 40, lacks: [{ program: 'pandoc', from: 'picture one', at: 7 }] };
  const { no_large_at, in_vain, took, grown, unread, wanted, starts_left, lacks } = read({ ...kept, ...later }) ?? {};
  assert.deepEqual({ no_large_at, in_vain, took, grown, unread, wanted, starts_left, lacks }, later);
  assert.deepEqual(read({ ...kept, later: 'something' }), read(kept), 'a field that nobody knows is passed over');
  assert.equal(form, 1);
  assert.deepEqual([read({ ...kept, form: 2 }), read({ ...kept, limits: { day: -1, month: 1 } }), read({ ...kept, computers: 0 }), read(null)], [undefined, undefined, undefined, undefined]);
  assert.deepEqual(readTuning(JSON.parse(savedOf('rent/tuning', 1))), { tuning: { most: 2, waitSeconds: 90, emptyMinutes: null }, wrong: [] });
});

/** A Mac alone, and a job that only a rented computer can run. */
async function withMac(limits = { day: 60_000_000, month: 900_000_000 }) {
  const queue = await desk({ limits });
  const goes = async (seconds: number) => { for (let at = 0; at < seconds; at += 10) { await queue.says('Heron', { system: 'macos', cores: 6 }); await queue.goes(10); } };
  await goes(20);
  return { queue, goes, hands: () => queue.hands('a', { system: 'linux', typed_on: 'Heron', may_go: ['Heron'] }) };
}
test('a job that only a rented computer can run waits while the service has no room, also when renting has stopped for that', async () => {
  const { queue, goes, hands } = await withMac();
  queue.fates.rent = 'no-room';
  await hands();
  await goes(4000);
  assert.deepEqual([queue.state.stopped?.why, queue.over('a')], ['does-not-start', null]);
  delete queue.fates.rent;
  await goes(1800);
  assert.equal(queue.service.boxes.length, 1);
});
test('a key that is refused for some minutes ends no such job, and one that is refused for longer does', async () => {
  const { queue, goes, hands } = await withMac();
  queue.fates.spent = 'refuses-key'; queue.fates.list = 'refuses-key'; queue.fates.rent = 'refuses-key';
  await hands();
  await goes(540);
  assert.deepEqual([queue.state.stopped?.why, queue.over('a')], ['refuses-key', null]);
  await goes(120);
  assert.equal(queue.over('a')?.how, 'did-not-run');
});

test('with a full disk computers are given back all the same, and `off --now` ends them', async () => {
  for (const isOrdered of [false, true]) {
    const queue = await desk();
    await queue.isFull();
    await queue.hands('a');
    await queue.goes(80, 'Anvil');
    await queue.goes(10, 'Anvil', 'Rented 1');
    await queue.starts('a');
    if (!isOrdered) { await queue.ends('a'); await queue.goes(900, 'Anvil', 'Rented 1'); }
    queue.shelf.isFull(true);
    if (isOrdered) assert.equal(await queue.rent.order({ do: 'off', now: true }), 'no-room');
    await queue.goes(isOrdered ? 10 : 30, 'Anvil');
    assert.ok(queue.service.boxes[0]?.ended, String(isOrdered));
    await queue.goes(600, 'Anvil');
    assert.ok(queue.service.said.filter((word) => word === 'end').length <= 22, 'not with every look');
    queue.shelf.isFull(false);
    await queue.goes(100, 'Anvil');
    assert.equal(queue.service.boxes.filter((box) => queue.service.isThere(box)).length, 0, 'an order to stop holds as a whole, also when it is kept later');
    if (isOrdered) assert.deepEqual([queue.state.on, queue.service.boxes.length, queue.shelf.rows.get('beside rent')?.includes('"on":false')], [false, 1, true]);
  }
});

test('an end that nobody heard is said again, and until it is heard the computer holds its place', async () => {
  const queue = await desk({ tuning: { most: 1 } });
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.ends('a');
  queue.fates.end = 'unheard';
  await queue.hands('b', { project: 'brook/harbour' });
  await queue.goes(180, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.phases, queue.service.boxes.length], [{ 'Rented 1': 'goes' }, 1]);
  const ends = queue.service.said.filter((word) => word === 'end').length;
  assert.ok(ends >= 3 && ends <= 5, `${ends}`);
  delete queue.fates.end;
  await queue.goes(60, 'Anvil');
  assert.deepEqual([queue.service.boxes[0]?.ended !== null, queue.service.boxes.length], [true, 2]);
});

test('one that has been seen is there, whatever a list leaves out, and its job runs on', async () => {
  const queue = await desk({ limits: { day: 60_000_000, month: 900_000_000 } });
  await queue.isFull();
  await queue.hands('a', { limits: { minutes: 60, quiet_minutes: null } });
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.goes(660, 'Anvil', 'Rented 1');
  queue.old = 60 * MINUTE;
  await queue.goes(1300, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.on('a'), queue.service.boxes.length, queue.phases], ['Rented 1', 1, { 'Rented 1': 'up' }]);
});

test('while the service pauses nobody steps back for a rented computer that does not come', async () => {
  for (const [fate, halts] of [['no-room', 'service-pauses'], ['no-starts', 'service-pauses']] as const) {
    const queue = await desk();
    await queue.isFull();
    queue.fates.rent = fate;
    await queue.hands('a');
    await queue.goes(70, 'Anvil');
    const pays = () => queue.rent.rents()?.pays?.now.default ?? -1;
    assert.deepEqual([queue.rent.rents()?.halts, pays()], [halts, 0], fate);
    delete queue.fates.rent;
    await queue.withdraws('a');
    await queue.goes(1810, 'Anvil');
    assert.ok(pays() > 0, 'and then they do again');
  }
});

test('with a full disk an order that lets more be rented changes nothing', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.rent.order({ do: 'off', now: false });
  queue.shelf.isFull(true);
  const before = queue.state;
  for (const order of [{ do: 'on', until: null }, { do: 'limit', limits: { day: 9_000_000, month: 90_000_000 } }] as const) assert.equal(await queue.rent.order(order), 'no-room');
  assert.deepEqual(queue.state, before);
});

test('what cannot be read is settled by two lists in a row that name nothing, the second two minutes after the queue began', async () => {
  const begins = async () => {
    const queue = await desk();
    await queue.isFull();
    const rows = new Map([...queue.shelf.rows, ['beside rent', '{"form":99}'] as const]);
    queue.shelf.vanishes(); queue.shelf.puts(rows);
    queue.service.deaf = true;
    await queue.restarts();
    await queue.goes(150, 'Anvil');
    queue.service.deaf = false;
    return { queue, async lists() {
      const count = () => queue.service.said.filter((word) => word === 'list').length;
      const before = count();
      for (let looks = 0; count() === before && looks < 100; looks += 1) await queue.goes(10, 'Anvil');
      return queue.state.unread !== null;
    } };
  };
  const late = await begins();
  assert.deepEqual([await late.lists(), await late.lists()], [true, false]);
  const strange = await begins();
  const named = [await strange.lists()];
  strange.queue.service.has('stranger', strange.queue.now() + 60 * MINUTE, 'Rented 9');
  named.push(await strange.lists(), await strange.lists(), await strange.lists());
  assert.deepEqual(named, [true, true, true, false], 'one that names a computer begins the row anew');
});
