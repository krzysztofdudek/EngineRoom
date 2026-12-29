// The first line of a message, the same in every number of the form: the word, how many bytes its JSON has, how many come after that.
export type Line = { readonly word: string; readonly json: number; readonly bytes: number };

/** The most bytes of the line, its line feed counted. */
export const LINE_MOST = 64;
export const JSON_MOST = 4_000_000;

/** Judged letter by letter: one space, no sign, no zero in front. */
export function readLine(text: string): Line | undefined {
  const [, word, json, bytes] = /^([a-z][a-z-]{0,19}) (0|[1-9][0-9]*) (0|[1-9][0-9]*)$/.exec(text) ?? [];
  return word === undefined ? undefined : { word, json: Number(json), bytes: Number(bytes) };
}
export const writeLine = ({ word, json, bytes }: Line) => `${word} ${json} ${bytes}\n`;

/** The most bytes behind the JSON of each word. Those that are not here have none. */
export type Largest = Readonly<Record<string, number>>;
export const fits = ({ word, json, bytes }: Line, largest: Largest) => json <= JSON_MOST && bytes <= (Object.hasOwn(largest, word) ? largest[word] ?? 0 : 0);
