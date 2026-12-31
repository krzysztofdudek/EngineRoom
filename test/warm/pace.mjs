// How much slower than a calm computer this one is just now, for tests that start programs and write to the disk. test/measure.mjs counts
// processor time, and these wait for the system most of the time, so this counts by the clock.
import { spawn } from 'node:child_process';
import { mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** What the piece took on a calm computer with Linux when the limit in test/real.mjs was set. A change to the piece changes it. */
const PIECE_MS = 40;
const EVERY_MS = 1_000;
/** Beyond this a limit would no longer end anything. */
const MOST = 10;

/** Starts Git four times, one after the other, and has the disk take a small file for good each time. */
export async function piece(folder) {
  const from = performance.now();
  for (let nth = 0; nth < 4; nth += 1) {
    await new Promise((resolve, reject) => { spawn('git', ['--version'], { stdio: 'ignore' }).once('error', reject).once('close', resolve); });
    const file = await open(join(folder, `${nth}`), 'w');
    try { await file.write('x'.repeat(5_000)); await file.sync(); } finally { await file.close(); }
  }
  return performance.now() - from;
}

/** Goes on measuring until `ends`. `now`: 1 on a calm computer, 3 where the same work takes three times as long. */
export async function pace() {
  const folder = await mkdtemp(join(tmpdir(), 'pace-'));
  let [last, began, isOver, wakes] = [await piece(folder), null, false, () => {}];
  const goes = (async () => {
    while (!isOver) {
      await new Promise((resolve) => { wakes = resolve; setTimeout(resolve, EVERY_MS); });
      if (isOver) return;
      began = performance.now();
      last = await piece(folder);
      began = null;
    }
  })();
  return {
    // One that is not over yet says already that it takes long.
    now: () => Math.min(MOST, Math.max(1, last / PIECE_MS, began === null ? 0 : (performance.now() - began) / PIECE_MS)),
    async ends() { isOver = true; wakes(); await goes; await rm(folder, { recursive: true, force: true }); },
  };
}
