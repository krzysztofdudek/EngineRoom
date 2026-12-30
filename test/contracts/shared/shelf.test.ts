import assert from 'node:assert/strict';
import { mkdtemp, rm, stat, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { inventedShelf } from '../../../sim/ports/shared/shelf.ts';
import { shelfIn } from '../../../src/shared/adapters/shelf/files.ts';
import type { Bytes } from '../../../src/shared/domain/texts.ts';
import type { Shelf } from '../../../src/shared/ports/shelf.ts';

const text = (some: string) => new TextEncoder().encode(some);
const comes = (size: number, ...pieces: readonly (string | 'gone')[]): Bytes => ({ size, async *pieces() { for (const one of pieces) yield one === 'gone' ? one : text(one); } });
/** `again` opens the shelf as the next program does. `tears` leaves only a part of the last piece of an output. */
type Open = { readonly shelf: Shelf; again(): Shelf; tears(name: string): Promise<void> };

function contract(side: string, open: (t: TestContext) => Promise<Open>) {
  async function read(shelf: Shelf, name: string): Promise<string> {
    const bytes = await shelf.get(name);
    if (bytes === 'nothing') return bytes;
    let out = '';
    for await (const piece of bytes.pieces()) { assert.notEqual(piece, 'gone'); out += new TextDecoder().decode(piece as Uint8Array); }
    assert.equal(bytes.size, out.length);
    return out;
  }
  async function printed(shelf: Shelf, name: string, at = 0): Promise<readonly string[]> {
    const out: string[] = [];
    for (let piece = await shelf.piece(name, at); piece !== 'nothing'; piece = await shelf.piece(name, piece.at + piece.bytes.length)) out.push(`${piece.from} ${piece.at} ${new TextDecoder().decode(piece.bytes)}`);
    return out;
  }
  test(`${side} shared/shelf: what was laid there is there whole, for the next program too, and a new one takes its place`, async (t) => {
    const { shelf, again } = await open(t);
    assert.equal(await read(shelf, 'code/m1'), 'nothing');
    assert.equal(await shelf.put('code/m1', comes(6, 'one', 'two')), 'kept');
    assert.equal(await read(again(), 'code/m1'), 'onetwo');
    assert.equal(await shelf.put('code/m1', comes(0)), 'kept');
    assert.equal(await read(shelf, 'code/m1'), '');
  });
  test(`${side} shared/shelf: gives a part of what lies there, and nothing when it is shorter than that`, async (t) => {
    const { shelf } = await open(t);
    await shelf.put('code/m1', comes(9, 'one', 'two', 'six'));
    const part = async (at: number, size: number) => { const bytes = await shelf.get('code/m1', { at, size }); if (bytes === 'nothing') return bytes; let out = ''; for await (const piece of bytes.pieces()) out += new TextDecoder().decode(piece as Uint8Array); return [bytes.size, out]; };
    assert.deepEqual([await part(0, 3), await part(2, 5), await part(8, 1), await part(9, 0), await part(4, 0)], [[3, 'one'], [5, 'etwos'], [1, 'x'], [0, ''], [0, '']]);
    assert.deepEqual([await part(8, 2), await part(10, 0)], ['nothing', 'nothing']);
  });
  test(`${side} shared/shelf: what is taken away before it is read breaks off`, async (t) => {
    const { shelf } = await open(t);
    assert.equal(await shelf.put('runs/one/files/0', comes(5, 'tides')), 'kept');
    for (const part of [undefined, { at: 1, size: 2 }]) {
      const bytes = await shelf.get('runs/one/files/0', part);
      if (bytes === 'nothing') return assert.fail(bytes);
      if (part) await shelf.drop('runs/one');
      const all: unknown[] = [];
      for await (const piece of bytes.pieces()) all.push(piece === 'gone' ? piece : new TextDecoder().decode(piece));
      assert.deepEqual(all, part ? ['gone'] : ['tides']);
    }
  });
  test(`${side} shared/shelf: what broke off is not there, and what was there stays`, async (t) => {
    const { shelf } = await open(t);
    assert.equal(await shelf.put('code/m1', comes(6, 'one', 'gone')), 'gone');
    assert.equal(await read(shelf, 'code/m1'), 'nothing');
    await shelf.put('code/m1', comes(3, 'one'));
    await shelf.put('code/m1', comes(6, 'two', 'gone'));
    assert.equal(await read(shelf, 'code/m1'), 'one');
    assert.deepEqual((await shelf.list('code')).map(({ name }) => name), ['m1']);
  });
  test(`${side} shared/shelf: output grows piece by piece, and is read from any byte on`, async (t) => {
    const { shelf, again } = await open(t);
    assert.deepEqual([await shelf.length('runs/r1'), await shelf.piece('runs/r1', 0)], [0, 'nothing']);
    assert.deepEqual(await shelf.add('runs/r1', 'out', text('one\n')), { at: 4 });
    assert.deepEqual(await shelf.add('runs/r1', 'err', text('two\n')), { at: 8 });
    assert.deepEqual(await shelf.add('runs/r1', 'err', text('')), { at: 8 });
    for (const one of [shelf, again()]) {
      assert.equal(await one.length('runs/r1'), 8);
      assert.deepEqual(await printed(one, 'runs/r1'), ['out 0 one\n', 'err 4 two\n']);
      assert.deepEqual(await printed(one, 'runs/r1', 2), ['out 2 e\n', 'err 4 two\n']);
      assert.deepEqual(await printed(one, 'runs/r1', 8), []);
    }
    assert.deepEqual(await again().add('runs/r1', 'out', text('three')), { at: 13 });
  });
  test(`${side} shared/shelf: many pieces at once stand one behind the other`, async (t) => {
    const { shelf } = await open(t);
    await Promise.all(['a', 'bb', 'ccc'].map((one) => shelf.add('runs/r1', 'out', text(one))));
    assert.deepEqual(await printed(shelf, 'runs/r1'), ['out 0 a', 'out 1 bb', 'out 3 ccc']);
  });
  test(`${side} shared/shelf: of a piece that a power cut tore nothing is left, and the next one follows what is whole`, async (t) => {
    const { shelf, again, tears } = await open(t);
    for (const one of ['one\n', 'two\n']) await shelf.add('runs/r1', 'out', text(one));
    await tears('runs/r1');
    const next = again();
    assert.equal(await next.length('runs/r1'), 4);
    assert.deepEqual(await next.add('runs/r1', 'err', text('2')), { at: 5 });
    assert.deepEqual(await printed(again(), 'runs/r1'), ['out 0 one\n', 'err 4 2']);
  });
  test(`${side} shared/shelf: a cut leaves so many bytes of an output, and the next piece follows them`, async (t) => {
    const { shelf, again } = await open(t);
    assert.deepEqual([await shelf.cut('runs/r1', 0), await shelf.cut('runs/r1', 1)], ['kept', 'lacks'], 'nothing was printed yet');
    for (const [from, one] of [['out', 'one\n'], ['err', 'two\n'], ['out', 'three\n']] as const) await shelf.add('runs/r1', from, text(one));
    assert.deepEqual([await shelf.cut('runs/r1', 15), await shelf.cut('runs/r1', 14), await shelf.length('runs/r1')], ['lacks', 'kept', 14]);
    assert.equal(await shelf.cut('runs/r1', 8), 'kept');
    assert.deepEqual(await printed(again(), 'runs/r1'), ['out 0 one\n', 'err 4 two\n']);
    assert.equal(await again().cut('runs/r1', 6), 'kept', 'in the middle of a piece');
    const next = again();
    assert.deepEqual(await next.add('runs/r1', 'out', text('x')), { at: 7 });
    for (const one of [next, again()]) assert.deepEqual(await printed(one, 'runs/r1'), ['out 0 one\n', 'err 4 tw', 'out 6 x']);
    assert.equal(await next.cut('runs/r1', 0), 'kept');
    assert.deepEqual([await again().length('runs/r1'), await printed(again(), 'runs/r1')], [0, []]);
  });
  test(`${side} shared/shelf: says how many bytes are free where it lies`, async (t) => {
    const { shelf } = await open(t);
    const free = await shelf.free();
    assert.ok(free === null || (Number.isSafeInteger(free) && free > 0), `${free}`);
  });
  test(`${side} shared/shelf: takes away a thing, or a folder with all in it, and nothing beside it`, async (t) => {
    const { shelf } = await open(t);
    for (const name of ['runs/r1/files/0', 'runs/r1/files/1', 'runs/r10/files/0']) await shelf.put(name, comes(1, 'a'));
    await shelf.add('runs/r1/output', 'out', text('one'));
    await shelf.drop('runs/r1');
    await shelf.drop('runs/nothing');
    assert.deepEqual((await shelf.list('runs')).map(({ name }) => name), ['r10']);
    assert.deepEqual([await shelf.length('runs/r1/output'), await shelf.list('nowhere')], [0, []]);
    assert.deepEqual(await shelf.add('runs/r1/output', 'out', text('new')), { at: 3 });
  });
}
contract('simulated', async () => { const shelf = inventedShelf(() => 0); return { shelf, again: () => shelf, async tears(name) { shelf.tears(name); } }; });
contract('real', async (t) => {
  const place = await mkdtemp(join(tmpdir(), 'shelf-'));
  t.after(() => rm(place, { recursive: true, force: true }));
  return { shelf: shelfIn(place), again: () => shelfIn(place), async tears(name) { const file = join(place, name); await truncate(file, (await stat(file)).size - 2); } };
});
