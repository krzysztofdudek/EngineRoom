import assert from 'node:assert/strict';
import test from 'node:test';
import { clockOf } from '../../../sim/ports/shared/clock.ts';
import { keysFrom } from '../../../sim/ports/shared/chance.ts';
import { inventedDoorway } from '../../../sim/ports/talk/here.ts';
import { inventedNetwork } from '../../../sim/ports/talk/wire.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passing } from '../../../sim/things/passing.ts';
import { playing, receivingDisk, rememberingQueue } from '../../../sim/things/talking.ts';
import { HANDED, HERON, JOB, name, OVER } from '../../../sim/worlds/two-computers.ts';
import type { End } from '../../../src/passage/offers.ts';
import { fits, readLine } from '../../../src/talk/domain/line.ts';
import * as here from '../../../src/talk/forms/here.ts';
import * as wire from '../../../src/talk/forms/wire.ts';
import { openHere, openWire, type AtQueue } from '../../../src/talk/offers.ts';
import { talkOf, type Message } from '../../driver/saved.ts';

const readsOf = (reads: object) => new Map<string, (some: unknown) => unknown>(Object.entries(reads));
const ALL = [
  { way: 'here' as const, form: here.FORM, sides: { questions: { reads: readsOf(here.QUESTIONS), largest: {} }, answers: { reads: readsOf(here.ANSWERS), largest: here.LARGEST } } },
  { way: 'wire' as const, form: wire.FORM, sides: { questions: { reads: readsOf(wire.QUESTIONS), largest: wire.LARGEST.up }, answers: { reads: readsOf(wire.ANSWERS), largest: wire.LARGEST.down } } },
];
/** Every code that stands under one of these names, wherever it lies. */
function codesIn(json: unknown, key: string): readonly unknown[] {
  if (typeof json !== 'object' || json === null) return [];
  return Object.entries(json).flatMap(([name, value]) => [...name === key && typeof value === 'string' ? [value] : [], ...codesIn(value, key)]);
}

/** What was kept before says nothing of these fields, and is read as if it had said that nothing is known. */
const today = (json: unknown): Record<string, unknown> => JSON.parse(JSON.stringify(json), (_, value) => value?.no_job !== undefined && 'command' in value ? { ...value, entry: null } : value?.what === 'over' || value?.how === 'did-not-run' || value?.what === 'waits' || value?.tell === 'waits' ? { ...value, stays: null, ...(value.what === 'waits' || value.tell === 'waits') && { never_rented: null } } : value?.why === 'cores' ? { ...value, tuned: null } : value?.why === 'short-memory' ? { ...value, kept_mb: null } : (value?.why === 'needs-quiet' || value?.why === 'kept-for-another') && 'on' in value ? { ...value, alone: null } : value?.memory_spent !== undefined ? { ...value, kept_memory: null, untouched_minutes: null, t3: null, load: null } : Array.isArray(value?.own) && 'trouble' in value ? { ...value, kept_for: [], own: value.own.map((one: object) => ({ ...one, title: null })) } : value);

for (const { way, form, sides } of ALL) for (const side of ['questions', 'answers'] as const) test(`${way}: every kept message of the ${side} is understood, field by field`, () => {
  // The question after a failed command came with 0.7.0, that for what was red with 0.15.0, that for the settings with 0.18.0, a way for each system with 0.19.0, and a job that is set aside and several settings that are tried at once with 0.20.0, and their examples beside the others.
  const kept = [...talkOf(way, form)[side], ...(way === 'here' ? ['1.a failed command', '1.in shares', '1.settings', '1.either system', '1.set aside', '1.several tried'] : ['1.settings', '1.either system', '1.set aside', '1.several tried']).flatMap((more) => talkOf(way, more)[side])];
  const { reads, largest } = sides[side];
  assert.deepEqual([...new Set(kept.map(({ word }) => word))].sort(), [...reads.keys()].sort());
  for (const message of kept) {
    const text = Buffer.from(message.wire).toString();
    const line = readLine(text.slice(0, text.indexOf('\n')));
    assert.ok(line && fits(line, largest), message.word);
    assert.deepEqual([line.word, line.bytes, message.wire.length], [message.word, message.bytes.length, text.indexOf('\n') + 1 + line.json + line.bytes]);
    const { form: number, computer, ...said } = message.json;
    assert.deepEqual([number, computer], [form, way === 'wire' && side === 'questions' ? HERON : undefined]);
    const read = reads.get(message.word)?.(message.json);
    // The job of the wire has a shape of its own there, and the forms with nothing in them have only their number.
    if (message.word === 'hand-in' && way === 'wire') assert.ok(read);
    // These were kept before a job said whether it lies in a repository.
    else if (message.word === 'hand-in' && side === 'questions' && allOf(said, 'in_repository').length === 0) { const { found, ...job } = said.job as { readonly found: object }; assert.deepEqual(read, { ...said, job: { ...job, found: { ...found, in_repository: null } } }); }
    else assert.deepEqual(read, Object.keys(said).length ? today(said) : { form });
  }
});

