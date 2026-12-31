// Every way by which the code of a job could reach a rented computer: what the cards of the queue say decides again at each of them.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Facts } from '../../../src/line/offers.ts';
import type { Judge } from '../../../src/code/offers.ts';
import { isCommandWord, isFileName, type Name } from '../../../src/shared/domain/texts.ts';
import { readHandUp, readWork, writeHandUp } from '../../../src/talk/domain/handed.ts';
import { asksOf, forQueue, type HandIn } from '../../../src/talk/offers.ts';
import { OFFER } from '../../../sim/ports/rent/renting.ts';
import { SERVICE_KEY } from '../../../sim/things/queue.ts';
import { given as given_ } from '../../../sim/worlds/one-job.ts';
import { ANVIL, HANDED, HERON, KETTLE, mark, name } from '../../../sim/worlds/two-computers.ts';
import { desk } from '../../driver/desk.ts';
import { FACTS, job, LAPTOP } from '../../driver/way.ts';

const FIRST = name('Rented 1');
const RENTED: Facts = { ...FACTS, cores: 4, processors: 4, areas: null, memory_mb: OFFER.sizes.default.memory_mb, memory_free_mb: 7_000 };
const may = { may_go: { computers: [ANVIL], rented: true }, rent: 'no', to_rented: 'default' } as const;
type Queue = Awaited<ReturnType<typeof desk>>;

/** Anvil is out, so only a rented computer is left. `says.lets` is what the cards where the queue is kept say, and nothing when nobody can read them. */
async function full(lets: ((project: Name | null, also?: readonly Name[]) => boolean) | null = () => true) {
  const says = { lets };
  const queue = await desk({ self: KETTLE, computers: [[HERON, LAPTOP], [KETTLE, LAPTOP], [ANVIL, FACTS]] });
  const cards = (): void => {
    const { lets: now } = says;
    const judge: Judge | 'could not ask' = now === null ? 'could not ask' : { rented: [], rules: mark('rules'), looks: async () => 'may leave', letsRent: ({ project, also }) => now(project, also), letsRentNow: async ({ project, also }) => now(project, also) };
    queue.place.judges(judge);
  };
  const say = (next: typeof lets) => { says.lets = next; cards(); };
  cards();
  await queue.asks.rent(KETTLE, { do: 'limit', day: 6_000_000, month: 40_000_000, key: SERVICE_KEY });
  await queue.asks.order(KETTLE, { do: 'out', of: ANVIL, until: null, as: null, because: null });
  return { queue, say, boxes: () => queue.place.service.boxes.length };
}
const never = async (queue: Queue, of: Name = HERON) => (await queue.tells(of)).flatMap((tell) => tell.tell === 'waits' ? [tell.never_rented] : []);
/** What a rented computer gets when it asks for all that belongs to a job. */
async function gets(queue: Queue, called: string) {
  const [work, code, packages] = [await queue.asks.work(FIRST, mark(called)), ...await Promise.all((['code', 'packages'] as const).map((what) => queue.asks.codeDown(FIRST, { mark: mark(called), what, has: [] })))];
  return [work, code, packages].map((one) => one && 'refused' in one ? one.refused : 'came');
}
const packed = (one: HandIn): HandIn => ({ ...one, picture: one.picture && { ...one.picture, packages: HANDED.picture?.packages ?? null } });
const workOfHandedIn = (one: HandIn) => forQueue(one, asksOf(one, HERON, 1_000, null)).work;
/** A job runs on a rented computer that has just come. */
async function given(queue: Queue, one: HandIn) {
  await queue.types(HERON, one);
  await queue.later(5_000);
  queue.facts.set(FIRST, RENTED); queue.there.set(FIRST, []);
  await queue.later(10_000);
  const [run] = (await queue.tells(FIRST)).filter((tell) => tell.tell === 'start');
  assert.equal(run?.mark, one.mark);
}

test('a command of which its project says nothing goes to a rented computer when the cards of both computers say so', async () => {
  const { queue, boxes } = await full();
  await given(queue, job('j1', may));
  assert.deepEqual([boxes(), await gets(queue, 'j1')], [1, ['came', 'came', 'not-there']]);
});

test('packages out of a folder go to no rented computer, which makes its own from the lock file or does not get the job', async () => {
  const made_there = { prepare: { text: given_(isCommandWord, 'npm ci'), again_for: [given_(isFileName, 'package-lock.json')] }, keep: [given_(isFileName, 'node_modules')] };
  const { queue } = await full();
  const one = packed(job('j1', { ...may, made_there }));
  await given(queue, one);
  assert.deepEqual(await gets(queue, 'j1'), ['came', 'came', 'not-there']);
  const work = await queue.asks.work(FIRST, mark('j1'));
  assert.ok(!('refused' in work));
  assert.deepEqual([work.packages, work.job.prepare, work.job.keep, 'made_there' in work], [null, made_there.prepare, made_there.keep, false]);
  const other = await full();
  await given(other.queue, packed(job('j1', may)));
  assert.deepEqual((await gets(other.queue, 'j1')).filter((_, at) => at !== 1), ['not-there', 'not-there'], 'nobody says how they are made');
  assert.deepEqual(readWork(JSON.parse(JSON.stringify(workOfHandedIn(one)))), workOfHandedIn(one), 'and it outlives the program of the queue');
});

