// What a version wrote that has stood on somebody's computer. It lies on that computer, in its rows and files, and its commands and
// workers go on across the update. So the program of today reads all of it, and nobody changes an example afterwards.
import assert from 'node:assert/strict';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { readCard } from '../../../src/code/forms/card.ts';
import { readProject } from '../../../src/code/forms/project.ts';
import { read as readState } from '../../../src/line/forms/state.ts';
import { read as readComputers } from '../../../src/line/forms/computers.ts';
import { readMoved } from '../../../src/line/forms/moved.ts';
import { read as readTuning } from '../../../src/line/forms/tuning.ts';
import { UNTUNED } from '../../../src/line/offers.ts';
import { readAsk, readAsked, type Ask } from '../../../src/passage/calls/ask.ts';
import { readFetch, readFetched } from '../../../src/passage/calls/fetch.ts';
import { readFiles, readTaken as readFilesTaken } from '../../../src/passage/calls/files.ts';
import { readPlace, readPlaced, type Place } from '../../../src/passage/calls/place.ts';
import { readReport, readReported } from '../../../src/passage/calls/report.ts';
import { readKept } from '../../../src/passage/forms/progress.ts';
import { read as readRent } from '../../../src/rent/forms/state.ts';
import { read as readRentTuning } from '../../../src/rent/forms/tuning.ts';
import { readWatched } from '../../../src/run/offers.ts';
import { isWholePath, type Bytes } from '../../../src/shared/domain/texts.ts';
import * as here from '../../../src/talk/forms/here.ts';
import { readLeft } from '../../../src/talk/forms/left.ts';
import { readOrdered } from '../../../src/talk/forms/ordered.ts';
import { readHeard } from '../../../src/talk/forms/said-there.ts';
import { readUnnamed } from '../../../src/talk/forms/unnamed.ts';
import { readRan } from '../../../src/talk/forms/ran.ts';
import { readTaken } from '../../../src/talk/forms/taken.ts';
import { readTyped } from '../../../src/talk/forms/typed.ts';
import * as wire from '../../../src/talk/forms/wire.ts';
import { readEnded } from '../../../src/telling/forms/ended.ts';
import { laidBy, laidVersions, rowsIn, sidesIn, talkOf, type Message } from '../../driver/saved.ts';

/**
 * One sum for each version. A new one gets a folder with all that lies in `test/saved` on the day on which it is laid down, and its
 * sum here. When a sum is wrong, somebody has changed what such a version wrote: put the example back, and give the form a new number.
 */
const SUMS: Readonly<Record<string, string>> = {
  '0.2.0': 'fa187055761d6c3529b1260782ad1b02c980d09fdf6d0476bc8f4ca5f95a5f77',
  '0.3.0': '4a037515cc84e8b92514550b4e6f9f82fdd1c173d685326eda327100768cef6b',
  '0.3.1': 'ec230837bec87962ebac0bf82e492fb85ec426d8e9de390da1153f2294000a5e',
  '0.4.3': '34e9aca658e1f06e4dbba9b9ebf65e33b2ca135aefcf77d34fd5ad7ef8bc07a1',
};

type Read = (some: unknown) => unknown;
/** Understood, and nothing of it is lost on the way. */
function whole(got: unknown, said: unknown, what: string): void {
  assert.notEqual(got, undefined, `${what} is not understood`);
  assert.partialDeepStrictEqual(got, said, what);
}
const rows = (read: Read) => (text: string, what: string) => { for (const [at, row] of rowsIn(text).entries()) whole(read(JSON.parse(row)), JSON.parse(row), `${what}, row ${at + 1}`); };
/** The same for a form that is no picture of what the program makes of it. */
const understood = (read: Read) => (text: string, what: string) => { for (const [at, row] of rowsIn(text).entries()) assert.notEqual(read(JSON.parse(row)), undefined, `${what}, row ${at + 1} is not understood`); };
function talk({ QUESTIONS, ANSWERS }: { readonly QUESTIONS: object; readonly ANSWERS: object }) {
  return (text: string, what: string) => {
    for (const [at, reads] of [QUESTIONS, ANSWERS].entries()) for (const { word, json } of sidesIn(text)[at] ?? []) {
      const read = new Map<string, Read>(Object.entries(reads)).get(word);
      assert.ok(read, `${what}: nobody knows ${word}`);
      const { form: _, computer: __, ...said } = json;
      // The job of a hand-in between computers is flat there, and gets its shape while it is read.
      const isFlat = reads === wire.QUESTIONS && word === 'hand-in';
      whole(read(json), isFlat ? {} : said, `${what}: ${word}`);
    }
  };
}
const bytesOf = ({ bytes }: Message): Bytes => ({ size: bytes.length, async *pieces() { if (bytes.length) yield bytes; } });
const CALLS: Readonly<Record<string, (call: Message, answer: Message) => readonly unknown[]>> = {
  ask: (call, answer) => { const said = readAsk(call.json); return [said, readAsked(answer.json, said as Ask)]; },
  fetch: (call, answer) => [readFetch(call.json), readFetched(answer.json, bytesOf(answer))],
  place: (call, answer) => { const said = readPlace(call.json); return [said, readPlaced(answer.json, said as Place)]; },
  report: (call, answer) => [readReport(call.json, bytesOf(call)), readReported(answer.json)],
  files: (call, answer) => [readFiles(call.json, bytesOf(call)), readFilesTaken(answer.json)],
};
const kind = (all: Readonly<Record<string, unknown>>, name: string) => Object.entries(all).filter(([key]) => key.startsWith(`${name} `)).map(([, row]) => row);

