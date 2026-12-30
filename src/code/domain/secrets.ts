import type { SecretKind } from './found.ts';

// The shapes are written in pieces, so that this file is not one of those it looks for.
const KEYS: readonly (readonly [SecretKind, RegExp])[] = [
  ['private-key', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----(?:(?!-----)[\s\S]){0,300}?[A-Za-z0-9+/=]{40}/],
  ['token', /\bA(?:KIA|SIA)[0-9A-Z]{16}\b/],
  ['token', /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{50})/],
  ['token', /\bsk-(?:ant-|proj-|or-|svcacct-)?[A-Za-z0-9_-]{32}/],
  ['token', /\b(?:sk|rk)_live_[A-Za-z0-9]{20}/],
  ['token', /\bxox[abeoprs]-[A-Za-z0-9-]{20}/],
  ['token', /\bAIza[0-9A-Za-z_-]{35}/],
  ['token', /\bglpat-[A-Za-z0-9_-]{20}/],
  ['token', /\bnpm_[A-Za-z0-9]{36}\b/],
  ['token', /\bhf_[A-Za-z0-9]{34}\b/],
  ['token', /\btskey-[a-z]+-[A-Za-z0-9]{10}/],
  ['token', /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{20}/],
];
const SIGN_IN = /\b[a-z][a-z0-9+.-]{1,20}:\/\/([^\s/:@"'<>${}]{1,100}):([^\s/@"'<>${}]{8,200})@([a-z0-9][a-z0-9.-]*)/gi;
/** What stands in every address with a password. It is quick to look for, and most texts have none. */
const IN_SIGN_IN = /:\/\/[^\s/:@"'<>${}]{1,100}:[^\s/@"'<>${}]{8,200}@/;
/** Every page about a database has these. They are none only where the address leads to this computer, or to a name that nobody can have. */
const KNOWN = /^(?:password|postgres|postgresql|changeme|development)\d{0,3}$/i;
const NOWHERE = ['localhost', '127.0.0.1', '0.0.0.0', 'example.com', 'example.net', 'example.org'];
/** A piece of a file can end in the middle of the host, and then it is read again with the next one. */
const leadsNowhere = (host: string, isCut: boolean) => NOWHERE.some((one) => one === host || (isCut && one.startsWith(host)));
const isKnown = ([all, user = '', password = '', host = '']: RegExpExecArray, at: number, text: string) =>
  (password === user || KNOWN.test(password)) && leadsNowhere(host.toLowerCase().replace(/\.$/, ''), at + all.length === text.length);
const NAMED = /(?:password|passwd|secret|api[_-]?key|auth[_-]?token|access[_-]?token)["']?\s{0,9}[:=]\s{0,9}["']([A-Za-z0-9+/_=.-]{20,400})["']/gi;
/** The same for these: what stands behind the name. */
const IN_NAMED = /[:=]\s{0,9}["'][A-Za-z0-9+/_=.-]{20,400}["']/;
/** Letters of both sizes and some digits. Words, names and paths are not made like that. */
const isRandom = (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value) && (value.match(/\d/g)?.length ?? 0) >= 3 && !/[/.]\w+[/.]/.test(value);

/** What a text looks like, and never the text. `values` are those of this computer that may not leave. */
export function secretIn(text: string, values: readonly string[] = []): SecretKind | null {
  for (const [kind, shape] of KEYS) if (shape.test(text)) return kind;
  // Both shapes can begin at nearly every letter, so they are slow to look for.
  if (IN_SIGN_IN.test(text)) for (const one of text.matchAll(SIGN_IN)) if (!isKnown(one, one.index, text)) return 'password';
  if (IN_NAMED.test(text)) for (const [, value] of text.matchAll(NAMED)) if (value !== undefined && isRandom(value)) return 'password';
  return values.some((value) => value !== '' && text.includes(value)) ? 'value-of-this-computer' : null;
}

export function secretName(path: string): SecretKind | null {
  const name = path.split('/').at(-1) as string;
  if (/^\.env(\..+)?$/i.test(name) && !/(example|sample|template|dist)$/i.test(name)) return 'file-of-passwords';
  if (/^(\.netrc|\.pgpass|\.git-credentials)$/i.test(name)) return 'file-of-passwords';
  return /^id_(rsa|dsa|ecdsa|ed25519)$/i.test(name) || /\.(p12|pfx|keychain|keychain-db)$/i.test(name) ? 'key-file' : null;
}

/** `--token abc` in a command goes to the other computer and into the record. */
const FLAG = /(?:^|\s)--?(?:[\w-]*(?:token|password|passwd|secret|api-?key))(?:=|\s+)(?!-)\S/i;
export const secretInWords = (words: readonly string[]): boolean => {
  const text = words.join(' ');
  return FLAG.test(text) || /\bBearer\s+[\w.~+/=-]{16,}/i.test(text) || secretIn(text) !== null;
};

/** The packages of others are full of keys that somebody made for a test. Only what is of this computer counts in them. */
export function lookForValues(values: readonly string[]): (piece: Uint8Array) => boolean {
  let before = '';
  const asBytes = values.map((value) => signsOf(new TextEncoder().encode(value)));
  return (piece) => { const text = before + signsOf(piece); before = text.slice(-AGAIN); return asBytes.some((value) => text.includes(value)); };
}
/** A key can lie across the border of two pieces, so the end of one is read again with the next. */
const AGAIN = 4_096;
/**
 * Looks through one file, piece by piece. Its bytes are read as signs, one for one, because a file that is not plain text can hold a
 * key too. In a text with two bytes for a sign every second one is zero, so it is read once more without the zeros.
 */
export function lookThrough(values: readonly string[]): (piece: Uint8Array) => SecretKind | null {
  let before = '';
  const asBytes = values.map((value) => signsOf(new TextEncoder().encode(value)));
  return (piece) => {
    const text = before + signsOf(piece);
    before = text.slice(-AGAIN);
    return secretIn(text, asBytes) ?? (text.includes('\0') ? secretIn(text.replaceAll('\0', ''), asBytes) : null);
  };
}
/** One sign for each byte. Some bytes above 127 become signs of another number, but each always the same and none that another byte has. */
const BYTES = new TextDecoder('latin1');
const signsOf = (bytes: Uint8Array): string => BYTES.decode(bytes);
