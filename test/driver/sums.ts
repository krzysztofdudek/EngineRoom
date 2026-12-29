import { createHash } from 'node:crypto';

/** The beginnings of all common checksums of a text, as somebody would shorten them. */
export const sumsOf = (text: string): readonly string[] =>
  ['md5', 'sha1', 'sha256', 'sha512'].flatMap((how) => (['hex', 'base64'] as const).map((as) => createHash(how).update(text).digest(as).slice(0, 16)));
