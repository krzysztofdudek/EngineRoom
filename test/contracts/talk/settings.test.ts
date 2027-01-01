import assert from 'node:assert/strict';
import { lstat, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { inventedSettings } from '../../../sim/ports/talk/settings.ts';
import { settingsAt } from '../../../src/talk/adapters/settings/file.ts';
import type { SettingsFile } from '../../../src/talk/offers.ts';

type Lies = { readonly file: SettingsFile; put(text: string): Promise<void>; readonly unreadable: SettingsFile };
function contract(side: string, open: (t: TestContext) => Promise<Lies>) {
  test(`${side} settings: a file that is absent, one that is there and one that cannot be read are three answers`, async (t) => {
    const { file, put, unreadable } = await open(t);
    assert.equal(await file.read(), 'absent');
    await put('{"form":1}\n');
    assert.deepEqual(await file.read(), { text: '{"form":1}\n' });
    await put('');
    assert.deepEqual(await file.read(), { text: '' });
    assert.equal(await unreadable.read(), 'could not ask');
  });
  test(`${side} settings: what is written there is read again, whole, and where nothing can be written nothing changes`, async (t) => {
    const { file, put, unreadable } = await open(t);
    assert.equal(await file.write('{}'), 'could not ask', 'nobody makes a file that no person has made');
    await put('{"form":1,"cores":8}\n');
    assert.equal(await file.write('{"form":1}\n'), 'kept');
    assert.deepEqual(await file.read(), { text: '{"form":1}\n' });
    assert.equal(await unreadable.write('{}'), 'could not ask');
  });
  test(`${side} settings: a new file is made only where none lies`, async (t) => {
    const { file, unreadable } = await open(t);
    assert.equal(await file.make('{"form":1}\n'), 'kept');
    assert.equal(await file.make('{}'), 'could not ask');
    assert.deepEqual(await file.read(), { text: '{"form":1}\n' });
    assert.equal(await unreadable.make('{}'), 'could not ask');
  });
}
contract('simulated', async () => { let now = 'absent'; return { file: inventedSettings(() => now, (text) => { now = text; }), async put(text) { now = text; }, unreadable: inventedSettings(() => 'could not ask') }; });
contract('real', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'settings-'));
  t.after(() => rm(folder, { recursive: true }));
  const path = join(folder, 'computer.json');
  return { file: settingsAt(path), put: (text) => writeFile(path, text), unreadable: settingsAt(folder) };
});
test('real settings: a file that is a link stays one, and what it leads to is changed', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'settings-'));
  t.after(() => rm(folder, { recursive: true }));
  const [path, kept] = [join(folder, 'computer.json'), join(folder, 'kept.json')];
  await writeFile(kept, '{"cores":8}');
  await symlink(kept, path);
  assert.equal(await settingsAt(path).write('{}'), 'kept');
  assert.deepEqual([(await lstat(path)).isSymbolicLink(), await readFile(kept, 'utf8')], [true, '{}']);
});
