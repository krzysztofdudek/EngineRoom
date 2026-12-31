// What the simulator and the real sides take for a good job. An exit of 0 is not enough: the command must say nothing of a loss either.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { encoded, oddIn, strayIn } from '../../../sim/things/talking.ts';
import { ANVIL, name, OVER, RUN } from '../../../sim/worlds/two-computers.ts';
import { say } from '../../../src/words/offers.ts';
import { HELD_UP, onlyGood } from '../../driver/good.ts';
import { SCRIPT, two, typed } from '../../driver/two.ts';

const RESTS = { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 200_000 }] };

test('in the simulator a job that ran is good only when nothing of it is missing and nothing held it up', () => {
  const good = { ...OVER, lacks: null, still_seconds: null };
  assert.deepEqual(oddIn(good, []), []);
  for (const more of [{ lacks: 'output' }, { lacks: 'files' }, { files: { left: 'no-room' } }, { still_seconds: 12 }] as const) assert.equal(oddIn({ ...good, ...more }, []).length, 1, JSON.stringify(more));
  assert.deepEqual(oddIn({ ...good, how: 'withdrawn', lacks: 'files' }, []), [], 'who withdraws a job does not wait for all of it');
});

test('there a test goes red by itself when it does not say that it brings a loss about', async () => {
  const { clock, heron, anvil, place } = await two({ heron: { outputAfter: 2_000 } });
  const lost = heron.types(typed('j1')).over;
  let run: string | undefined;
  while (!run || !place.state.rows.has(`beside end ${run}`)) { await passes(clock, 10); [run] = [...anvil.really.keys()]; if (run) await place.shelf.drop(`runs/${run}/files/0`); }
  await assert.rejects(passing(clock, lost), /a job of Heron that ran says what no good one does: not all of its files came/);

  let isAway = false;
  const other = await two({ script: RESTS, anvil: { ways: () => isAway ? 'nobody' : 'whole' } });
  await passes(other.clock, 5_000);
  const held = other.heron.types(typed('j1'));
  while (!held.states().includes('begun')) await passes(other.clock, 100);
  isAway = true;
  await passes(other.clock, 90_000);
  isAway = false;
  await assert.rejects(passing(other.clock, held.over), /says what no good one does: it went back into the queue/);
});

test('a command got the output of its job only when every byte came once, in its place and from where the job printed it', () => {
  const really = [{ from: 'out', bytes: encoded('high ') }, { from: 'err', bytes: encoded('tide') }];
  const strays = (whole: boolean, ...pieces: readonly (readonly [at: number, text: string, from?: 'out' | 'err'])[]) =>
    strayIn(pieces.map(([at, text, from = at < 5 ? 'out' : 'err']) => ({ what: 'printed', run: RUN, from, at, bytes: encoded(text) })), () => really, whole);
  assert.deepEqual([strays(true, [0, 'hi'], [2, 'gh '], [5, 'tide']), strays(true)], [[], []]);
  assert.deepEqual(strays(true, [0, 'high '], [5, 'tide'], [5, 'tide']), ['byte 5 of its output came twice']);
  assert.deepEqual(strays(true, [0, 'high '], [5, 'tida']), ['byte 8 of its output is not what the job printed there']);
  assert.deepEqual(strays(true, [0, 'high '], [5, 'tide', 'out']), ['byte 5 of its output is not what the job printed there']);
  assert.deepEqual(strays(true, [0, 'high '], [5, 'tides']), ['byte 9 of its output is not what the job printed there']);
  assert.deepEqual([strays(true, [0, 'high ']), strays(true, [0, 'hi'], [5, 'tide'])], [['byte 5 of its output did not come'], ['byte 2 of its output did not come']]);
  assert.deepEqual([strays(false, [0, 'high ']), strays(false, [0, 'hi'], [5, 'tide'])], [[], []], 'a test that brings a loss about says so');
  assert.equal(strays(false, [0, 'hi'], [2, 'de']).length, 1, 'and even then nothing may be wrong');
  assert.equal(strayIn([{ what: 'printed', run: RUN, from: 'out', at: 0, bytes: encoded('x') }], () => undefined, false).length, 1, 'nobody has printed it');
});

test('a run elsewhere is compared with what it printed there, whatever its sentences and its exit say', async () => {
  const { clock, heron, anvil } = await two({ script: RESTS });
  const job = heron.types(typed('j1'));
  while (!anvil.really.size) await passes(clock, 100);
  await passes(clock, 5_000);
  const [run] = [...anvil.really.values()];
  run?.printed.push({ from: 'out', bytes: encoded('low tide') });
  await assert.rejects(passing(clock, job.over), /byte \d+ of its output is not what the job printed there/);
});

test('on the real sides a job that ran is good only when each of its sentences is one of a good job', () => {
  const ran = say({ say: 'over', over: { ...OVER, number: name('7'), on: ANVIL }, red: false, in_order: true });
  const before = 'lease: job 7 is handed in. If this command breaks off, type: lease wait 7\ntides\n';
  onlyGood(`${before}${ran}\n`);
  const lost = [say({ say: 'lacks', what: 'files', on: ANVIL }), say({ say: 'files-left', number: name('7'), why: 'too-large', on: ANVIL }), say({ say: 'stood-still', seconds: 12, on: ANVIL }), say({ say: 'runs-again', number: name('7') })];
  for (const one of lost) for (const may of [[], HELD_UP]) assert.throws(() => onlyGood(`${before}${one}\n${ran}\n`, may), /says what no good one does/, one);
  const silent = 'lease: the queue answers again';
  assert.throws(() => onlyGood(`${before}${silent}\n${ran}\n`), /says what no good one does/);
  onlyGood(`${before}${silent}\n${ran}\n`, HELD_UP);
  onlyGood(`${before}${silent}\nlease: ended by lease cancel\n`);
});
