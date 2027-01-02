// `--here`: what the command finds out for the line, and what it says when the line does not take it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FOUND, LONE, nameOf, SEVERAL, types, type Evening } from '../../../sim/things/typing.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import type { Refused } from '../../../src/code/offers.ts';
import { isMark, isWholePath } from '../../../src/shared/domain/texts.ts';
import { cannotBeJob } from '../../../src/words/domain/here.ts';
import { shownOf, wholeOf } from '../../../src/words/domain/typed.ts';
import { ownOf, say } from '../../../src/words/offers.ts';
import { over, WORDS } from '../../driver/evening.ts';

const [FOLDER, PATH] = [given(isWholePath, '/Users/alice/tidebook'), given(isWholePath, '/Users/alice/Notes/compare.js')];
const HERE = ['--here', ...WORDS];
const inFolder = { ...FOUND, runs: 'asked', settings: null } as const;
const REFUSED: { readonly [K in Refused['refused']]: Extract<Refused, { refused: K }> | Refused } = {
  'settings-wrong': { refused: 'settings-wrong', file: PATH, wrong: [] }, 'no-system': { refused: 'no-system' }, 'command-in-a-container': { refused: 'command-in-a-container' }, stays: { refused: 'stays' },
  'too-large': { refused: 'too-large' }, 'no-room': { refused: 'no-room' }, gone: { refused: 'gone' }, 'no-files': { refused: 'no-files' }, 'no-command': { refused: 'no-command' }, 'long-words': { refused: 'long-words' },
  'runs-nowhere': { refused: 'runs-nowhere', project: FOUND.project, stays: { why: 'stays' } as Extract<Refused, { refused: 'runs-nowhere' }>['stays'], here: 'runs-none' },
  'another-system': { refused: 'another-system', needs: 'linux', asked: 'macos' }, 'acts-outside': { refused: 'acts-outside', words: nameOf('git push') },
  'nobody-gets-it': { refused: 'nobody-gets-it', path: PATH }, 'not-there': { refused: 'not-there', path: PATH }, 'large-file': { refused: 'large-file', path: PATH }, 'not-one-job': { refused: 'not-one-job', path: PATH },
  'cannot-read': { refused: 'cannot-read', path: PATH }, 'names-a-place': { refused: 'names-a-place', path: PATH }, 'way-takes-nothing': { refused: 'way-takes-nothing', path: PATH }, 'still-changes': { refused: 'still-changes', names: [] }, 'changed-inside': { refused: 'changed-inside', names: [] },
  'could-not-ask': { refused: 'could-not-ask', what: 'git' },
};

test('whatever a line of lease sends to --here cannot be a job, and nothing else', () => {
  for (const why of Object.values(REFUSED)) for (const mine of [SEVERAL, LONE]) {
    assert.equal(cannotBeJob(why), say({ say: 'refused', why, mine, project: null }).includes('--here'), why.refused);
  }
});
test('the line hears whether the command could have been a job', async () => {
  const typed = async (asJob?: Evening['asJob'], line = HERE, found: Evening['found'] = inFolder) => (await types(line, { found, ...asJob && { asJob }, says: [over('430')] })).handed[0]?.typed.no_job;
  assert.equal(await typed(), false);
  assert.equal(await typed(REFUSED['nobody-gets-it']), true);
  assert.equal(await typed(REFUSED['cannot-read']), false);
  assert.equal(await typed(REFUSED['nobody-gets-it'], WORDS, FOUND), false);
});
test('design: part 6, --here for what neither failed nor cannot be a job', async () => {
  const { exit, screen, results } = await types(HERE, { found: inFolder, own: ownOf({ LEASE_RESULT: 'end.json' }, FOLDER), says: [{ what: 'kept', number: '430' }, { ends: { refused: 'not-for-here' } }] });
  assert.equal(exit, 2);
  assert.equal(screen.err, 'lease: --here is for repeating what has just failed as a job, and for what cannot be a job; this is neither. Without --here it runs on a copy of your code. Nothing ran\n');
  const refused = await types(['cpu'], { own: ownOf({ LEASE_RESULT: 'end.json' }, FOLDER) });
  assert.deepEqual([...results.values()], [...refused.results.values()], 'the file says the same as for every command that was refused');
  assert.equal(results.size, 1);
});
test('all that one agent types has the same mark, and a person has none', async () => {
  const session = (variables: Readonly<Record<string, string>>) => ownOf(variables, FOLDER).session;
  for (const name of ['CLAUDE_CODE_SESSION_ID', 'CODEX_THREAD_ID', 'COPILOT_AGENT_SESSION_ID']) assert.equal(session({ [name]: 'a-session' }), 'a-session', name);
  assert.deepEqual([session({}), session({ CLAUDE_CODE_SESSION_ID: '' })], [null, null]);
  const agent = given(isMark, 'cc33');
  assert.equal((await types(WORDS, { agent, says: [over('412')] })).handed[0]?.typed.agent, agent);
});
test('a command in which something looks like a password is told to nobody', () => {
  assert.equal(wholeOf(['curl', '-H', 'Authorization: Bearer 0123456789abcdef0123', 'https://example.com']), null);
  assert.equal(wholeOf(['deploy', `${'x '.repeat(80)}--password=barnacle-low-tide`]), null, 'also behind what a line has room for');
});
test('a person sees a command on one line, and never a long one, and a program gets all of it', () => {
  const shown = (...words: readonly string[]) => shownOf(wholeOf(words));
  assert.equal(shown('bash', '-c', 'a\n  b\tc'), 'bash -c a b c');
  assert.equal(shown('x'.repeat(500))?.length, 123);
  assert.deepEqual([shown('\u001b[2J'), shownOf(null)], [null, null]);
  assert.equal(wholeOf(['docker', 'run', 'x'.repeat(500), '--volume=tides:/data']), `docker run ${'x'.repeat(500)} --volume=tides:/data`);
});
