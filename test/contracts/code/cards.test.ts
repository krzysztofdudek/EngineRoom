import assert from 'node:assert/strict';
import { chmod, mkdir } from 'node:fs/promises';
import test, { type TestContext } from 'node:test';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { cardsOn } from '../../../src/code/adapters/cards/disk.ts';
import { foldersOf } from '../../../src/code/adapters/folder/git.ts';
import { isAddress } from '../../../src/shared/domain/texts.ts';
import { invented, onDisk, type Computer } from '../../driver/people.ts';
import { NOT_REAL } from '../../driver/real.ts';

function contract(side: string, open: (t: TestContext) => Promise<Computer>, skip: string | false) {
  const about = (what: string, does: (computer: Computer) => Promise<void>) => test(`${side} code/cards: ${what}`, { skip }, async (t) => does(await open(t)));
  const file = (computer: Computer, name: string, text: string | null) => ({ file: computer.path(`config/areas/${name}`), text });

  about('gives every card, and one that cannot be read without a text', async (computer) => {
    assert.deepEqual(await computer.cards.cards(), [], 'no folder is no card');
    await computer.puts({ 'config/areas/b.json': 'two', 'config/areas/a.json': '', 'config/areas/notes.txt': 'x', 'config/areas/.a.json': 'half', 'config/areas/old/c.json': 'c' });
    await computer.shuts('config/areas/shut.json');
    await computer.links('config/areas/gone.json', computer.path('nowhere'));
    assert.deepEqual(await computer.cards.cards(), [file(computer, 'a.json', ''), file(computer, 'b.json', 'two'), file(computer, 'gone.json', null), file(computer, 'shut.json', null)]);
  });
  about('reads both folders, and a name in both counts once when the texts are the same', async (computer) => {
    const older = (name: string, text: string | null) => ({ file: computer.path(`config/older/${name}`), text });
    await computer.puts({ 'config/older/b.json': 'client' });
    assert.deepEqual(await computer.cards.cards(), [older('b.json', 'client')], 'only the older folder');
    await computer.puts({ 'config/areas/c.json': 'own' });
    assert.deepEqual(await computer.cards.cards(), [older('b.json', 'client'), file(computer, 'c.json', 'own')], 'a card in each');
    await computer.puts({ 'config/areas/b.json': 'client' });
    assert.deepEqual(await computer.cards.cards(), [file(computer, 'b.json', 'client'), file(computer, 'c.json', 'own')], 'the same in both');
    await computer.puts({ 'config/older/c.json': 'own ' });
    assert.deepEqual(await computer.cards.cards(), [file(computer, 'b.json', 'client'), file(computer, 'c.json', null)], 'two that differ');
  });
  about('gives the settings of one project', async (computer) => {
    const [one, other] = [address('example.com/brook/tidebook'), address('example.com/brook/tide')];
    assert.deepEqual(await computer.cards.projects(), []);
    await computer.puts({ 'config/projects/example.com/brook/tidebook.json': '{}', 'config/projects/example.com/brook/notes.txt': 'x', 'config/projects/letters.json': '{}' });
    assert.deepEqual(await computer.cards.projects(), [one]);
    assert.deepEqual(await computer.cards.settings(one), { file: computer.path('config/projects/example.com/brook/tidebook.json'), text: '{}' });
    assert.equal(await computer.cards.settings(other), 'not there');
    await computer.shuts('config/projects/example.com/brook/tide.json');
    assert.equal(await computer.cards.settings(other), 'could not ask');
  });
  about('gives the values that may not leave, without the short ones', async (computer) => {
    assert.deepEqual(await computer.cards.values(), []);
    await computer.puts({ 'config/secrets.env': '# a line\nA=short\nB=ferry-harbour-19\nexport C="with spaces in it"\nD=ferry-harbour-19\nE=\'a=b=c=d=\'\n' });
    assert.deepEqual(await computer.cards.values(), ['ferry-harbour-19', 'with spaces in it', 'a=b=c=d=']);
    await computer.deletes('config/secrets.env');
    await computer.shuts('config/secrets.env');
    assert.equal(await computer.cards.values(), 'could not ask');
  });
}
const address = (name: string) => given(isAddress, name);
contract('simulated', async () => invented(folderOn, cardsIn), false);
contract('real', async (t) => onDisk(t, foldersOf, cardsOn), NOT_REAL);
test('real code/cards: a folder of cards that is there and does not open is no folder without cards', { skip: NOT_REAL }, async (t) => {
  for (const one of ['config/areas', 'config/older']) {
    const computer = await onDisk(t, foldersOf, cardsOn);
    await computer.puts({ 'config/areas/a.json': 'own' });
    await mkdir(computer.path(one), { recursive: true });
    await chmod(computer.path(one), 0);
    try { assert.equal(await computer.cards.cards(), 'could not ask', one); } finally { await chmod(computer.path(one), 0o700); }
  }
});
