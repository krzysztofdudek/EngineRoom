import { fault } from '../../shared/domain/fault.ts';
import type { Bytes } from '../../shared/domain/texts.ts';
import { inOne, roomTogether } from '../../shared/domain/together.ts';
import { readAsked, type Ask, type Asked } from '../calls/ask.ts';
import { readFetched, type Fetch, type Fetched } from '../calls/fetch.ts';
import { LARGEST, LARGEST_UNPACKED, readTaken, shortOf, type Files, type Taken } from '../calls/files.ts';
import { readPlaced, type Place, type Placed } from '../calls/place.ts';
import { readReported, type Report, type Reported } from '../calls/report.ts';
import type { Word } from '../domain/line.ts';
import { TOGETHER } from '../forms/passage.ts';
import type { End } from '../ports/end.ts';
import { hearJson, hearLine, incoming, say, weightOf, type Incoming } from './message.ts';

/**
 * Why there is no answer. The connection is closed in each case, and the call has to be said once more on the next one.
 * `gone`: it ended. `wrong`: the answer was none. `short`: other bytes came on this side than the call has said.
 */
export type Lost = 'gone' | 'wrong' | 'short';
export type Calls = {
  ask(said: Ask): Promise<Asked | Lost>;
  /** What was fetched is whole only when its last piece is not `gone`. The next call reads what nobody has read. */
  fetch(said: Fetch): Promise<Fetched | Lost>;
  place(said: Place): Promise<Placed | Lost>;
  report(said: Report): Promise<Reported | Lost>;
  /** How many of these files, from the first on, go in one call. Only one to a receiver that takes no more, and nobody knows before `ask`. */
  together(files: readonly Files[]): number;
  files(said: Files, ...also: readonly Files[]): Promise<Taken | Lost>;
};

/** The worker's end: one call, then its whole answer, and only then the next call. */
export function calls(end: End): Calls {
  let speaks = false;
  let form = 0;
  let answer: Incoming | undefined;
  async function heard<T>(word: Word, said: object, read: (json: unknown, bytes: Bytes) => T | undefined): Promise<T | Lost> {
    if (answer && await answer.rest() === 'gone') return 'gone';
    const went = await say(end, 'call', word, said);
    if (went !== 'said') return went;
    const line = await hearLine(end, 'answer');
    if (line === 'gone' || line === 'wrong') return line;
    if (line.word !== word) return 'wrong';
    const rest = await hearJson(end, line.json);
    if (rest === 'gone' || rest === 'wrong') return rest;
    answer = incoming(end, line.bytes);
    return read(rest.json, answer.bytes) ?? 'wrong';
  }
  async function call<T extends object>(word: Word, said: object, read: (json: unknown, bytes: Bytes) => T | undefined): Promise<T | Lost> {
    if (speaks) throw fault(`the call ${word} came while another one waits for its answer`);
    speaks = true;
    const out = await heard(word, said, read);
    speaks = false;
    if (typeof out === 'string') end.close();
    return out;
  }
  return {
    async ask(said) { const heard = await call('ask', said, (json) => readAsked(json, said)); if (typeof heard === 'object') ({ form } = heard); return heard; },
    fetch: (said) => call('fetch', said, readFetched),
    place: (said) => call('place', said, (json) => readPlaced(json, said)),
    report: (said) => call('report', said, readReported),
    together(files) {
      const fits = roomTogether();
      const end = form < TOGETHER ? 1 : files.findIndex(({ name, bytes: { size } }) => !fits({ name, size }));
      return end < 0 ? files.length : Math.min(end, files.length);
    },
    files: (said, ...also) => call('files', also.length ? { ...said, also: also.map(shortOf), bytes: inOne([said, ...also].map(({ bytes }) => bytes)) } : said, readTaken),
  };
}

/** Whether the files of a job may go together. When not, `ended` says `too-large` and none goes. */
export const mayGo = (files: readonly Files[]): boolean =>
  files.reduce((sum, file) => sum + weightOf(file), 0) <= LARGEST && files.reduce((sum, { length }) => sum + length, 0) <= LARGEST_UNPACKED;
