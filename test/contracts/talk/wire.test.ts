import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { keysFrom } from '../../../sim/ports/shared/chance.ts';
import { inventedNetwork } from '../../../sim/ports/talk/wire.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { allOf, inPieces, rememberingQueue } from '../../../sim/things/talking.ts';
import { ANVIL, HERON, JOB, LOOK, NOTHING, name } from '../../../sim/worlds/two-computers.ts';
import { endOf } from '../../../src/passage/adapters/end/wire.ts';
import type { End } from '../../../src/passage/offers.ts';
import type { Name } from '../../../src/shared/domain/texts.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { keyedWire, type Place } from '../../../src/talk/adapters/wire/tls.ts';
import { keyOf, type Key } from '../../../src/talk/domain/key.ts';
import { openWire, toQueue, type KeyOf, type Wire } from '../../../src/talk/offers.ts';
import { breaksOff, comesAgain, overhears, plainly, standsIn } from '../../driver/strangers.ts';

/** `computer` is known only once the door hangs. Without words it is Anvil with its own key. */
type Both = { readonly queue: Wire; computer(as?: { readonly name?: Name; readonly key?: Key | null }): Wire };
const keyFrom = (seed: number): Key => { const key = keyOf(Uint8Array.from({ length: 32 }, (_, at) => (seed * 31 + at * 7) & 0xff)); assert.ok(key); return key; };
const KEYS: ReadonlyMap<string, Key> = new Map([[ANVIL, keyFrom(1)], [HERON, keyFrom(2)]]);
const KNOWN: KeyOf = (name) => KEYS.get(name);
const [ANVILS, HERONS] = [KEYS.get(ANVIL) as Key, KEYS.get(HERON) as Key];
const bytes = (text: string) => new TextEncoder().encode(text);

function contract(side: string, open: () => Both) {
  test(`${side} wire: nobody opens before the door hangs and after it is shut, and whoever is inside stays`, async (t) => {
    const { queue, computer } = open();
    const came: End[] = [];
    const two = Promise.withResolvers<void>();
    const shut = await queue.hang(KNOWN, (end) => { if (came.push(end) === 2) two.resolve(); });
    assert.ok(shut !== 'could not ask');
    const near = [await computer().knock(), await computer().knock()];
    t.after(() => { for (const end of [...near, ...came]) if (typeof end !== 'string') end.close(); });
    await two.promise;
    shut();
    assert.equal(await computer().knock(), 'could not ask');
    for (const [at, end] of near.entries()) {
      assert.ok(typeof end !== 'string');
      await end.write(bytes(`look ${at} 0\n`));
    }
    assert.deepEqual((await Promise.all(came.map((end) => end.line(64)))).map((said) => typeof said === 'object' && said.line).sort(), ['look 0 0', 'look 1 0']);
    await came[0]?.write(bytes('look 1 0\n'));
    came[0]?.close();
    const [first] = near;
    assert.ok(first !== undefined && typeof first !== 'string');
    assert.deepEqual([await first.line(64), await first.line(64)], [{ line: 'look 1 0' }, 'gone']);
  });
  test(`${side} wire: whoever has no key, a wrong one or the one of another computer is closed, and the next one with the right key comes in`, async () => {
    const { queue, computer } = open();
    const came = Promise.withResolvers<{ readonly end: End; readonly of: Name }>();
    let count = 0;
    const shut = await queue.hang(KNOWN, (end, of) => { count += 1; came.resolve({ end, of }); });
    assert.ok(shut !== 'could not ask');
    for (const [what, as] of Object.entries({
      'no key': { key: null }, 'a wrong key': { key: keyFrom(3) }, 'the key of Heron under the name of Anvil': { key: HERONS }, 'the key of Anvil under the name of Heron': { name: HERON, key: ANVILS },
      'a name that nobody has': { name: name('Kettle'), key: ANVILS },
    })) assert.equal(await computer(as).knock(), as.key ? 'key-refused' : 'key-absent', what);
    assert.equal(count, 0);
    const near = await computer().knock();
    assert.ok(typeof near !== 'string');
    await near.write(bytes('look 0 0\n'));
    const { end, of } = await came.promise;
    assert.deepEqual([of, await end.line(64), count], [ANVIL, { line: 'look 0 0' }, 1]);
    for (const one of [near, end]) one.close();
    shut();
  });
  test(`${side} wire: a door that hangs already cannot be hung again`, async () => {
    const { queue, computer } = open();
    const shut = await queue.hang(KNOWN, () => {});
    assert.ok(shut !== 'could not ask');
    assert.equal(await computer().hang(KNOWN, () => {}), 'could not ask');
    shut();
  });
  test(`${side} wire: a look, code in both directions and a refusal in the middle of much code come through`, async (t: TestContext) => {
    const { queue, computer } = open();
    const { kept, answers } = rememberingQueue();
    let refuses = false;
    const door = await openWire(queue, realClock, keysFrom(chanceOf(1)), KNOWN, { ...answers, codeUp: async (...said) => refuses ? { refused: 'stays-home' } : answers.codeUp(...said) });
    assert.ok(door !== 'could not ask');
    t.after(() => door.close());
    const anvil = toQueue(computer(), ANVIL, realClock, keysFrom(chanceOf(2)));
    assert.deepEqual(await anvil.look(LOOK), NOTHING);
    const code = Uint8Array.from({ length: 2_000_000 }, (_, at) => (at * 7 + (at >> 8)) & 0xff);
    assert.equal(await anvil.codeUp({ mark: JOB, what: 'code' }, inPieces(code, 70_000)), 'kept');
    const down = await anvil.codeDown({ mark: JOB, what: 'code', has: [] });
    assert.ok(typeof down === 'object' && 'bytes' in down);
    assert.equal(Buffer.compare(await allOf(down.bytes) as Uint8Array, code), 0);
    refuses = true;
    assert.deepEqual(await anvil.codeUp({ mark: JOB, what: 'code' }, inPieces(new Uint8Array(30_000_000), 1_000_000)), { refused: 'stays-home' });
    assert.equal(kept.looks.length, 1);
  });
}
contract('simulated', () => {
  const net = inventedNetwork(inventedClock());
  return { queue: net.queue, computer: ({ name: of = ANVIL, key = ANVILS } = {}) => net.from(of, undefined, { key }) };
});
const at = (port: number, more: Partial<Place> = {}) => keyedWire({ host: '127.0.0.1', port, endOf, chance: keysFrom(chanceOf(7)), ...more });
const own = (of: Name, key: Key | null) => async () => key ? { name: of, key } : 'absent' as const;
contract('real', () => {
  let port = 0;
  return { queue: at(0, { hangs: (now) => { port = now.port; } }), computer: ({ name: of = ANVIL, key = ANVILS } = {}) => at(port, { own: own(of, key) }) };
});

