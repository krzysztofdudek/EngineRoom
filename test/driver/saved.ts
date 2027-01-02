// Reads a kept exchange, message by message: a line, the JSON on a line of its own, and what follows it in base64 on another.
import { createHash } from 'node:crypto';
import { globSync, readdirSync, readFileSync } from 'node:fs';

/** One message as it lies on the connection, and in its parts. */
export type Message = { readonly wire: Uint8Array; readonly word: string; readonly json: Record<string, unknown>; readonly bytes: Uint8Array };

function messagesIn(text: string): readonly Message[] {
  const lines = text.trimEnd().split('\n');
  const messages: Message[] = [];
  while (lines.length) {
    const [head = '', json = ''] = lines.splice(0, 2);
    const [word = '', , size] = head.split(' ');
    const bytes = Buffer.from(Number(size) ? lines.shift() ?? '' : '', 'base64');
    messages.push({ wire: Buffer.concat([Buffer.from(`${head}\n${json}`), bytes]), word, json: JSON.parse(json), bytes });
  }
  return messages;
}

/** The worker begins, and from then on they take turns. */
export function exchangeOf(form: number): readonly { readonly call: Message; readonly answer: Message }[] {
  const messages = messagesIn(readFileSync(new URL(`../saved/passage/passage/${form}.txt`, import.meta.url), 'utf8'));
  return Array.from({ length: messages.length / 2 }, (_, at) => ({ call: messages[at * 2] as Message, answer: messages[at * 2 + 1] as Message }));
}

const linesOf = (path: string) => rowsIn(readFileSync(new URL(`../saved/${path}`, import.meta.url), 'utf8'));
/** How far some runs had come, one on each line, as the receiver of that number kept it. */
export const progressesOf = (form: number): readonly string[] => linesOf(`passage/progress/${form}.json`);
/** The same with everything else that a receiver has to know of a run. */
export const watchedOf = (form: number): readonly string[] => linesOf(`run/watched/${form}.json`);
/** What a receiver of that number kept of the jobs typed there, or of the runs that it has taken. */
export const rowsOf = (what: 'typed' | 'taken' | 'left' | 'ran' | 'unnamed', form: number | string): readonly string[] => linesOf(`talk/${what}/${form}.json`);
/** One answer of `lease status --json`, by the name of its example. */
export const statusOf = (example: string): unknown => JSON.parse(readFileSync(new URL(`../saved/telling/status/${example}.json`, import.meta.url), 'utf8'));
/** The rows of a line, as the holder of that number kept them. */
export const stateOf = (form: number) => JSON.parse(readFileSync(new URL(`../saved/line/state/${form}.json`, import.meta.url), 'utf8')) as Record<string, unknown>;
/** A file of the tuning, as somebody wrote it for the queue of that number. */
export const tuningOf = (form: number) => JSON.parse(readFileSync(new URL(`../saved/line/tuning/${form}.json`, import.meta.url), 'utf8')) as Record<string, unknown>;

/** What was once asked on one of the two ways of the talk, and what was answered. An empty line stands between them. */
export function talkOf(way: 'here' | 'wire', form: number | string): { readonly questions: readonly Message[]; readonly answers: readonly Message[] } {
  const [questions = '', answers = ''] = readFileSync(new URL(`../saved/talk/${way}/${form}.txt`, import.meta.url), 'utf8').split('\n\n');
  return { questions: messagesIn(questions), answers: messagesIn(answers) };
}

export const savedOf = (form: string, number: number | string): string => readFileSync(new URL(`../saved/${form}/${number}.json`, import.meta.url), 'utf8');

export type LaidDown = { readonly version: string; readonly sum: string; readonly files: readonly { readonly form: string; readonly name: string; readonly text: string }[] };
const LAID = new URL('../saved/laid-down/', import.meta.url);
/** Each version that has stood on somebody's computer. */
export const laidVersions = (): readonly string[] => readdirSync(LAID).sort();
const laid = new Map<string, LaidDown>();
/** All examples of such a version, and one sum over the names and the content of them. They are read by the first test that asks. */
export function laidBy(version: string): LaidDown {
  const known = laid.get(version);
  if (known) return known;
  const its = new URL(`${version}/`, LAID);
  const files = globSync('*/*/*', { cwd: its }).sort().map((name) => ({ form: name.split('/').slice(0, 2).join('/'), name, text: readFileSync(new URL(encodeURI(name), its), 'utf8') }));
  const all = { version, sum: createHash('sha256').update(JSON.stringify(files.map(({ name, text }) => [name, text]))).digest('hex'), files };
  laid.set(version, all);
  return all;
}
export const rowsIn = (text: string): readonly string[] => text.split('\n').filter((line) => line.startsWith('{')).map((line) => line.replace(/,$/, ''));
/** The messages of both sides, one side after the other when an empty line stands between them. */
export const sidesIn = (text: string): readonly (readonly Message[])[] => text.split('\n\n').map(messagesIn);
