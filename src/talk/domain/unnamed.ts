// What never leaves this computer has a mark for a name elsewhere. The queue only compares the marks, and whoever reads an answer
// here finds the names in it again.
import type { Name } from '../../shared/domain/texts.ts';

/** The name behind each mark that this computer has made. */
export type Unnamed = ReadonlyMap<Name, Name>;
const MARKS = /unnamed-[0-9a-z]{20}/g;
export const newUnnamed = (key: string): Name => `unnamed-${key.slice(0, 20)}` as Name;
export const isUnnamed = (name: Name): boolean => name.replace(MARKS, '') === '';

/** A field with a mark that another computer has made, or that is forgotten here. Whoever reads the mark learns nothing. */
const UNREAD = /:"unnamed-[0-9a-z]{20}"/g;

/** The same text of JSON with the names in it. */
const read = (json: string, marks: Unnamed) => json.replace(MARKS, (mark) => JSON.stringify(marks.get(mark as Name) ?? mark).slice(1, -1));
export const named = <T extends object>(said: T, marks: Unnamed): T => marks.size ? JSON.parse(read(JSON.stringify(said), marks)) : said;
export const namedForm = <T extends object>(said: T | { readonly form: Uint8Array }, marks: Unnamed): T | { readonly form: Uint8Array } =>
  'form' in said ? { ...said, form: new TextEncoder().encode(read(new TextDecoder().decode(said.form as Uint8Array), marks).replace(UNREAD, ':null')) } : said;
