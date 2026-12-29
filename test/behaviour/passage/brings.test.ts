import assert from 'node:assert/strict';
import test from 'node:test';
import { brings } from '../../../src/passage/offers.ts';

/** What `bring` says, the files that it means, and those that it does not. */
const TABLE: readonly (readonly [bring: string, means: readonly string[], not: readonly string[]])[] = [
  ['report/1.html', ['report/1.html', 'report/1.html/below'], ['report/1.htm', 'report/11.html', 'a/report/1.html', 'report', '1.html']],
  ['report', ['report', 'report/1.html', 'report/.hidden', 'report/deep/2.html'], ['reports/1.html', 'Report/1.html', 'my/report/1.html', '.report/1.html']],
  ['report/', ['report/1.html', 'report/.hidden'], ['reports/1.html']],
  ['report/**', ['report/1.html', 'report/.hidden', 'report/deep/.er/2.html'], ['reports/1.html', 'a/report/1.html']],
  ['report//**//', ['report/1.html'], ['reports/1.html']],
  ['./report/*', ['report/1.html'], ['a/report/1.html']],
  ['report/*', ['report/1.html', 'report/deep/2.html', 'report/deep/.hidden'], ['report', 'report/.hidden', 'report/.er/1.html', 'a/report/1.html']],
  ['report/.*', ['report/.hidden', 'report/.er/1.html'], ['report/1.html']],
  ['.git/passed-*', ['.git/passed-trees', '.git/passed-/a'], ['.git/HEAD', 'git/passed-trees']],
  ['*', ['a', 'a/.b', 'a/b/c'], ['.a', '.a/b']],
  ['*.log', ['a.log', '1.2.log', 'a.log/b'], ['.log', 'a.log2', 'a/b.log', 'log']],
  ['a*', ['a', 'a.b', 'abc/d'], ['ba', '.a']],
  ['*a*b*', ['ab', 'xaxbx', 'aab', 'a.b'], ['ba', 'a', 'b', '.ab']],
  ['ab*ba', ['abba', 'abxba', 'abab-ba'], ['aba', 'ab', 'ba']],
  ['a*a*a', ['aaa', 'abaca'], ['aa', 'a']],
  ['**', ['a', 'a/.b', 'a/b'], ['.a', '.a/b']],
  ['**/*.xml', ['a.xml', 'a/b.xml', 'a/b/c.xml'], ['a.xmls', '.a/b.xml', 'a/.b/c.xml', 'a/.xml']],
  ['out/**/face', ['out/face', 'out/a/face', 'out/a/b/face', 'out/a/face/1.png'], ['out/faces', 'face', 'out/.a/face', 'out/a']],
  ['out/**/.trace', ['out/.trace', 'out/a/.trace'], ['out/.a/.trace', 'out/trace']],
  ['**/a/**/b', ['a/b', 'x/a/b', 'x/a/y/z/b'], ['b/a', 'x/b', 'a/.y/b']],
  ['*/*', ['a/b', 'a/b/c'], ['a', '.a/b', 'a/.b']],
  ['$TMPDIR/logs-*', ['$TMPDIR/logs-1', '$TMPDIR/logs-1/deep/.trace', '$TMPDIR/logs-'], ['$TMPDIR/logs', 'logs-1', '$TMPDIR/a/logs-1', 'a/$TMPDIR/logs-1']],
  ['$TMPDIR/**', ['$TMPDIR/a', '$TMPDIR/a/b'], ['$TMPDIR/.a', 'a', '$TMPDIR']],
  // What stands in `TMPDIR` is asked for by that word alone.
  ['**', [], ['$TMPDIR/a']], ['*/a', ['b/a'], ['$TMPDIR/a']], ['a', ['a'], ['$TMPDIR/a']], ['$TMPDIR/a', ['$TMPDIR/a'], ['a']],
  ['a/$TMPDIR/b', ['a/$TMPDIR/b'], ['b', 'a/b']],
  // What begins at the root, and what names nothing, means nothing.
  ['/', [], ['a']], ['/a', [], ['a', '/a']], ['$TMPDIR//a', [], ['a', '$TMPDIR/a']], ['', [], ['a']], ['.', [], ['a']], ['$TMPDIR/', [], ['a', '$TMPDIR/a']],
  // Only the star is a sign. Every other one stands for itself.
  ['a?', ['a?'], ['ab', 'a']], ['[ab]', ['[ab]'], ['a', 'b']], ['{a,b}', ['{a,b}'], ['a', 'b']], ['!a', ['!a'], ['b']], ['#a', ['#a'], ['a']], ['a.b', ['a.b'], ['axb']], ['+(a)', ['+(a)'], ['a', 'aa']],
];

test('what bring names comes back, and nothing beside it', () => {
  for (const [bring, means, not] of TABLE) {
    for (const file of means) assert.ok(brings([bring], file), `${bring} means ${file}`);
    for (const file of not) assert.ok(!brings([bring], file), `${bring} does not mean ${file}`);
  }
});

test('one of several is enough, and none names nothing', () => {
  assert.ok(brings(['dist/*', 'report/*'], 'report/1.html'));
  assert.ok(!brings(['dist/*', 'report/*'], 'src/1.html'));
  assert.ok(!brings([], 'report/1.html'));
});

test('no pattern holds up the receiver', () => {
  // Tried one after the other, the ways to read these two are more than there are atoms.
  assert.ok(!brings([`${'**/'.repeat(300)}b`], `${'a/'.repeat(480)}a`));
  assert.ok(!brings([`${'*a'.repeat(400)}b`], 'a'.repeat(1_000)));
});
