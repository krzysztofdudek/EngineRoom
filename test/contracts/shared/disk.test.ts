import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { gzipSync } from 'node:zlib';
import { inventedDisk, PACKED, type OnDisk } from '../../../sim/ports/shared/disk.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { realDisk } from '../../../src/shared/adapters/disk/files.ts';
import { isWholePath, type Bytes } from '../../../src/shared/domain/texts.ts';
import type { Disk } from '../../../src/shared/ports/disk.ts';

type Open = {
  readonly disk: Disk; readonly place: string;
  lays(path: string, text: string): Promise<void>;
  /** What the person finds there. */
  finds(path: string): Promise<OnDisk | null>;
  packed(text: string): Uint8Array;
  /** The moment now, and one that a thing was laid at. */
  now(): number;
  ages(path: string, at: number): Promise<void>;
};
const text = (some: string) => new TextEncoder().encode(some);
/** `comes` bytes of it, and then the connection is gone. */
const part = (all: Uint8Array, comes = all.length): Bytes => ({ size: all.length, async *pieces() { yield all.subarray(0, comes); if (comes < all.length) yield 'gone'; } });

function contract(side: string, open: (t: TestContext) => Promise<Open>) {
  test(`${side} shared/disk: reads what lies there, whole, and says when nothing does`, async (t) => {
    const { disk, place, lays } = await open(t);
    await lays(`${place}/bundle`, 'the code');
    const bytes = await disk.read(given(isWholePath, `${place}/bundle`));
    if (bytes === 'nothing') return assert.fail(bytes);
    let out = '';
    for await (const piece of bytes.pieces()) out += new TextDecoder().decode(piece as Uint8Array);
    assert.deepEqual([bytes.size, out], [8, 'the code']);
    assert.equal(await disk.read(given(isWholePath, `${place}/other`)), 'nothing');
  });
  test(`${side} shared/disk: a file is unpacked to a place where nothing lies, with its right to run`, async (t) => {
    const { disk, place, finds, packed } = await open(t);
    const at = given(isWholePath, `${place}/results/412/report/run.sh`);
    assert.equal(await disk.unpack(at, { length: 4, runs: true, bytes: part(packed('echo')) }), 'there');
    assert.equal(await disk.unpack(at, { length: 5, runs: false, bytes: part(packed('other')) }), 'taken');
    assert.deepEqual(await finds(at), { text: 'echo', runs: true });
    const empty = given(isWholePath, `${place}/results/412/empty`);
    assert.equal(await disk.unpack(empty, { length: 0, runs: false, bytes: part(packed('')) }), 'there');
    assert.deepEqual(await finds(empty), { text: '', runs: false });
  });
  test(`${side} shared/disk: files that are unpacked at once each get there, whatever stands in their names`, async (t) => {
    const { disk, place, finds, packed } = await open(t);
    const lays = (name: string) => disk.unpack(given(isWholePath, `${place}/results/${name}`), { length: name.length, runs: false, bytes: part(packed(name)) });
    for (let round = 0; round < 20; round += 1) for (const names of [['a.snap', 'a.snap.new'], ['b.new', 'b'], ['c', 'c.new/d'], ['e.new/f', 'e']]) {
      const all = names.map((name) => `${round}/${name}`);
      assert.deepEqual(await Promise.all(all.map(lays)), ['there', 'there'], names.join(' and '));
      assert.deepEqual(await Promise.all(all.map((name) => finds(`${place}/results/${name}`))), all.map((text) => ({ text, runs: false })));
    }
  });
  test(`${side} shared/disk: a folder comes to a place where nothing lies in one move, and never to another one`, async (t) => {
    const { disk, place, finds, packed } = await open(t);
    const at = (name: string) => given(isWholePath, `${place}/results/${name}`);
    const lays = (name: string) => disk.unpack(at(name), { length: 4, runs: false, bytes: part(packed(name.slice(0, 4))) });
    for (const name of ['.one/deep/a', '.two/b']) assert.equal(await lays(name), 'there');
    assert.equal(await disk.move(at('.one'), at('412')), 'done');
    assert.deepEqual([await finds(at('412/deep/a')), await finds(at('.one/deep/a'))], [{ text: '.one', runs: false }, null]);
    assert.equal(await disk.move(at('.two'), at('412')), 'taken');
    assert.deepEqual([await finds(at('412/b')), await finds(at('.two/b'))], [null, { text: '.two', runs: false }]);
    for (const name of ['.two', '.two', 'never']) assert.equal(await disk.drop(at(name)), 'done');
    assert.deepEqual([await finds(at('.two/b')), await finds(at('412/deep/a'))], [null, { text: '.one', runs: false }]);
  });
  test(`${side} shared/disk: says whether anything lies in a folder`, async (t) => {
    const { disk, place, lays, packed } = await open(t);
    const at = given(isWholePath, `${place}/results/412`);
    assert.equal(await disk.isEmpty(at), true, 'there is none');
    await disk.unpack(given(isWholePath, `${place}/results/412/logs/.trace`), { length: 1, runs: false, bytes: part(packed('a')) });
    assert.deepEqual([await disk.isEmpty(at), await disk.isEmpty(given(isWholePath, `${place}/results/41`))], [false, true]);
    await lays(`${place}/file`, 'no folder');
    assert.equal(await disk.isEmpty(given(isWholePath, `${place}/file`)), false);
  });
  test(`${side} shared/disk: of a file that broke off, or is not what it said, nothing is left`, async (t) => {
    const { disk, place, finds, packed } = await open(t);
    const long = packed('x'.repeat(100_000));
    for (const [name, length, bytes] of [['broke off', 8, part(packed('the text'), 9)], ['long', 10, part(long)], ['short', 200_000, part(long)], ['no gzip', 7, part(text('no gzip'))]] as const) {
      const at = given(isWholePath, `${place}/${name}`);
      assert.equal(await disk.unpack(at, { length, runs: false, bytes }), 'other', name);
      assert.equal(await finds(at), null, name);
    }
  });
  test(`${side} shared/disk: names the folders in a folder, with when each was laid into, and what each takes`, async (t) => {
    const { disk, place, packed, now, ages } = await open(t);
    const [folder, at] = [given(isWholePath, `${place}/results`), (name: string) => given(isWholePath, `${place}/results/${name}`)];
    assert.deepEqual([await disk.folders(folder), await disk.takes(at('411'))], [[], 0]);
    for (const name of ['411/a', '.k4m9/b', 'loose']) assert.equal(await disk.unpack(at(name), { length: 4, runs: false, bytes: part(packed('text')) }), 'there');
    for (const one of ['411', '.k4m9']) await ages(at(one), now() - 10_000);
    const found = await disk.folders(folder);
    if (found === 'could not ask') return assert.fail(found);
    assert.deepEqual(found.toSorted((one, other) => one.name.localeCompare(other.name)), [{ name: '.k4m9', changed: now() - 10_000 }, { name: '411', changed: now() - 10_000 }]);
    const takes = await disk.takes(at('411'));
    assert.ok(typeof takes === 'number' && takes >= 4, `${takes}`);
  });
  test(`${side} shared/disk: what is older than a moment goes from a folder, whole, and the rest stays`, async (t) => {
    const { disk, place, finds, packed, now, ages } = await open(t);
    const [folder, file] = [given(isWholePath, `${place}/results`), (name: string) => given(isWholePath, `${place}/results/${name}`)];
    assert.deepEqual([await disk.changed(folder), await disk.tidy(folder, now())], ['nothing', 'done']);
    const names = ['411/report/a', '411/b', '412/report/a', 'loose'];
    for (const name of names) assert.equal(await disk.unpack(file(name), { length: 4, runs: false, bytes: part(packed('text')) }), 'there');
    const begun = now();
    for (const one of ['411', 'loose']) await ages(file(one), begun - 10_000);
    await ages(file('412'), begun - 4_000);
    assert.deepEqual([await disk.changed(file('411')), await disk.changed(file('412')), await disk.changed(file('413'))], [begun - 10_000, begun - 4_000, 'nothing']);
    assert.equal(await disk.tidy(folder, begun - 5_000), 'done');
    assert.deepEqual(await Promise.all(names.map(async (name) => await finds(file(name)) !== null)), [false, false, true, false]);
  });
}

