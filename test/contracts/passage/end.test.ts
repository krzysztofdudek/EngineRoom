import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { invented, inventedDoors } from '../../../sim/ports/passage/end.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { doorsIn, throughDoor } from '../../../src/passage/adapters/end/wire.ts';
import type { Doors, End } from '../../../src/passage/ports/end.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { bothEnds, folderOf, leftUnread, startedOn } from '../../driver/connections.ts';

const bytes = (text: string) => new TextEncoder().encode(text);
async function read(end: End, size: number, most = size): Promise<string> {
  let out = '';
  while (out.length < size) {
    const piece = await end.some(Math.min(most, size - out.length));
    if (piece === 'gone') return `${out}, gone`;
    assert.ok(piece.length >= 1 && piece.length <= most);
    out += String.fromCharCode(...piece);
  }
  return out;
}
/** Many bytes, each of which says where it stands. */
const row = (size: number) => Uint8Array.from({ length: size }, (_, at) => (at * 7 + (at >> 8)) & 0xff);

function contract(side: string, open: (t: TestContext) => Promise<readonly [End, End]>) {
  test(`${side} end: gives lines and bytes in the order in which they were written, both ways`, async (t) => {
    const [one, other] = await open(t);
    assert.equal(await one.write(bytes('ask 10 0\n{"form":1}report 1')), 'written');
    assert.equal(await one.write(bytes(' 0\nx\n')), 'written');
    assert.deepEqual(await other.line(32), { line: 'ask 10 0' });
    assert.equal(await read(other, 10, 3), '{"form":1}');
    assert.deepEqual(await other.line(32), { line: 'report 1 0' });
    assert.equal(await read(other, 2), 'x\n');
    assert.equal(await other.write(bytes('back\n')), 'written');
    assert.deepEqual(await one.line(32), { line: 'back' });
  });
  test(`${side} end: a line counts with its line feed, and a longer one is none`, async (t) => {
    const [one, other] = await open(t);
    await one.write(bytes('1234567\n\n12345678\n'));
    assert.deepEqual(await other.line(8), { line: '1234567' });
    assert.deepEqual(await other.line(8), { line: '' });
    assert.equal(await other.line(8), 'no line');
  });
  test(`${side} end: every byte of a line is one sign, also outside ASCII`, async (t) => {
    const [one, other] = await open(t);
    await one.write(Uint8Array.from([0xe9, 0x80, 0, 0x0a]));
    assert.deepEqual(await other.line(8), { line: '\xe9\x80\0' });
  });
  test(`${side} end: reading waits for the first byte and for the end of a line`, async (t) => {
    const [one, other] = await open(t);
    const [first, second] = [other.some(5), one.line(32)];
    await one.write(bytes('ab'));
    assert.equal(String.fromCharCode(...await first as Uint8Array).slice(0, 1), 'a');
    await other.write(bytes('half'));
    // Once these have gone there and back, the first half has come too.
    for (const sign of ['b', 'c', 'd']) { await one.write(bytes(sign)); await other.some(1); }
    await other.write(bytes(' a line\n'));
    assert.deepEqual(await second, { line: 'half a line' });
  });
  test(`${side} end: what was written before a close still arrives, and then nothing`, async (t) => {
    const [one, other] = await open(t);
    await one.write(bytes('last\nwords'));
    one.close();
    assert.deepEqual(await other.line(32), { line: 'last' });
    assert.equal(await read(other, 9), 'words, gone');
    assert.equal(await other.some(1), 'gone');
    assert.equal(await other.line(32), 'gone');
  });
  test(`${side} end: a line that breaks off is no line`, async (t) => {
    const [one, other] = await open(t);
    await one.write(bytes('ask 10'));
    one.close();
    assert.equal(await other.line(32), 'gone');
  });
  test(`${side} end: whoever reads hears it when either end closes`, async (t) => {
    const [one, other] = await open(t);
    const [mine, theirs] = [one.some(1), other.line(32)];
    one.close();
    assert.deepEqual([await mine, await theirs], ['gone', 'gone']);
    assert.deepEqual([await one.some(1), await one.line(8), await one.write(bytes('x'))], ['gone', 'gone', 'gone']);
    one.close();
  });
  test(`${side} end: whoever closes reads nothing more, also not what had come`, async (t) => {
    const [one, other] = await open(t);
    await one.write(bytes('a\nb'));
    assert.deepEqual(await other.line(8), { line: 'a' });
    other.close();
    assert.equal(await other.some(1), 'gone');
  });
  test(`${side} end: a write that nobody takes ends when the other end closes`, async (t) => {
    const [one, other] = await open(t);
    const large = one.write(new Uint8Array(4_000_000));
    assert.notEqual(await other.some(10), 'gone');
    other.close();
    assert.equal(await large, 'gone');
    assert.equal(await one.write(bytes('x')), 'gone');
  });
  test(`${side} end: many bytes arrive as they were, while the reader is slower`, async (t) => {
    const [one, other] = await open(t);
    const all = row(3_000_000);
    const went = one.write(all);
    const heard = new Uint8Array(all.length);
    for (let at = 0; at < all.length;) {
      const piece = await other.some(50_000);
      assert.notEqual(piece, 'gone');
      heard.set(piece as Uint8Array, at);
      at += piece.length;
    }
    assert.equal(await went, 'written');
    assert.equal(Buffer.compare(heard, all), 0);
  });
}

