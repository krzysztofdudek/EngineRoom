// A queue that does not let this computer in: the person hears what has to be mended, and where.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LONE, nameOf, types } from '../../../sim/things/typing.ts';
import { TROUBLES } from '../../../src/talk/domain/key.ts';
import type { Trouble } from '../../../src/talk/offers.ts';
import { begun, over, WORDS } from '../../driver/evening.ts';

const SETTINGS = '~/.oma/engine-room/config/computer.json';
const FILE = `the file that "key_file" names in ${SETTINGS}`;
const SAME = 'The same key has to lie here and on the computer that keeps the queue';
const LINES: Readonly<Record<Trouble, string>> = {
  'key-absent': `because Heron has no key: "key_file" in ${SETTINGS} names no file. ${SAME}`,
  'key-open-to-others': `because another account can read its key or change it, and then it does not count. Type: chmod 600 ~/.oma/engine-room/config/key`,
  'key-wrong': `because ${FILE} holds no key. ${SAME}`,
  'key-unread': `because its key could not be read: ${FILE}`,
  'key-refused': `it has another key for Heron, or none. ${SAME}`,
  'other-name': `it knows the key of Heron under another name. "name" in ${SETTINGS} has to be the name that the queue knows`,
  'too-far-apart': 'the versions of Engine Room on the two computers do not understand each other. Type the first command of the installation again on the older one',
};
const lineOf = (trouble: Trouble) => `the queue does not let Heron in${LINES[trouble].startsWith('because') ? ', ' : ': '}${LINES[trouble]}`;
const silent = (trouble: Trouble | null, why: 'here' | 'cannot-here' = 'cannot-here') => ({ what: 'queue', number: nameOf('462'), answers: false, why, system: 'linux', runs_on: null, trouble }) as const;
const answers = { ...silent(null), answers: true, why: null } as const;
const NO_LINUX = 'lease: the queue does not answer (no answer). Heron runs macOS, and the job needs Linux. Job 462 keeps its place, and this command keeps asking';
const waiting = async (...says: readonly (ReturnType<typeof silent> | typeof answers)[]) => {
  const { screen } = await types(['wait', '462'], { says: [...says, over('462')] });
  return screen.shown.split('\n').slice(0, -2);
};

test('a command that waits says once what has to be mended, and then that it keeps asking', async () => {
  for (const trouble of TROUBLES) assert.deepEqual(await waiting(silent(trouble), silent(trouble)), [`lease: ${lineOf(trouble)}`, NO_LINUX]);
  assert.deepEqual(await waiting(silent(null)), [NO_LINUX], 'nobody knows more than that');
});
test('what is known only later is said then, and again when the queue has answered in between', async () => {
  const said = `lease: ${lineOf('key-refused')}`;
  assert.deepEqual(await waiting(silent(null), silent('key-refused')), [NO_LINUX, said]);
  assert.deepEqual(await waiting(silent('key-refused'), answers, silent('key-refused')), [said, NO_LINUX, 'lease: the queue answers again', said, NO_LINUX]);
});
const output = (comes: boolean) => ({ what: 'output', number: nameOf('462'), comes }) as const;
test('a command says once that the output of its job cannot come, and once that the queue answers again', async () => {
  const { screen } = await types(['wait', '462'], { says: [begun('462'), { prints: 'one\n' }, output(false), output(false), silent(null, 'here'), output(true), answers, { prints: 'two\n' }, output(true), over('462')] });
  assert.deepEqual(screen.shown.split('\n').slice(1, -2), ['one', 'lease: the queue does not answer. Job 462 goes on without it, and its output comes when the queue answers again', 'lease: the queue answers again', 'two']);
});
test('a job that goes into the line of this computer says it too', async () => {
  const { screen } = await types(WORDS, { says: [silent('other-name', 'here'), begun('Heron-1', { on: nameOf('Heron') }), over('Heron-1', { on: nameOf('Heron') })] });
  assert.match(screen.shown, /^lease: the queue does not let Heron in: .* under another name\. .*\nlease: the queue does not answer \(no answer for 30 s\): job Heron-1 runs here/);
});
test('the status says that a change of the settings waits for the jobs that are here, in a queue and alone', async () => {
  const form = JSON.stringify({ form: 1, at: '2027-04-14T14:10:00Z', groups: [], waiting: [], waiting_hidden: 0, rented: null, unusual: [] });
  for (const [mine, rest] of [[{}, 'waiting: nothing'], [{ mine: LONE }, 'nothing runs, and nothing waits']] as const) {
    assert.equal((await types(['status', '--all'], { form, waits: true, ...mine })).screen.out, `${SETTINGS} has changed. Its new "name", "server" or "secret_files" counts as soon as no job waits or runs here\n${rest}\n`);
  }
});
test('the status begins with it, and is silent when nothing is known or no queue is asked', async () => {
  const form = JSON.stringify({ form: 1, at: '2027-04-14T14:10:00Z', groups: [], waiting: [], waiting_hidden: 0, rented: null, unusual: [] });
  const status = async (evening: object) => (await types(['status', '--all'], { form, ...evening })).screen.out;
  for (const trouble of TROUBLES) assert.equal(await status({ trouble }), `${lineOf(trouble)}\nwaiting: nothing\n`);
  assert.equal(await status({}), 'waiting: nothing\n');
  assert.doesNotMatch(await status({ mine: LONE }), /queue/);
});
