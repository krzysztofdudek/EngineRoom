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
  const { exit, screen } = await types(WORDS, { says: [{ what: 'kept', number: '418' }, begun('418', { shares: 8 }), share(3, 'Anvil', 130, true), { prints: 'not ok 7\n' }, share(1, 'Gable', 61, false), { prints: 'ok\n' }, over('418', { exit: 1, shares: { n: 8, ks: ALL, red: [3, 5], not_run: [] } })] });
  assert.equal(exit, 1);
  assert.match(screen.shown, /^lease: job 418 runs in 8 shares, on commit 3f9c21d8 of main with 2 uncommitted files, /m);
  assert.match(screen.shown, /^lease: share 3 of 8, on Anvil, 2 min 10 s, red\nnot ok 7\nlease: share 1 of 8, on Gable, 1 min 1 s, green\nok\n/m);
  assert.match(screen.shown, /^lease: job 418 failed \(exit 1\)\. Red: shares 3 and 5 of 8\. To run only what was red once more: lease --red 418$/m);
});
test('a green one ends with one line, and a single red share is named as one', async () => {
  const green = await types(WORDS, { says: [begun('418', { shares: 8 }), over('418', { shares: { n: 8, ks: ALL, red: [], not_run: [] } })] });
  assert.match(green.screen.shown, /^lease: job 418 ran in 8 shares$/m);
  assert.equal(green.exit, 0);
  const red = await types(WORDS, { says: [begun('418', { shares: 2 }), over('418', { exit: 2, shares: { n: 8, ks: [3, 5], red: [5], not_run: [] } })] });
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
    ['no-result', 'lease: job 418 did not run to its end, so nobody knows what is red in it. Type the command again. Nothing ran'],
    ['words-not-kept', 'lease: the words of job 418 were not kept, because they looked as if they held a password, or because an older Engine Room took them. Type the command again. Nothing ran'],
  ] as const) {
    const { screen, handed, exit } = await types(['--red', '418'], { repeats: { refused } });
    assert.deepEqual([screen.shown.trimEnd(), handed.length, exit === 0], [line, 0, false]);
  }
  assert.match((await types(['--red'])).screen.shown, /lease --red <number of the job>/);
});

const last = async (more: Parameters<typeof over>[1]) => { const { screen, exit } = await types(WORDS, { says: [begun('418', { shares: 3 }), over('418', more)] }); return [screen.shown.trimEnd().split('\n').at(-1), exit]; };
const NO_RUN = { how: 'did-not-run', exit: null, elsewhere: false } as const;
test('shares that did not run are named in the last line, beside red ones and alone', async () => {
  const shares = (red: readonly number[], not_run: readonly number[]) => ({ n: 3, ks: [1, 2, 3], red, not_run });
  assert.deepEqual(await last({ exit: 1, shares: shares([1], [2]) }), ['lease: job 418 failed (exit 1). Red: share 1 of 3. Did not run: share 2. To run only these once more: lease --red 418', 1]);
  const [line, exit] = await last({ ...NO_RUN, why: 'lost-twice', shares: shares([], [2, 3]) });
  assert.deepEqual([line, exit === 0], ['lease: share 2 of job 418 can never run: Anvil has lost it twice, and no other computer can run it. Did not run: shares 2 and 3 of 3. To run only what did not run once more: lease --red 418', false]);
});
test('a job whose code or copy got to no computer says how often, why, and what to do', async () => {
  const does = 'No other computer can run it. Type it again, or run it in your own folder: lease --here cpu -- <command>';
  assert.equal((await last({ ...NO_RUN, why: 'lost-twice', in_vain: { how: 'no-code', times: 4 } }))[0], `lease: job 418 was started 4 times, and each time its code did not get to the computer. ${does}`);
  assert.equal((await last({ ...NO_RUN, why: 'lost-twice', in_vain: { how: 'no-room', times: 4 } }))[0], `lease: job 418 was started 4 times, and each time there was no room for its copy. ${does}`);
  assert.equal((await last({ ...NO_RUN, why: 'lost-twice', in_vain: { how: 'no-room', times: 2 }, shares: { n: 3, ks: [1, 2, 3], red: [], not_run: [2] } }))[0],
    'lease: share 2 of job 418 was started 2 times, and each time there was no room for its copy. No other computer can run it. Did not run: share 2 of 3. To run only what did not run once more: lease --red 418');
});
test('files of some shares that stayed behind are told beside the folder of the others', async () => {
  const files = { count: 4, folder: given(isWholePath, '/Users/alice/results/418'), behind: 'no-room' } as const;
  const { screen } = await types(WORDS, { says: [begun('418', { shares: 3 }), over('418', { files, shares: { n: 3, ks: [1, 2, 3], red: [], not_run: [] } })] });
  assert.match(screen.shown, /^lease: the files it brought back are in \/Users\/alice\/results\/418\nlease: the files of some shares of job 418 did not come back, because the disk there is full\. The result stands$/m);
});
test('when some shares did not run the command still says where the files of the others are', async () => {
  const { screen } = await types(WORDS, { says: [begun('418', { shares: 3 }), over('418', { ...NO_RUN, why: 'lost-twice', files: { count: 4, folder: given(isWholePath, '/Users/alice/results/418') }, shares: { n: 3, ks: [1, 2, 3], red: [], not_run: [2] } })] });
  assert.match(screen.shown, /^lease: the files it brought back are in \/Users\/alice\/results\/418\nlease: share 2 of job 418 can never run: .*$/m);
});
