// The file that a program names in LEASE_RESULT, and reads when its command has ended.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LONE, nameOf, PICTURE, types, wasOf, type Evening } from '../../../sim/things/typing.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isWholePath } from '../../../src/shared/domain/texts.ts';
import { ownOf } from '../../../src/words/offers.ts';
import { begun, over, WORDS } from '../../driver/evening.ts';

const [FOLDER, FILE] = [given(isWholePath, '/Users/alice/tidebook'), '/Users/alice/tidebook/end.json'];
const own = ownOf({ LEASE_RESULT: 'end.json' }, FOLDER);
const NOTHING = { form: 1, job: null, exit: null, computer: null, result_of: null, commit: null, uncommitted: null, tree: null };
const CODE = { commit: PICTURE.commit, uncommitted: 2, tree: PICTURE.tree };
async function reads(line: readonly string[], evening: Evening) {
  const { exit, results } = await types(line, { own, ...evening });
  assert.ok([...results.keys()].every((file) => file === FILE));
  const text = results.get(FILE);
  return { exit, says: text === undefined ? undefined : JSON.parse(text) as unknown };
}

test('the file lies where it was named, seen from the folder', () => {
  const at = (LEASE_RESULT: string) => ownOf({ LEASE_RESULT }, FOLDER).result;
  assert.deepEqual(['end.json', './end.json', '../end.json', '/tmp/end.json', ''].map(at), [FILE, FILE, '/Users/alice/end.json', '/tmp/end.json', null]);
});
test('it says how a job ended and on which code', async () => {
  assert.deepEqual(await reads(WORDS, { says: [begun('412'), over('412')] }), { exit: 0, says: { form: 1, job: '412', how: 'ran', exit: 0, computer: 'Anvil', result_of: null, ...CODE } });
  assert.deepEqual(await reads(WORDS, { says: [over('421', { result_of: nameOf('412') })] }), { exit: 0, says: { form: 1, job: '421', how: 'ran', exit: 0, computer: 'Anvil', result_of: '412', ...CODE } });
  assert.deepEqual(await reads(WORDS, { says: [begun('433'), over('433', { how: 'hung', exit: null })] }), { exit: 124, says: { form: 1, job: '433', how: 'hung', exit: null, computer: 'Anvil', result_of: null, ...CODE } });
  const later = { ...wasOf(PICTURE), changed: 0 };
  assert.deepEqual(await reads(['wait', '412'], { says: [begun('412', { code: later }), over('412')] }), { exit: 0, says: { form: 1, job: '412', how: 'ran', exit: 0, computer: 'Anvil', result_of: null, ...CODE, uncommitted: 0 } });
});
test('a job that was ended for a full disk says in one sentence whose disk it was', async () => {
  for (const [how, on, disk] of [['full-disk', nameOf('Anvil'), 'Anvil'], ['full-disk', null, 'this computer'], ['full-queue', nameOf('Anvil'), 'the computer that keeps the queue']] as const) {
    const evening: Evening = { says: [begun('412'), over('412', { how, exit: null, on })] };
    const { exit, screen } = await types(WORDS, evening);
    assert.equal(exit, 124);
    assert.ok(screen.err.endsWith(`\nlease: the job was ended, because the disk of ${disk} is almost full and has no room for more of its output. Make room there, or let the command print less\nlease: job 412 was ended on ${on ?? 'this computer'}\n`), screen.err);
    assert.deepEqual((await reads(WORDS, evening)).says, { form: 1, job: '412', how: 'short-disk', exit: null, computer: on, result_of: null, ...CODE });
  }
});
test('a job that was ended as a last resort says how little was left, what it held and what to do', async () => {
  const last_resort = { memory_free_mb: 2_210, disk_free_mb: 11_400, held_mb: 53_700 };
  for (const [mine, on, its, front] of [[undefined, nameOf('Anvil'), last_resort, 'Anvil had only 2 GB of memory and 11 GB'], [LONE, nameOf('Heron'), { ...last_resort, memory_free_mb: 900 }, 'this computer had less than 1 GB of memory and 11 GB']] as const) {
    const evening: Evening = { ...mine && { mine }, says: [begun('412'), over('412', { how: 'full-disk', exit: 143, on, elsewhere: false, last_resort: its })] };
    const { exit, screen } = await types(WORDS, evening);
    assert.equal(exit, 124);
    assert.match(screen.err, new RegExp(`\\nlease: the job was ended as a last resort, because ${front} of its disk left\\. It held 52 GB of memory\\. Type it again when more is free there, or make it smaller\\nlease: job 412 was ended on `));
    assert.doesNotMatch(screen.err, /almost full/);
    assert.partialDeepStrictEqual((await reads(WORDS, evening)).says, { how: 'short-disk', exit: 143, last_resort: its });
  }
});
test('on a laptop alone the disk is that of this computer, also when the job ran under its name', async () => {
  const { screen } = await types(WORDS, { mine: LONE, says: [begun('1'), over('1', { how: 'full-disk', exit: null, on: nameOf('Heron'), elsewhere: false })] });
  assert.match(screen.err, /because the disk of this computer is almost full and .*\nlease: job 1 was ended on this computer\n$/);
});
test('it says that nothing ran', async () => {
  const REFUSED = { exit: 2, says: { ...NOTHING, how: 'refused' } };
  assert.deepEqual(await reads(['cpu', '--on', 'Anvil', '--', 'x'], {}), REFUSED);
  assert.deepEqual(await reads(WORDS, { found: { refused: 'no-files' } }), REFUSED);
  assert.deepEqual(await reads(WORDS, { says: [{ ends: { refused: 'stays-home' } }] }), REFUSED);
});
test('it says how a command ended that ran without a queue', async () => {
  assert.deepEqual(await reads(WORDS, { own: { ...own, inside: true }, does: { exit: 4 } }), { exit: 4, says: { ...NOTHING, how: 'ran', exit: 4 } });
});
test('whoever has not seen the end leaves no file', async () => {
  assert.deepEqual(await reads(WORDS, { says: [begun('412')], then: [{ at: 50, does: (screen) => screen.cuts('SIGTERM') }] }), { exit: 143, says: undefined });
  assert.deepEqual(await reads(['wait', '412', '--max', '1m'], { says: [begun('412')] }), { exit: 75, says: undefined });
});
test('a file that cannot be written changes nothing about the job', async () => {
  const { exit, screen } = await types(WORDS, { own: ownOf({ LEASE_RESULT: '/nowhere/end.json' }, FOLDER), says: [begun('412'), over('412', { exit: 3 })] });
  assert.equal(exit, 3);
  assert.match(screen.err, /^lease: how it ended could not be written to \/nowhere\/end\.json, the file that LEASE_RESULT names$/m);
});