const READS: Readonly<Record<string, (text: string, what: string) => void>> = {
  'code/card': (text, what) => { const card = readCard(text, 'own', given(isWholePath, '/home/alice')); assert.deepEqual('wrong' in card ? card.wrong : card, [], what); },
  'code/project': (text, what) => { assert.ok('settings' in readProject(text), what); },
  'line/state': (text, what) => {
    const all = JSON.parse(text) as Record<string, unknown>;
    const found = readState(all.line, { jobs: kind(all, 'job'), computers: kind(all, 'computer'), known: kind(all, 'known') });
    assert.ok(found && found !== 'newer', what);
    assert.equal(found.wrong, 0, `${what}: so many rows are not understood`);
    whole(found.line.computers, kind(all, 'computer'), `${what}, computers`);
  },
  'line/tuning': (text, what) => { assert.deepEqual(readTuning(JSON.parse(text), UNTUNED)?.wrong, [], what); },
  'line/computers': (text, what) => { const said = readComputers(text, 0); assert.ok('tuned' in said, what); assert.deepEqual(said.tuned.wrong, [], what); },
  'line/moved': (text, what) => { assert.ok(readMoved(JSON.parse(text)), what); },
  'rent/state': (text, what) => { const { form: _, ...said } = JSON.parse(text) as Record<string, unknown>; whole(readRent(JSON.parse(text)), said, what); },
  'rent/tuning': (text, what) => { assert.deepEqual(readRentTuning(JSON.parse(text)).wrong, [], what); },
  'passage/passage': (text, what) => {
    const messages = sidesIn(text).flat();
    for (let at = 0; at < messages.length; at += 2) {
      const [call, answer] = messages.slice(at, at + 2) as [Message, Message];
      for (const [side, got] of (CALLS[call.word]?.(call, answer) ?? [undefined]).entries()) assert.notEqual(got, undefined, `${what}: ${call.word}, ${side ? 'its answer' : 'the call'}, message ${at + side + 1} is not understood`);
    }
  },
  'passage/progress': understood(readKept), 'run/watched': understood(readWatched), 'telling/ended': understood(readEnded),
  'talk/typed': rows(readTyped), 'talk/taken': rows(readTaken), 'talk/left': rows(readLeft), 'talk/ran': rows(readRan), 'talk/ordered': rows(readOrdered), 'talk/unnamed': rows(readUnnamed), 'talk/said-there': rows(readHeard),
  'talk/here': talk(here), 'talk/wire': talk(wire),
  // Only other programs read these. That they are written as they always were stands in the tests of `telling`.
  'telling/status': () => {}, 'telling/rented': () => {},
};

test('nobody has changed what a version wrote that was laid down', () => {
  assert.deepEqual(Object.fromEntries(laidVersions().map((version) => [version, laidBy(version).sum])), SUMS);
});
for (const version of laidVersions()) test(`all that ${version} wrote is understood`, () => {
  for (const { form, name, text } of laidBy(version).files) { const reads = READS[form]; assert.ok(reads, `nobody reads ${form}`); reads(text, `${version}, ${name}`); }
});

/** What such a version passes over without a word: a kind of news that it does not know. */
const knownTo = (its: Message, today: Message) => {
  const kinds = new Set((its.json.tells as readonly { readonly tell: string }[] | undefined)?.map(({ tell }) => tell));
  return today.json.tells ? { ...today.json, tells: (today.json.tells as readonly { readonly tell: string }[]).filter(({ tell }) => kinds.has(tell)) } : today.json;
};
/** Such a version asks nothing with a word that came later, nor gives an order that did, so it hears no refusal that only such a question has. */
const hearsOf = (its: readonly Message[], today: readonly Message[]) => {
  const says = ({ word, json }: Message) => word === 'refused' ? `${word} ${json.refused}` : word === 'order' ? `${word} ${(json.order as { readonly do: string }).do}` : word;
  const known = new Set(its.map(says));
  return today.filter((one) => known.has(says(one)));
};
for (const version of laidVersions()) for (const way of ['here', 'wire'] as const) test(`a program of ${version} at the other end of talk/${way} finds every field that it knows in what is said today`, () => {
  const [its, now] = [sidesIn(laidBy(version).files.find(({ form }) => form === `talk/${way}`)?.text ?? ''), talkOf(way, 1)];
  for (const [side, all] of [now.questions, now.answers].entries()) {
    const today = hearsOf(its[side] ?? [], all);
    assert.deepEqual(today.map(({ word }) => word), its[side]?.map(({ word }) => word));
    for (const [at, one] of (its[side] ?? []).entries()) assert.partialDeepStrictEqual(knownTo(one, today[at] as Message), one.json, `${one.word}, ${side ? 'answer' : 'question'} ${at + 1}`);
  }
});
