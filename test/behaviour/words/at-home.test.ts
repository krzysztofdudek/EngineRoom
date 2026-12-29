// The whole command with the folders, cards and settings of a person, up to the job that a receiver gets.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import type { Play } from '../../../sim/things/talking.ts';
import { HOME, typesAtHome, type AtHome } from '../../../sim/things/typed-at-home.ts';
import { placeForQueue, SERVICE_KEY } from '../../../sim/things/queue.ts';
import { asksOf, forQueue } from '../../../src/talk/domain/handed.ts';
import { nameOf } from '../../../sim/things/typing.ts';
import { BEGUN, GIVEN, OVER, RUN } from '../../../sim/worlds/two-computers.ts';
import { WORDS } from '../../driver/evening.ts';
import { invented } from '../../driver/people.ts';
import { OWN, SETTINGS, URL } from '../../driver/typing.ts';

const PLAY: Play = [GIVEN, BEGUN, { prints: 'green\n', run: RUN }, 500, OVER];
const SERVER = { address: 'kettle.example.com:4600' };
async function home(files: Readonly<Record<string, string>> = {}, more: Partial<AtHome> = {}): Promise<AtHome> {
  const computer = invented(folderOn, cardsIn);
  await computer.repository('tidebook', { origin: URL });
  await computer.puts({ 'tidebook/lease.json': JSON.stringify(SETTINGS), 'tidebook/a.ts': 'const a = 1;\n', '.oma/areas/own.json': JSON.stringify(OWN), ...files });
  await computer.commits('tidebook');
  return { person: computer.person, folder: `${HOME}/tidebook`, play: PLAY, ...more };
}
const first = <T>(all: readonly T[]): T => { const [one] = all; if (one === undefined || all.length > 1) throw new Error(`${all.length} jobs`); return one; };

test('on a computer alone a job is handed in and its output comes back', async () => {
  const { exit, screen, jobs } = await typesAtHome(WORDS, await home({}, { variables: { LEASE_WHO: 'Till' } }));
  assert.deepEqual([exit, screen.out], [0, 'green\n']);
  const { found, typed } = first(jobs);
  assert.deepEqual([found.project, typed.title], ['brook/tidebook', 'Till']);
});
test('the program that computer.json names says whose job it is, and LEASE_WHO goes before it', async () => {
  const computer = JSON.stringify({ who: ['~/bin/who-types'] });
  const { jobs, asked } = await typesAtHome(WORDS, await home({}, { computer, tells: 'Tides page\n' }));
  assert.deepEqual([first(jobs).typed.title, asked], ['Tides page', [[`${HOME}/bin/who-types`]]]);
  const said = await typesAtHome(WORDS, await home({}, { computer, tells: 'Tides page\n', variables: { LEASE_WHO: 'Till' } }));
  assert.deepEqual([first(said.jobs).typed.title, said.asked], ['Till', []]);
});
test('a key that others can read is mended with the line as it stands there', async () => {
  const NOT_IN = { what: 'queue', number: nameOf('412'), answers: false, why: 'cannot-here', system: 'linux', runs_on: null, trouble: 'key-open-to-others' } as const;
  const typed = async (key_file: string) => {
    const at = await home({}, { computer: JSON.stringify({ name: 'Heron', server: { ...SERVER, key_file } }), play: [NOT_IN, ...PLAY] });
    return /then it does not count\. (.*)/.exec((await typesAtHome(WORDS, at)).screen.err)?.[1];
  };
  assert.equal(await typed('~/.oma/engine-room/config/key'), 'Type: chmod 600 ~/.oma/engine-room/config/key');
  assert.equal(await typed('~/my keys/the queue'), "Type: chmod 600 ~/'my keys/the queue'");
  assert.equal(await typed("/home/bob/it's a key"), "Type: chmod 600 '/home/bob/it'\\''s a key'");
});
test('with a queue the code may go where the card says', async () => {
  const { jobs } = await typesAtHome(WORDS, await home({}, { computer: JSON.stringify({ name: 'Heron', server: SERVER }) }));
  assert.deepEqual(first(jobs).picture?.may_go, { computers: ['Anvil', 'Heron'], rented: false });
});
test('a value from the files that computer.json names keeps the code at home', async () => {
  const files = { 'secrets.env': 'SHELL_KEY=barnacle-low-tide\n', 'tidebook/b.ts': 'const b = "barnacle-low-tide";\n' };
  const { jobs, screen } = await typesAtHome(WORDS, await home(files, { computer: JSON.stringify({ name: 'Heron', server: SERVER, secret_files: ['~/secrets.env'] }) }));
  assert.equal(first(jobs).picture?.may_go, 'home');
  assert.ok(!screen.shown.includes('barnacle'), 'the value itself is shown nowhere');
});
test('while nobody can tell which files are secret, no code leaves', async () => {
  for (const computer of ['{ "name": "Heron", ', 'could not ask', JSON.stringify({ name: 'Heron', server: SERVER, secret_files: '~/secrets.env' })]) {
    const { jobs, screen } = await typesAtHome(WORDS, await home({}, { computer }));
    assert.equal(first(jobs).picture?.may_go, 'home', computer);
    assert.match(screen.err, /could not be searched for passwords, so it does not leave/);
  }
});
test('a command that cannot tell which queue there is does not speak as if there were none, and says what is wrong', async () => {
  for (const [computer, named] of [[JSON.stringify({ server: { adress: SERVER.address } }), /^lease: "server" in .* does not count$/m], [JSON.stringify({ sever: SERVER }), null], [JSON.stringify({ cores: '8' }), /^lease: "cores" in .* a whole number\./m]] as const) {
    const { screen, jobs } = await typesAtHome(WORDS, await home({ '.oma/areas/own.json': JSON.stringify({ ...OWN, heavy_on: [] }) }, { computer }));
    assert.equal(jobs.length, 1);
    if (named) assert.match(screen.err, named, computer);
    assert.equal(/does not leave heron/.test(screen.err), !computer.includes('cores'), `${computer}: ${screen.err}`);
  }
});
test('a file of secrets that does not open keeps the code at home', async () => {
  const at = await home({}, { computer: JSON.stringify({ name: 'Heron', server: SERVER, secret_files: ['~/secrets.env'] }) });
  at.person.files.set(`${HOME}/secrets.env`, { text: '', shut: true });
  assert.equal(first((await typesAtHome(WORDS, at)).jobs).picture?.may_go, 'home');
});
test('without a receiver the command runs in its folder', async () => {
  const { person, folder } = await home();
  const { exit, ran, jobs, screen } = await typesAtHome(WORDS, { person, folder, does: { prints: [['out', 'green\n']], exit: 3 } });
  assert.deepEqual([exit, ran, jobs, screen.out], [3, [['npm', 'test']], [], 'green\n']);
});
test('the mark of an agent says nothing about its session', async () => {
  const typed = async (CLAUDE_CODE_SESSION_ID: string) => first((await typesAtHome(WORDS, await home({}, { variables: { CLAUDE_CODE_SESSION_ID } }))).jobs).typed.agent;
  const [one, same, other] = [await typed('session-of-till'), await typed('session-of-till'), await typed('another')];
  assert.ok(one && !one.includes('till'));
  assert.equal(one, same);
  assert.notEqual(one, other);
});

