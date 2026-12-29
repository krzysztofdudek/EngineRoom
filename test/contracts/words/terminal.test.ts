import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import test from 'node:test';
import { inventedTerminal } from '../../../sim/ports/words/terminal.ts';
import { terminalOn } from '../../../src/words/adapters/terminal/node.ts';
import type { Cut, Terminal } from '../../../src/words/ports/terminal.ts';

type Side = { readonly terminal: Terminal; read(stream: 'out' | 'err'): string; cuts(by: Cut): void; shuts(stream: 'out' | 'err'): Promise<void>; /** What a person will type when asked. */ types(line: string | 'SIGINT'): void };
const bytes = (text: string) => new TextEncoder().encode(text);

function contract(side: string, open: () => Side) {
  test(`${side} terminal: both streams get their own, whole and in their order`, async () => {
    const { terminal, read } = open();
    await terminal.write('out', bytes('one '));
    await terminal.write('err', bytes('beside'));
    await terminal.write('out', Uint8Array.of());
    await terminal.write('out', bytes('two'));
    assert.deepEqual([read('out'), read('err')], ['one two', 'beside']);
  });
  test(`${side} terminal: when nobody reads any more, the program goes on`, async () => {
    const { terminal, read, shuts } = open();
    await shuts('out');
    await terminal.write('out', bytes('lost'));
    await terminal.write('out', bytes('lost'));
    await terminal.write('err', bytes('heard'));
    assert.equal(read('err'), 'heard');
  });
  test(`${side} terminal: tells who cut it, until nobody asks any more`, () => {
    const { terminal, cuts } = open();
    const heard: Cut[] = [];
    const calm = terminal.cut((by) => heard.push(by));
    for (const by of ['SIGHUP', 'SIGINT', 'SIGTERM'] as const) cuts(by);
    calm();
    cuts('SIGTERM');
    assert.deepEqual(heard, ['SIGHUP', 'SIGINT', 'SIGTERM']);
  });
  test(`${side} terminal: a line that somebody types stands nowhere, and without a keyboard nobody is asked`, async () => {
    const { terminal, read, types } = open();
    types('service-key-EXAMPLE');
    assert.deepEqual(await terminal.asks(bytes('Key: ')), { typed: 'service-key-EXAMPLE' });
    types('SIGINT');
    assert.equal(await terminal.asks(bytes('Again: ')), 'SIGINT');
    assert.deepEqual([read('out'), read('err')], ['', 'Key: \nAgain: \n']);
    const alone = open();
    assert.deepEqual([await alone.terminal.asks(bytes('Key: ')), alone.read('err')], ['nobody', '']);
  });
}

contract('simulated', () => {
  const screen = inventedTerminal();
  return { terminal: screen, read: (stream) => screen[stream], cuts: screen.cuts, types: screen.types, shuts: async (stream) => screen.shuts(stream) };
});
/** A keyboard that is there as soon as somebody will type, and says whether what is typed shows. */
function keyboard() {
  const [keys, lines, raws] = [new PassThrough(), [] as string[], [] as boolean[]];
  return Object.assign(keys, {
    isTTY: false, raws,
    setRawMode(raw: boolean) { raws.push(raw); const line = raw ? lines.shift() : undefined; if (line !== undefined) keys.write(line); },
    types(line: string) { this.isTTY = true; lines.push(line === 'SIGINT' ? 'half\u0003' : `${line}\r`); },
  });
}
contract('real', () => {
  const [signals, streams, keys] = [new EventEmitter(), { out: new PassThrough(), err: new PassThrough() }, keyboard()];
  /** One look may give only the first piece of what is there. */
  const read = (stream: 'out' | 'err') => { let all = ''; for (let one = streams[stream].read(); one !== null; one = streams[stream].read()) all += String(one); return all; };
  return {
    terminal: terminalOn(streams, signals, () => keys), types: (line) => keys.types(line), read, cuts: (by) => signals.emit(by),
    async shuts(stream) { await new Promise((resolve) => { streams[stream].once('close', resolve).destroy(new Error('EPIPE')); }); },
  };
});
test('real terminal: what another program hands over is read to its end, and a person who sits there is not waited for', async () => {
  const streams = { out: new PassThrough(), err: new PassThrough() };
  const input = keyboard();
  const came = terminalOn(streams, new EventEmitter(), () => input).given();
  for (const piece of [Buffer.from('{"a":"\u2192').subarray(0, 7), Buffer.from('\u2192').subarray(1), '"}']) input.write(piece);
  input.end();
  assert.equal(await came, '{"a":"\u2192"}');
  assert.equal(await terminalOn(streams, new EventEmitter(), () => Object.assign(keyboard(), { isTTY: true })).given(), '');
  assert.equal(await terminalOn(streams, new EventEmitter()).given(), '');
});
test('real terminal: a slow reader holds the program back', async () => {
  const held: (() => void)[] = [];
  const slow = new Writable({ write(_piece, _how, done) { held.push(done); } });
  let written = false;
  const goes = terminalOn({ out: slow, err: slow }, new EventEmitter()).write('out', bytes('much')).then(() => { written = true; });
  await Promise.resolve();
  assert.equal(written, false);
  held[0]?.();
  await goes;
});
test('real terminal: a hidden line can be mended, comes in pieces, and leaves the keyboard as it was', async () => {
  const [keys, streams] = [keyboard(), { out: new PassThrough(), err: new PassThrough() }];
  keys.isTTY = true;
  const came = terminalOn(streams, new EventEmitter(), () => keys).asks(bytes('Key: '));
  for (const piece of ['ab', 'x\u007f', 'c\u001b', 'd\n', 'more']) keys.write(piece);
  assert.deepEqual(await came, { typed: 'abcd' });
  assert.deepEqual([keys.raws, keys.isPaused(), keys.listenerCount('end')], [[true, false], true, 0]);
  const gone = Object.assign(keyboard(), { isTTY: true });
  gone.end();
  const closed = terminalOn(streams, new EventEmitter(), () => gone).asks(bytes('Key: '));
  assert.deepEqual(await closed, { typed: '' }, 'a keyboard that is gone types nothing');
});
