import assert from 'node:assert/strict';
import test from 'node:test';
import * as texts from '../../../src/shared/domain/texts.ts';

const LONG = 'a'.repeat(1_001);
const WAY_OUT = ['..', '../a', 'a/..', 'a/../b', 'a/b/../../../c'];
const SIGNS = ['a\0b', 'a\nb', 'a\rb', '\x1b[2J', 'a\x7f', 'a\x9bb', '\ud83d'];

/** For each check what it takes and what it refuses. A name of texts.ts that is missing here fails the last test. */
const TABLE: Readonly<Record<string, readonly [is: (text: string) => boolean, takes: readonly string[], refuses: readonly string[]]>> = {
  Mark: [texts.isMark, ['m4k2x8s1', '0', 'a'.repeat(26)], ['', 'A', 'a b', 'a/b', '..', 'a\n', 'a'.repeat(27), '-a']],
  CommitNumber: [texts.isCommitNumber, ['0a'.repeat(20), '0a'.repeat(32)], ['', '9a0c55e1', 'A'.repeat(40), 'a'.repeat(39), 'a'.repeat(41), 'a'.repeat(63), `${'a'.repeat(40)}\n`, `--${'a'.repeat(38)}`, 'HEAD']],
  Sum: [texts.isSum, ['0a'.repeat(32)], ['', 'a'.repeat(63), 'a'.repeat(65), 'G'.repeat(64), `${'a'.repeat(64)}\n`]],
  CommandWord: [texts.isCommandWord, ['', 'npm', 'a=b c "d" \'e\'\n', 'a'.repeat(200_000)], ['a\0', 'a'.repeat(200_001)]],
  FileName: [texts.isFileName, ['a', 'report/*', '$TMPDIR/logs-*', '.git/passed', 'a..b', '...', 'report/', 'with space', 'a'.repeat(1_000), '\u{1f41f}'], ['', '/a', '/', LONG, ...WAY_OUT, ...SIGNS]],
  FolderName: [texts.isFolderName, ['', 'a', 'a/b'], ['/a', LONG, ...WAY_OUT, ...SIGNS]],
  WholePath: [texts.isWholePath, ['/', '/srv/work', '/a b'], ['', 'a', '//a', `/${LONG}`, ...WAY_OUT, ...WAY_OUT.map((path) => `/${path}`), ...SIGNS.map((path) => `/${path}`)]],
  Variable: [texts.isVariable, ['CI=1', 'A=', '_a1=b=c d\n"e"'], ['', 'CI', '=1', '1A=b', 'A-B=c', 'A B=c', ' A=b', 'A=\0', 'A\n=b']],
  Name: [texts.isName, ['Heron', 'brook/tidebook', 'the lid is closed soon', '-', 'a'.repeat(200), '\u{1f41f}'], ['', ' ', 'a'.repeat(201), ...SIGNS]],
  VolumeName: [texts.isVolumeName, ['package-store', 'a1', 'A_b.c-', 'a'.repeat(200)], ['', 'a', '.a', '-a', '_a', 'a b', 'a/b', '/srv', './a', 'a:b', 'a,b', 'a'.repeat(201), 'caf\u00e9', ...SIGNS]],
  SettingsText: [texts.isSettingsText, ['', '{\n  "form": 1\n}\n'], ['{\0}', 'a'.repeat(10_000_001)]],
  ServiceKey: [texts.isServiceKey, ['service-key-EXAMPLE', 'a'.repeat(500)], ['', 'a'.repeat(7), 'a'.repeat(501), 'two words', 'caf\u00e9-12345', ...SIGNS]],
  Address: [texts.isAddress, ['example.com/brook/tidebook', 'example.com/~alice/a_b.c', 'localhost/a'], ['', 'example.com', 'example.com/', '/a', 'https://example.com/a', 'bob@example.com/a', 'example.com:22/a', 'Example.com/a', 'example.com/../a', 'example.com//a', '-a.example.com/a', 'example.com/a b', `example.com/${'a'.repeat(500)}`]],
  Instant: [texts.isInstant, ['2027-04-14T12:10:00Z'], ['', '2027-04-14', '2027-04-14T12:10:00', '2027-04-14T12:10:00.000Z', '2027-04-14T12:10:00+02:00', '2027-13-14T12:10:00Z', '2027-04-14T25:10:00Z', '2027-04-14T12:10:00Z\n']],
  Fresh: [texts.isFresh, ['0a'.repeat(20)], ['', 'a'.repeat(39), 'a'.repeat(41), 'A'.repeat(40), `${'a'.repeat(39)}g`, `${'a'.repeat(40)}\n`]],
  ContainerNumber: [texts.isContainerNumber, ['0a'.repeat(32)], ['', 'a'.repeat(12), 'a'.repeat(65), 'A'.repeat(64), `${'a'.repeat(63)}/`, `${'a'.repeat(64)}\n`, '--privileged']],
};

for (const [name, [is, takes, refuses]] of Object.entries(TABLE)) test(`${name}: takes what it names, and no bad text`, () => {
  for (const text of takes) assert.ok(is(text), `takes ${JSON.stringify(text.slice(0, 80))}`);
  for (const text of refuses) assert.ok(!is(text), `refuses ${JSON.stringify(text.slice(0, 80))}`);
});

test('Bytes have a size that can be counted', () => {
  const sized = (size: number) => texts.isBytes({ size, async *pieces() {} });
  assert.deepEqual([0, 5, -1, 1.5, NaN, Infinity].map(sized), [true, true, false, false, false, false]);
});

test('every check of texts.ts is tried here', () => {
  assert.deepEqual(Object.keys(texts).sort(), [...Object.keys(TABLE), 'Bytes'].map((name) => `is${name}`).sort());
});
