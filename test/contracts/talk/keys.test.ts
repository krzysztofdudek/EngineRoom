import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { inspect } from 'node:util';
import { inventedKeys, type Lies } from '../../../sim/ports/talk/keys.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isName, isWholePath, type WholePath } from '../../../src/shared/domain/texts.ts';
import { keyFiles } from '../../../src/talk/adapters/keys/files.ts';
import type { KeyFiles } from '../../../src/talk/offers.ts';

type Disk = { readonly files: KeyFiles; readonly folder: WholePath; put(name: string, bytes: Uint8Array, open?: boolean): Promise<void>; opens(): Promise<void>; /** The disk takes no change any more. */ fixes(): Promise<void> };
const key = (seed: number, length = 32) => new Uint8Array(length).fill(seed);
const at = (folder: string, name: string) => given(isWholePath, `${folder}/${name}`);

function contract(side: string, open: (t: TestContext) => Promise<Disk>) {
  test(`${side} keys: a key is 32 bytes in a file that nobody else can open, and whatever else lies there is named by its fault`, async (t) => {
    const { files, folder, put } = await open(t);
    await put('right', key(1));
    await put('short', key(1, 31));
    await put('long', key(1, 33));
    await put('open', key(1), true);
    const said = await Promise.all(['right', 'short', 'long', 'open', 'nothing'].map((name) => files.one(at(folder, name))));
    const [right] = said;
    assert.ok(typeof right === 'object');
    assert.deepEqual([right.bytes(), ...said.slice(1)], [key(1), 'no-key', 'no-key', 'open-to-others', 'absent']);
    // Whoever prints or writes down what holds a key shows nothing of it.
    assert.deepEqual([JSON.stringify(right), inspect(right, { depth: 9 })], ['{}', '{ bytes: [Function: bytes] }']);
  });
  test(`${side} keys: the folder gives each computer its key, and says which ones have none that counts`, async (t) => {
    const { files, folder, put } = await open(t);
    assert.equal(await files.all(folder), 'absent');
    for (const [name, bytes, isOpen] of [['Anvil', key(1)], ['Heron', key(2)], ['Kettle', key(3), true], ['Lantern', key(4, 5)], ['Skiff', key(5)], ['Skiff 2', key(5)], ['.left behind', key(6)]] as const) await put(name, bytes, isOpen);
    const all = await files.all(folder);
    assert.ok(typeof all === 'object');
    assert.deepEqual([...all.keys].map(([name, its]) => [name, its.bytes()]), [['Anvil', key(1)], ['Heron', key(2)]]);
    assert.deepEqual(all.wrong, [{ name: 'Kettle', why: 'open-to-others' }, { name: 'Lantern', why: 'no-key' }, { name: 'Skiff', why: 'not-its-own' }, { name: 'Skiff 2', why: 'not-its-own' }]);
  });
  test(`${side} keys: a folder that others can open gives no key at all`, async (t) => {
    const { files, folder, put, opens } = await open(t);
    await put('Anvil', key(1));
    await opens();
    assert.equal(await files.all(folder), 'open-to-others');
  });
}
const called = (name: string) => given(isName, name);
function drops(side: string, open: (t: TestContext) => Promise<Disk>) {
  test(`${side} keys: the key of one computer goes, whatever its file held, and no other`, async (t) => {
    const { files, folder, put, fixes } = await open(t);
    assert.equal(await files.drop(folder, called('Anvil')), 'gone', 'there is no folder');
    for (const [name, isOpen] of [['Anvil', false], ['Heron', false], ['Kettle', true]] as const) await put(name, key(name.charCodeAt(0)), isOpen);
    for (const name of ['Anvil', 'Kettle', 'Mill', '../key', '.', '..']) assert.equal(await files.drop(folder, called(name)), 'gone', name);
    const all = await files.all(folder);
    assert.ok(typeof all === 'object');
    assert.deepEqual([[...all.keys.keys()], all.wrong], [['Heron'], []]);
    await fixes();
    assert.equal(await files.drop(folder, called('Heron')), 'could not ask');
    assert.ok(typeof await files.one(at(folder, 'Heron')) === 'object');
  });
}
const invented = async (): Promise<Disk> => {
  const lies = new Map<string, Lies>();
  let [isOpen, isFixed] = [false, false];
  const folder = given(isWholePath, '/srv/queue/keys');
  return { files: inventedKeys(lies, () => isOpen, () => isFixed), folder, async fixes() { isFixed = true; }, async put(name, bytes, open = false) { lies.set(`${folder}/${name}`, { bytes, open }); }, async opens() { isOpen = true; } };
};
contract('simulated', invented);
drops('simulated', invented);
async function folderOf(t: TestContext) {
  const above = await mkdtemp(join(tmpdir(), 'keys-'));
  t.after(async () => { await chmod(at(above, 'keys'), 0o700).catch(() => {}); await rm(above, { recursive: true }); });
  return at(above, 'keys');
}
const onDisk = async (t: TestContext): Promise<Disk> => {
  const folder = await folderOf(t);
  return {
    files: keyFiles, folder, opens: () => chmod(folder, 0o750), fixes: () => chmod(folder, 0o500),
    async put(name, bytes, open = false) { await mkdir(folder, { recursive: true, mode: 0o700 }); await writeFile(at(folder, name), bytes); await chmod(at(folder, name), open ? 0o640 : 0o600); },
  };
};
contract('real', onDisk);
drops('real', onDisk);
test('real keys: a name that leads out of the folder deletes nothing there', async (t) => {
  const folder = await folderOf(t);
  await mkdir(folder, { mode: 0o700 });
  const above = given(isWholePath, folder.slice(0, folder.lastIndexOf('/')));
  await writeFile(at(above, 'key'), key(1), { mode: 0o600 });
  for (const name of ['../key', '..', './../key']) assert.equal(await keyFiles.drop(folder, called(name)), 'gone');
  assert.ok(typeof await keyFiles.one(at(above, 'key')) === 'object');
});
test('real keys: a link and a folder are no key, each way of being open counts, and a file in place of the folder is none', async (t) => {
  const folder = await folderOf(t);
  await mkdir(folder, { mode: 0o700 });
  await writeFile(at(folder, 'Anvil'), key(1), { mode: 0o600 });
  await symlink(at(folder, 'Anvil'), at(folder, 'Heron'));
  await mkdir(at(folder, 'Kettle'), { mode: 0o700 });
  assert.deepEqual(await Promise.all(['Heron', 'Kettle', 'Anvil/below'].map((name) => keyFiles.one(at(folder, name)))), ['no-key', 'no-key', 'no-key']);
  assert.equal(await keyFiles.all(at(folder, 'Anvil')), 'no-key');
  for (const mode of [0o604, 0o602, 0o640, 0o620, 0o610]) { await chmod(at(folder, 'Anvil'), mode); assert.equal(await keyFiles.one(at(folder, 'Anvil')), 'open-to-others', mode.toString(8)); }
  await chmod(at(folder, 'Anvil'), 0o400);
  assert.ok(typeof await keyFiles.one(at(folder, 'Anvil')) === 'object');
});
