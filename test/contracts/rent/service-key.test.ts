import assert from 'node:assert/strict';
import { chmod, lstat, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { inspect } from 'node:util';
import { inventedServiceKey } from '../../../sim/ports/rent/service-key.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { serviceKeyAt } from '../../../src/rent/adapters/service-key/file.ts';
import type { ServiceKeyFile } from '../../../src/rent/offers.ts';
import { isServiceKey, isWholePath } from '../../../src/shared/domain/texts.ts';

type Disk = { readonly file: ServiceKeyFile; put(text: string, open?: boolean): Promise<void>; /** The disk gives nobody the file. */ shuts(): Promise<void> };
const KEY = given(isServiceKey, 'service-key-EXAMPLE');
const OTHER = given(isServiceKey, 'another-key-EXAMPLE');
const said = async (file: ServiceKeyFile) => { const lies = await file.read(); return typeof lies === 'string' ? lies : { key: lies.key() }; };

function contract(side: string, open: (t: TestContext) => Promise<Disk>) {
  test(`${side} service-key: white space around the key does not count, and whatever else lies there is no key`, async (t) => {
    const { file, put } = await open(t);
    assert.equal(await file.read(), 'absent');
    await put(`\n  ${KEY} \r\n`);
    assert.deepEqual(await said(file), { key: KEY });
    const lies = await file.read();
    assert.deepEqual([JSON.stringify(lies), inspect(lies).includes(KEY)], ['{}', false]);
    for (const text of ['', '\n', 'two words', 'short', `${KEY}\n${OTHER}`, 'a'.repeat(501), 'a'.repeat(5_000)]) { await put(text); assert.equal(await file.read(), 'no-key', text); }
    await put(KEY, true);
    assert.equal(await file.read(), 'no-key', 'others can open it');
  });
  test(`${side} service-key: what is written takes the place of whatever lies there, and a fault is an answer`, async (t) => {
    const { file, put, shuts } = await open(t);
    assert.equal(await file.write(KEY), 'kept');
    assert.deepEqual(await said(file), { key: KEY });
    await put('no key at all', true);
    assert.equal(await file.write(OTHER), 'kept');
    assert.deepEqual(await said(file), { key: OTHER });
    await shuts();
    assert.deepEqual([await file.read(), await file.write(KEY)], ['could not ask', 'could not ask']);
  });
}
contract('simulated', async () => {
  const { file, puts, fails } = inventedServiceKey();
  return { file, async put(text, open) { puts(text, open); }, async shuts() { fails('could not ask'); } };
});
async function folderOf(t: TestContext) {
  const above = await mkdtemp(join(tmpdir(), 'service-key-'));
  const folder = join(above, 'config');
  t.after(async () => { await chmod(folder, 0o700); await rm(above, { recursive: true }); });
  return { folder, path: given(isWholePath, join(folder, 'boat-key')) };
}
contract('real', async (t) => {
  const { folder, path } = await folderOf(t);
  return {
    file: serviceKeyAt(path), shuts: () => chmod(folder, 0),
    async put(text, open = false) { await mkdir(folder, { recursive: true }); await writeFile(path, text); await chmod(path, open ? 0o644 : 0o600); },
  };
});
test('real service-key: the file is open to this account alone, and nothing is left beside it', async (t) => {
  const { folder, path } = await folderOf(t);
  await mkdir(folder);
  await writeFile(`${path}.new`, 'left behind', { mode: 0o644 });
  assert.equal(await serviceKeyAt(path).write(KEY), 'kept');
  assert.deepEqual([(await lstat(path)).mode & 0o777, await readFile(path, 'utf8'), await readdir(folder)], [0o600, `${KEY}\n`, ['boat-key']]);
});
test('real service-key: a link is no key, and a folder in its place takes none', async (t) => {
  const { folder, path } = await folderOf(t);
  await mkdir(folder);
  await writeFile(join(folder, 'elsewhere'), KEY, { mode: 0o600 });
  await symlink(join(folder, 'elsewhere'), path);
  assert.equal(await serviceKeyAt(path).read(), 'no-key');
  await rm(path);
  await mkdir(path);
  assert.deepEqual([await serviceKeyAt(path).read(), await serviceKeyAt(path).write(KEY), await readdir(folder)], ['no-key', 'could not ask', ['boat-key', 'elsewhere']]);
});
