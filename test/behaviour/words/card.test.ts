// A job for the graphics card goes without a system, because only a computer with a card gets it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import { types } from '../../../sim/things/typing.ts';
import { over } from '../../driver/evening.ts';
import { invented } from '../../driver/people.ts';
import { tidebook, typing } from '../../driver/typing.ts';

test('a job for the graphics card needs no system among several computers, and what is said of one still holds', async () => {
  const computer = invented(folderOn, cardsIn);
  await tidebook(computer);
  const real = { code: typing(computer, { several: true }).code, folder: computer.path('tidebook') };
  const goes = async (typed: string) => {
    const { exit, handed, screen } = await types(typed.split(' '), { real, says: [over('412')] });
    return handed.length ? [exit, handed[0]?.typed.resource, handed[0]?.found.system] : [exit, /^lease: .*?[:,]/.exec(screen.shown.split('\n').at(-2) ?? '')?.[0]];
  };
  assert.deepEqual(await goes('gpu -- make'), [0, 'gpu', 'any']);
  assert.deepEqual(await goes('gpu --system macos -- make'), [0, 'gpu', 'macos']);
  assert.deepEqual(await goes('gpu -- npm test'), [0, 'gpu', 'linux'], 'the settings name this one');
  assert.deepEqual(await goes('cpu --system any -- make'), [0, 'cpu', 'any']);
  assert.deepEqual(await goes('cpu -- make'), [2, 'lease: say what this command needs:']);
  assert.equal((await goes('gpu --system macos -- npm test'))[0], 2);
});
