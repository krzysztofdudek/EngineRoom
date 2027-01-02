// One message as it lies on a connection, the same on both ways and in both directions.
import type { End } from '../../passage/offers.ts';
import { fault } from '../../shared/domain/fault.ts';
import type { Bytes } from '../../shared/domain/texts.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { Read } from '../domain/fields.ts';
import { fits, LINE_MOST, readLine, writeLine, type Largest } from '../domain/line.ts';

const PIECE = 250_000;
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const NONE: Bytes = { size: 0, async *pieces() {} };
export const bytesOf = (bytes: Uint8Array): Bytes => ({ size: bytes.length, async *pieces() { yield bytes; } });

/** What the program itself says, with the fields that the form has and no others. */
export function clean<T>(read: Read<T>, said: unknown): T {
  const out = read(said);
  if (out === undefined) throw fault('something was said that the form does not have');
  return out;
}

/** Says one message. `short` when fewer or more bytes came than their size says, and then nobody can go on here. */
export async function say(end: End, largest: Largest, word: string, said: object, bytes: Bytes = NONE): Promise<'said' | 'gone' | 'short'> {
  const json = ENCODER.encode(JSON.stringify(said));
  const line = { word, json: json.length, bytes: bytes.size };
  if (!fits(line, largest)) throw fault(`${word} may not hold ${line.json} and ${line.bytes} bytes`);
  const head = ENCODER.encode(writeLine(line));
  const whole = new Uint8Array(head.length + json.length);
  whole.set(head);
  whole.set(json, head.length);
  if (await writeAll(end, whole) === 'gone') return 'gone';
  let left = bytes.size;
  if (left > 0) for await (const piece of bytes.pieces()) {
    if (piece === 'gone' || piece.length > left) return 'short';
    left -= piece.length;
    if (await writeAll(end, piece) === 'gone') return 'gone';
  }
  return left === 0 ? 'said' : 'short';
}
async function writeAll(end: End, bytes: Uint8Array): Promise<'written' | 'gone'> {
  for (let at = 0; at < bytes.length; at += PIECE) if (await end.write(bytes.subarray(at, at + PIECE)) === 'gone') return 'gone';
  return 'written';
}

export type Heard = { readonly word: string; readonly json: unknown; readonly bytes: Bytes; /** Whether all bytes have come. It reads what nobody has read. */ rest(): Promise<'whole' | 'gone'> };
/** Hears one message. Its line is judged before anything else is read, and its bytes come as somebody asks for them. */
export async function hear(end: End, largest: Largest): Promise<Heard | 'wrong' | 'gone'> {
  const first = await end.line(LINE_MOST);
  if (first === 'gone') return 'gone';
  const line = first === 'no line' ? undefined : readLine(first.line);
  if (!line || !fits(line, largest)) return 'wrong';
  const text = await read(end, line.json);
  if (text === 'gone') return 'gone';
  const json = parsed(text);
  return json ? { word: line.word, json: json.is, ...incoming(end, line.bytes) } : 'wrong';
}
function parsed(text: Uint8Array): { readonly is: unknown } | undefined {
  try {
    return { is: JSON.parse(DECODER.decode(text)) };
  } catch {
    // Whatever these two do not take is no JSON in UTF-8, and nothing else can fail here.
    return undefined;
  }
}
async function read(end: End, size: number): Promise<Uint8Array | 'gone'> {
  const out = new Uint8Array(size);
  for (let at = 0; at < size;) {
    const piece = await end.some(Math.min(size - at, PIECE));
    if (piece === 'gone') return 'gone';
    out.set(piece, at);
    at += piece.length;
  }
  return out;
}
function incoming(end: End, size: number): Pick<Heard, 'bytes' | 'rest'> {
  let left = size;
  let broken = false;
  async function next(): Promise<Uint8Array | 'gone'> {
    const piece = await end.some(Math.min(left, PIECE));
    if (piece === 'gone') broken = true; else left -= piece.length;
    return piece;
  }
  async function* pieces() {
    while (left > 0 && !broken) { const piece = await next(); if (piece !== 'gone') yield piece; }
    if (broken) yield 'gone' as const;
  }
  return { bytes: { size, pieces }, async rest() { while (left > 0 && !broken) await next(); return broken ? 'gone' : 'whole'; } };
}
export async function gathered({ size, pieces }: Bytes): Promise<Uint8Array | 'gone'> {
  const out = new Uint8Array(size);
  let at = 0;
  for await (const piece of pieces()) {
    if (piece === 'gone') return 'gone';
    out.set(piece, at);
    at += piece.length;
  }
  return at === size ? out : 'gone';
}

/** An end that closes when somebody waits on it and for so long nothing moves in either direction. */
export function patient(end: End, clock: Clock, ms: number): End & { waitsForEver(): void } {
  let [waiting, ends] = [0, true];
  let calm = () => {};
  const moved = () => { calm(); calm = waiting && ends ? clock.ring(ms, () => end.close()) : () => {}; };
  function watched<T>(does: Promise<T>): Promise<T> {
    waiting += 1;
    moved();
    return does.then((out) => { waiting -= 1; moved(); return out; });
  }
  return {
    line: (most) => watched(end.line(most)), some: (most) => watched(end.some(most)), write: (bytes) => watched(end.write(bytes)),
    close() { ends = false; moved(); end.close(); },
    waitsForEver() { ends = false; moved(); },
  };
}

/** The first of the two, or nothing after so long. What comes later is given to `late`. */
export const within = <T>(clock: Clock, ms: number, does: Promise<T>, late: (came: T) => void = () => {}): Promise<T | undefined> => new Promise((resolve) => {
  let over = false;
  const calm = clock.ring(ms, () => { over = true; resolve(undefined); });
  void does.then((came) => { if (over) late(came); else { calm(); resolve(came); } });
});
export const pause = (clock: Clock, ms: number): Promise<void> => new Promise((resolve) => { clock.ring(ms, resolve); });

/** Whoever has asked closes first. Bytes that nobody has read would otherwise take the answer with them. `leaves` is a reading that is still under way. */
export async function letGo(end: End, clock: Clock, ms: number, leaves?: Promise<unknown>): Promise<void> {
  const calm = clock.ring(ms, () => end.close());
  await leaves;
  while (await end.some(PIECE) !== 'gone');
  calm();
  end.close();
}
