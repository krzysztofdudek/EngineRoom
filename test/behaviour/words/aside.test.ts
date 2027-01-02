// What people read when Engine Room has a fault in itself: whoever typed the job, whoever asks how all stands, and whoever looks for the fault.
import assert from 'node:assert/strict';
import test from 'node:test';
import { nameOf, types } from '../../../sim/things/typing.ts';
import { over, waits, WORDS } from '../../driver/evening.ts';
import { statusOf } from '../../driver/saved.ts';

const SAYS = 'is set aside: Engine Room has a fault in itself that this job meets, so it gets no place. All other jobs go on. It is tried again from time to time, and when the queue gets another version or its computers change. Until then withdraw it: lease cancel 418. Somebody has to report the fault: lease check, on the computer that keeps the queue, says where it is';
test('whoever typed a job that is set aside reads it at once and only once, with what to do', async () => {
  const { screen } = await types(WORDS, { says: [waits('418', { aside: true }), { rest: 1_000 }, waits('418', { aside: true }), { rest: 300_000 }, over('418')] });
  assert.equal(screen.shown.split(`lease: job 418 ${SAYS}`).length, 2, screen.shown);
});
test('once it is tried again its command says what it waits for as ever', async () => {
  const { screen } = await types(WORDS, { says: [waits('418', { aside: true }), { rest: 1_000 }, waits('418', { reasons: [{ on: nameOf('Heron'), why: 'docker' }] }), { rest: 120_000 }, over('418')] });
  assert.match(screen.shown, /lease: job 418 waits/);
});

const FAULT = statusOf('A fault of Engine Room itself') as { readonly waiting: readonly { readonly number: number }[] };
const WHERE = 'Somebody has to report it: lease check, on the computer that keeps the queue, says where it is';
test('the status says which job is set aside, that none begins, and that something is missing', async () => {
  const [all, short] = await Promise.all([['status', '--all'], ['status']].map((words) => types(words, { form: JSON.stringify(FAULT) })));
  const lines = all?.screen.shown.split('\n') ?? [];
  assert.match(lines.find((one) => one.includes(`job ${FAULT.waiting[0]?.number} of`)) ?? '', /, set aside, because Engine Room has a fault in itself that it meets$/);
  const on = lines.filter((one) => one.startsWith('unusual: ') && one.includes('fault in itself')).map((one) => one.replace(/ since [^,]*,/, ' since then,'));
  assert.deepEqual(on, [
    `unusual: no job gets a place since then, because the queue has a fault in itself. Jobs that run go on, and nothing is lost. ${WHERE}`,
    `unusual: something is missing in this list since then, because the queue has a fault in itself. Jobs run and wait as before. ${WHERE}`,
  ]);
  assert.ok(lines.some((one) => /^unusual: no job gets a place since (\d+ \w+ )?\d\d:\d\d, because/.test(one)));
  assert.match(short?.screen.shown ?? '', /wrong: no job gets a place since .*lease check/);
});