/** The same as somebody says it who does not know that field yet. */
const without = (json: unknown, field: string): unknown => JSON.parse(JSON.stringify(json, (key, value) => key === field ? undefined : value));
const allOf = (json: unknown, field: string): readonly unknown[] => typeof json !== 'object' || json === null ? [] : Object.entries(json).flatMap(([key, value]) => key === field ? [value] : allOf(value, field));
for (const [what, field] of [['for how long a run stood still', 'still_seconds'], ['whether a job that wanted quiet had company', 'had_company'], ['whether something of a result is missing', 'lacks'], ['for which computers an order holds', 'whom'], ['whether the queue has still to hear an order', 'later']] as const) test(`${what} is not known when the other side does not say it, and everything else it says counts`, () => {
  for (const { way, form, sides } of ALL) for (const side of ['questions', 'answers'] as const) for (const { word, json } of talkOf(way, form)[side]) {
    const was = allOf(json, field);
    if (!was.length) continue;
    const { form: _, computer: __, ...said } = without(json, field) as Record<string, unknown>;
    const read = sides[side].reads.get(word)?.(without(json, field));
    assert.ok(read, `${way} ${word}`);
    assert.deepEqual([allOf(read, field), without(read, field)], [was.map(() => null), today(said)], `${way} ${word}`);
  }
});

test('a version from before says nothing of the run, the session and the title of a job typed here, and all are then `null`', () => {
  const [said] = talkOf('here', here.FORM).answers.filter(({ word }) => word === 'status');
  const [handed] = talkOf('here', here.FORM).questions.filter(({ word }) => word === 'hand-in');
  assert.ok(said && handed);
  const own = readsOf(here.ANSWERS).get('status')?.(without(without(without(said.json, 'run'), 'session'), 'title'));
  assert.deepEqual([allOf(own, 'run'), allOf(own, 'session'), allOf(own, 'title')], [[null, null], [null, null], [null, null]]);
  assert.deepEqual(allOf(readsOf(here.QUESTIONS).get('hand-in')?.(without(handed.json, 'session')), 'session'), [null]);
});

test('a job says over the wire whether it lies in a repository, and one that says nothing of it is understood', () => {
  const reads = readsOf(wire.QUESTIONS).get('hand-in');
  const heard = (json: unknown) => (reads?.(json) as { readonly job: { readonly in_repository: unknown } } | undefined)?.job.in_repository;
  const said = talkOf('wire', '1.in a repository').questions.map(({ json }) => json);
  assert.deepEqual([said.map(heard), said.map((json) => heard(without(json, 'in_repository')))], [[true, false], [null, null]]);
  assert.deepEqual(talkOf('wire', wire.FORM).questions.filter(({ word }) => word === 'hand-in').map(({ json }) => heard(json)), [null, null, null]);
  for (const { form: _, computer: __, ...more } of said) assert.equal(reads?.({ ...more, job: { ...more.job as object, in_repository: 'yes' } }), undefined);
});

test('the kept messages hold every kind of state, tell, note and end that there is', () => {
  const [command, queue] = [talkOf('here', here.FORM).answers.map(({ json }) => json), talkOf('wire', wire.FORM)];
  const has = (json: unknown, key: string, codes: readonly string[]) => { const there = codesIn(json, key); for (const code of codes) assert.ok(there.includes(code), `${key} ${code}`); };
  has(command, 'what', ['waits', 'given', 'begun', 'back', 'same', 'older-runs', 'without-its-pair', 'queue', 'output', 'over']);
  has(command, 'why', ['cores', 'system', 'out', 'silent', 'lacks', 'busy-beside', 'short-memory', 'on-battery', 'no-memory', 'not-prepared']);
  has(queue.answers.map(({ json }) => json), 'tell', ['look-for', 'code', 'start', 'end', 'waits', 'given', 'begun', 'note', 'over']);
  has(queue.answers.map(({ json }) => json), 'note', ['back', 'red-before', 'joins', 'older-runs', 'without-its-pair']);
  has(queue.questions.map(({ json }) => json), 'how', ['ran', 'withdrawn', 'lost', 'not-prepared', 'no-room', 'not-believed', 'lacks']);
});

test('a run that a version without the size of rented computers tells of is understood', () => {
  const [state, look] = [talkOf('here', here.FORM).answers.filter(({ json }) => json.what === 'begun'), talkOf('wire', wire.FORM).answers.filter(({ json }) => codesIn(json, 'tell').includes('begun'))];
  assert.ok(state.length && look.length);
  for (const [reads, { word, json }] of [...state.map((one) => [here.ANSWERS, one] as const), ...look.map((one) => [wire.ANSWERS, one] as const)]) {
    const text = JSON.stringify(json);
    const before = JSON.parse(text.replace(/,"smaller":(?:null|\{[^}]*\})/g, '')) as unknown;
    assert.notDeepEqual(before, json);
    assert.deepEqual(readsOf(reads).get(word)?.(before), readsOf(reads).get(word)?.(JSON.parse(text.replace(/"smaller":\{[^}]*\}/g, '"smaller":null'))));
    assert.ok(readsOf(reads).get(word)?.(before), word);
  }
});

