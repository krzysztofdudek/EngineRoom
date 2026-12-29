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

const FAILED = { claude: '{"session_id":"s1","hook_event_name":"PostToolUseFailure","tool_name":"Bash","error":"Exit code 143"}', copilot: '{"sessionId":"s1","toolName":"bash","error":"143"}' };
const ended = JSON.stringify({ form: 1, how: 'on', noted: [ENDED] });
test('design: part 8, after a failed command its session hears the words that stand in the output elsewhere', async () => {
  const text = `lease: this command was ended (npm test). It used 60 seconds of processor time outside the queue, which is all a test run, a build or a check may use there. Hand it in, from the root of the repository:  lease cpu -- npm test
lease: red results in the output above may come from this end, not from the code, and what the command had changed for a while may still lie in the folder: look at git status. One test file at a time runs freely`;
  const claude = await types(['hook', 'failed', 'claude'], { given: FAILED.claude, ended });
  assert.deepEqual([JSON.parse(claude.screen.out), claude.sessions, claude.exit], [{ hookSpecificOutput: { hookEventName: 'PostToolUseFailure', additionalContext: text } }, ['s1'], 0]);
  const copilot = await types(['hook', 'failed', 'copilot'], { given: FAILED.copilot, ended });
  assert.deepEqual([copilot.screen.out, copilot.sessions], [`${text}\n`, ['s1']]);
});
test('a failed command of which the guard knows nothing is no news, and nobody waits for it longer than a second', async () => {
  const quiet = async (evening: Parameters<typeof types>[1], host = 'claude') => { const { screen, sessions, took, exit } = await types(['hook', 'failed', host], evening); assert.deepEqual([screen.shown, exit], ['{}\n', 0]); return { asked: sessions.length, took }; };
  for (const evening of [{ given: FAILED.claude }, { given: FAILED.claude, ended: '{"form":2}' }, { given: FAILED.claude, ended: JSON.stringify({ form: 1, how: 'on', noted: [] }) }]) assert.deepEqual(await quiet(evening), { asked: 1, took: 0 });
  for (const given of ['', 'null', '{', FAILED.claude.replace('Bash', 'Edit'), FAILED.claude.replace('session_id', 'other')]) assert.deepEqual(await quiet({ given, ended }), { asked: 0, took: 0 }, given);
  assert.deepEqual(await quiet({ given: FAILED.claude, ended }, 'codex'), { asked: 0, took: 0 });
  assert.deepEqual(await quiet({ given: FAILED.claude, ended: 'never' }), { asked: 1, took: 1_000 });
});