for (const [what, lets, some, why] of [
  ['the cards of the queue say no', () => false, {}, 'queue-card-says-no'], ['the queue cannot read its cards', null, {}, 'queue-card-says-no'],
  ['the card where it was typed says no', () => true, { may_go: { computers: [ANVIL], rented: false } }, 'card-says-no'],
  ['its project says that it cannot work there', () => true, { to_rented: 'no' }, 'project-says-no'], ['nobody can tell which settings are its own', () => true, { to_rented: 'unknown' }, 'settings-unknown'],
  ['it brings the packages of its folder', () => true, { to_rented: 'packages' }, 'brings-packages'], ['a client has a file of it', () => true, { to_rented: 'client-file' }, 'client-file'], ['nobody could look for one', () => true, { to_rented: 'not-compared' }, 'not-compared'],
] as const) test(`no computer is rented for a job when ${what}, and it says why`, async () => {
  const { queue, boxes } = await full(lets);
  await queue.types(HERON, job('j1', { ...may, ...some }));
  await queue.later(60_000); await queue.later(60_000);
  assert.deepEqual([boxes(), await never(queue)], [0, [why]]);
});

test('the queue asks its cards about each area whose code a job takes along', async () => {
  const [two, lets] = [{ ...may, also: [name('Films')] }, (_: Name | null, also: readonly Name[] = []) => !also.includes(name('Films'))];
  const { queue, boxes } = await full(lets);
  await queue.types(HERON, job('j1', two));
  await queue.later(60_000); await queue.later(60_000);
  assert.deepEqual([boxes(), await never(queue)], [0, ['queue-card-says-no']]);
  const other = await full();
  await given(other.queue, job('j1', two));
  other.say(lets);
  assert.deepEqual(await gets(other.queue, 'j1'), ['not-there', 'not-there', 'not-there'], 'and once more before anything leaves');
});

test('a job from a computer with an older version goes only by the rule of that version', async () => {
  for (const [rent, many, why] of [['no', 0, 'project-says-no'], ['default', 1, null]] as const) {
    const { queue, boxes } = await full();
    const { to_rented: _, ...found } = job('j1', { ...may, rent }).found;
    await queue.types(HERON, { ...job('j1', { ...may, rent }), found });
    await queue.later(60_000); await queue.later(5_000);
    assert.deepEqual([boxes(), await never(queue)], [many, [why]], rent);
  }
});

test('a word about rented computers that nobody here knows keeps the job from them', () => {
  const one = job('j1', may);
  const up = writeHandUp(forQueue(one, asksOf(one, HERON, 1_000, null)));
  assert.ok('asks' in up);
  assert.deepEqual(['default', 'large', 'no', 'huge', null, 5].map((to_rented) => readHandUp({ ...up, asks: { ...up.asks, to_rented } })?.asks.to_rented), ['default', 'large', 'no', 'unknown', 'unknown', 'unknown']);
});

test('when the cards of the queue change after the job has its place there, neither its work nor its code nor its packages go down', async () => {
  for (const next of [() => false, null]) {
    const { queue, say } = await full();
    await given(queue, packed(job('j1', may)));
    say(next);
    assert.deepEqual(await gets(queue, 'j1'), ['not-there', 'not-there', 'not-there']);
  }
});

test('whoever takes over the run of another job on a rented computer gives it none of its own code when it may not go there', async () => {
  for (const [what, some, comes] of [
    ['its card allows it', {}, 'came'], ['a card without the word', { may_go: { computers: [ANVIL], rented: false } }, 'not-there'], ['code that the cards of the queue keep', { project: name('brook/letters') }, 'not-there'],
  ] as const) {
    const { queue } = await full((project) => project === 'brook/tidebook');
    await given(queue, job('j1', { ...may, remember: true }));
    // It says that it has begun before it asks for anything.
    await queue.begins(FIRST);
    await queue.types(KETTLE, job('j2', { ...may, remember: true, ...some }));
    await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j1') } });
    await queue.tick();
    assert.deepEqual(await gets(queue, 'j1'), [comes, comes, 'not-there'], what);
  }
});

test('a result from memory sends no code to a rented computer', async () => {
  const { queue, boxes } = await full();
  await given(queue, job('j1', { ...may, remember: true }));
  const [run] = await queue.begins(FIRST);
  assert.ok(run);
  await queue.ends(FIRST, run);
  await queue.types(KETTLE, job('j2', { ...may, remember: true, may_go: { computers: [ANVIL], rented: false } }));
  await queue.later(5_000);
  assert.deepEqual((await queue.tells(KETTLE)).flatMap((tell) => tell.tell === 'over' ? [tell.over.how] : []), ['ran']);
  assert.deepEqual([boxes(), await gets(queue, 'j2')], [1, ['unknown-job', 'unknown-job', 'unknown-job']]);
});