const messageOf = (word: string, json: object, bytes = 0) => { const text = JSON.stringify(json); return new TextEncoder().encode(`${word} ${text.length} ${bytes}\n${text}`); };
/** All that comes back, until the other side closes. */
async function backOf(end: End, says: Uint8Array): Promise<string> {
  let back = '';
  await end.write(says);
  for (;;) { const piece = await end.some(100_000); if (piece === 'gone') return back; back += new TextDecoder().decode(piece); }
}

async function queueAt() {
  const clock = inventedClock();
  const net = inventedNetwork(clock);
  const { kept, answers } = rememberingQueue();
  const asked: unknown[] = [];
  const told = Object.fromEntries(Object.entries(answers).map(([what, answer]) => [what, (from: unknown, ...rest: unknown[]) => { asked.push(from); return (answer as (...all: unknown[]) => unknown)(from, ...rest); }])) as unknown as AtQueue;
  assert.ok(await openWire(net.queue, clockOf(clock), keysFrom(chanceOf(3)), net.known, told) !== 'could not ask');
  return { clock, kept, asked, async back(says: Uint8Array) { const end = await net.from(HERON).knock(); assert.ok(typeof end !== 'string'); return passing(clock, backOf(end, says)); } };
}
async function receiverAt() {
  const clock = inventedClock();
  const disk = receivingDisk();
  const doorway = inventedDoorway({ clock });
  await openHere(doorway.receiver(doorway.next()), clockOf(clock), playing(clock, [OVER], disk, name('412')));
  return { clock, disk, async back(says: Uint8Array) { const end = await doorway.command.knock(); assert.ok(typeof end === 'object'); return passing(clock, backOf(end, says)); } };
}

test('the queue answers every kept question, and knows which computer asks', async () => {
  for (const { word, wire: its } of talkOf('wire', wire.FORM).questions) {
    const { asked, back } = await queueAt();
    assert.notEqual(await back(its), '', word);
    assert.ok(asked.length > 0 && asked.every((from) => from === HERON), word);
  }
});

const kept = (questions: readonly Message[], word: string) => { const found = questions.find((one) => one.word === word); assert.ok(found); return found.json; };
test('a neighbour of the next number is understood, and one that is two away hears it', async () => {
  const job = kept(talkOf('here', here.FORM).questions, 'hand-in');
  const status = kept(talkOf('wire', wire.FORM).questions, 'status');
  for (const [form, isHeard] of [[0, false], [1, true], [2, true], [3, false]] as const) {
    const [receiver, queue] = [await receiverAt(), await queueAt()];
    const [here1, wire1] = [await receiver.back(messageOf('hand-in', { ...job, form, new_field: 'here' })), await queue.back(messageOf('status', { ...status, form }))];
    assert.deepEqual([receiver.disk.jobs.map(({ mark }) => mark), queue.asked.length], isHeard ? [[JOB], 1] : [[], 0], `${form}`);
    for (const said of [here1, wire1]) assert.equal(said.includes('"too-far-apart"'), !isHeard, `${form}`);
  }
  assert.equal(HANDED.mark, JOB);
});

test('a stranger learns nothing, whatever it says', async () => {
  const status = kept(talkOf('wire', wire.FORM).questions, 'status');
  const strangers = [
    'GET / HTTP/1.1\r\nHost: example.com\r\n\r\n', '\u0016\u0003\u0001\u0002\n', `${'a'.repeat(200)}\n`, 'status 10 0 \n', 'status 010 0\n{"form":1}', 'status 9 0\n{"form":1', 'status 4 0\nnull', 'status 4000001 0\n',
    'status 10 5\n{"form":1}hello', 'nothing-such 10 0\n{"form":1}', 'constructor 10 0\n{"form":1}', 'status 14 0\n{"form": "one"}',
  ].map((text) => new TextEncoder().encode(text));
  for (const says of [...strangers, messageOf('status', { form: 1 }), messageOf('status', { ...status, computer: 'a\u001b[2J' }), messageOf('look', { ...status, place: 1 }), messageOf('nothing-such', status), messageOf('constructor', status), messageOf('report', { ...status, since: -1 })]) {
    const { asked, back } = await queueAt();
    assert.deepEqual([await back(says), asked], ['', []], new TextDecoder().decode(says).slice(0, 60));
  }
  for (const says of [...strangers, messageOf('hand-in', { form: 1, job: {} })]) {
    const { disk, back } = await receiverAt();
    assert.deepEqual([await back(says), disk.jobs], ['', []], new TextDecoder().decode(says).slice(0, 60));
  }
});

test('whoever knocks and says nothing, or stops halfway, is let go', async () => {
  for (const says of ['', 'status 30 0\n{"form"']) for (const { clock, back } of [await queueAt(), await receiverAt()]) {
    const before = clock.now();
    assert.equal(await back(new TextEncoder().encode(says)), '');
    assert.equal(clock.now() - before, 30_000);
  }
});
