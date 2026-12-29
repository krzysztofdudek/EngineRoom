// Which programs of the person run outside of a job, and what they will still take of the memory.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedHeavy } from '../../../sim/ports/guard/heavy.ts';
import { nameOf } from '../../../sim/things/typing.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { ownPrograms, type OwnProgram, type Seen } from '../../../src/guard/offers.ts';
import { isWholePath } from '../../../src/shared/domain/texts.ts';

const GB = 2 ** 30;
const MODEL: OwnProgram = { program: nameOf('image-model'), with: [], memory: 27 * GB };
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
    ['a worker started it, and it hides its environment', [one(9, 1, '/engine/node /engine/src/programs/worker.ts'), one(10, 9, '/opt/bin/image-model', { hidden: true })], {}, []],
    ['a hidden shell below `lease` started it', [one(8, 1, '/engine/node /engine/src/programs/command.ts cpu'), one(9, 8, '/bin/sh -c text', { hidden: true }), one(10, 9, '/opt/bin/image-model', { hidden: true })], {}, []],
    ['below a job that it has handed in, what hides its environment is of that job', [RUN, one(11, 10, '/engine/node /engine/src/programs/command.ts cpu'), one(12, 11, '/bin/sh -c text', { hidden: true })], { 10: 2, 11: 1, 12: 9 }, [['image-model', 24, 3]]],
    ['the person started it, and it hides its environment', [one(9, 1, '/usr/bin/node'), one(10, 9, '/opt/bin/image-model', { hidden: true })], {}, [['image-model', 27, 0]]],
    ['nothing above it is left, and it hides its environment', [one(10, 1, '/opt/bin/image-model', { hidden: true })], {}, [['image-model', 27, 0]]],
    ['a job that it has handed in itself', [RUN, one(11, 10, '/usr/bin/node', { job: true })], { 10: 2, 11: 9 }, [['image-model', 25, 2]]],
  ];
  for (const [what, programs, holds, out] of TABLE) assert.deepEqual(await takes(programs, holds), out, what);
});
test('a whole path means that file alone, and of two entries for one program the larger counts', async () => {
  const [path, small] = [{ program: given(isWholePath, '/opt/bin/image-model'), with: [], memory: 20 * GB }, { ...MODEL, memory: 9 * GB }];
  assert.deepEqual(await takes([one(10, 1, '/opt/bin/image-model'), one(11, 1, '/home/alice/image-model')], {}, [path]), [['/opt/bin/image-model', 20, 0]]);
  assert.deepEqual(await takes([one(10, 1, '/opt/bin/image-model')], {}, [small, path]), [['/opt/bin/image-model', 20, 0]]);
  const other = { program: nameOf('cutter'), with: [], memory: 4 * GB };
  assert.deepEqual(await takes([one(10, 1, '/opt/bin/image-model'), one(11, 10, '/opt/bin/cutter')], { 10: 1, 11: 1 }, [MODEL, other]), [['image-model', 26, 1], ['cutter', 3, 1]], 'each has its own');
});
test('an entry with words means only a program that has each of them as one whole argument', async () => {
  const [PYTHON, named] = ['/opt/bin/python3.12', { program: nameOf('python3.12'), with: ['main.py', '3941'].map(nameOf), memory: 30 * GB }];
  const [SERVES, WORKS] = [one(10, 1, `${PYTHON} lib/cli.py serve`), one(11, 10, `${PYTHON} -B main.py --listen 127.0.0.1 --port 3941`)];
  const TABLE: readonly (readonly [string, Seen[], Readonly<Record<number, number>>, readonly unknown[]])[] = [
    ['the one that only serves', [SERVES], { 10: 1 }, []],
    ['the one that works, below the one that serves', [SERVES, WORKS], { 10: 1, 11: 12 }, [['python3.12', 18, 12]]],
    ['its child counts with it, whatever its words are', [WORKS, one(12, 11, `${PYTHON} loads`)], { 11: 12, 12: 3 }, [['python3.12', 15, 15]]],
    ['in another order, and one as a path', [one(10, 1, `${PYTHON} --port 3941 /srv/studio/main.py`)], {}, [['python3.12', 30, 0]]],
    ['one of them is missing', [one(10, 1, `${PYTHON} main.py --port 3942`)], {}, []],
    ['only a part of an argument', [one(10, 1, `${PYTHON} main.pyc --port=3941`), one(11, 1, `${PYTHON} main.py 39410`)], {}, []],
    ['the end of an option is no path', [one(10, 1, `${PYTHON} --log=/srv/main.py 3941`)], {}, []],
    ['another program with these arguments', [one(10, 1, '/usr/bin/vim main.py 3941')], {}, []],
  ];
  for (const [what, programs, holds, out] of TABLE) assert.deepEqual(await takes(programs, holds, [named]), out, what);
  assert.deepEqual(await takes([one(10, 1, PYTHON)], {}, [{ ...named, with: [nameOf('python3.12')] }]), [], 'the program itself is no argument');
  const path = { ...named, with: [nameOf('/srv/studio/main.py')] };
  assert.deepEqual(await takes([one(10, 1, `${PYTHON} /srv/studio/main.py`), one(11, 1, `${PYTHON} /srv/other/main.py`)], {}, [path]), [['python3.12', 30, 0]], 'a whole path means that file alone');
});
test('a program whose arguments the system does not show fits no entry with words', async () => {
  const hides: Seen = { ...one(10, 1, ''), words: [] };
  const { heavy } = inventedHeavy([hides]);
  const looks = ownPrograms({ ...heavy, files: async () => ['/opt/bin/image-model'] });
  const said = async (own: OwnProgram) => { const all = await looks([hides], [own]); return typeof all === 'string' ? all : all.length; };
  assert.deepEqual([await said(MODEL), await said({ ...MODEL, with: [nameOf('main.py')] })], [1, 0]);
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
