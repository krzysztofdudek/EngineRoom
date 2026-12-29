// A worker of its own that lays one copy, or that begins one run and stays, or that lays a copy in the folder of its run and stays.
// Whoever has started it ends it in the middle.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { copiesIn } from '../../src/run/adapters/copy/git.ts';
import { realClock } from '../../src/shared/adapters/clock/node.ts';
import type { Mark } from '../../src/shared/domain/texts.ts';

const [, , home = '', name = '', what, sent, alone] = process.argv;
const [side, run] = [copiesIn(home, realClock), name as Mark];
if (what) await side.lay(run, JSON.parse(what)); else {
  const begun = await side.begin(run, alone !== undefined);
  if (typeof begun === 'object' && sent && alone) {
    const lays = JSON.parse(alone);
    await side.gather(run, { size: (await stat(sent)).size, pieces: () => createReadStream(sent) });
    const how = [await side.take(run, lays.code), await side.mayHaveContainers(run), await side.lay(run, { ...lays, tmp: begun.tmp })];
    if (typeof how[2] === 'string') throw new Error(`nothing was laid: ${how}`);
  }
  process.stdout.write(typeof begun === 'string' ? begun : begun.tmp);
  setInterval(() => {}, 60_000);
}
