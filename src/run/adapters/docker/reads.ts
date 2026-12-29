// Reads what comes over a wire of Docker piece by piece, and writes what goes on.
import type { Wire } from '../../../careful/wires.ts';
import { chunkOf, type Length } from '../../domain/talk.ts';

const LINE_MOST = 1_000;
/** So much may lie here that nobody has asked for yet. */
const AHEAD = 1_000_000;
const PIECE = 256_000;
const END_OF_HEAD = '\r\n\r\n';

export type Reads = {
  /** Everything before the next empty line. */
  head(most: number): Promise<string | 'gone' | 'too-large'>;
  /** The bytes behind a head. `gone` comes last when they broke off, or were none that anybody could read. */
  body(length: Length): AsyncIterable<Uint8Array | 'gone'>;
  /** Says once when the other side has said all, until it is told to stop. What comes meanwhile is kept. */
  watch(gone: () => void): () => void;
};

export function readsOf(wire: Wire): Reads {
  let held: Buffer = Buffer.alloc(0);
  let come = 0;
  let over = wire.destroyed || wire.readableEnded;
  let waiting: (() => void)[] = [];
  const wake = () => { const all = waiting; waiting = []; for (const one of all) one(); };
  wire.on('readable', wake);
  wire.on('error', wake);
  for (const event of ['end', 'close']) wire.on(event, () => { over = true; wake(); });

  /** Waits until more has come than `seen`. Two can wait at once, and what one has read counts for the other. */
  async function more(seen: number): Promise<boolean> {
    for (;;) {
      if (come !== seen) return true;
      const piece = wire.read() as Buffer | null;
      if (piece) { held = held.length ? Buffer.concat([held, piece]) : piece; come += piece.length; wake(); return true; }
      if (over) return false;
      await new Promise<void>((resolve) => { waiting.push(resolve); });
    }
  }
  const take = (size: number) => { const taken = held.subarray(0, size); held = held.subarray(size); return taken; };
  async function until(sign: string, most: number): Promise<string | 'gone' | 'too-large'> {
    for (;;) {
      const [seen, at] = [come, held.subarray(0, most).indexOf(sign)];
      if (at >= 0) return take(at + sign.length).subarray(0, at).toString('latin1');
      if (held.length >= most) return 'too-large';
      if (!await more(seen)) return 'gone';
    }
  }
  async function* bytes(size: number): AsyncGenerator<Uint8Array | 'gone'> {
    for (let left = size; left > 0;) {
      if (!held.length && !await more(come)) { yield 'gone'; return; }
      const piece = take(Math.min(left, PIECE));
      left -= piece.length;
      yield piece;
    }
  }
  return {
    head: (most) => until(END_OF_HEAD, most),
    async *body(length) {
      if (typeof length === 'object') { yield* bytes(length.bytes); return; }
      if (length === 'open') { while (held.length || await more(come)) yield take(PIECE); if (wire.destroyed && !wire.readableEnded) yield 'gone'; return; }
      for (;;) {
        const line = await until('\r\n', LINE_MOST);
        const size = chunkOf(line);
        if (size === 'not-understood') { yield 'gone'; return; }
        if (size === 0) break;
        for await (const piece of bytes(size)) { yield piece; if (piece === 'gone') return; }
        if (await until('\r\n', 2) !== '') { yield 'gone'; return; }
      }
      // Lines behind the last piece say something of the body. Nobody here needs it.
      for (let lines = 0; lines < 100; lines += 1) {
        const line = await until('\r\n', LINE_MOST);
        if (line === '') return;
        if (line === 'gone' || line === 'too-large') break;
      }
      yield 'gone';
    },
    watch(gone) {
      let stopped = false;
      void (async () => {
        while (!stopped && held.length < AHEAD) if (!await more(come)) { if (!stopped) gone(); return; }
      })();
      return () => { stopped = true; };
    },
  };
}

/** The lines of what comes, each as it is. One that is longer than anybody means ends them. */
export async function* linesOf(pieces: AsyncIterable<Uint8Array | 'gone'>, most: number): AsyncGenerator<string> {
  let held = '';
  for await (const piece of pieces) {
    if (piece === 'gone') { yield piece; return; }
    const lines = `${held}${Buffer.from(piece).toString('latin1')}`.split('\n');
    held = lines.pop() ?? '';
    for (const line of lines) if (line.trim()) yield line;
    if (held.length > most) { yield 'gone'; return; }
  }
  if (held.trim()) yield held;
}

/** Writes, and waits until the system has taken it. Nobody reads slower than somebody writes. */
export const write = (wire: Wire, bytes: Uint8Array | string): Promise<'written' | 'gone'> => new Promise((resolve) => {
  if (wire.destroyed || wire.writableEnded) { resolve('gone'); return; }
  const gone = () => resolve('gone');
  wire.once('close', gone);
  wire.write(bytes, (error) => { wire.off('close', gone); resolve(error ? 'gone' : 'written'); });
});

/** Writes what comes, in the way that its head has promised. */
export async function send(wire: Wire, pieces: AsyncIterable<Uint8Array | 'gone'>, length: Length): Promise<'whole' | 'gone'> {
  for await (const piece of pieces) {
    if (piece === 'gone') return 'gone';
    if (!piece.length) continue;
    const how = await write(wire, length === 'chunked' ? Buffer.concat([Buffer.from(`${piece.length.toString(16)}\r\n`), piece, Buffer.from('\r\n')]) : piece);
    if (how === 'gone') return 'gone';
  }
  return length === 'chunked' && await write(wire, '0\r\n\r\n') === 'gone' ? 'gone' : 'whole';
}

/** All of it, or nothing when it broke off or is more than anybody can mean. */
export async function gathered(pieces: AsyncIterable<Uint8Array | 'gone'>, most: number): Promise<Buffer | 'gone' | 'too-large'> {
  const [out, size]: [Uint8Array[], { all: number }] = [[], { all: 0 }];
  for await (const piece of pieces) {
    if (piece === 'gone') return 'gone';
    size.all += piece.length;
    if (size.all > most) return 'too-large';
    out.push(piece);
  }
  return Buffer.concat(out);
}
