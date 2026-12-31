// What is told beforehand: to a person, to an agent, and to the program in which that agent works.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LONE, types, type Evening } from '../../../sim/things/typing.ts';

const MOST = 2_000;
const said = async (line: string, evening: Evening = {}) => { const { exit, screen, took } = await types(line.split(' '), evening); assert.deepEqual([exit, screen.err], [0, '']); return { text: screen.out, took }; };

test('an agent reads what fits its computer, and never much', async () => {
  const [alone, among, silent] = await Promise.all([{ mine: LONE }, {}, { form: 'no answer' } as const].map((evening) => said('help agents', evening)));
  assert.ok(alone && among && silent);
  for (const { text } of [alone, among, silent]) {
    assert.ok(text.length <= MOST, String(text.length));
    assert.match(text, /^# Heavy commands take turns\n/);
    assert.match(text, /^- A job runs as this account, with its keys and sign-ins\.$/m);
  }
  assert.deepEqual([alone, among, silent].map(({ text }) => [/--system any\|linux\|macos/.test(text), /does not answer just now/.test(text)]), [[false, false], [true, false], [true, true]]);
  const [first, more, most] = [alone, among, silent].map(({ text }) => text.split('\n').slice(0, -2).join('\n')) as [string, string, string];
  assert.ok(more.startsWith(first) && most.startsWith(more), 'the same text, and more of it');
  for (const { text } of [alone, among, silent]) assert.ok(text.endsWith('\n- `lease` itself does something wrong: `lease help fault`.\n'), 'and the same last line');
});
test('an agent reads all that it needs when nobody else tells it', async () => {
  const { text } = await said('help agents');
  for (const part of ['lease cpu -- npm test', 'lease gpu -- <command>', '`lease --here cpu -- docker exec <container> <command>`', '`lease --here cpu -- <the failed test>`', '`lease wait <number>`', 'and the files that lease.json names', 'never which computer', '`lease help`']) assert.ok(text.includes(part), part);
});
test('a session waits a second and no longer', async () => {
  const { text, took } = await said('help agents', { form: 'never' });
  assert.equal(took, 1_000);
  assert.match(text, /does not answer just now/);
  assert.equal((await said('help agents', { mine: LONE, form: 'never' })).took, 0, 'a computer alone asks nobody');
});
const SHORT = 'Heavy commands on this computer take turns through the command lease: a whole test suite, a build, a render, a local model. In the root of the repository type: lease cpu --system any|linux|macos -- <command>, or lease gpu -- <command> for the graphics card. Start it in the background: it ends with the result. It runs on a copy of your files; where the rules here ask for --here, type lease --here cpu -- <command>, and it runs in your folder. One test file or a check of a few seconds needs no lease, and a push or a release never goes through it. The rest: lease help agents';
test('design: part 5, a session hears a few sentences, and what fits its computer', async () => {
  const heard = async (evening: Evening = {}) => { const { text, took } = await said('hook start copilot', evening); return { text: (JSON.parse(text) as { additionalContext: string }).additionalContext, took }; };
  assert.equal((await heard()).text, SHORT);
  assert.deepEqual(await heard({ mine: LONE, form: 'never' }), { text: SHORT.replace(' --system any|linux|macos', ''), took: 0 });
  const silent = await heard({ form: 'never' });
  assert.deepEqual([silent.text, silent.took], [SHORT.replace(' The rest:', ' The queue does not answer just now. Hand in all the same: the job runs here, or keeps its place until the queue is back. The rest:'), 1_000]);
});
test('each program gets one line of JSON around the same text', async () => {
  const text = SHORT;
  const line = async (words: string) => { const { text: out } = await said(words); assert.equal(out.indexOf('\n'), out.length - 1); return JSON.parse(out) as unknown; };
  assert.deepEqual(await line('hook start claude'), { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } });
  assert.deepEqual(await line('hook child codex'), { hookSpecificOutput: { hookEventName: 'SubagentStart', additionalContext: text } });
  assert.deepEqual(await line('hook start copilot'), { additionalContext: text });
  assert.deepEqual(await line('hook start somebody'), {});
});
test('a computer alone does not hear of others', async () => {
  const [alone, among] = [(await said('help', { mine: LONE })).text, (await said('help')).text];
  for (const word of ['--system', '--need', '--pair', 'lease out', 'lease leave']) assert.deepEqual([alone.includes(word), among.includes(word)], [false, true], word);
  const lines = among.split('\n');
  assert.ok(alone.split('\n').every((line) => lines.includes(line)));
});
test('design: part 16, whoever shares the account of a job, and what stays of a client', async () => {
  const lines = (await said('help trust')).text.split('\n');
  for (const line of [
    "  All jobs on a computer share that account. While a client's job runs, another job there could read its copy.",
    '  images that a job has built, in the Docker where it ran           until somebody removes them',
    "  what a client's job printed and brought, with the queue           24 hours after the last job that got it",
    "  the same, once your computer has fetched all of it,",
    "    or was heard again after it slept                               2 minutes",
    "  of a client's code, on any other computer                         the line and the images",
  ]) assert.ok(lines.includes(line), line);
});
test('design: part 2, how a fault of Engine Room itself is reported', async () => {
  const { text } = await said('help fault');
  assert.match(text, /^\*\*A fault of Engine Room itself\.\*\* When it does something else than its texts say, /);
  for (const part of ['Ten lines at most', '`lease check`', 'by an invented one', '--search "<words>"', 'only after their yes']) assert.ok(text.includes(part), part);
  assert.match(text, /the conversation that leads Engine Room, if the person has one/);
  assert.doesNotMatch(text, /• Lead/);
  assert.match((await said('help')).text, /^When Engine Room itself does something wrong: lease help fault$/m);
});
test('nobody is told that a job is held back', async () => {
  const { text } = await said('help trust');
  assert.match(text, /^What a job can do on this computer\n  Whatever you can\. It runs in your account, with your programs, keys and sign-ins\./);
  assert.doesNotMatch(text, /password for|administrator|fence|installer/);
});
