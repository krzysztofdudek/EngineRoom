// A job in shares as whoever typed it sees it: one number, one line for each share, one result, and one line to repeat what was red.
import assert from 'node:assert/strict';
import test from 'node:test';
import { written } from '../../../src/shared/domain/noted.ts';
import { isCommandWord, isWholePath } from '../../../src/shared/domain/texts.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { nameOf, types, type Says } from '../../../sim/things/typing.ts';
import { begun, over, WORDS } from '../../driver/evening.ts';

const share = (k: number, on: string, seconds: number, red: boolean): Says => ({ prints: new TextDecoder().decode(written({ note: 'share', k, n: 8, on: nameOf(on), seconds, red })), from: 'programs' });
const ALL = [1, 2, 3, 4, 5, 6, 7, 8];
const LINE = given(isCommandWord, 'npm');
const repeats = { words: ['cpu', '--minutes', '40', '--', 'npm', 'test'].map((one) => given(isCommandWord, one)), folder: given(isWholePath, '/Users/alice/harbour'), only: { n: 8, ks: [3, 5] } };

test('a job in shares says so once, each share stands under its line, and the end names the red ones and the one line that repeats them', async () => {
  const { exit, screen } = await types(WORDS, { says: [{ what: 'kept', number: '418' }, begun('418', { shares: 8 }), share(3, 'Anvil', 130, true), { prints: 'not ok 7\n' }, share(1, 'Gable', 61, false), { prints: 'ok\n' }, over('418', { exit: 1, shares: { n: 8, ks: ALL, red: [3, 5] } })] });
  assert.equal(exit, 1);
  assert.match(screen.shown, /^lease: job 418 runs in 8 shares, on commit 3f9c21d8 of main with 2 uncommitted files, /m);
  assert.match(screen.shown, /^lease: share 3 of 8, on Anvil, 2 min 10 s, red\nnot ok 7\nlease: share 1 of 8, on Gable, 1 min 1 s, green\nok\n/m);
  assert.match(screen.shown, /^lease: job 418 failed \(exit 1\)\. Red: shares 3 and 5 of 8\. To run only what was red once more: lease --red 418$/m);
});
test('a green one ends with one line, and a single red share is named as one', async () => {
  const green = await types(WORDS, { says: [begun('418', { shares: 8 }), over('418', { shares: { n: 8, ks: ALL, red: [] } })] });
  assert.match(green.screen.shown, /^lease: job 418 ran in 8 shares$/m);
  assert.equal(green.exit, 0);
  const red = await types(WORDS, { says: [begun('418', { shares: 2 }), over('418', { exit: 2, shares: { n: 8, ks: [3, 5], red: [5] } })] });
  assert.match(red.screen.shown, /^lease: job 418 runs in 2 shares/m);
  assert.match(red.screen.shown, /^lease: job 418 failed \(exit 2\)\. Red: share 5 of 8\. /m);
});
test('lease --red types once more what was typed in that folder, and names the shares that were red', async () => {
  const { handed: [job], asked, words } = await types(['--red', '418'], { repeats, says: [over('419')] });
  assert.deepEqual(asked, [{ number: '418' }]);
  assert.deepEqual([job?.typed.only, job?.typed.folder, job?.typed.words, words], [{ n: 8, ks: [3, 5] }, '/Users/alice/harbour', repeats.words, [[LINE, 'test']]]);
  const whole = await types(['--red', '418'], { repeats: { ...repeats, only: null }, says: [over('419')] });
  assert.equal(whole.handed[0]?.typed.only, undefined);
});
test('what cannot be repeated says why, and that nothing ran', async () => {
  for (const [refused, line] of [
    ['not-over', 'lease: job 418 is not over, so nobody knows yet all that is red in it. Nothing ran'],
    ['nothing-red', 'lease: nothing was red in job 418. Nothing ran'],
    ['words-not-kept', 'lease: the words of job 418 were not kept, because they looked as if they held a password, or because an older Engine Room took them. Type the command again. Nothing ran'],
  ] as const) {
    const { screen, handed, exit } = await types(['--red', '418'], { repeats: { refused } });
    assert.deepEqual([screen.shown.trimEnd(), handed.length, exit === 0], [line, 0, false]);
  }
  assert.match((await types(['--red'])).screen.shown, /lease --red <number of the job>/);
});
