// A job in the own folder in which a command has started the receiver. Its worker is started with the folder of the doors and its own door as its last
// words, and starts the receiver, which has the job ended and says what it finds afterwards.
import { spawn } from 'node:child_process';
import { basename } from 'node:path';
import { given } from '../../sim/worlds/one-job.ts';
import { startsOnMac } from '../../src/run/adapters/starts/macos.ts';
import { realClock } from '../../src/shared/adapters/clock/node.ts';
import { isMark } from '../../src/shared/domain/texts.ts';
import { TRIAL } from './system.ts';

const [, file = '', folder = '', what = ''] = process.argv;
if (what.startsWith('/')) {
  spawn(process.execPath, [file, folder, basename(what, '.waits')], { stdio: ['ignore', 'inherit', 'inherit'], detached: true });
  process.stdin.resume();
} else {
  const job = given(isMark, what);
  const starts = startsOnMac({ number: process.getuid?.() ?? 0, own: {}, worker: [], folder, log: `${folder}/log`, fresh: () => 'x', endOf: () => { throw new Error('nobody comes'); }, clock: realClock, kind: TRIAL });
  const [before, how, after] = [await starts.runs(job), await starts.end(job), await starts.runs(job)];
  process.stdout.write(`${JSON.stringify([before, how, after])}\n`, () => process.exit(0));
}
