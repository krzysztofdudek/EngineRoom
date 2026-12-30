import assert from 'node:assert/strict';
import test, { after, type TestContext } from 'node:test';
import { dockerOf } from '../../../sim/ports/run/docker.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { emptyShelf } from '../../../sim/things/shelf.ts';
import { inventedSystem } from '../../../sim/things/system.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { dockerOn } from '../../../src/run/adapters/docker/linux.ts';
import type { Docker } from '../../../src/run/ports/docker.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { isMark, isVolumeName } from '../../../src/shared/domain/texts.ts';
import { invented, NO_DOCKER, onThis, throwaway, type Computer, type Own } from '../../driver/docks.ts';
import { NOT_REAL } from '../../driver/real.ts';

const NOTHING = { volumes: [], stay: true };
const [NONE, RUN] = ['could not ask', given(isMark, 'm4k2x8s1')];
type Side = { readonly none: () => Docker; readonly computer: (t: TestContext) => Promise<Computer>; readonly skip?: string | false; /** Docker can hold a container still there. */ readonly holds?: boolean; /** Docker has rights that no namespace of an account can give it. */ readonly hasRights?: boolean };

function contract(side: string, { none, computer, skip = false, holds = false, hasRights = false }: Side) {
  test(`${side} run/docker: without a Docker it says so, and nothing else is an answer`, async () => {
    const docker = none();
    assert.deepEqual([await docker.answers(), await docker.starts(RUN)], [false, 'no']);
    assert.equal(await docker.ends({ run: RUN, noted: { copy: '/srv/a', folder: null, tmp: '/tmp/j-1', began: 0 }, isTaken: false }), NONE);
    assert.equal(await docker.door(RUN, { copy: '/srv/a', folder: null, tmp: '/tmp/j-1' }, NOTHING, () => assert.fail('nothing was made')), NONE);
    assert.deepEqual([await docker.carries(), await docker.clear(), await docker.takeBack('/srv/a'), await docker.forget('/srv/a')], [false, NONE, NONE, NONE]);
  });

  test(`${side} run/docker: a small container starts, and nothing of it stays`, { skip }, async (t) => {
    const at = await computer(t);
    const job = await at.job('a1', { copy: 'c1' });
    assert.deepEqual([await job.docker.answers(), await job.docker.starts(RUN)], [true, 'yes']);
    assert.deepEqual(await at.others.sees(), []);
    assert.equal(await job.docker.clear(), 'cleared', 'a job without a door has made nothing');
  });

  test(`${side} run/docker: a door carries a word to Docker and back from its opening to its end, and only while Docker answers`, { skip }, async (t) => {
    const at = await computer(t);
    const [one, other] = [await at.job('a1', { copy: 'c1' }), await at.job('b2', { folder: at.folder('project') })];
    assert.equal(await one.docker.carries(), false, 'no door hangs yet');
    await one.opens();
    await other.opens();
    assert.deepEqual([await one.docker.carries(), await other.docker.carries()], [true, true]);
    assert.equal(await one.docker.clear(), 'cleared');
    assert.deepEqual([await one.docker.carries(), await other.docker.carries()], [false, true], 'Docker is there, and the door of the first one is not');
    await at.silent();
    assert.equal(await other.docker.carries(), false);
  });

  test(`${side} run/docker: a job sees and touches only what it has made, and all of that goes with it`, { skip }, async (t) => {
    const at = await computer(t);
    assert.equal(await at.others.makes({ called: 'theirs', network: 'their-net', volume: 'their-data' }), 'done');
    const job = await at.job('a1', { copy: 'c1' });
    const door = await job.opens();
    assert.deepEqual(await door.sees(), []);
    assert.equal(await door.makes({ called: 'web', folder: at.copy('c1'), network: 'net', volume: 'data' }), 'done');
    assert.equal(await door.makes({ called: 'worker', network: 'net' }), 'done');
    assert.deepEqual(await door.sees(), ['container web', 'container worker', 'network net', 'volume data']);
    assert.equal(new Set(door.told).size, 2);
    assert.equal(door.told.length, 2, 'each is told once');
    assert.equal(await door.removes('theirs'), 'refused');
    assert.equal(await door.makes({ called: 'thief', volume: 'their-data' }), 'refused');
    assert.equal(await door.makes({ called: 'thief', network: 'their-net' }), 'refused');
    assert.equal(await door.removes('worker'), 'done');
    assert.equal(await job.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['container theirs', 'network their-net', 'volume their-data']);
    assert.equal(await job.docker.clear(), 'cleared', 'and a second time there is nothing to do');
  });

  test(`${side} run/docker: two jobs at once see nothing of each other, and the end of one leaves the other alone`, { skip }, async (t) => {
    const at = await computer(t);
    const [one, other] = [await at.job('a1', { copy: 'c1' }), await at.job('b2', { copy: 'c2' })];
    const [mine, theirs] = [await one.opens(), await other.opens()];
    await mine.makes({ called: 'mine', volume: 'mine' });
    await theirs.makes({ called: 'theirs', volume: 'theirs' });
    assert.deepEqual([await mine.sees(), await theirs.sees()], [['container mine', 'volume mine'], ['container theirs', 'volume theirs']]);
    assert.equal(await theirs.makes({ called: 'thief', volume: 'mine' }), 'refused');
    assert.equal(await one.docker.clear(), 'cleared');
    assert.deepEqual(await theirs.sees(), ['container theirs', 'volume theirs']);
  });

  test(`${side} run/docker: a volume that the project names is that of all its jobs, whoever has made it, and none of them ends it`, { skip }, async (t) => {
    const at = await computer(t);
    const store = { volumes: ['store', 'made'].map((name) => given(isVolumeName, name)), stay: true };
    assert.equal(await at.others.adds('volumes', 'store'), 'done');
    const [one, other, strict] = [await at.job('a1', { copy: 'c1' }, store), await at.job('b2', { copy: 'c2' }, store), await at.job('c3', { copy: 'c3' })];
    const [mine, theirs, without] = [await one.opens(), await other.opens(), await strict.opens()];
    assert.deepEqual(await mine.sees(), ['volume store'], 'before it has made anything');
    assert.deepEqual([await mine.makes({ called: 'one', volume: 'store' }), await theirs.makes({ called: 'other', volume: 'store' }), await mine.adds('volumes', 'made'), await theirs.adds('volumes', 'made')], ['done', 'done', 'done', 'done']);
    assert.deepEqual([await mine.makes({ called: 'more', volume: 'made' }), await theirs.removes('one')], ['done', 'refused']);
    assert.deepEqual(await theirs.sees(), ['container other', 'volume made', 'volume store']);
    assert.deepEqual([await without.sees(), await without.makes({ called: 'thief', volume: 'made' }), await without.adds('volumes', 'store'), await without.drops('volumes', 'made')], [[], 'refused', 'refused', 'refused']);
    assert.equal(await one.docker.clear(), 'cleared');
    assert.deepEqual([await theirs.removes('other'), await theirs.drops('volumes', 'store'), await theirs.drops('volumes', 'made')], ['done', 'refused', 'refused'], 'also when nobody holds it');
    assert.equal(await other.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['volume made', 'volume store']);
  });

  test(`${side} run/docker: the volumes that a project names stay behind a killed job, and with its copy and its development container`, { skip }, async (t) => {
    const at = await computer(t);
    const store = { volumes: [given(isVolumeName, 'store')], stay: true };
    const killed = await at.job('a1', { copy: 'c1' }, store);
    const was = await killed.opens();
    await was.makes({ called: 'left', volume: 'store' });
    await was.makes({ called: 'develops', develops: at.copy('c1'), volume: 'store' });
    await killed.drops();
    const next = await at.job('b2', { copy: 'c1' });
    const door = await next.opens();
    assert.deepEqual(await door.sees(), ['container develops, stopped', 'volume store'], 'its container holds it, though the settings name it no more');
    assert.deepEqual([await door.removes('develops'), await door.drops('volumes', 'store')], ['done', 'refused']);
    assert.equal(await next.docker.clear(), 'cleared');
    assert.equal(await next.docker.forget(at.copy('c1')), 'done');
    assert.deepEqual(await at.others.sees(), ['volume store']);
    const last = await at.job('c3', { copy: 'c3' }, store);
    await (await last.opens()).makes({ called: 'left', volume: 'store' });
    assert.equal(await next.docker.ends({ run: given(isMark, 'c3'), noted: null, isTaken: false }), 'done');
    assert.deepEqual(await at.others.sees(), ['volume store']);
  });

  test(`${side} run/docker: a job that leaves nothing gets a volume of its own under that name, and it goes with the job`, { skip }, async (t) => {
    const at = await computer(t);
    const own = { volumes: [given(isVolumeName, 'store')], stay: false };
    assert.equal(await at.others.adds('volumes', 'store'), 'done');
    const [one, other, killed] = [await at.job('a1', { copy: 'c1' }, own), await at.job('b2', { copy: 'c2' }, own), await at.job('c3', { copy: 'c3' }, own)];
    const [mine, theirs, was] = [await one.opens(), await other.opens(), await killed.opens()];
    assert.deepEqual(await mine.sees(), [], 'that of the others is none of its business');
    assert.deepEqual([await mine.makes({ called: 'one', volume: 'store' }), await theirs.adds('volumes', 'store'), await was.makes({ called: 'left', volume: 'store' })], ['done', 'done', 'done']);
    assert.deepEqual([await mine.sees(), await theirs.sees()], [['container one', 'volume store'], ['volume store']]);
    assert.equal((await at.others.sees()).filter((one) => one.startsWith('volume')).length, 4);
    assert.deepEqual([await theirs.drops('volumes', 'store'), await theirs.sees()], ['done', []]);
    assert.deepEqual([await one.docker.clear(), await other.docker.clear(), await one.docker.ends({ run: given(isMark, 'c3'), noted: null, isTaken: false })], ['cleared', 'cleared', 'done']);
    assert.deepEqual(await at.others.sees(), ['volume store']);
  });

  test(`${side} run/docker: what a container starts belongs to its job`, { skip }, async (t) => {
    const at = await computer(t);
    const job = await at.job('a1', { copy: 'c1' });
    const door = await job.opens();
    assert.equal(await door.makes({ called: 'outer', starts: 'inner' }), 'done');
    assert.deepEqual(await door.sees(), ['container inner', 'container outer']);
    assert.equal(door.told.length, 2);
    assert.equal(await job.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), []);
  });

  test(`${side} run/docker: a container that was made past the door goes when it holds a folder of the job`, { skip }, async (t) => {
    const at = await computer(t);
    const early = await at.job('a1', { copy: 'c1' });
    await at.others.makes({ called: 'elsewhere', folder: at.copy('c1').replace(/c1$/, '') });
    await early.opens();
    await at.others.makes({ called: 'hidden', folder: at.copy('c1') });
    await at.others.makes({ called: 'hidden-too', folder: early.at.tmp });
    assert.equal(await early.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['container elsewhere']);
  });

  test(`${side} run/docker: a development container is stopped, waits in its copy with what it holds, and goes with it`, { skip }, async (t) => {
    const at = await computer(t);
    const [first, project] = [await at.job('a1', { copy: 'c1' }), at.copy('c1')];
    await (await first.opens()).makes({ called: 'develops', develops: project, network: 'net', volume: 'data' });
    const other = await at.job('b2', { copy: 'c2' });
    await (await other.opens()).makes({ called: 'of-another', develops: at.copy('c2') });
    assert.deepEqual([await first.docker.clear(), await other.docker.clear()], ['cleared', 'cleared']);
    const all = ['container develops, stopped', 'container of-another, stopped', 'network net', 'volume data'];
    assert.deepEqual(await at.others.sees(), all);

    const second = await at.job('a2', { copy: 'c1' });
    const door = await second.opens();
    assert.deepEqual(await door.sees(), ['container develops, stopped', 'network net', 'volume data']);
    assert.equal(await second.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), all);
    assert.equal(await second.docker.forget(project), 'done');
    assert.deepEqual(await at.others.sees(), ['container of-another, stopped']);
  });

  test(`${side} run/docker: in the folder of a person a command uses all that is there, and only what it has brought goes`, { skip }, async (t) => {
    const at = await computer(t);
    const project = at.folder('project');
    const made = await Promise.all([{ called: 'develops', develops: project, volume: 'cache' }, { called: 'db', volume: 'data', network: 'net' }, { called: 'rests' }, { called: 'old', volume: 'old-data' }].map((one) => at.others.makes(one)));
    assert.deepEqual([...made, await at.others.stops('rests')], Array(5).fill('done'));
    const job = await at.job('a1', { folder: `${project}/web` }, { volumes: ['data', 'new'].map((name) => given(isVolumeName, name)), stay: false });
    const door = await job.opens();
    const all = ['container db', 'container develops', 'container old', 'container rests, stopped', 'network net', 'volume cache', 'volume data', 'volume old-data'];
    assert.deepEqual(await door.sees(), all);
    assert.deepEqual([await door.begins('rests'), await door.stops('db'), await door.begins('db'), await door.removes('old'), await door.drops('volumes', 'old-data')], Array(5).fill('done'));
    assert.equal(door.told.length, 0, 'it has made none of these');
    assert.deepEqual([await door.makes({ called: 'old', volume: 'data', network: 'net' }), await door.makes({ called: 'mine', volume: 'new', network: 'its-net' }), await door.makes({ called: 'joins', joins: 'develops' }), await door.adds('volumes', 'more')], Array(4).fill('done'));
    assert.equal(await door.makes({ called: 'elsewhere', develops: at.folder('another') }), 'done');
    assert.equal(door.told.length, 4);
    await at.others.makes({ called: 'beside', folder: `${project}/web` });
    assert.equal(await job.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['container beside', 'container db', 'container develops', 'container elsewhere', 'container old', 'container rests', 'network its-net', 'network net', 'volume cache', 'volume data', 'volume more', 'volume new']);
  });

  test(`${side} run/docker: a job on a copy that has not named Docker uses all that is there as a person does, and only what it has brought goes`, { skip }, async (t) => {
    const at = await computer(t);
    const [lives, asks] = [await at.job('b2', { copy: 'c2' }), await at.job('c3', { copy: 'c3' })];
    await (await lives.opens()).makes({ called: 'lives' });
    assert.deepEqual(await Promise.all([{ called: 'db', volume: 'data', network: 'net' }, { called: 'rests' }, { called: 'old', volume: 'data' }].map((one) => at.others.makes(one))), Array(3).fill('done'));
    for (const [run, end] of [['a1', 'clears'], ['d4', 'was killed']] as const) {
      assert.deepEqual([await at.others.stops('rests'), await at.others.adds('volumes', 'old-data')], ['done', 'done']);
      const job = await at.job(run, { copy: 'c1' }, { volumes: ['data', 'new'].map((name) => given(isVolumeName, name)), stay: false });
      const door = await job.opens(false);
      const its = end === 'clears' ? [[], []] : [['container develops, stopped'], ['volume more', 'volume new']];
      assert.deepEqual(await door.sees(), ['container db', ...its[0] ?? [], 'container lives', 'container old', 'container rests, stopped', 'network net', 'volume data', ...its[1] ?? [], 'volume old-data'].toSorted(), end);
      assert.deepEqual([await door.begins('rests'), await door.stops('db'), await door.begins('db'), await door.removes('old'), await door.drops('volumes', 'old-data')], Array(5).fill('done'));
      assert.equal(door.told.length, 0, 'it has made none of these');
      const develops = end === 'clears' ? await door.makes({ called: 'develops', develops: at.copy('c1') }) : await door.begins('develops');
      assert.deepEqual([develops, door.told.length], ['done', 1], 'the one of its copy is told');
      assert.deepEqual([await door.makes({ called: 'old', volume: 'data', network: 'net' }), await door.makes({ called: 'mine', volume: 'new', network: 'its-net' }), await door.makes({ called: 'joins', joins: 'db' }), await door.adds('volumes', 'more'), await door.adds('networks', 'more-net')], Array(5).fill('done'));
      assert.equal(door.told.length, 4);
      await at.others.makes({ called: 'past', folder: at.copy('c1') });
      if (end === 'clears') assert.equal(await job.docker.clear(), 'cleared');
      else assert.equal(await asks.docker.ends({ run: given(isMark, run), noted: { ...job.at, began: 0 }, isTaken: false }), 'done');
      await job.drops();
      assert.deepEqual(await at.others.sees(), ['container db', 'container develops, stopped', 'container lives', 'container old', 'container rests', 'network net', 'volume data', 'volume more', 'volume new'], end);
    }
  });

  test(`${side} run/docker: two commands at once in one folder use the same containers, and the end of one takes only what it has made`, { skip }, async (t) => {
    const at = await computer(t);
    const project = at.folder('project');
    await at.others.makes({ called: 'db', volume: 'data', network: 'net' });
    const [one, other] = [await at.job('a1', { folder: project }), await at.job('b2', { folder: project })];
    const [mine, theirs] = [await one.opens(), await other.opens()];
    assert.deepEqual([await mine.makes({ called: 'web', network: 'net', volume: 'data' }), await theirs.stops('db'), await theirs.begins('db')], ['done', 'done', 'done']);
    assert.equal(await other.docker.clear(), 'cleared');
    assert.deepEqual(await mine.sees(), ['container db', 'container web', 'network net', 'volume data']);
    assert.equal(await one.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['container db', 'network net', 'volume data']);
  });

  test(`${side} run/docker: in the folder of a person each command clears up what it has made itself, whatever others do there`, { skip }, async (t) => {
    const at = await computer(t);
    const project = at.folder('project');
    for (const end of ['clears', 'was killed'] as const) {
      const [first, second] = [await at.job('a1', { folder: project }), await at.job('b2', { folder: project })];
      const [its, theirs] = [await first.opens(), await second.opens()];
      assert.deepEqual([await its.makes({ called: 'db' }), await theirs.stops('db'), await theirs.begins('db'), await theirs.makes({ called: 'web' })], Array(4).fill('done'));
      if (end === 'clears') { assert.equal(await first.docker.clear(), 'cleared'); await first.drops(); }
      else { await first.drops(); await (await at.job('d4', { folder: at.folder('another') })).opens(); }
      assert.deepEqual(await at.others.sees(), ['container web'], `the first ${end}`);
      assert.equal(await second.docker.clear(), 'cleared');
      await second.drops();
      assert.deepEqual(await at.others.sees(), []);
    }
  });

  for (const named of [true, false]) test(`${side} run/docker: what a job has left whose worker was killed is out of the way of the next one on its copy${named ? '' : ', also when that does not name Docker'}`, { skip }, async (t) => {
    const at = await computer(t);
    const [killed, lives] = [await at.job('a1', { copy: 'c1' }), await at.job('b2', { copy: 'c2' })];
    const was = await killed.opens(named);
    await was.makes({ called: 'left', network: 'net', volume: 'data' });
    await was.makes({ called: 'develops', develops: at.copy('c1'), volume: 'cache' });
    await (await lives.opens()).makes({ called: 'lives' });
    await killed.drops();
    const next = await at.job('c3', { copy: 'c3' });
    await next.opens();
    assert.equal(await next.docker.clear(), 'cleared');
    assert.equal((await at.others.sees()).length, 6);
    const last = await at.job('d4', { copy: 'c1' });
    const door = await last.opens(named);
    // Without the name of Docker in its settings a job sees all that is there, and leaves every volume with a name.
    const [sees, stays] = named ? [['container develops, stopped', 'volume cache'], ['volume cache']] : [['container develops, stopped', 'container lives', 'volume cache', 'volume data'], ['volume cache', 'volume data']];
    assert.deepEqual(await door.sees(), sees);
    assert.equal(await door.makes({ called: 'left' }), 'done', 'the name is free again');
    assert.equal(await last.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['container develops, stopped', 'container lives', ...stays]);
  });

  test(`${side} run/docker: what a killed job has left ends without a next one, also what somebody holds still`, { skip }, async (t) => {
    const at = await computer(t);
    const [killed, lives, asks] = [await at.job('a1', { copy: 'c1' }), await at.job('b2', { copy: 'c2' }), await at.job('c3', { copy: 'c3' })];
    const was = await killed.opens();
    await was.makes({ called: 'left', network: 'net', volume: 'data' });
    await was.makes({ called: 'develops', develops: at.copy('c1'), volume: 'cache' });
    await at.others.makes({ called: 'past', folder: killed.at.tmp });
    await (await lives.opens()).makes({ called: 'lives' });
    await at.others.makes({ called: 'theirs' });
    if (holds) for (const called of ['left', 'develops', 'past', 'theirs']) assert.equal(await at.others.pauses(called), 'done');
    const left = { run: given(isMark, 'a1'), noted: { ...killed.at, began: 0 } };
    assert.equal(await asks.docker.ends({ ...left, isTaken: false }), 'done');
    assert.deepEqual(await at.others.sees(), ['container develops, stopped', 'container lives', `container theirs${holds ? ', paused' : ''}`, 'volume cache']);
  });

  test(`${side} run/docker: of a killed job whose notes nobody can read only what carries its name ends`, { skip }, async (t) => {
    const at = await computer(t);
    const [before, killed, asks] = [await at.job('b2', { copy: 'c1' }), await at.job('a1', { copy: 'c1' }), await at.job('c3', { copy: 'c3' })];
    await (await before.opens()).makes({ called: 'before', network: 'old', volume: 'cache' });
    const was = await killed.opens();
    await at.others.makes({ called: 'theirs', folder: killed.at.tmp });
    await was.makes({ called: 'left', network: 'net', volume: 'data' });
    await was.makes({ called: 'develops', develops: at.copy('c1') });
    assert.equal(await asks.docker.ends({ run: given(isMark, 'a1'), noted: null, isTaken: false }), 'done');
    assert.deepEqual(await at.others.sees(), ['container develops', 'container theirs']);
  });

  test(`${side} run/docker: of a copy that another job has by now only what the killed one made itself ends`, { skip }, async (t) => {
    const at = await computer(t);
    const [killed, asks] = [await at.job('a1', { copy: 'c1' }), await at.job('c3', { copy: 'c3' })];
    const was = await killed.opens();
    await was.makes({ called: 'develops', develops: at.copy('c1') });
    await killed.drops();
    const next = await (await at.job('b2', { copy: 'c1' })).opens();
    assert.equal(await next.begins('develops'), 'done');
    await next.makes({ called: 'web', folder: at.copy('c1'), network: 'net' });
    const left = { run: given(isMark, 'a1'), noted: { ...killed.at, began: 0 } };
    assert.equal(await asks.docker.ends({ ...left, isTaken: true }), 'done');
    assert.deepEqual(await at.others.sees(), ['container develops', 'container web', 'network net']);
    assert.equal(await asks.docker.ends({ ...left, isTaken: false }), 'done');
    assert.deepEqual(await at.others.sees(), ['container develops, stopped']);
  });

  test(`${side} run/docker: what a killed job in the folder of a person has left ends, and their development container goes on`, { skip }, async (t) => {
    const at = await computer(t);
    const [killed, asks] = [await at.job('a1', { folder: at.folder('project') }), await at.job('c3', { copy: 'c3' })];
    const was = await killed.opens();
    await was.makes({ called: 'left' });
    await was.makes({ called: 'develops', develops: at.folder('project') });
    assert.equal(await asks.docker.ends({ run: given(isMark, 'a1'), noted: { ...killed.at, began: 0 }, isTaken: false }), 'done');
    assert.deepEqual(await at.others.sees(), ['container develops']);
  });

  test(`${side} run/docker: what a killed job without a copy has left goes with the next door of any other, once its run is gone`, { skip }, async (t) => {
    const at = await computer(t);
    const project = at.folder('project');
    const killed = await at.job('a1', { folder: project });
    const door = await killed.opens();
    await door.makes({ called: 'left', network: 'net', volume: 'data' });
    await door.adds('volumes', 'held-by-nobody');
    await door.adds('networks', 'joined-by-nobody');
    await door.makes({ called: 'develops', develops: project, volume: 'of-the-person' });
    const next = await at.job('b2', { copy: 'c1' });
    await next.opens();
    assert.equal(await next.docker.clear(), 'cleared');
    assert.equal((await at.others.sees()).length, 7, 'its worker may still come back');
    await killed.drops();
    const last = await at.job('c3', { copy: 'c1' });
    await last.opens();
    assert.deepEqual(await at.others.sees(), ['container develops', 'network joined-by-nobody', 'network net', 'volume data', 'volume held-by-nobody', 'volume of-the-person'], 'every network and every volume with a name is the person\'s');
  });

  test(`${side} run/docker: the end of a job leaves the development container alone in which another one works`, { skip }, async (t) => {
    const at = await computer(t);
    const first = await at.job('a1', { copy: 'c1' });
    await (await first.opens()).makes({ called: 'develops', develops: at.copy('c1'), volume: 'data' });
    await first.docker.clear();
    await first.drops();
    const second = await at.job('a2', { copy: 'c1' });
    const works = await second.opens();
    assert.equal(await works.begins('develops'), 'done');
    const ends = async (run: string) => { const other = await at.job(run, { copy: 'c2' }); await other.opens(); assert.equal(await other.docker.clear(), 'cleared'); await other.drops(); };
    await ends('b1');
    assert.deepEqual(await works.sees(), ['container develops', 'volume data'], 'it goes on');
    // While it is built anew nobody holds its volume.
    assert.equal(await works.removes('develops'), 'done');
    await ends('b2');
    assert.deepEqual(await works.sees(), ['volume data']);
    assert.equal(await works.makes({ called: 'develops', develops: at.copy('c1'), volume: 'data' }), 'done');
    assert.equal(await second.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['container develops, stopped', 'volume data']);
  });

  test(`${side} run/docker: a development container that a job has made for a person stays theirs`, { skip }, async (t) => {
    const at = await computer(t);
    const project = at.folder('project');
    const here = await at.job('a1', { folder: project });
    await (await here.opens()).makes({ called: 'develops', develops: project, volume: 'data' });
    assert.equal(await here.docker.clear(), 'cleared');
    await here.drops();
    const later = await at.job('b2', { copy: 'c1' });
    await later.opens();
    assert.equal(await later.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['container develops', 'volume data']);
  });

  test(`${side} run/docker: a volume belongs to whoever has made it, and its name proves nothing`, { skip }, async (t) => {
    const at = await computer(t);
    const job = await at.job('a1', { copy: 'c1' });
    const door = await job.opens();
    assert.deepEqual([await door.adds('volumes', 'data'), await door.drops('volumes', 'data'), await at.others.adds('volumes', 'data')], ['done', 'done', 'done']);
    assert.deepEqual(await door.sees(), []);
    assert.deepEqual([await door.drops('volumes', 'data'), await door.adds('volumes', 'data')], ['refused', 'refused']);
    assert.equal(await job.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['volume data']);
  });

  test(`${side} run/docker: whoever starts an image that a job has made of its container keeps what they started`, { skip }, async (t) => {
    const at = await computer(t);
    const job = await at.job('a1', { copy: 'c1' });
    const door = await job.opens();
    await door.makes({ called: 'develops', develops: at.copy('c1') });
    await door.makes({ called: 'web' });
    assert.deepEqual([await door.saves('develops', 'saved'), await door.saves('web', 'web'), await at.others.saves('develops', 'saved-past'), await at.others.saves('web', 'web-past')], ['done', 'done', 'done', 'done']);
    const images = ['saved', 'saved-past', 'web', 'web-past'];
    const theirs = images.map((image) => `container of-${image}`);
    for (const image of images) assert.equal(await at.others.makes({ called: `of-${image}`, image }), 'done');
    assert.equal(await job.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['container develops, stopped', ...theirs]);
    await job.drops();
    const next = await at.job('a2', { copy: 'c1' });
    const again = await next.opens();
    assert.equal(await again.makes({ called: 'mine', image: 'web-past' }), 'done');
    assert.deepEqual(await again.sees(), ['container develops, stopped', 'container mine']);
    assert.equal(await next.docker.clear(), 'cleared');
    await next.drops();
    // What a job of a person makes of it is of no copy, whatever the image says.
    const here = await at.job('b1', { folder: at.folder('project') });
    assert.equal(await (await here.opens()).makes({ called: 'here', image: 'saved-past' }), 'done');
    const last = await at.job('a3', { copy: 'c1' });
    assert.deepEqual(await (await last.opens()).sees(), ['container develops, stopped']);
    assert.equal(await last.docker.clear(), 'cleared');
    assert.equal(await last.docker.forget(at.copy('c1')), 'done');
    assert.deepEqual(await at.others.sees(), ['container here', ...theirs]);
  });

  test(`${side} run/docker: a container stays that of its job when its image is built again`, { skip }, async (t) => {
    const at = await computer(t);
    const first = await at.job('a1', { copy: 'c1' });
    const door = await first.opens();
    await door.builds('shop');
    await door.makes({ called: 'develops', develops: at.copy('c1'), image: 'shop', volume: 'data' });
    await at.others.builds('shop');
    assert.equal(await first.docker.clear(), 'cleared');
    await first.drops();
    const second = await at.job('a2', { copy: 'c1' });
    const again = await second.opens();
    assert.deepEqual(await again.sees(), ['container develops, stopped', 'volume data']);
    assert.equal(await again.begins('develops'), 'done');
    assert.equal(await second.docker.clear(), 'cleared');
    assert.equal(await second.docker.forget(at.copy('c1')), 'done');
    assert.deepEqual(await at.others.sees(), []);
  });

  test(`${side} run/docker: a development container that a person has made of an image of their own one is theirs too`, { skip }, async (t) => {
    const at = await computer(t);
    const project = at.folder('project');
    await at.others.makes({ called: 'develops', develops: project });
    await at.others.saves('develops', 'saved');
    await at.others.removes('develops');
    await at.others.makes({ called: 'again', develops: project, image: 'saved' });
    const job = await at.job('a1', { folder: project });
    assert.deepEqual(await (await job.opens()).sees(), ['container again']);
    assert.equal(await job.docker.clear(), 'cleared');
    assert.deepEqual(await at.others.sees(), ['container again']);
  });

  test(`${side} run/docker: what a container has left in a copy belongs to this account again`, { skip: skip || (hasRights && 'only with other accounts beside this one') }, async (t) => {
    const at = await computer(t);
    const job = await at.job('a1', { copy: 'c1' });
    await at.leaves('c1');
    assert.equal(await at.isLeft('c1'), true);
    assert.equal(await job.docker.takeBack(at.copy('c1')), 'done');
    assert.equal(await at.isLeft('c1'), false);
    assert.deepEqual(await at.others.sees(), []);
  });

  test(`${side} run/docker: a Docker that stops answering is never taken for one in which nothing is left`, { skip }, async (t) => {
    const at = await computer(t);
    const job = await at.job('a1', { copy: 'c1' });
    await (await job.opens()).makes({ called: 'web' });
    await at.silent();
    const next = await at.job('b2', { copy: 'c2' });
    assert.deepEqual([await next.docker.answers(), await next.docker.ends({ run: RUN, noted: { ...job.at, began: 0 }, isTaken: false })], [false, NONE]);
    assert.deepEqual(await Promise.all([job.docker.clear(), job.docker.takeBack(at.copy('c1')), job.docker.forget(at.copy('c1')), next.docker.starts(RUN)]), [NONE, NONE, NONE, NONE]);
    assert.equal(await next.docker.door(given(isMark, 'b2'), next.at, NOTHING, () => {}), NONE);
  });
}

contract('simulated', { none: () => dockerOf({ system: inventedSystem(inventedClock()), shelf: emptyShelf(), starts: 'no' }), computer: async () => invented(dockerOf), holds: true });

const skip = NOT_REAL || NO_DOCKER;
const started = new Map<boolean, Promise<Own>>();
after(async () => { for (const own of started.values()) await (await own).ends(); });
/** One for all tests that need this kind. */
const ownOf = (rootless: boolean) => { const own = started.get(rootless) ?? throwaway(rootless); started.set(rootless, own); return own; };
const none = () => dockerOn('/srv/jobs', realClock, { DOCKER_HOST: 'tcp://192.0.2.7' });
contract('real', { none, computer: async (t) => onThis(t, await ownOf(true), dockerOn), skip });
contract('real with all rights', { none, computer: async (t) => onThis(t, await ownOf(false), dockerOn), skip, hasRights: true });
