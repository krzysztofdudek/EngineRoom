import { isBytes, type ContainerNumber } from '../../shared/domain/texts.ts';
import { partsOf, type Part } from '../../shared/domain/together.ts';
import { LARGEST as ASK, readAsk, type Asked, type Job } from '../calls/ask.ts';
import { LARGEST as FETCH, readFetch, type Fetch, type Fetched } from '../calls/fetch.ts';
import { alsoIn, LARGEST, LARGEST_UNPACKED, readFiles, type Files, type Taken } from '../calls/files.ts';
import { readPlace, type Placed } from '../calls/place.ts';
import { readReport, type Reported } from '../calls/report.ts';
import { brings } from '../domain/brings.ts';
import type { Line } from '../domain/line.ts';
import { begins, cannot, ending, fetching, filing, greet, mayCome, naming, OPENED, outputGone, overAs, placing, printing, stopping, type From, type Progress, type Turn } from '../domain/progress.ts';
import { FORM, spoken } from '../forms/passage.ts';
import { written, type Kept } from '../forms/progress.ts';
import type { End } from '../ports/end.ts';
import { gathered, hearJson, hearLine, incoming, say, weightOf, type Incoming } from './message.ts';

type Done = 'kept' | 'not kept';
type Printed = { readonly from: From; readonly bytes: Uint8Array };
/** What the app hands in: where things are kept, and what the line and the code answer. */
export type Keeps = {
  /** Puts a piece at the end of the output. It counts once `progress` says so. `kept` only when the bytes would outlive a power cut, or a hole would pass for output. */
  output(printed: Printed): Promise<Done>;
  /** Cuts the output to its first `at` bytes. What lies after them was written by a receiver that could not say so any more. `lacks` when fewer are there. */
  cut(at: number): Promise<Done | 'lacks'>;
  /** In one move or not at all. */
  progress(kept: Kept): Promise<Done>;
  /** One that is there already is no news. */
  container(number: ContainerNumber): Promise<Done>;
  /** The bytes of one message, and in `parts` each file of it that `bring` names, under a name that nobody has checked against a disk. They count once `progress` says so, and until then the same names may come again and take their place. Bytes that break off leave nothing behind, because nobody counts them. */
  file(file: Files, parts: readonly Part[]): Promise<Done>;
  fetched(said: Fetch): Promise<Fetched>;
  /** The copy is ready: may the command begin? Nobody asks once `goesOn` says `end`, so whoever keeps the limit of the job and its withdrawal looks there, and not here. */
  place(): Promise<Placed>;
  /**
   * Asked with every report, and before a command may begin. Once it was `end`, the worker hears nothing else. This only tells the
   * worker. It is not the limit of the job: a worker that lies need not report, so whoever calls `answer` has an alarm of its own
   * that ends the run.
   */
  goesOn(): Reported['do'];
};

/**
 * `over`: the progress says how, and with `worker-gone` the worker may still be there, because output that it had said was lost. `gone`: the connection ended, and the run may go on without it. `wrong`: the worker said what it
 * may not; the run has ended without a result, and whoever takes it up once more says `leave`. `stopped`: something could not be
 * kept or brought here, so the worker got no answer.
 */
export type Heard = { readonly how: 'over' | 'gone' | 'wrong' | 'stopped'; readonly progress: Progress };

/** A name that is not made yet counts as the longest one. */
const LONGEST = 'x'.repeat(26);
/** Linux starts no program with a longer word, 131,071 bytes, and `$HOME` in a variable becomes longer on its way. */
const WORD_MOST = 120_000;
/** Whether a job can go to a worker at all. The command asks before anything runs. */
export const mayGoOut = (job: Job): boolean => weightOf({ form: FORM, do: 'run', ...job, run: LONGEST } as object) <= ASK
  && [...job.command.map((word) => typeof word === 'string' ? word : `${word.before ?? ''}${word.brought}`), ...job.variables, job.prepare?.text ?? ''].every((word) => new TextEncoder().encode(word).length <= WORD_MOST);

type Reply = {
  readonly progress: Progress; readonly turn: Turn;
  readonly answer: Asked | Fetched | Placed | Reported | Taken;
  readonly printed?: Printed;
};

/** The receiver's end, for one connection: hears each call, keeps what it says, and answers it. */
export async function answer(end: End, job: Job, known: Progress, keeps: Keeps): Promise<Heard> {
  let progress = known;
  let turn = OPENED;
  const close = (how: Heard['how']): Heard => { end.close(); return { how, progress }; };
  const overWith = async (last: Progress): Promise<Heard> => { progress = last; return close(await keeps.progress(written(progress)) === 'kept' ? 'over' : 'stopped'); };
  const cut = await keeps.cut(progress.at);
  if (cut === 'lacks') return overWith(outputGone(progress));
  if (cut === 'not kept') return close('stopped');
  for (;;) {
    const reply = await replyTo(end, job, progress, turn, keeps);
    if (reply === 'wrong') {
      progress = progress.over ? progress : overAs(progress, 'broken');
      return close(await keeps.progress(written(progress)) === 'kept' ? 'wrong' : 'stopped');
    }
    if (typeof reply === 'string') return close(reply);
    // The output first: a piece that nobody counted is cut, and one that was counted and not written would be lost.
    if (reply.printed && await keeps.output(reply.printed) !== 'kept') return close('stopped');
    if (reply.progress !== progress && await keeps.progress(written(reply.progress)) !== 'kept') return close('stopped');
    ({ progress, turn } = reply);
    const said = await say(end, 'answer', reply.word, reply.answer);
    // The code that lies here is not what its number says. It would be so the next time too.
    if (said === 'short') return overWith(overAs(progress, 'left'));
    if (said === 'gone') return close('gone');
    if (progress.over && reply.answer.do !== 'pass-on') return close('over');
  }
}