const [RUN, OTHER] = [given(isMark, 'm4k2x8s1'), given(isMark, 'w7d3n5q2')];
function ofDoors(side: string, open: (t: TestContext) => Promise<Doors>) {
  test(`${side} end: whoever knocks at the door of a run gets a connection of their own, until the door is shut`, async (t) => {
    const doors = await open(t);
    assert.equal(await doors.knock(RUN), 'could not ask');
    const came: End[] = [];
    const two = Promise.withResolvers<void>();
    const shut = await doors.hang(RUN, (end) => { if (came.push(end) === 2) two.resolve(); });
    assert.ok(shut !== 'could not ask');
    const near = [await doors.knock(RUN), await doors.knock(RUN)];
    await two.promise;
    for (const [at, end] of near.entries()) {
      assert.ok(end !== 'could not ask');
      await end.write(bytes(`${at}\n`));
      assert.deepEqual(await came[at]?.line(8), { line: String(at) });
      await came[at]?.write(bytes('back\n'));
      assert.deepEqual(await end.line(8), { line: 'back' });
    }
    assert.equal(await doors.knock(OTHER), 'could not ask');
    shut();
    assert.equal(await doors.knock(RUN), 'could not ask');
    for (const end of [...near, ...came]) if (end !== 'could not ask') end.close();
  });
}
ofDoors('simulated', async () => inventedDoors());
ofDoors('real', async (t) => doorsIn(await folderOf(t, RUN)));
test('real end: a door that cannot be hung is no door', async (t) => {
  assert.equal(await doorsIn(await folderOf(t, RUN)).hang(OTHER, () => {}), 'could not ask');
});

contract('simulated', async () => invented());
contract('simulated', async () => { const chance = chanceOf(3); return invented((most) => 1 + chance(most)); });
contract('real', bothEnds);

test('real end: a door that nobody opens could not be asked', async () => {
  assert.equal(await throughDoor('/nowhere/door'), 'could not ask');
});

test('real end: whoever is gone with something unread has still said what it said, and then nothing more comes', async (t) => {
  const end = await leftUnread(t, bytes('files 1 1\nlast words'));
  assert.deepEqual(await end.line(32), { line: 'files 1 1' });
  assert.equal(await read(end, 11), 'last words, gone');
  assert.equal(await end.line(32), 'gone');
});

test('real end: a program that the system started on a connection reads and writes on its own input', async (t) => {
  const { end, ended } = await startedOn(t, './says-back.ts');
  const all = row(1_000_000);
  const went = end.write(Buffer.concat([bytes(`${all.length}\n`), all]));
  assert.deepEqual(await end.line(32), { line: String(all.length) });
  const heard: Uint8Array[] = [];
  for (;;) {
    const piece = await end.some(100_000);
    if (piece === 'gone') break;
    heard.push(piece);
  }
  assert.equal(await went, 'written');
  assert.equal(Buffer.compare(Buffer.concat(heard), all), 0);
  assert.equal(await ended, 0);
});
