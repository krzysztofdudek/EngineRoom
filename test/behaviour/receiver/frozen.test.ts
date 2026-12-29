// Somebody can have the system hold the programs of a job still, for example until a full disk has room again.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { its, printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

const MINUTE = 60_000;
const LONG = { ...SCRIPT, steps: [{ print: 'out', text: 'first\n' }, { rest: 2 * MINUTE }, { print: 'out', text: 'last\n' }] } as const;
const limited = (mark: string) => { const job = typed(mark); return { ...job, found: { ...job.found, limits: { minutes: 3, quiet_minutes: null } } }; };

test('a run that is frozen for longer than its limit keeps its place, and comes home whole when it goes on', async () => {
  const { clock, place, heron, anvil } = await two({ script: LONG, anvil: { frozen: { from: MINUTE, until: 11 * MINUTE } } });
  const job = heron.types(limited('a1'));
  await passes(clock, 10 * MINUTE);
  assert.deepEqual(its(place).map(({ run }) => [run.on, run.gone]), [['Anvil', false]]);
  assert.equal(anvil.groups.size, 1);
  const over = await passing(clock, job.over);
  assert.ok(typeof over === 'object' && 'how' in over, JSON.stringify(over));
  assert.deepEqual([over.how, over.exit, job.text(given(isMark, [...anvil.really.keys()][0] ?? ''))], ['ran', LONG.exit, printedBy(LONG)]);
  assert.deepEqual([...anvil.really.values()].map(({ began }) => began), [1]);
});

test('a run that goes on after it was frozen has only the rest of its time', async () => {
  const { clock, heron } = await two({ script: { ...LONG, steps: [{ rest: 30 * MINUTE }] }, anvil: { frozen: { from: MINUTE, until: 11 * MINUTE } } });
  const job = heron.types(limited('a1'));
  const over = await passing(clock, job.over);
  assert.ok(typeof over === 'object' && 'how' in over && over.how === 'too-long', JSON.stringify(over));
  assert.ok(clock.now() < 15 * MINUTE, `${clock.now()}`);
});

test('nobody waits for a frozen run that was withdrawn', async () => {
  const { clock, heron, anvil } = await two({ script: LONG, anvil: { frozen: { from: MINUTE, until: 60 * MINUTE } } });
  const job = heron.types(typed('a1'));
  await passes(clock, 5 * MINUTE);
  assert.equal(anvil.groups.size, 1);
  assert.equal(await passing(clock, heron.command.order({ do: 'cancel', which: { mark: typed('a1').mark } })), 'done');
  await passing(clock, job.over);
  await passes(clock, 2 * MINUTE);
  assert.deepEqual([anvil.groups.size, clock.now() < 10 * MINUTE], [0, true]);
});
