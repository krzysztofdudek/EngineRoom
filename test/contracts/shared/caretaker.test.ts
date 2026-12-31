import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { inventedCaretaker } from '../../../sim/ports/shared/caretaker.ts';
import { caretakerAt } from '../../../src/shared/adapters/caretaker/loopback.ts';
import type { Caretaker } from '../../../src/shared/ports/caretaker.ts';

const STATE = { form: 1, at: '2031-03-10T08:03:00.000Z', answers: [], person: { at: '2031-03-10T08:03:00.000Z', idle_seconds: 12, locked: false, display_held: false, note: 'a line\r\n\r\nand more' } };
type Says = object | 'nothing' | 'refuses' | 'no json';
function contract(side: string, open: (t: TestContext, says: Says) => Promise<Caretaker>) {
  test(`${side} shared/caretaker: says what it says as it came, each time anew`, async (t) => {
    const caretaker = await open(t, STATE);
    assert.deepEqual([await caretaker.state(), await caretaker.state()], [{ said: STATE }, { said: STATE }]);
  });
  test(`${side} shared/caretaker: one that is not there has said nothing`, async (t) => { assert.equal(await (await open(t, 'nothing')).state(), 'could not ask'); });
}
contract('simulated', async (_, says) => inventedCaretaker(() => typeof says === 'string' ? undefined : says));

/** Its door on this computer, and the file that names it. Who knocked with what is in `asked`. */
async function opened(t: TestContext, says: Says) {
  const root = await mkdtemp(join(tmpdir(), 'person-'));
  t.after(() => rm(root, { recursive: true }));
  const asked: unknown[] = [];
  const server = createServer(({ url, headers }, answer) => {
    asked.push([url, headers.host, headers.origin, headers['user-agent']]);
    if (says === 'refuses') answer.writeHead(404).end('{"form":1}'); else answer.end(says === 'no json' ? '<html>' : JSON.stringify(says));
  });
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const { port } = server.address() as { port: number };
  if (says === 'nothing') server.close(); else t.after(() => { server.close(); });
  const settings = join(root, 'settings.json');
  await writeFile(settings, JSON.stringify({ door: { port, names: false, for: null } }));
  return { port, asked, settings, caretaker: caretakerAt(settings) };
}
contract('real', async (t, says) => caretakerAt((await opened(t, says)).settings));

test('real shared/caretaker: is asked at its own door by its own name, and hears nothing about whoever asks', async (t) => {
  const { port, asked, caretaker } = await opened(t, STATE);
  await caretaker.state();
  assert.deepEqual(asked, [['/state', `127.0.0.1:${port}`, undefined, undefined]]);
});
test('real shared/caretaker: a door that refuses, another program there and settings without a door say nothing', async (t) => {
  for (const says of ['refuses', 'no json'] as const) assert.equal(await (await opened(t, says)).caretaker.state(), 'could not ask', says);
  const { settings, asked, caretaker } = await opened(t, STATE);
  for (const text of ['{"door":null}', '{}', '{"door":{"port":"22"}}', '{"door":{"port":0}}', '{']) { await writeFile(settings, text); assert.equal(await caretaker.state(), 'could not ask', text); }
  await rm(settings);
  assert.deepEqual([await caretaker.state(), asked], ['could not ask', []]);
});
