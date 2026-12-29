// A withdrawn job, with the worker that ships. Its programs get their ten seconds to end, and here these pass ten times as fast.
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import test, { after } from 'node:test';
import { receiving } from '../../driver/at-the-door.ts';
import { putAway } from '../../driver/copies.ts';
import { STAYS } from '../../driver/programs.ts';
import { NOT_REAL } from '../../driver/real.ts';

const WORKER = 'src/programs/worker.ts';
after(putAway);

test('real worker: a silent job that is withdrawn ends, and says which programs still ran', { skip: NOT_REAL }, async (t) => {
  const room = await receiving(t, { program: WORKER, alone: false, faster: 10, command: ['sh', '-c', `echo "$TMPDIR"; (trap "" TERM; exec ${STAYS.deaf}) & exec ${STAYS.plain}`] });
  const said = (which: string) => room.kept.output.filter(({ from }) => from === which).map(({ text }) => text).join('');
  const one = await room.opens();
  const heard = await room.answers(one, { goesOn: () => said('out') ? 'end' : 'go-on' });
  assert.deepEqual([heard.how, heard.progress.over, heard.progress.by, heard.progress.ended], ['over', 'whole', 'cut', { exit: 143, files: 0 }]);
  assert.deepEqual(said('programs').split('\n').filter(Boolean).sort(), [STAYS.plain, STAYS.deaf].sort());
  assert.equal(await one.ended, 0);
  assert.deepEqual(await readdir(`${room.home}/jobs/runs`), []);
  assert.equal((await readdir('/tmp')).includes(said('out').trim().split('/').at(-1) as string), false);
  assert.equal(room.neighbour(), true);
});
