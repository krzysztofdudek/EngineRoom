// What a new rented computer runs once, for real in a home of its own, with an invented release.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, readFileSync, statSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import test, { type TestContext } from 'node:test';
import { HERE, home } from '../../driver/installing.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { pictureIn } from '../../../src/rent/adapters/renting/service.ts';

const COMES = { ENGINE_ROOM_NAME: 'Rented 1', ENGINE_ROOM_KEY: '00ff0a25'.repeat(8), ENGINE_ROOM_QUEUE: '127.0.0.1:4520' };
function opened(t: TestContext) {
  const at = home('linux');
  t.after(at.leaves);
  at.offers('1.0.0');
  copyFileSync(at.path('install'), at.path('newest/install'));
  // Nobody here becomes the administrator: it only notes what it was asked for.
  at.put('stands-in/sudo', '#!/bin/sh\necho "$*" >>"$HOME/sudo"\n[ "$1" != tee ] || cat >"$HOME/ssh"\n', 0o755);
  at.put('begin', readFileSync('rented/begin', 'utf8').replace(/^FROM=.*$/m, `FROM='file://${at.path('newest')}'`));
  const begins = (variables: Readonly<Record<string, string>>) => spawnSync('bash', [at.path('begin')], { encoding: 'utf8', env: { PATH: `${at.path('stands-in')}:${process.env.PATH}`, HOME: at.path('.'), SHELL: '/bin/bash', ...variables } });
  return { at, begins };
}
const skip = NOT_REAL || (HERE === 'macos' && 'a rented computer runs Linux');

test('real installer: a new rented computer gets its name, its key and its service, and asks the queue at an address of its own', { skip }, (t) => {
  const { at, begins } = opened(t);
  const { status, stderr } = begins(COMES);
  assert.equal(status, 0, stderr);
  const settings = JSON.parse(readFileSync(at.path('.oma/engine-room/config/computer.json'), 'utf8')) as { server: { key_file: string } };
  assert.deepEqual(settings, { form: 1, name: 'Rented 1', cores: availableParallelism(), server: { address: '127.0.0.1:4520', key_file: settings.server.key_file } });
  assert.deepEqual([...readFileSync(settings.server.key_file)], Array.from({ length: 8 }, () => [0, 255, 10, 37]).flat());
  assert.equal(statSync(settings.server.key_file).mode & 0o777, 0o600);
  assert.ok(at.has(at.service('engine-room.receiver')));
  assert.match(readFileSync(at.path('asked'), 'utf8'), /^--user restart engine-room\.receiver\.service$/m);
  assert.match(readFileSync(at.path('sudo'), 'utf8'), /^loginctl enable-linger \S+$/m);
  assert.deepEqual(readFileSync(at.path('ssh'), 'utf8').split('\n'), ['ClientAliveInterval 5', 'ClientAliveCountMax 3', ''], 'a way that broke lets go of its address before the next one comes');
});
test('real installer: without a name it makes the picture, on which one begins later', { skip }, (t) => {
  const { at, begins } = opened(t);
  assert.equal(begins({}).status, 0);
  assert.deepEqual([at.has(at.service('engine-room.receiver')), at.has('.oma/engine-room/config'), at.lies().includes('1.0.0')], [false, false, true]);
  assert.equal(begins(COMES).status, 0);
  assert.ok(at.has(at.service('engine-room.receiver')));
});
test('the file that names a kept picture holds one name, or nothing is rented', async (t) => {
  const at = home('linux');
  t.after(at.leaves);
  const read = pictureIn(at.path('rented-from'));
  assert.equal(await read(), null);
  for (const [text, is] of [['kept-1.2_a\n', 'kept-1.2_a'], ['a'.repeat(100), 'a'.repeat(100)], ['', 'wrong'], ['two words\n', 'wrong'], ['one\ntwo\n', 'wrong'], ['a'.repeat(101), 'wrong']] as const) {
    at.put('rented-from', text);
    assert.equal(await read(), is, JSON.stringify(text));
  }
  assert.equal(await pictureIn(at.path('.'))(), 'could not ask', 'a file that cannot be read');
});
