import { inventedBytes, lookedAt } from '../../../sim/things/bytes.ts';
import { storeOf } from '../../../sim/things/disk.ts';
import { newDisk, type Run } from '../../../sim/things/line.ts';
import { flat } from '../../../sim/world.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isFileName, type Bytes } from '../../../src/shared/domain/texts.ts';
import { keeping } from '../../driver/keeping.ts';

/** `comes` of `size` bytes, and then the connection is gone. */
const broken = (comes: number, size: number): Bytes => ({ size, async *pieces() { yield* inventedBytes(1, comes).pieces(); if (comes < size) yield 'gone'; } });

keeping('invented', async () => {
  const run = newDisk().runs[0] as Run;
  const store = storeOf(run);
  return {
    output: async (printed) => store.output(printed),
    cut: async (at) => store.cut(at),
    file: async (file) => store.file(file, await lookedAt(1, file.bytes)),
    powerCut: async () => {},
    async loses(bytes) { const last = run.output.pop(); if (last) run.output.push({ ...last, bytes: last.bytes.subarray(0, -bytes) }); },
    lies: async () => ({ output: new TextDecoder().decode(flat(run.output).bytes), files: [...run.files.keys()] }),
  };
}, (name, comes, size) => ({ name: given(isFileName, name), length: size, runs: false, bytes: broken(comes, size) }));
