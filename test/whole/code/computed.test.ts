// What leaves here is what the worker of another computer lays: the bundles of `code` in the copies of `run`, both with their real sides.
import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import test from 'node:test';
import { given, JOB } from '../../../sim/worlds/one-job.ts';
import { cardsOn } from '../../../src/code/adapters/cards/disk.ts';
import { foldersOf } from '../../../src/code/adapters/folder/git.ts';
import type { Picture } from '../../../src/code/offers.ts';
import { copiesIn } from '../../../src/run/adapters/copy/git.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { onDisk, type Lies } from '../../driver/people.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { pictures, tidebook, typing } from '../../driver/typing.ts';

const withoutGit = (lies: Lies) => Object.fromEntries(Object.entries(lies).filter(([file]) => !file.startsWith('.git/')));

test('real code: a worker lays exactly what lay in the folder, twice in a row', { skip: NOT_REAL }, async (t) => {
  const computer = await onDisk(t, foldersOf, cardsOn);
  await tidebook(computer, { 'old.ts': 'old', 'run.sh*': 'run' });
  await computer.puts({ '/tmp/x/probe.sh*': 'probe' });
  const typed = typing(computer);
  const worker = copiesIn(`${computer.root}/jobs`, realClock);
  const runs = async (run: string, words?: readonly string[]) => {
    const { found, picture } = await pictures(typed, computer, words);
    const name = given(isMark, run);
    const begun = await worker.begin(name);
    assert.ok(typeof begun !== 'string' && found.copy);
    const has = await worker.has(picture.store, 50);
    const made = await typed.code.bundle(picture, has, 'away');
    assert.ok(!('refused' in made), JSON.stringify(made));
    assert.equal(await worker.gather(name, { size: made.bytes, pieces: () => createReadStream(made.file) }), 'whole');
    const code = codeOf(picture);
    assert.equal(await worker.take(name, code), 'taken');
    const { packages } = picture;
    if (packages) {
      const packed = await typed.code.packages({ ...picture, packages }, 'away');
      assert.ok(!('refused' in packed) && !await worker.hasPackages(packages));
      await worker.gather(name, { size: packed.bytes, pieces: () => createReadStream(packed.file) });
      assert.equal(await worker.takePackages(name, packages), 'taken');
    }
    const laid = await worker.lay(found.copy, { code, packages, keep: found.job.keep, tmp: begun.tmp });
    assert.ok(typeof laid !== 'string', JSON.stringify(laid));
    const lies = await computer.lies(laid.folder);
    const brought = await computer.lies(begun.tmp);
    await worker.drop(name);
    return { files: withoutGit(lies), brought, bytes: made.bytes };
  };
  const codeOf = ({ store, work, head, brought, branches }: Picture) => ({ ...JOB.code, store, work, head, brought, branches });
  const mine = async () => withoutGit(await computer.lies(computer.path('tidebook')));

  await computer.puts({ 'tidebook/a.ts': 'changed', 'tidebook/new dir/b.ts': 'b' });
  const first = await runs('r1', ['npm', 'test', '--', computer.path('/tmp/x/probe.sh')]);
  assert.deepEqual(first.files, await mine());
  assert.deepEqual(first.brought, { 'brought/0/probe.sh*': 'probe' });
  await computer.deletes('tidebook/lease.json');
  await computer.puts({ 'tidebook/.gitignore': 'node_modules\n', 'tidebook/package-lock.json': '{}', 'tidebook/node_modules/x/run.js*': 'x' });
  await computer.links('tidebook/node_modules/.bin/x', '../x/run.js');
  assert.deepEqual((await runs('r3')).files, await mine(), 'its packages too');
  await computer.deletes('tidebook/old.ts');
  await computer.links('tidebook/link', 'a.ts');
  await computer.puts({ 'tidebook/lease.json': '{ "form": 1, "jobs": [{ "command": "npm test *" }] }' });
  await computer.deletes('tidebook/node_modules');
  const second = await runs('r2');
  assert.deepEqual(second.files, await mine());
  assert.ok(second.bytes > 0 && second.bytes < first.bytes, 'only what was missing');
});
