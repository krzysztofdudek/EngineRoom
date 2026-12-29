// Another computer looks at code that has come up, by its own cards. What Git prints is read here as the queue hands it over.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test, { type TestContext } from 'node:test';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import { blobOf, linesBack, printedOf } from '../../../sim/things/person.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { cardsOn } from '../../../src/code/adapters/cards/disk.ts';
import { foldersOf } from '../../../src/code/adapters/folder/git.ts';
import { judge, type Judge } from '../../../src/code/offers.ts';
import { filesIn, type Held } from '../../../src/shared/domain/held.ts';
import { isName } from '../../../src/shared/domain/texts.ts';
import { invented, onDisk, type Computer } from '../../driver/people.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { CLIENT, hereOf, KEY, lays, OWN, SETTINGS, STILL } from '../../driver/typing.ts';

type Prints = (name: string) => AsyncIterable<Uint8Array | 'could not ask'>;
type Opened = { readonly computer: Computer; readonly prints: Prints; held(name: string): Promise<Held> };
const FLAGS = ['--reference-excluded-parents', '--signed-tags=strip', '--reencode=no'];
const LETTERS = 'example.com/brook/letters';
const WORDS = { ...CLIENT, recognise: { ...CLIENT.recognise, words: ['Osprey'] } };
const long = (text: string) => `${text}\n`.repeat(60);

