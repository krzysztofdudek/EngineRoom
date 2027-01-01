import assert from 'node:assert/strict';
import test from 'node:test';
import { keysFrom } from '../../../sim/ports/shared/chance.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { ANVIL, HERON, LOOK, name } from '../../../sim/worlds/two-computers.ts';
import { toQueue } from '../../../src/talk/offers.ts';
import { begun, FACTS, read } from '../../driver/way.ts';

const KETTLE = name('Kettle');

test('a computer is answered from the tick after it has a key at the queue, and no longer than its key lies there', async () => {
  const { clock, place, queue } = await begun();
  assert.deepEqual([queue.computers, queue.wrong], [[HERON, ANVIL], []]);
  const kettle = toQueue(place.net.from(KETTLE), KETTLE, place.port, keysFrom(chanceOf(4)));
  const looks = () => passing(clock, kettle.look(LOOK));
  assert.equal(await looks(), 'no answer');
  place.lists(KETTLE);
  await passes(clock, 5_000);
  assert.ok(typeof await looks() === 'object');
  place.unlists(KETTLE);
  await passes(clock, 5_000);
  assert.equal(await looks(), 'no answer');
  await queue.close();
});

test('one file says what the computer of the queue is called, for its receiver and for the queue, and there everything may be steered', async () => {
  const { clock, place, queue } = await begun();
  const anvil = toQueue(place.net.from(ANVIL), ANVIL, place.port, keysFrom(chanceOf(4)));
  const steers = () => passing(clock, anvil.order({ do: 'out', of: HERON, until: null, as: null, because: null }));
  await passes(clock, 5_000);
  assert.deepEqual(await steers(), { refused: 'may-not-steer' });
  place.writes('{"name":"Anvil","cores":1,"last":true,"server":{"address":"127.0.0.1:4600","key_file":"~/.oma/engine-room/config/key"}}');
  await passes(clock, 5_000);
  assert.equal(await steers(), 'done');
  place.writes('{"name":');
  await passes(clock, 5_000);
  assert.equal(await steers(), 'done', 'of a file that is none the last good one holds');
  place.writes('{"name":"Anvil"}');
  await queue.close();
  const again = await place.begin();
  assert.ok(typeof again === 'object');
  assert.deepEqual(again.wrong, []);
  await again.close();
});

test('the queue finds what is said of computers beside that file', async () => {
  const { clock, place, queue } = await begun({ self: ANVIL });
  const anvil = toQueue(place.net.from(ANVIL), ANVIL, place.port, keysFrom(chanceOf(4)));
  await passing(clock, anvil.look({ ...LOOK, facts: FACTS }));
  place.sets('{"form":1,"computers":{"Anvil":{"limits":{"cores":3}}}}');
  await passes(clock, 5_000);
  const said = await passing(clock, anvil.status());
  assert.ok(typeof said === 'object' && 'form' in said);
  assert.equal(JSON.parse(read(said.form)).groups.find((group: { name: string }) => group.name === ANVIL)?.cores, 3);
  await queue.close();
});

test('a queue without the folder of the keys answers nobody from its next tick on, and says so at its beginning', async () => {
  const { clock, place, queue } = await begun();
  const heron = toQueue(place.net.from(HERON), HERON, place.port, keysFrom(chanceOf(4)));
  const asks = () => passing(clock, heron.look(LOOK));
  assert.ok(typeof await asks() === 'object');
  place.loses();
  await passes(clock, 5_000);
  assert.equal(await asks(), 'no answer');
  await queue.close();
  const again = await place.begin();
  assert.ok(typeof again === 'object');
  assert.deepEqual([again.computers, again.wrong], [[], [{ file: 'keys', why: 'absent' }]]);
  assert.equal(await asks(), 'no answer');
  await again.close();
});