test('the session of the agent goes to the receiver of this computer, and no further', async () => {
  const typed = async (variables: Readonly<Record<string, string>>) => first((await typesAtHome(WORDS, await home({}, { variables, computer: JSON.stringify({ name: 'Heron', server: SERVER }) }))).jobs);
  const job = await typed({ CODEX_THREAD_ID: 'thread-of-till' });
  assert.equal(job.typed.session, 'thread-of-till');
  assert.ok(!JSON.stringify(forQueue(job, asksOf(job, nameOf('Heron'), 0, null))).includes('thread-of-till'));
  assert.equal((await typed({})).typed.session, null);
});
test('where a queue is kept and `computer.json` names none, `lease rent` finds it, and only that', async () => {
  const typed = async (words: string, { computer = 'absent', isGone = false }: { readonly computer?: string; readonly isGone?: boolean } = {}) => {
    const { exit, screen } = await typesAtHome(['rent', ...words.split(' ')], await home({}, {
      computer, keys: [SERVICE_KEY], async keeps(world) {
        const place = placeForQueue(world);
        if (computer !== 'absent') place.writes(computer);
        const queue = await place.begin();
        if (typeof queue === 'string') throw new Error(queue);
        if (isGone) await queue.close();
        return place.here;
      },
    }));
    return [exit, screen.out + screen.err];
  };
  for (const computer of ['absent', JSON.stringify({ name: 'Gable', cores: 2 })]) {
    const [none, off] = await typed('off --now', { computer });
    assert.equal(none, 0);
    assert.match(String(off), /^Nothing is rented any more\./);
    const [exit, said] = await typed('limit 6 40', { computer });
    assert.equal(exit, 0, String(said));
    assert.match(String(said), /may cost \$6\.00 a day and \$40\.00 a month/);
  }
  assert.deepEqual(await typed('off --now', { isGone: true }), [1, 'lease: the queue does not answer. Nothing changed\n']);
  const { exit, screen } = await typesAtHome(['rent', 'off', '--now'], await home());
  assert.deepEqual([exit, screen.err], [1, 'lease: with one computer nothing is rented. Renting needs a queue, and is switched on the computer that keeps it. Nothing changed\n']);
});