function suite(side: string, open: (t: TestContext) => Promise<Opened>, skip: string | false) {
  const about = (what: string, does: (opened: Opened) => Promise<void>) => test(`${side} code: ${what}`, { skip }, async (t) => does(await open(t)));
  const judges = async (computer: Computer): Promise<Judge> => { const one = await judge({ folder: computer.folder, cards: computer.cards, clock: STILL, here: hereOf(computer) }); assert.ok(one !== 'could not ask'); return one; };
  const [project, area] = [given(isName, 'brook/tidebook'), given(isName, 'Own work')];
  const what = { project, area, loose: false, settings: null, held: { files: [], commits: [] } };
  const sent = async (computer: Computer, files: Readonly<Record<string, string>>) => { await computer.repository('up'); await computer.puts(Object.fromEntries(Object.entries(files).map(([name, text]) => [`up/${name}`, text]))); await computer.commits('up'); };

  about('what came up may leave again, or says in one word why it may not', async ({ computer, prints, held }) => {
    await lays(computer, { own: { ...OWN, stays: [LETTERS] }, client: WORDS });
    await computer.repository('post', { origin: `https://${LETTERS}` });
    await computer.puts({ 'post/a.ts': long('a letter') });
    const letters = (await computer.commits('post')).commit;
    const pages = Object.fromEntries([1, 2, 3, 4].map((one) => [`own/${one}.ts`, long(`own ${one}`)]));
    const looks = async (files: Readonly<Record<string, string>>, more: Partial<Parameters<Judge['looks']>[0]> = {}) => { await computer.deletes('up').catch(() => {}); await sent(computer, files); return (await judges(computer)).looks({ ...what, held: await held('up'), ...more }, prints('up')); };
    const settings = JSON.stringify({ ...SETTINGS, notSecret: ['keys/*'] });
    for (const [name, files, more, expected] of [
      ['plain code', { 'a.ts': 'a' }, {}, 'may leave'], ['a kept project', { 'a.ts': 'a' }, { project: given(isName, 'brook/letters') }, 'stays'], ['a kept file', { 'x/b.ts': long('a letter') }, {}, 'stays'],
      ['one kept page among others', { ...pages, 'x/b.ts': long('a letter') }, {}, 'may leave'], ['the same where nobody says whose it is', { ...pages, 'x/b.ts': long('a letter') }, { loose: true }, 'stays'],
      ['a commit of a kept one', { 'a.ts': 'a' }, { held: { files: [], commits: [letters] } }, 'stays'], ['another way to count', { 'a.ts': 'a' }, { held: { files: [], commits: ['ab'.repeat(32)] } }, 'could-not-look'],
      ['a password', { 'a.ts': KEY }, {}, 'looks-like-password'], ['one that the settings know', { 'keys/a': KEY }, { settings }, 'may leave'], ['settings that nobody can read', { 'keys/a': KEY }, { settings: '{' }, 'looks-like-password'],
      ['a repository that says a word', { 'a.ts': 'Osprey' }, {}, 'may leave'], ['something loose that says it', { 'a.ts': 'Osprey' }, { loose: true }, 'stays'], ['something loose', { 'a.ts': 'a' }, { loose: true }, 'may leave'],
      ['something loose of an area without words', { 'a.ts': 'a' }, { loose: true, area: given(isName, 'Osprey') }, 'nobody-can-judge'],
    ] as const) assert.equal(await looks(files, more), expected, name);
  });
  about('a repository without an address is judged like one with an address, and stays where nobody can tell that it is no clone of what is kept', async ({ computer, prints, held }) => {
    const nameless = { ...what, project: given(isName, 'tides') };
    const looks = async (files: Readonly<Record<string, string>>, more: Partial<typeof nameless> = {}) => { await computer.deletes('up').catch(() => {}); await sent(computer, files); return (await judges(computer)).looks({ ...nameless, held: await held('up'), ...more }, prints('up')); };
    const pages = Object.fromEntries([1, 2, 3, 4].map((one) => [`own/${one}.ts`, long(`own ${one}`)]));
    await lays(computer, { own: { ...OWN, stays: [LETTERS] }, client: CLIENT });
    assert.equal(await looks({ 'a.ts': 'a' }), 'nothing-to-compare', 'what is kept does not lie here');
    await lays(computer, { own: { ...OWN, stays: ['tide'] }, client: CLIENT });
    assert.equal(await looks({ 'a.ts': 'a' }), 'card-unread', 'nobody can read what is kept');
    await lays(computer, { own: { ...OWN, stays: [LETTERS] }, client: CLIENT });
    await computer.repository('post', { origin: `https://${LETTERS}` });
    await computer.puts({ 'post/a.ts': long('a letter') });
    await computer.commits('post');
    assert.equal(await looks({ 'a.ts': 'a' }), 'may leave', 'a card without words says nothing against it');
    assert.equal(await looks({ 'a.ts': 'a' }, { loose: true }), 'nobody-can-judge', 'and still does against a folder');
    assert.equal(await looks({ ...pages, 'b.ts': long('a letter') }), 'may leave');
    assert.equal(await looks({ 'b.ts': long('a letter') }), 'stays', 'a clone under another name');
    assert.equal(await looks({ 'a.ts': 'a' }, { project: given(isName, 'letters') }), 'stays', 'the name of what is kept');
    assert.equal(await looks({ 'a.ts': KEY }), 'looks-like-password');
    await lays(computer, { client: WORDS, other: { ...CLIENT, name: 'Gannet', recognise: { repositories: ['example.com/gannet/*'] } } });
    assert.equal(await looks({ 'a.ts': 'Osprey' }), 'stays', 'one card has no words, and those of the other count');
    await lays(computer, { other: '{' });
    assert.equal(await looks({ 'a.ts': 'a' }), 'could-not-look');
  });
  about('whatever could not be looked at is said, and the rules change with the cards', async ({ computer, prints }) => {
    await sent(computer, { 'a.ts': 'a' });
    const none = await judges(computer);
    assert.equal(await none.looks({ ...what, loose: true, area: null }, prints('up')), 'may leave', 'without cards only passwords count');
    async function* broken() { yield* prints('up'); yield 'could not ask' as const; }
    assert.equal(await none.looks(what, broken()), 'could-not-look');
    await lays(computer, { own: { ...OWN, stays: [LETTERS] } });
    const one = await judges(computer);
    assert.deepEqual([await one.looks(what, prints('up')), await one.looks({ ...what, loose: true }, prints('up'))], ['may leave', 'nothing-to-compare'], 'what is kept does not lie here');
    await lays(computer, { broken: '{' });
    const two = await judges(computer);
    assert.equal(await two.looks(what, prints('up')), 'could-not-look');
    assert.equal(new Set([none, one, two].map(({ rules }) => rules)).size, 3);
    assert.equal((await judges(computer)).rules, two.rules);
    await computer.shuts('config/secrets.env');
    assert.equal(await judge({ folder: computer.folder, cards: computer.cards, clock: STILL, here: hereOf(computer) }), 'could not ask');
  });
}

suite('simulated', async () => {
  const computer = invented(folderOn, cardsIn);
  return { computer, async held(name) {
    const head = computer.person.repositories.get(computer.path(name))?.head;
    return { files: [...head && computer.person.commits.get(head)?.files || []].map(([file, thing]) => ({ name: file, number: blobOf(thing), bytes: thing.text.length })), commits: [...linesBack(computer.person, head ? [head] : [])] };
  }, async *prints(name) {
    const head = computer.person.repositories.get(computer.path(name))?.head;
    yield* printedOf(computer.person, head ? [head] : [], []);
  } };
}, false);
suite('real', async (t) => {
  const computer = await onDisk(t, foldersOf, cardsOn);
  return { computer, held: async (name) => ({ files: filesIn(await computer.git(name, ['ls-tree', '-r', '-l', '-z', 'HEAD'])), commits: (await computer.git(name, ['rev-list', 'HEAD'])).trim().split('\n') }), async *prints(name) { yield* spawn('git', ['-C', computer.path(name), 'fast-export', ...FLAGS, 'HEAD'], { stdio: ['ignore', 'pipe', 'inherit'] }).stdout as AsyncIterable<Uint8Array>; } };
}, NOT_REAL);
