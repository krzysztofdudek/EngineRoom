// The number of the plugin. Codex keeps a copy of its files, and asks a person to trust them anew once one letter is another.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';

/** Each number that the plugin had, with the sum of its files. A released one stays as it is: whoever changes a file adds a line. */
const NUMBERS: readonly (readonly [string, string])[] = [
  ['1.0.0', '4c443535c671cd0a'],
  ['1.0.1', 'ed8d1115e6597916'],
  ['1.1.0', 'd65143baf87198c5'],
  ['1.1.1', '96cca887cea3f336'],
];

test('the plugin has a new number when a file of it is another, and only then', () => {
  const text = new Map(globSync('plugin/{hooks,.*-plugin,.plugin}/*').sort().map((path) => [path, readFileSync(path, 'utf8')]));
  const numbers = new Set([...text].filter(([path]) => path.endsWith('plugin.json')).map(([, its]) => (JSON.parse(its) as { version: string }).version));
  const sum = createHash('sha256').update(JSON.stringify([...text].map(([path, its]) => [path, its.replace(/"version": "[^"]*"/, '')]))).digest('hex').slice(0, 16);
  assert.equal(text.size, 7);
  assert.deepEqual([[...numbers], sum], [[NUMBERS.at(-1)?.[0]], NUMBERS.at(-1)?.[1]], 'the files and the number change together');
  for (const nth of [0, 1] as const) assert.equal(new Set(NUMBERS.map((one) => one[nth])).size, NUMBERS.length, 'no number stands for two plugins, and no plugin has two');
});
