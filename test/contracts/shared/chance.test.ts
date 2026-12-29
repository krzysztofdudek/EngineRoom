import assert from 'node:assert/strict';
import test from 'node:test';
import { keysFrom } from '../../../sim/ports/shared/chance.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { realChance } from '../../../src/shared/adapters/chance/node.ts';
import type { Chance } from '../../../src/shared/ports/chance.ts';

function contract(side: string, chance: Chance) {
  test(`${side} chance: every key is another one, in forty hexadecimal digits`, () => {
    const keys = Array.from({ length: 200 }, () => chance.key());
    assert.equal(new Set(keys).size, 200);
    for (const key of keys) assert.match(key, /^[0-9a-f]{40}$/);
  });
}
contract('simulated', keysFrom(chanceOf(4)));
contract('real', realChance);
