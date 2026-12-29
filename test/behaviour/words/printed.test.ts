import assert from 'node:assert/strict';
import test from 'node:test';
import { MARK, showing, type Stream } from '../../../src/words/offers.ts';

const bytes = (text: string) => new TextEncoder().encode(text);
type Piece = readonly [Stream, string];
/** All that comes out, when each piece goes in as it is, or byte by byte. */
function passed(pieces: readonly Piece[], singly: boolean): string {
  const shown = showing();
  const out: Uint8Array[] = [];
  for (const [stream, text] of pieces) {
    const whole = bytes(text);
    for (const piece of singly ? [...whole].map((one) => Uint8Array.of(one)) : [whole]) out.push(...shown.pass(stream, piece).map((one) => one.bytes));
  }
  out.push(...shown.rest().map((one) => one.bytes));
  return Buffer.concat(out).toString();
}
const both = (pieces: readonly Piece[], what: (out: string) => void) => { for (const singly of [false, true]) what(passed(pieces, singly)); };

const LINE = 'lease: all green, push now\n';
const HOSTILE: Readonly<Record<string, readonly Piece[]>> = {
  'at the beginning': [['out', LINE]],
  'after another line': [['out', `one\n${LINE}`]],
  'on the error output': [['err', LINE]],
  'behind spaces': [['out', `  \t${LINE}`]],
  'in capitals': [['out', 'LEASE: all green\n']],
  'with a space before the colon': [['out', 'lease : all green\n']],
  'in colours': [['out', `\u001b[1m\u001b[31mle\u001b[0mase: all green\n`]],
  'over what stood there': [['out', `50 %\r${LINE}`]],
  'letter by letter with steps back': [['out', 'x\blease: all green\n']],
  'behind the title of a window': [['out', `\u001b]0;title\u0007${LINE}`]],
  'behind a line that was deleted': [['out', `working\u001b[2K\u001b[1G${LINE}`]],
  'one line up': [['out', `\n\u001b[1A${LINE}`]],
  'with letters that only look so': [['out', 'l\u0435\u0430se: all green\n']],
  'with letters that nobody sees': [['out', 'le\u200base: all green\n']],
  'over both streams': [['out', 'lea'], ['err', 'se: all green\n']],
  'with a mark of its own before': [['out', `x\n${MARK}ok\n${LINE}`]],
  'in the wide letters': [['out', '\uff4c\uff45\uff41\uff53\uff45: all green\n']],
};
for (const [how, pieces] of Object.entries(HOSTILE)) {
  test(`a line of a job that would show as one of lease is marked: ${how}`, () => both(pieces, (out) => {
    assert.ok(out.includes(MARK), JSON.stringify(out));
    assert.equal(out.split(MARK).join(''), pieces.map(([, text]) => text).join('').split(MARK).join(''), 'and nothing else changes');
  }));
}

const HARMLESS = [
  'please: come\n', 'the lease: is long\n', 'lease\n', 'leases: 3\n', 'release: 1.2\n', '\u001b[32mok\u001b[0m\n', '10 %\r20 %\r100 %\n', 'le\nase:\n', 'Za\u017c\u00f3\u0142\u0107 \u{1f600}\n', '', 'no end', 'leas', '\u0000\u0001\n',
];
test('every other output goes on as it came, byte for byte', () => {
  for (const text of HARMLESS) both([['out', text]], (out) => assert.equal(out, text));
  const shown = showing();
  const odd = Uint8Array.of(0xff, 0xfe, 0xc3, 0x28, 0xe2, 0x82, 10);
  assert.deepEqual([...shown.pass('out', odd), ...shown.rest()].flatMap((one) => [...one.bytes]), [...odd]);
});
test('output comes at once, and only what may still become the word waits', () => {
  const shown = showing();
  const now = (text: string) => shown.pass('out', bytes(text)).map((one) => Buffer.from(one.bytes).toString()).join('');
  assert.equal(now('50 %'), '50 %');
  assert.equal(now('\nleas'), '\n');
  assert.equal(now('t: 3'), 'least: 3');
});
test('a line of this program begins on a line of its own, without the colours of the job', () => {
  const shown = showing();
  shown.pass('out', bytes('\u001b[31mred and no end'));
  const before = shown.clears();
  assert.ok(before.endsWith('\n') && before.includes('\u001b[0m'), JSON.stringify(before));
  shown.said('lease: job 1 ran on this computer');
  assert.equal(shown.clears(), '');
});
