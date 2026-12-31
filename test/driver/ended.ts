// Jobs that have ended, as the record keeps them.
import { isCommandWord, isMark } from '../../src/shared/domain/texts.ts';
import type { Ended, Known } from '../../src/telling/domain/ended.ts';
import { given } from '../../sim/worlds/one-job.ts';
import { at, COMMAND, name, TREE } from './alice.ts';

export const KNOWN: Known = {
  area: name('Own work'), outside: 'counts', mark: given(isMark, 'm4k2x8s1'), project: name('brook/tidebook'), command: given(isCommandWord, 'npm test'), what: null, title: name('Tides page'),
  system: 'any', landing: true, folder: COMMAND, thread: COMMAND, loose: false, typedOn: name('Heron'), limitMinutes: 30, needs: [name('node')], expectedSeconds: 131,
  waited: [
    { why: 'nobody-can', seconds: 40, on: null, nobody: [{ on: name('Anvil'), why: 'silent' }, { on: name('Heron'), why: 'lacks' }] },
    { why: 'no-free-cores', seconds: 20, on: name('Anvil') },
  ],
  runs: [
    { run: given(isMark, 'r1p5s8w2'), on: name('Heron'), givenAt: at('10:01:00'), begunAt: null, endedAt: at('10:02:00'), cores: 2, endedBy: 'computer-silent' },
    { run: given(isMark, 'r1p5s8w3'), on: name('Anvil'), givenAt: at('10:02:20'), begunAt: at('10:02:25'), endedAt: at('10:04:30'), cores: 4, endedBy: 'itself' },
  ],
  coresTold: 4, coresUsed: 3.2, cpuSeconds: 400, memoryMb: 1_800, how: 'ran', exit: 1, because: null, stays: null, hereAfterFence: false,
  fromMemory: null, runsWith: null, tree: TREE, commandSum: COMMAND,
};
export const ended = (job: number, endedAt: string, known: Partial<Known> | null = {}): Ended =>
  ({ job, coresSetAside: 4, typedAt: at('10:00:00'), startedAt: at('10:02:25'), endedAt: at(endedAt), known: known && { ...KNOWN, ...known } });
/** Work that never left its computer. */
export const AT_HOME = ended(413, '10:05:00', null);
