import assert from 'node:assert/strict';
import test from 'node:test';
import { onDay, types } from '../../../sim/things/typing.ts';
import type { Kept, Noted } from '../../../src/guard/offers.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isWholePath } from '../../../src/shared/domain/texts.ts';

const ENDED: Noted = { at: onDay('10:02'), words: ['npm', 'test'] as never, cut: false, folder: given(isWholePath, '/Users/alice/tidebook'), seconds: 62, ended: true, system: null };
const says = async (words: string, kept: Partial<Kept> | string = {}) => { const { screen, exit } = await types(words.split(' '), { form: typeof kept === 'string' ? kept : JSON.stringify({ form: 1, how: null, noted: [], ...kept }) }); return { shown: screen.shown, exit }; };

test('it says whether it is on and what it has ended', async () => {
  assert.deepEqual(await says('guard'), { shown: 'lease: the guard is off. With lease guard on this computer ends heavy work beside the queue\n', exit: 0 });
  const { shown, exit } = await says('guard on', { how: 'on', noted: [ENDED, { ...ENDED, ended: false, system: 'linux', words: ['node', '--test', 'a b.ts', "it's\n"] as never }, { ...ENDED, cut: true, words: ['pytest', 'x'.repeat(200)] as never }] });
  const lines = shown.split('\n');
  assert.equal(exit, 0);
  assert.match(lines[0] ?? '', /^lease: the guard is on: it ends a test run, a build or a check that an agent has started/);
  assert.match(lines[1] ?? '', /^at 10:02 in ~\/tidebook: this command was ended \(npm test\)\. It used 60 seconds .* from the root of the repository: {2}lease cpu -- npm test$/);
  assert.match(lines[2] ?? '', / this command would have been ended .*lease cpu --system linux -- node --test 'a b\.ts' 'it'\\''s\?'$/);
  assert.match(lines[3] ?? '', /\(pytest x{93}\.\.\.\).*lease cpu -- <the whole command>$/);
  assert.match(lines[4] ?? '', /^lease: red results .* look at git status/);
});
test('it takes on, off and --only-says, and nothing else', async () => {
  assert.match((await says('guard on --only-says', { how: 'only-says' })).shown, /only notes what it would end/);
  for (const words of ['guard off --only-says', 'guard maybe', 'guard on --now']) assert.deepEqual(await says(words), { shown: 'lease: lease guard [on [--only-says]|off]. Nothing ran\n', exit: 2 }, words);
  assert.match((await says('guard off', 'no answer')).shown, /does not answer/);
});
