// Which programs of the person run outside of a job, and what they will still take of the memory.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedHeavy } from '../../../sim/ports/guard/heavy.ts';
import { nameOf } from '../../../sim/things/typing.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { ownPrograms, type OwnProgram, type Seen } from '../../../src/guard/offers.ts';
import { isWholePath } from '../../../src/shared/domain/texts.ts';

const GB = 2 ** 30;
const MODEL: OwnProgram = { program: nameOf('image-model'), memory: 27 * GB };
const one = (number: number, parent: number, words: string, more: Partial<Seen> = {}): Seen => ({ number, start: number, parent, words: words.split(' '), folder: '/home/alice', own: 0, gone: 0, job: false, ...more });
async function takes(programs: Seen[], holds: Readonly<Record<number, number>>, owns: readonly OwnProgram[] = [MODEL]) {
  const { heavy } = inventedHeavy(programs, undefined, true, new Map(Object.entries(holds).map(([number, gb]) => [Number(number), gb * GB])));
  const said = await ownPrograms(heavy)(programs, owns);
  return typeof said === 'string' ? said : said.map(({ program, will, held }) => [program, will / GB, held / GB]);
}

test('a program counts by the file that it runs, with its children, and a job never does', async () => {
  const RUN = one(10, 1, '/opt/bin/image-model --large');
  const TABLE: readonly (readonly [string, Seen[], Readonly<Record<number, number>>, readonly unknown[]])[] = [
    ['it has just begun', [RUN], {}, [['image-model', 27, 0]]],
    ['it and its children hold some', [RUN, one(11, 10, '/usr/bin/python3 loads'), one(12, 11, '/usr/bin/python3 loads')], { 10: 2, 11: 5, 12: 3 }, [['image-model', 17, 10]]],
    ['it holds more than was said', [RUN], { 10: 30 }, [['image-model', 0, 30]]],
    ['it starts itself again', [RUN, one(11, 10, '/opt/bin/image-model part')], { 10: 2, 11: 5 }, [['image-model', 20, 7]]],
    ['two of them', [RUN, one(20, 1, '/opt/bin/image-model')], { 10: 2 }, [['image-model', 25, 2], ['image-model', 27, 0]]],
    ['only a word of another command', [one(10, 1, '/usr/bin/vim /opt/bin/image-model'), one(11, 1, '/usr/bin/grep image-model')], {}, []],
    ['a part of its name', [one(10, 1, '/opt/bin/image-models')], {}, []],
    ['a job', [one(10, 1, '/opt/bin/image-model', { job: true })], {}, []],
    ['below a job, and it hides its environment', [one(9, 1, '/usr/bin/node', { job: true }), one(10, 9, '/opt/bin/image-model', { hidden: true })], {}, []],
    ['a job that it has handed in itself', [RUN, one(11, 10, '/usr/bin/node', { job: true })], { 10: 2, 11: 9 }, [['image-model', 25, 2]]],
  ];
  for (const [what, programs, holds, out] of TABLE) assert.deepEqual(await takes(programs, holds), out, what);
});
test('a whole path means that file alone, and of two entries for one program the larger counts', async () => {
  const [path, small] = [{ program: given(isWholePath, '/opt/bin/image-model'), memory: 20 * GB }, { ...MODEL, memory: 9 * GB }];
  assert.deepEqual(await takes([one(10, 1, '/opt/bin/image-model'), one(11, 1, '/home/alice/image-model')], {}, [path]), [['/opt/bin/image-model', 20, 0]]);
  assert.deepEqual(await takes([one(10, 1, '/opt/bin/image-model')], {}, [small, path]), [['/opt/bin/image-model', 20, 0]]);
  const other = { program: nameOf('cutter'), memory: 4 * GB };
  assert.deepEqual(await takes([one(10, 1, '/opt/bin/image-model'), one(11, 10, '/opt/bin/cutter')], { 10: 1, 11: 1 }, [MODEL, other]), [['image-model', 26, 1], ['cutter', 3, 1]], 'each has its own');
});
test('the file of a program is asked once, and again when it runs something else', async () => {
  const programs = [one(10, 1, '/bin/sh starts')];
  const { heavy } = inventedHeavy(programs);
  const asked: number[] = [];
  const looks = ownPrograms({ ...heavy, async files(those) { asked.push(those.length); return heavy.files(those); } });
  await looks([...programs], [MODEL]); await looks([...programs], [MODEL]);
  assert.deepEqual(asked, [1]);
  programs[0] = one(10, 1, '/opt/bin/image-model');
  const said = await looks([...programs], [MODEL]);
  assert.deepEqual([asked, said.length], [[1, 1], 1]);
});