async function replyTo(end: End, job: Job, progress: Progress, turn: Turn, keeps: Keeps): Promise<Reply & Pick<Line, 'word'> | 'wrong' | 'gone' | 'stopped'> {
  const line = await hearLine(end, 'call');
  if (line === 'gone' || line === 'wrong') return line;
  if (!mayCome(progress, turn, line, LARGEST)) return 'wrong';
  const rest = await hearJson(end, line.json);
  if (rest === 'gone' || rest === 'wrong') return rest;
  const reply = await HEAR[line.word]({ json: rest.json, line, come: incoming(end, line.bytes), job, progress, turn, keeps });
  return typeof reply === 'string' ? reply : { ...reply, word: line.word };
}

type Said = { readonly json: unknown; readonly line: Line; readonly come: Incoming; readonly job: Job; readonly progress: Progress; readonly turn: Turn; readonly keeps: Keeps };
type Hear = (said: Said) => Promise<Reply | 'wrong' | 'gone' | 'stopped'>;

const HEAR: Readonly<Record<Line['word'], Hear>> = {
  async ask({ json, job, progress, turn }) {
    const said = readAsk(json);
    const next = said ? greet(progress, turn, said.run, job.run) : 'wrong';
    if (!said || next === 'wrong') return 'wrong';
    const form = spoken(said.form);
    if (next.answer === 'run' && !mayGoOut(job)) return { turn, progress: overAs(progress, 'left'), answer: { form, do: 'leave' } };
    const answers: Readonly<Record<typeof next.answer, Asked>> = {
      run: { form, do: 'run', ...job }, 'pass-on': { form, do: 'pass-on', run: job.run }, 'go-on': { form, do: 'go-on', at: progress.at }, leave: { form, do: 'leave' },
    };
    return { ...next, answer: answers[next.answer] };
  },
  async fetch({ json, job, progress, turn, keeps }) {
    const said = readFetch(json);
    const next = said ? fetching(progress, turn, said.what, (said.what === 'code' ? job.code : job.packages) !== null) : 'wrong';
    if (!said || next === 'wrong') return 'wrong';
    const found = await keeps.fetched(said);
    const answer: Fetched = found.do === 'go-on' && isBytes(found.bytes) && weightOf(found) <= FETCH ? found : { do: 'leave' };
    return { turn: next.turn, progress: answer.do === 'leave' ? overAs(progress, 'left') : progress, answer };
  },
  async place({ json, progress, turn, keeps }) {
    const said = readPlace(json);
    if (!said) return 'wrong';
    if (!said.ready) {
      const { ready, ...why } = said;
      const next = cannot(progress, why);
      return next === 'wrong' ? 'wrong' : { progress: next, turn, answer: { do: 'leave' } };
    }
    if (progress.ending || keeps.goesOn() === 'end') return { progress: overAs(progress, 'left'), turn, answer: { do: 'leave' } };
    const asked = { progress, turn: placing(turn) };
    const answer: Placed = progress.begun === null ? await keeps.place() : { do: 'begin', processes: progress.begun };
    if (answer.do === 'begin') return { ...begins(asked, answer.processes), answer };
    return { ...asked, progress: answer.do === 'leave' ? overAs(progress, 'left') : progress, answer };
  },
  async report({ json, come, progress, turn, keeps }) {
    const said = readReport(json, come.bytes);
    if (!said) return 'wrong';
    if (said.what === 'ended') {
      const next = ending(progress, turn, said);
      return next === 'wrong' ? 'wrong' : { ...next, answer: { do: 'go-on' } };
    }
    const named = said.what === 'container' ? naming(progress, turn, said.number) : undefined;
    const next = said.what === 'printed' ? printing(progress, turn, { from: said.from, at: said.at, size: said.bytes.size })
      : said.what === 'over' ? stopping(progress, turn, said.by) : named ?? { progress, turn };
    if (named === 'wrong' || next === 'wrong') return 'wrong';
    const bytes = await gathered(come.bytes);
    if (bytes === 'gone') return 'gone';
    if (said.what === 'container' && !named?.again && await keeps.container(said.number) !== 'kept') return 'stopped';
    const answer: Reported = { do: progress.ended ? 'go-on' : progress.ending ? 'end' : keeps.goesOn() };
    const heard = answer.do === 'end' && !progress.ending ? { ...next.progress, ending: true } : next.progress;
    return { progress: heard, turn: next.turn, answer, ...said.what === 'printed' && { printed: { from: said.from, bytes } } };
  },
  async files({ json, line, come, job, progress, turn, keeps }) {
    const said = readFiles(json, come.bytes);
    const all = said && partsOf(said, alsoIn(said), line.bytes);
    const next = all ? filing(progress, turn, { name: said.name, count: all.length, length: all.reduce((sum, { length }) => sum + length, 0), packed: line.json + line.bytes }, { packed: LARGEST, unpacked: LARGEST_UNPACKED }) : 'wrong';
    if (!all || next === 'wrong') return 'wrong';
    const parts = next.again ? [] : all.filter(({ name }) => brings(job.bring, name));
    const kept = parts.length ? await keeps.file(said, parts) : 'kept';
    if (await come.rest() === 'gone') return 'gone';
    return kept === 'kept' ? { progress: next.progress, turn: next.turn, answer: { do: 'go-on' } } : 'stopped';
  },
};
