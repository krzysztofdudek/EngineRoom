// The folder of a run belongs to several parts of the program, and each name in it to one of them.
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import test from 'node:test';
import { IN_RUN } from '../../src/shared/domain/run-folder.ts';

const sources = globSync('src/{run,passage,programs}/**/*.ts').map((file) => ({ file, text: readFileSync(file, 'utf8') }));

test('design: every name in the folder of a run belongs to one part, and all of them stand in one place', () => {
  const parts = new Map<string, Set<string>>();
  // The two systems of one port take turns, and never stand on the same computer.
  for (const { file, text } of sources) for (const [, name = ''] of text.matchAll(/\binRun\([^;]*?, '([a-z-]+)'\)/g)) parts.set(name, (parts.get(name) ?? new Set()).add(dirname(file)));
  assert.deepEqual([...parts.keys()].toSorted(), [...IN_RUN].toSorted());
  assert.deepEqual([...parts].filter(([, all]) => all.size !== 1), []);
  assert.equal(new Set(IN_RUN).size, IN_RUN.length);
});

test('design: no part of the program puts a name into the folder of a run by itself', () => {
  const adapters = sources.filter(({ file }) => file.includes('/adapters/') || file.startsWith('src/programs/'));
  assert.ok(adapters.length > 10);
  assert.deepEqual(adapters.filter(({ text }) => /\/\$\{run\}\/|(?:runs|atWork)\}?\/\$\{\w+\}\/\w/.test(text)).map(({ file }) => file), []);
});
