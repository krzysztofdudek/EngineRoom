// How a program and its Docker talk: the head of a request and of an answer, and where the bytes behind it end. What two readers
// could take for different things is not understood here, so that nothing passes the door that Docker reads in another way.

export type Headers = readonly (readonly [name: string, value: string])[];
/** Where the bytes behind a head end. `open` is an answer that ends with its connection. */
export type Length = { readonly bytes: number } | 'chunked' | 'open';
export type Request = { readonly method: string; readonly target: string; readonly headers: Headers; readonly length: Exclude<Length, 'open'>; /** The program wants more than an answer: its connection becomes another one. */ readonly upgrade: string | null; /** It says that it waits before it sends the rest. */ readonly waits: boolean; readonly stays: boolean };
export type Answer = { readonly status: number; readonly headers: Headers; readonly length: Length };

const NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const VALUE = /^[^\0-\x08\x0a-\x1f\x7f]*$/;
const NOTHING = { bytes: 0 };
/** What holds for one connection only, and is said anew on the other side of the door. */
const OF_ONE_CONNECTION = ['connection', 'keep-alive', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'content-length', 'upgrade', 'expect', 'host'];

function headersOf(lines: readonly string[]): Headers | undefined {
  const out: (readonly [string, string])[] = [];
  for (const line of lines) {
    const at = line.indexOf(':');
    const [name, value] = [line.slice(0, at), line.slice(at + 1).trim()];
    if (at < 1 || !NAME.test(name) || !VALUE.test(value)) return undefined;
    out.push([name.toLowerCase(), value]);
  }
  return out;
}
const all = (headers: Headers, name: string) => headers.filter(([one]) => one === name).map(([, value]) => value);
const wordsOf = (headers: Headers, name: string) => all(headers, name).flatMap((value) => value.toLowerCase().split(',').map((word) => word.trim()));

function lengthOf(headers: Headers): Length | 'none' | undefined {
  const [sizes, codings] = [all(headers, 'content-length'), all(headers, 'transfer-encoding')];
  if (codings.length) return sizes.length || codings.length > 1 || codings[0]?.toLowerCase() !== 'chunked' ? undefined : 'chunked';
  if (!sizes.length) return 'none';
  const [size = ''] = sizes;
  return sizes.length > 1 || !/^\d{1,15}$/.test(size) ? undefined : { bytes: Number(size) };
}

/** `head` is everything before the empty line. */
export function requestOf(head: string): Request | 'not-understood' {
  const [first = '', ...lines] = head.split('\r\n');
  const [, method, target] = /^([A-Z]{1,10}) (\/[\x21-\x7e]*) HTTP\/1\.1$/.exec(first) ?? [];
  const headers = headersOf(lines);
  if (!method || !target || !headers || all(headers, 'host').length > 1) return 'not-understood';
  const length = lengthOf(headers);
  if (length === undefined || length === 'open') return 'not-understood';
  // Docker would read what stands behind the head as a part of the question, and before what stands in it.
  if (all(headers, 'content-type').some((type) => !/^[\w.+-]+\/[\w.+-]+ *(;|$)/.test(type) || /^(application\/x-www-form-urlencoded|multipart\/)/i.test(type))) return 'not-understood';
  const connection = wordsOf(headers, 'connection');
  const upgrades = all(headers, 'upgrade');
  const upgrade = connection.includes('upgrade') && upgrades.length === 1 ? upgrades[0] ?? null : null;
  return { method, target, headers, length: length === 'none' ? NOTHING : length, upgrade, waits: wordsOf(headers, 'expect').includes('100-continue'), stays: !connection.includes('close') };
}

export function answerOf(head: string, method: string): Answer | 'not-understood' {
  const [first = '', ...lines] = head.split('\r\n');
  const status = Number(/^HTTP\/1\.[01] ([1-5]\d\d)( |$)/.exec(first)?.[1]);
  const headers = headersOf(lines);
  const length = headers && lengthOf(headers);
  if (!status || !headers || length === undefined) return 'not-understood';
  if (method === 'HEAD' || status < 200 || status === 204 || status === 304) return { status, headers, length: NOTHING };
  return { status, headers, length: length === 'none' ? 'open' : length };
}

/** What is passed on of the headers. A value that came with the request stays as it was. */
export const passedOf = (headers: Headers): Headers => headers.filter(([name]) => !OF_ONE_CONNECTION.includes(name));
export const headOf = (first: string, headers: Headers): string => `${[first, ...headers.map(([name, value]) => `${name}: ${value}`)].join('\r\n')}\r\n\r\n`;
/** The bytes of a chunk by its first line. Whatever else stands in that line is left out. */
export function chunkOf(line: string): number | 'not-understood' {
  const [, size] = /^([0-9a-fA-F]{1,12})[ \t]*(;[^\0-\x08\x0a-\x1f]*)?$/.exec(line) ?? [];
  return size === undefined ? 'not-understood' : Number.parseInt(size, 16);
}
