// The door to a Docker that answers and closes before it has read the question to its end: whatever it has said comes home whole.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { hangs } from '../../../src/run/adapters/docker/door.ts';
import { engineAt } from '../../../src/run/adapters/docker/engine.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { answersEarly } from '../../driver/answers-early.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { knocks } from '../../driver/stand-in.ts';
import { IS_MAC } from '../../driver/system.ts';

const [MINE, LARGE, LIMIT] = ['1a'.repeat(32), 'x'.repeat(5_000_000), 60_000];
const answerWith = (more: number) => JSON.stringify({ StatusCode: 8, more: 'y'.repeat(more) });
/** So much of an answer lies unread in a wire of this system. Only such a one can be there whole before the next write. */
const LIES = IS_MAC ? 6_000 : 150_000;
const ANSWERS = [['short', answerWith(0), [false, true]], ['long', answerWith(LIES), [false, true]], ['very long', answerWith(1_000_000), [false]]] as const;
const bodies = { none: '', small: '{}', large: LARGE };

for (const [how, answer, holds] of ANSWERS) test(`real engine: a ${how} answer that came before the question was over is heard, and nobody says that Docker could not be asked`, { skip: NOT_REAL }, async (t) => {
  const early = await answersEarly(t, answer);
  const engine = engineAt(early.socket, realClock);
  for (const isHeld of holds) {
    if (isHeld) early.holds();
    for (const [what, body] of Object.entries(bodies)) for (let nth = 0; nth < 10; nth += 1) {
      const said = await engine.ask({ method: 'POST', target: '/build', bytes: Buffer.from(body), limit: LIMIT });
      assert.equal(said === 'could not ask' ? said : said.bytes.toString() === answer, true, `${what}, ${isHeld}, ${nth}`);
    }
  }
});

for (const [how, answer, holds] of ANSWERS) test(`real door: a job hears a ${how} answer that came before its question was over`, { skip: NOT_REAL }, async (t) => {
  const early = await answersEarly(t, answer);
  const [path, copy] = [join(early.home, 'door'), '/srv/copy'];
  const door = await hangs({
    engine: engineAt(early.socket, realClock), path, run: given(isMark, 'a1'), runs: '/srv/runs', folders: { copy, folder: null, tmp: '/tmp/j-a1' }, ground: { rootless: true, cores: null, open: [], closed: [], sockets: [], door: path },
    boxes: [{ number: MINE, labels: { 'devcontainer.local_folder': copy }, folders: [copy], volumes: [], networks: [], made: 1, runs: true }], networks: [], volumes: [], shares: { volumes: [], stay: true }, onlyNotes: false, place: async () => assert.fail('nobody asks for a folder'), made() {},
  });
  t.after(() => door?.shut());
  const head = (...lines: readonly string[]) => [`POST /containers/${MINE}/wait HTTP/1.1`, 'Host: docker', ...lines, '', ''].join('\r\n');
  for (const isHeld of holds) {
    if (isHeld) early.holds();
    for (const [what, body] of Object.entries({ ...bodies, late: '{}' })) for (const inPieces of [false, true]) for (let nth = 0; nth < 5; nth += 1) {
      const [first, rest] = inPieces ? [head('Transfer-Encoding: chunked'), `${body && `${body.length.toString(16)}\r\n${body}\r\n`}0\r\n\r\n`] : [head(`Content-Length: ${body.length}`), body];
      const asked = knocks(path);
      if (what === 'late') { asked.says(first); await asked.hears('200 OK'); asked.says(rest); } else asked.says(first + rest);
      // Whoever hears something else does not wait for this answer.
      await asked.hears('\r\n\r\n');
      const all = await asked.ends().all;
      assert.equal(all.startsWith('HTTP/1.1 200 OK\r\n') && all.endsWith(`\r\n\r\n${answer}`), true, `${what}, ${isHeld}, ${nth}: ${all.slice(0, 200)}`);
      // The rest of the question was never read, so no other one can follow on this wire.
      if (what === 'late' || (isHeld && what !== 'none')) assert.match(all, /\r\nconnection: close\r\n/i, what);
    }
  }
});
