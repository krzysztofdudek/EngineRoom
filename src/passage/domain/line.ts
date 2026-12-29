// The first line of a message: the word, how many bytes its JSON has, how many bytes come after that.

export const WORDS = ['ask', 'fetch', 'place', 'report', 'files'] as const;
export type Word = (typeof WORDS)[number];
export type Line = { readonly word: Word; readonly json: number; readonly bytes: number };

/** The most bytes of the line, its line feed counted. */
export const LINE_MOST = 32;
/** The most bytes of the JSON, whatever the call allows for the whole message. */
export const JSON_MOST = 1_000_000;

/** Judged letter by letter: one space, no sign, no zero in front. Nothing when it is no such line. */
export function readLine(text: string): Line | undefined {
  const [, said = '', json, bytes] = /^([a-z]+) (0|[1-9][0-9]*) (0|[1-9][0-9]*)$/.exec(text) ?? [];
  const word = WORDS.find((one) => one === said);
  return word && { word, json: Number(json), bytes: Number(bytes) };
}
export const writeLine = ({ word, json, bytes }: Line) => `${word} ${json} ${bytes}\n`;

/** Only these bring bytes after their JSON: from the worker a report and a file, from the receiver what was fetched. */
const CARRIES: Readonly<Record<'call' | 'answer', readonly Word[]>> = { call: ['report', 'files'], answer: ['fetch'] };

/** Whether a message may be as large as its line says. `largest` is the number of its call. */
export const fits = ({ word, json, bytes }: Line, way: 'call' | 'answer', largest: number) =>
  json <= JSON_MOST && json + bytes <= largest && (bytes === 0 || CARRIES[way].includes(word));
