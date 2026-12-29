// A program turns out to be missing only when the command calls it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import type { Script } from '../../../sim/worlds/one-job.ts';
import { ANVIL, HERON } from '../../../sim/worlds/two-computers.ts';
import { COMPUTES, its, SCRIPT, two, typed } from '../../driver/two.ts';

const printing = (...prints: readonly (readonly ['out' | 'err', string])[]): Script => ({ ...SCRIPT, steps: prints.map(([print, text]) => ({ print, text })), exit: 127, made: [] });
const LACKS = printing(['out', 'x'.repeat(40_000)], ['err', 'tools/docs.sh: 3: pan'], ['out', 'one page\n'], ['err', 'doc: not found\n']);
const PANDOC = new Map([['pandoc', '3.1']]);

test('a job whose program is missing goes to the computer that has it, and says so', async () => {
  const { clock, heron, anvil, place } = await two({ anvil: { script: LACKS }, heron: { suffers: 'disturbed', facts: { ...COMPUTES, last: true }, programs: PANDOC } });
  const job = heron.types(typed('a1'));
  const over = await passing(clock, job.over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  assert.deepEqual([over.how, over.on, over.exit], ['ran', HERON, SCRIPT.exit]);
  const [back] = job.said.flatMap((said) => 'what' in said && said.what === 'back' ? [said] : []);
  assert.ok(back?.why === 'lacks', JSON.stringify(back));
  assert.deepEqual([back.on, back.program], [ANVIL, 'pandoc']);
  assert.deepEqual([anvil.really.size, heron.really.size, its(place)[0].before.length], [1, 1, 1]);
});

test('what no computer has ends with what the command said', async () => {
  const { clock, heron } = await two({ anvil: { script: LACKS }, heron: { facts: { ...COMPUTES, last: true } } });
  const over = await passing(clock, heron.types(typed('a1')).over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  assert.deepEqual([over.how, over.on, over.exit], ['ran', ANVIL, 127]);
});

test('an end with 127 that names no program, or one with another number that does, is a result', async () => {
  for (const [script, exit] of [[printing(['err', 'sh: 1: ./docs.sh: not found\n']), 127], [{ ...LACKS, exit: 1 }, 1]] as const) {
    const { clock, heron, anvil } = await two({ anvil: { script }, heron: { facts: { ...COMPUTES, last: true }, programs: PANDOC } });
    const over = await passing(clock, heron.types(typed('a1')).over);
    assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
    assert.deepEqual([over.how, over.on, over.exit], ['ran', ANVIL, exit]);
    await passes(clock, 10_000);
    assert.deepEqual([anvil.really.size, heron.really.size], [1, 0]);
  }
});