test('real shared/disk: what a folder takes counts what lies deep in it', async (t) => {
  const place = await mkdtemp(join(tmpdir(), 'disk-'));
  t.after(() => rm(place, { recursive: true, force: true }));
  await mkdir(join(place, '411/deep'), { recursive: true });
  await writeFile(join(place, '411/deep/a'), 'x'.repeat(100_000));
  const takes = await realDisk.takes(given(isWholePath, `${place}/411`));
  assert.ok(typeof takes === 'number' && takes >= 100_000, `${takes}`);
});
test('real shared/disk: what cannot be measured is said', async () => {
  assert.equal(await realDisk.takes('/x\0' as never), 'could not ask');
  assert.equal(await realDisk.folders('/x\0' as never), 'could not ask');
});

test('real shared/disk: a file that cannot be laid is said, and nothing is thrown', async (t) => {
  const place = await mkdtemp(join(tmpdir(), 'disk-'));
  t.after(() => rm(place, { recursive: true, force: true }));
  const lays = (name: string, bytes = part(gzipSync('text'))) => realDisk.unpack(given(isWholePath, `${place}/${name}`), { length: 4, runs: false, bytes });
  assert.equal(await lays('a'), 'there');
  assert.equal(await lays('a/b'), 'could not ask', 'a file stands where a folder has to be');
  assert.equal(await lays('n'.repeat(300)), 'could not ask');
  assert.equal(await lays('c', { size: 4, async *pieces() { yield text('t'); throw new Error('the disk is broken'); } }), 'could not ask');
  assert.equal(await realDisk.changed(given(isWholePath, `${place}/c`)), 'nothing');
});
contract('simulated', async () => {
  const { disk, files, laid } = inventedDisk(undefined, () => 50_000);
  const ages = async (path: string, at: number) => { for (const one of files.keys()) if (one === path || one.startsWith(`${path}/`)) laid.set(one, at); };
  return { disk, place: '/home/alice', now: () => 50_000, ages, lays: async (path, some) => { files.set(path, { text: some, runs: false }); }, finds: async (path) => files.get(path) ?? null, packed: (some) => text(PACKED + some) };
});
contract('real', async (t) => {
  const place = await mkdtemp(join(tmpdir(), 'disk-'));
  t.after(() => rm(place, { recursive: true, force: true }));
  return {
    disk: realDisk, place, now: () => 1_766_800_000_000, ages: (path, at) => utimes(path, new Date(at), new Date(at)), lays: (path, some) => writeFile(path, some), packed: (some) => gzipSync(some),
    async finds(path) { try { return { text: await readFile(path, 'utf8'), runs: ((await stat(path)).mode & 0o100) !== 0 }; } catch { return null; } },
  };
});
