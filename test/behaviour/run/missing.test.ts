import assert from 'node:assert/strict';
import test from 'node:test';
import { isHanging, missingIn, stirredBy } from '../../../src/run/offers.ts';

test('the name of a missing program stands where a shell writes it, and only something that looks like one is taken', () => {
  for (const [said, is] of [
    ['tools/docs.sh: 3: pandoc: not found', 'pandoc'],
    ['sh: 1: exec: eslnt: not found', 'eslnt'],
    ['bash: line 1: eslnt: command not found', 'eslnt'],
    ['sh: pandoc: not found', 'pandoc'],
    ['zsh:1: command not found: pandoc', 'pandoc'],
    ["env: 'python3.12': No such file or directory\nenv: use -[v]S to pass options in shebang lines", 'python3.12'],
    ['/usr/bin/env: \u2018node\u2019: No such file or directory', 'node'],
    ['env: node: No such file or directory', 'node'],
    ['nice: pandoc: No such file or directory (os error 2)', 'pandoc'],
    ['fish: Unknown command: pandoc', 'pandoc'],
    ['\x1b[31msh: 1: pandoc: not found\x1b[0m\r\nnpm error code 127\r\n', 'pandoc'],
    ['sh: 1: first: not found\nsh: 1: last: not found\n', 'last'],
    // A path is of the project, and nobody else has it.
    ['sh: 1: ./tools/docs.sh: not found', null],
    ['bash: line 1: /opt/docs/run: No such file or directory', null],
    ['cat: notes.txt: No such file or directory', null],
    ['sh: 1: --force: not found', null],
    [`sh: 1: ${'x'.repeat(101)}: not found`, null],
    ['timeout: failed to execute process: No such file or directory (os error 2)', null],
    ['ksh[3]: pandoc: not found', 'pandoc'],
    ['/bin/bash: pandoc: command not found', 'pandoc'],
    ['tools/docs.sh: line 3: exec: pandoc: not found', 'pandoc'],
    // What a program says of its own things.
    ['GET /users: 42: not found', null],
    ['error: user: not found', null],
    ['finish: page: not found', null],
    ['', null],
  ] as const) assert.equal(missingIn(said), is, said);
});

test('a command hangs when it did no work for so long, and little work adds up', () => {
  const [MINUTE, quiet] = [60_000, 300_000];
  const begins = { at: 0, worked: 1_000 };
  const looked = (ms: number, at = quiet) => stirredBy(begins, { at, worked: 1_000 + ms }, quiet);
  assert.deepEqual([looked(6_000), looked(6_001)], [begins, { at: quiet, worked: 7_001 }]);
  assert.deepEqual([quiet - 1, quiet, quiet + MINUTE].map((at) => isHanging(begins, { at, worked: 1_000 }, quiet)), [false, true, true]);
});
