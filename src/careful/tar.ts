// Reads and writes an archive as `tar` does, piece by piece, so that a large one never lies in memory.
const BLOCK = 512;
const text = (bytes: Uint8Array) => { const end = bytes.indexOf(0); return Buffer.from(bytes.subarray(0, end < 0 ? bytes.length : end)).toString(); };
const octal = (bytes: Uint8Array) => Number.parseInt(text(bytes).trim() || '0', 8);
/** More than eight digits can say stands there as a plain number, with the first bit set. */
const sizeIn = (bytes: Uint8Array) => ((bytes[0] ?? 0) & 0x80) ? Number(Buffer.from(bytes).readBigUInt64BE(bytes.length - 8)) : octal(bytes);

const padding = (size: number) => Math.ceil(size / BLOCK) * BLOCK - size;

/** `<length> <key>=<value>` and a line feed, one behind the other. */
function recordsIn(bytes: Buffer): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  for (let at = 0; at < bytes.length;) {
    const length = Number.parseInt(bytes.subarray(at, bytes.indexOf(32, at)).toString(), 10);
    if (!(length > 0)) break;
    const line = bytes.subarray(bytes.indexOf(32, at) + 1, at + length - 1);
    out.set(line.subarray(0, line.indexOf(61)).toString(), line.subarray(line.indexOf(61) + 1).toString());
    at += length;
  }
  return out;
}

export type Entry = {
  readonly name: string;
  /** `same` is a second name for a file that came before. */
  readonly kind: 'file' | 'folder' | 'link' | 'same';
  readonly leads: string; readonly mode: number;
  /** They are gone once the next entry was asked for. */
  readonly bytes: AsyncIterable<Uint8Array>;
};
const KINDS: Readonly<Record<string, Entry['kind']>> = { 0: 'file', 7: 'file', 1: 'same', 2: 'link', 5: 'folder' };

/** Every entry in its order. An archive that breaks off is an error, like one that is none. */
export async function* entriesOf(source: AsyncIterable<Uint8Array>): AsyncGenerator<Entry> {
  const come = source[Symbol.asyncIterator]();
  let held: Buffer = Buffer.alloc(0);
  async function some(most: number): Promise<Buffer> {
    while (!held.length) {
      const next = await come.next();
      if (next.done) throw Object.assign(new Error('cut'), { code: 'CUT' });
      held = Buffer.from(next.value);
    }
    const taken = held.subarray(0, most);
    held = held.subarray(taken.length);
    return taken;
  }
  async function all(size: number): Promise<Buffer> {
    const parts: Buffer[] = [];
    for (let left = size; left > 0;) { const part = await some(left); parts.push(part); left -= part.length; }
    return Buffer.concat(parts);
  }
  let more: ReadonlyMap<string, string> = new Map();
  for (;;) {
    const head = await all(BLOCK);
    if (head.every((byte) => byte === 0)) return;
    const kind = String.fromCharCode(head[156] || 48);
    const size = 'xgLK'.includes(kind) ? sizeIn(head.subarray(124, 136)) : Number(more.get('size') ?? sizeIn(head.subarray(124, 136)));
    if ('xgLK'.includes(kind)) {
      const said = await all(size);
      await all(padding(size));
      if (kind === 'x') more = new Map([...more, ...recordsIn(said)]);
      else if (kind !== 'g') more = new Map([...more, [kind === 'L' ? 'path' : 'linkpath', text(said)]]);
      continue;
    }
    const before = head.subarray(257, 263).toString('latin1') === 'ustar\0' ? text(head.subarray(345, 500)) : '';
    const name = (more.get('path') ?? `${before && `${before}/`}${text(head.subarray(0, 100))}`).replace(/^(\.\/)+/, '').replace(/\/+$/, '');
    let left = size;
    async function* bytes() { while (left > 0) { const part = await some(left); left -= part.length; yield part; } }
    const known = KINDS[kind];
    if (known) yield { name, kind: known, leads: more.get('linkpath') ?? text(head.subarray(157, 257)), mode: octal(head.subarray(100, 108)) & 0o777, bytes: bytes() };
    while (left > 0) left -= (await some(left)).length;
    await all(padding(size));
    more = new Map();
  }
}

const field = (text: string, length: number) => { const out = Buffer.alloc(length); out.write(text); return out; };
const digits = (number: number, length: number) => field(number.toString(8).padStart(length - 1, '0'), length);
const NAME_MOST = 100;
const filled = (bytes: Uint8Array) => Buffer.concat([bytes, Buffer.alloc(Math.ceil(bytes.length / BLOCK) * BLOCK - bytes.length)]);
/** Without a time and without an owner, so that the same files make the same archive. */
function block(name: Uint8Array, kind: string, leads: Uint8Array, mode: number, size: number): Buffer {
  const parts = [Buffer.concat([name.subarray(0, NAME_MOST), Buffer.alloc(Math.max(0, NAME_MOST - name.length))]), digits(mode, 8), digits(0, 8), digits(0, 8), digits(size, 12), digits(0, 12), Buffer.alloc(8, ' '), Buffer.from(kind),
    Buffer.concat([leads.subarray(0, NAME_MOST), Buffer.alloc(Math.max(0, NAME_MOST - leads.length))]), field('ustar', 6), Buffer.from('00')];
  const head = filled(Buffer.concat(parts));
  head.write(`${head.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, '0')}\0 `, 148);
  return head;
}
const record = (key: string, value: string) => {
  const rest = Buffer.byteLength(` ${key}=${value}\n`);
  let length = rest;
  while (length !== rest + `${length}`.length) length = rest + `${length}`.length;
  return `${length} ${key}=${value}\n`;
};
/** What stands in front of the bytes of an entry. A long name gets an entry of its own before it. */
export function headOf({ name, kind, leads, mode, size }: Pick<Entry, 'name' | 'leads' | 'mode'> & { readonly kind: 'file' | 'folder' | 'link'; readonly size: number }): Uint8Array {
  const [path, to] = [Buffer.from(kind === 'folder' ? `${name}/` : name), Buffer.from(leads)];
  const said = Buffer.from(`${path.length > NAME_MOST ? record('path', path.toString()) : ''}${to.length > NAME_MOST ? record('linkpath', leads) : ''}`);
  const more = said.length ? [block(Buffer.from('more'), 'x', Buffer.alloc(0), 0o644, said.length), filled(said)] : [];
  return Buffer.concat([...more, block(path, { file: '0', link: '2', folder: '5' }[kind], to, mode, size)]);
}
/** What stands behind so many bytes. */
export const tailOf = (size: number): Uint8Array => Buffer.alloc(padding(size));
export const END: Uint8Array = Buffer.alloc(BLOCK * 2);
