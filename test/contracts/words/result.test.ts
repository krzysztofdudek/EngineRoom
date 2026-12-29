import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { inventedResults } from '../../../sim/ports/words/result.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isWholePath } from '../../../src/shared/domain/texts.ts';
import { resultOnDisk } from '../../../src/words/adapters/result/node.ts';
import type { ResultFile } from '../../../src/words/offers.ts';
import { NOT_REAL } from '../../driver/real.ts';

type Side = { readonly folder: string; readonly result: ResultFile; read(name: string): string | undefined; all(): readonly string[] };
function contract(side: string, open: (t: TestContext) => Side, skip: string | false) {
  test(`${side} result: a file is whole, takes the place of the one before, and leaves nothing beside it`, { skip }, async (t) => {
    const { folder, result, read, all } = open(t);
    const file = given(isWholePath, `${folder}/end.json`);
    assert.equal(await result.put(file, 'a longer first one'), 'put');
    assert.equal(await result.put(file, 'second'), 'put');
    assert.deepEqual([read('end.json'), all()], ['second', ['end.json']]);
  });
  test(`${side} result: a folder that is not there is not made`, { skip }, async (t) => {
    const { folder, result, all } = open(t);
    assert.equal(await result.put(given(isWholePath, `${folder}/none/end.json`), 'x'), 'could not ask');
    assert.deepEqual(all(), []);
  });
}
contract('simulated', () => {
  const result = inventedResults((folder) => folder === '/tmp/checks');
  return { folder: '/tmp/checks', result, read: (name) => result.lies.get(`/tmp/checks/${name}`), all: () => [...result.lies.keys()].map((path) => path.slice('/tmp/checks/'.length)) };
}, false);
contract('real', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'lease-'));
  t.after(() => rmSync(folder, { recursive: true }));
  return { folder, result: resultOnDisk, read: (name) => readFileSync(join(folder, name), 'utf8'), all: () => readdirSync(folder) };
}, NOT_REAL);
