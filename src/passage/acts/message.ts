// A message as it lies on the connection, the same in both directions.
import { fault } from '../../shared/domain/fault.ts';
import { isBytes, type Bytes } from '../../shared/domain/texts.ts';
import { LARGEST as ASK } from '../calls/ask.ts';
import { LARGEST as FETCH } from '../calls/fetch.ts';
import { LARGEST as FILES } from '../calls/files.ts';
import { LARGEST as PLACE } from '../calls/place.ts';
import { LARGEST as REPORT } from '../calls/report.ts';
import { fits, LINE_MOST, readLine, writeLine, type Line, type Word } from '../domain/line.ts';
import type { End } from '../ports/end.ts';

const LARGEST: Readonly<Record<Word, number>> = { ask: ASK, fetch: FETCH, place: PLACE, report: REPORT, files: FILES };
/** The most bytes that are asked for at once. */
const PIECE = 1_000_000;
const NONE: Bytes = { size: 0, async *pieces() {} };

const ENCODER = new TextEncoder();
const DECODER = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const encoded = (said: object) => ENCODER.encode(JSON.stringify(said));

/** What a message counts, its JSON and its bytes. */
export const weightOf = ({ bytes = NONE, ...said }: { readonly bytes?: Bytes }) => encoded(said).length + bytes.size;

/**
 * Says one message; `bytes` among its fields come after the JSON of the others. `short` when fewer or
 * more of them came than their size says, and then the other end cannot go on either.
 */
export async function say(end: End, way: 'call' | 'answer', word: Word, message: object): Promise<'said' | 'gone' | 'short'> {
  const { bytes = NONE, ...said } = message as { readonly bytes?: Bytes };
  const json = encoded(said);
  const line = { word, json: json.length, bytes: bytes.size };
  if (!isBytes(bytes) || !fits(line, way, LARGEST[word])) throw fault(`the ${way} ${word} may not hold ${line.json} and ${line.bytes} bytes`);
  const head = ENCODER.encode(writeLine(line));
  const whole = new Uint8Array(head.length + json.length);
  whole.set(head);
  whole.set(json, head.length);
  if (await end.write(whole) === 'gone') return 'gone';
  let left = bytes.size;
  if (left > 0) for await (const piece of bytes.pieces()) {
    if (piece === 'gone' || piece.length > left) return 'short';
    left -= piece.length;
    if (await end.write(piece) === 'gone') return 'gone';
    if (left === 0) break;
  }
  return left === 0 ? 'said' : 'short';
}

/** Reads the line of a message and judges it, before anything of the rest is read. */
export async function hearLine(end: End, way: 'call' | 'answer'): Promise<Line | 'wrong' | 'gone'> {
  const heard = await end.line(LINE_MOST);
  if (heard === 'gone') return 'gone';
  const line = heard === 'no line' ? undefined : readLine(heard.line);
  return line && fits(line, way, LARGEST[line.word]) ? line : 'wrong';
}

export async function hearJson(end: End, size: number): Promise<{ readonly json: unknown } | 'wrong' | 'gone'> {
  const bytes = await read(end, size);
  if (bytes === 'gone') return 'gone';
  try {
    return { json: JSON.parse(DECODER.decode(bytes)) };
  } catch {
    // Whatever these two do not take is no JSON in UTF-8, and nothing else can fail here.
    return 'wrong';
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

export type Incoming = {
  readonly bytes: Bytes;
  /** Reads what nobody has read, and says whether all of it came. */
  rest(): Promise<'whole' | 'gone'>;
};
/** The bytes after a JSON. They are read from the connection as somebody asks for them. */
export function incoming(end: End, size: number): Incoming {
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
  return {
    bytes: { size, pieces },
    async rest() { while (left > 0 && !broken) await next(); return broken ? 'gone' : 'whole'; },
  };
}

/** All bytes in one, for a message that is small enough. */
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
