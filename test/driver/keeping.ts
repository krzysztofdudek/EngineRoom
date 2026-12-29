// What passage/offers.ts asks of whoever keeps the output and the files of a run. The invented disk passes it, and the real one has to.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Files, From } from '../../src/passage/offers.ts';

export type Kept = {
  output(printed: { readonly from: From; readonly bytes: Uint8Array }): Promise<'kept' | 'not kept'>;
  cut(at: number): Promise<'kept' | 'not kept' | 'lacks'>;
  file(file: Files): Promise<'kept' | 'not kept'>;
  /** The computer loses its power and starts again. Nothing that was not on the disk is there any more. */
  powerCut(): Promise<void>;
  /** Loses the last bytes of the output, as a disk does that has promised too much. */
  loses(bytes: number): Promise<void>;
  /** What lies there: the output as text, and the names of files, those too that are there in part. */
  lies(): Promise<{ readonly output: string; readonly files: readonly string[] }>;
};

export function keeping(side: string, open: () => Promise<Kept>, file: (name: string, comes: number, size: number) => Files) {
  const piece = (text: string) => ({ from: 'out' as const, bytes: new TextEncoder().encode(text) });
  test(`${side} disk: output that is kept outlives a power cut`, async () => {
    const disk = await open();
    for (const text of ['one\n', 'two\n']) assert.equal(await disk.output(piece(text)), 'kept');
    await disk.powerCut();
    assert.equal((await disk.lies()).output, 'one\ntwo\n');
  });
  test(`${side} disk: a cut leaves so many bytes, and goes on from there`, async () => {
    const disk = await open();
    for (const text of ['one\n', 'two\n']) await disk.output(piece(text));
    assert.equal(await disk.cut(8), 'kept');
    assert.equal(await disk.cut(6), 'kept');
    await disk.powerCut();
    assert.equal((await disk.lies()).output, 'one\ntw');
    await disk.output(piece('elve'));
    assert.equal((await disk.lies()).output, 'one\ntwelve');
    assert.equal(await disk.cut(0), 'kept');
    assert.equal((await disk.lies()).output, '');
  });
  test(`${side} disk: an output that is shorter than the cut is not whole, and nobody fills it up`, async () => {
    const disk = await open();
    await disk.output(piece('one\ntwo\n'));
    await disk.loses(1);
    assert.equal(await disk.cut(8), 'lacks');
    assert.equal((await disk.lies()).output, 'one\ntwo');
    assert.equal(await disk.cut(7), 'kept');
  });
  test(`${side} disk: a file that breaks off leaves nothing behind, and one that is kept stays`, async () => {
    const disk = await open();
    assert.equal(await disk.file(file('report/1.html', 40, 90)), 'not kept');
    assert.deepEqual((await disk.lies()).files, []);
    assert.equal(await disk.file(file('report/1.html', 90, 90)), 'kept');
    assert.equal(await disk.file(file('$TMPDIR/report/1.html', 90, 90)), 'kept');
    await disk.powerCut();
    assert.deepEqual([...(await disk.lies()).files].sort(), ['$TMPDIR/report/1.html', 'report/1.html'], 'the two of one name are kept apart');
  });
}
