// Whose job it is, when neither the words nor the variables say it and a program of the person can.
import assert from 'node:assert/strict';
import test from 'node:test';
import { types, type Evening } from '../../../sim/things/typing.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isCommandWord, isWholePath } from '../../../src/shared/domain/texts.ts';
import { ownOf } from '../../../src/words/offers.ts';

const PROGRAM = [given(isWholePath, '/home/alice/bin/who-types'), given(isCommandWord, '--short')] as const;
const FOLDER = given(isWholePath, '/Users/alice/tidebook');
const JOB = ['cpu', '--system', 'any', '--', 'npm', 'test'];
const DONE: Evening = { says: [{ ends: 'no answer' }], does: { exit: 0 } };
const asks = (tells: NonNullable<Evening['who']>['tells'], line: readonly string[] = JOB, more: Evening = {}) => types(line, { ...DONE, who: { words: PROGRAM, tells }, ...more });
const titleOf = async (tells: string) => (await asks(tells)).handed[0]?.typed.title;

test('a job without a name asks the program, for the processor, the card and the own folder', async () => {
  for (const line of [JOB, ['--here', ...JOB], ['gpu', '--', 'npm', 'test']]) {
    const { askedWho, handed } = await asks('Tides page\n', line);
    assert.deepEqual([askedWho, handed.map(({ typed }) => typed.title)], [[PROGRAM], ['Tides page']], line.join(' '));
  }
});
test('a name that was said is not asked for, and nothing but a job asks', async () => {
  const said = await asks('Tides page', ['cpu', '--as', 'Till', ...JOB.slice(1)]);
  assert.deepEqual([said.askedWho, said.handed[0]?.typed.title], [[], 'Till']);
  const known = await asks('Tides page', JOB, { own: ownOf({ LEASE_WHO: 'Till' }, FOLDER) });
  assert.deepEqual([known.askedWho, known.handed[0]?.typed.title], [[], 'Till']);
  assert.deepEqual((await asks('Tides page', JOB, { own: ownOf({ LEASE_RUN: 'r1' }, FOLDER) })).askedWho, [], 'inside a job');
  for (const line of [['help'], ['cancel', '412'], ['cpu', '--sytem', 'any', '--', 'npm', 'test'], ['project', 'try', '--', 'npm', 'test']]) assert.deepEqual((await asks('Tides page', line, { form: '{"groups":[]}' })).askedWho, [], line.join(' '));
  const none = await types(JOB, DONE);
  assert.deepEqual([none.askedWho, none.handed[0]?.typed.title], [[], null]);
});
test('the first line is the name, clean and no longer than a name may be', async () => {
  assert.equal(await titleOf('  Tides\t \u001b page \r\nand more\n'), 'Tides page');
  assert.equal(await titleOf('x'.repeat(300)), 'x'.repeat(200));
  assert.equal(await titleOf(`${'x'.repeat(199)}\u{1f30a}`), `${'x'.repeat(199)}\ufffd`);
  for (const nothing of ['', '\nTides page', ' \t\n']) assert.equal(await titleOf(nothing), null, JSON.stringify(nothing));
});
test('a program that fails leaves the job without a name, and nothing is said of it', async () => {
  const [bare, failed] = [await types(JOB, DONE), await asks('could not ask')];
  assert.deepEqual([failed.handed[0]?.typed.title, failed.took, failed.screen.shown], [null, 0, bare.screen.shown]);
});
test('a program that is too slow holds a job for a second in all, and is ended', async () => {
  const { handed, took, cutShort } = await asks('never');
  assert.deepEqual([handed[0]?.typed.title, took, cutShort], [null, 1_000, 1]);
  assert.equal((await asks('never', JOB, { codeTakes: 700 })).took, 1_000, 'it is asked while the code is looked at');
});
test('whoever refuses or cuts the command ends the program too', async () => {
  const refused = await asks('never', JOB, { picture: { refused: 'gone' } as never });
  assert.deepEqual([refused.took, refused.cutShort, refused.handed], [0, 1, []]);
  const cut = await asks('never', JOB, { then: [{ at: 300, does: (screen) => screen.cuts('SIGINT') }] });
  assert.deepEqual([cut.exit, cut.took, cut.cutShort, cut.handed], [130, 300, 1, []]);
});
