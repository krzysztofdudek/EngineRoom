import type { Wants } from './found.ts';

export type Json = null | boolean | number | string | readonly Json[] | { readonly [field: string]: Json };
/** `twice` are fields that one object says more than once. A plain reader takes the last and says nothing. */
export type Read = { readonly json: Json; readonly twice: readonly { readonly field: string; readonly line: number }[] } | { readonly line: number; readonly wants: Wants | null };

const DEEPEST = 100;
const PLAIN = /(?:true|false|null|-?\d[\d.eE+-]*)/y;
const TEXT = /"(?:[^"\\\0-\x1f]|\\.)*"/y;
const SPACE = /[ \t\r\n]*/y;

/** Reads a file that a person wrote, and says in which line it stops being JSON. */
export function readJson(written: string): Read {
  const text = written.replace(/^\uFEFF/, '');
  const twice: { field: string; line: number }[] = [];
  let at = 0;
  let wrong: { at: number; wants: Wants | null } | undefined;
  const lineAt = (place: number) => text.slice(0, place).split('\n').length;
  const stop = (wants: Wants | null = null, place = at): null => { wrong ??= { at: place, wants }; return null; };
  const skip = () => { SPACE.lastIndex = at; SPACE.test(text); at = SPACE.lastIndex; };
  const taken = (sign: string) => { skip(); if (text[at] !== sign) return false; at += 1; return true; };
  function plain(pattern: RegExp): Json {
    pattern.lastIndex = at;
    const [found] = pattern.exec(text) ?? [];
    if (found === undefined) return stop();
    try { const json = JSON.parse(found) as Json; at += found.length; return json; } catch (error) { if (error instanceof SyntaxError) return stop(); throw error; }
  }
  /** What stands between two brackets, with commas between. A comma that is missing is named where the line before ended. */
  function each(end: string, one: () => void): void {
    at += 1;
    if (taken(end)) return;
    for (;;) {
      one();
      const ended = at;
      if (wrong || taken(end)) return;
      if (!taken(',')) { stop(at < text.length ? 'comma' : null, at < text.length ? ended : at); return; }
      if (taken(end)) { at -= 1; stop(); return; }
    }
  }
  function value(deep: number): Json {
    skip();
    if (deep > DEEPEST) return stop();
    if (text[at] === '[') { const out: Json[] = []; each(']', () => { out.push(value(deep + 1)); }); return out; }
    if (text[at] === '{') {
      const out = new Map<string, Json>();
      each('}', () => {
        skip();
        const line = lineAt(at);
        const field = text[at] === '"' ? plain(TEXT) : stop();
        if (typeof field !== 'string') return;
        if (!taken(':')) { stop(); return; }
        if (out.has(field)) twice.push({ field, line });
        out.set(field, value(deep + 1));
      });
      return Object.fromEntries(out);
    }
    return plain(text[at] === '"' ? TEXT : PLAIN);
  }
  const json = value(0);
  skip();
  if (!wrong && at < text.length) stop();
  return wrong ? { line: lineAt(wrong.at), wants: wrong.wants } : { json, twice };
}

export const isObject = (json: unknown): json is { readonly [field: string]: unknown } => typeof json === 'object' && json !== null && !Array.isArray(json);
/** Nothing when one of them is wrong, because nobody knows what that one should have been. No list at all is an empty one. */
export function listOf<T>(json: unknown, one: (json: unknown) => T | undefined): readonly T[] | undefined {
  if (json === undefined) return [];
  const out = Array.isArray(json) ? json.map(one) : [undefined];
  return out.includes(undefined) ? undefined : out as readonly T[];
}
