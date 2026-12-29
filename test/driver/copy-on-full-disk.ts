// The real side on a disk of its own that is soon full. Whoever starts it has mounted that disk as the folder for what is temporary.
import { rm, writeFile } from 'node:fs/promises';
import type { TestContext } from 'node:test';
import { copiesIn } from '../../src/run/adapters/copy/git.ts';
import { onDisk, onFullDisk, putAway } from './copies.ts';

const afters: (() => Promise<void>)[] = [];
const computer = await onDisk({ after: (what: () => Promise<void>) => { afters.push(what); } } as unknown as TestContext, copiesIn);
const heard = await onFullDisk(computer, async () => {
  for (const [at, size] of [100_000, 1_000, 1].entries()) for (let more = 0; ; more += 1) {
    const path = `${computer.home}/fills-${at}-${more}`;
    try { await writeFile(path, Buffer.alloc(size, 1)); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOSPC') throw error; await rm(path, { force: true }); break; }
  }
});
for (const does of afters) await does();
await putAway();
process.stdout.write(JSON.stringify(heard));