/** A door on this computer that says `in` to whoever comes in, and closes. */
async function doorHere(more: Partial<Place> = {}) {
  let port = 0;
  const came: Name[] = [];
  const shut = await at(0, { hangs: (now) => { port = now.port; }, ...more }).hang(KNOWN, (end, of) => { came.push(of); void end.line(64).then(() => end.write(bytes('in\n'))).then(() => end.close()); });
  assert.ok(shut !== 'could not ask');
  return { port, came, shut };
}
test('real wire: a plain connection to that port is closed and hears nothing, and the queue goes on', async () => {
  const { port, came, shut } = await doorHere();
  const status = '{"form":1,"computer":"Anvil"}';
  for (const says of [`status ${status.length} 0\n${status}`, 'GET / HTTP/1.1\r\nHost: example.com\r\n\r\n', 'status 10\n', new Uint8Array(100_000)]) {
    const back = await plainly(port, says);
    // On a Mac what the library of the connection itself answers still arrives: one alert, which says that this was no such connection.
    assert.ok(back.length === 0 || (back.length === 7 && back[0] === 0x15 && back[5] === 2), back.toString('hex'));
  }
  await breaksOff(port);
  const near = await at(port, { own: own(ANVIL, ANVILS) }).knock();
  assert.ok(typeof near !== 'string');
  await near.write(bytes('look 0 0\n'));
  assert.deepEqual([await near.line(64), came], [{ line: 'in' }, [ANVIL]]);
  near.close();
  shut();
});
test('real wire: whoever knocks with the wrong key hears the same as with a name that nobody has', async () => {
  const { port, came, shut } = await doorHere();
  const heard = await Promise.all(([[ANVIL, keyFrom(3)], [ANVIL, HERONS], [HERON, ANVILS], [name('Kettle'), ANVILS]] as const).map(async ([of, key]) => {
    const way = await overhears(port);
    assert.equal(await at(way.port, { own: own(of, key) }).knock(), 'key-refused');
    return (await way.back).toString('hex');
  }));
  // The end that TLS itself has for a key that does not fit: seven bytes, and no word of ours.
  assert.deepEqual([[...new Set(heard)], came], [['15030300020233'], []]);
  shut();
});
test('real wire: nobody comes in again without the key', async () => {
  const { port, came, shut } = await doorHere();
  assert.deepEqual([await comesAgain(port, ANVIL, ANVILS.bytes()), came], [{ heard: '', had: true }, [ANVIL]]);
  shut();
});
test('real wire: whoever says nothing does not stay, on either side', async () => {
  const { port, shut } = await doorHere({ proves: 50 });
  assert.deepEqual((await Promise.all(['', '\n'].map((says) => plainly(port, says)))).map((back) => back.length), [0, 0]);
  shut();
  for (const says of ['', 'in\n']) {
    const there = await standsIn(says);
    assert.equal(await at(there.port, { own: own(ANVIL, ANVILS), proves: 50 }).knock(), 'could not ask');
    there.close();
  }
});
test('real wire: an address that is not private is neither asked nor hung at', async () => {
  const mine = { own: own(ANVIL, ANVILS) };
  const wire = at(4_600, { host: '203.0.113.7', ...mine });
  assert.deepEqual([await wire.knock(), await wire.hang(KNOWN, () => {})], ['could not ask', 'could not ask']);
  const { port, shut } = await doorHere();
  // Every address of this computer at once is none of its own, and it leads to that door.
  assert.equal(await at(port, { host: '0.0.0.0', ...mine }).knock(), 'could not ask');
  assert.equal(await at(0, { host: '0.0.0.0' }).hang(KNOWN, () => {}), 'could not ask');
  shut();
});
test('real wire: a name that nobody knows is no way', async () => {
  assert.equal(await at(4_600, { host: 'nobody.invalid', own: own(ANVIL, ANVILS) }).knock(), 'could not ask');
});
