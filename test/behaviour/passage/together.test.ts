// Files that go in one call: to whom, how many, and what the receiver keeps of them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { invented } from '../../../sim/ports/passage/end.ts';
import { inventedBytes, lookedAt, manyBytes } from '../../../sim/things/bytes.ts';
import { given, JOB } from '../../../sim/worlds/one-job.ts';
import { answer, calls, mayGo, NEW, type Files, type Keeps, type Progress } from '../../../src/passage/offers.ts';
import { isFileName, type Bytes } from '../../../src/shared/domain/texts.ts';

const GO = { do: 'go-on' };
const file = (name: string, size: number, key = 1): Files => ({ name: given(isFileName, name), length: 10, runs: false, bytes: inventedBytes(key, size) });
const ended = (files: number): Progress => ({ ...NEW, given: true, begun: 4, by: 'itself', ended: { exit: 0, files } });
/** A worker's end that has asked, and what its receiver keeps. */
async function open(known: Progress, form = 2, some: Partial<Keeps> = {}) {
  const [mine, theirs] = invented();
  const kept: { readonly name: string; readonly how: string }[] = [];
  let [messages, now] = [0, known];
  const heard = answer(mine, JOB, known, {
    output: async () => 'kept', cut: async () => 'kept', container: async () => 'kept', fetched: async () => ({ do: 'leave' }), place: async () => ({ do: 'leave' }), goesOn: () => 'go-on',
    progress: async ({ form: _, ...progress }) => { now = progress; return 'kept'; },
    async file({ bytes }, parts) {
      messages += 1;
      const all: number[] = [];
      for await (const piece of bytes.pieces()) { if (piece === 'gone') return 'not kept'; all.push(...piece); }
      for (const { name, at, size } of parts) kept.push({ name, how: await lookedAt(Number(/\d+/.exec(name)?.[0]), { size, async *pieces() { yield Uint8Array.from(all.slice(at, at + size)); } }) });
      return 'kept';
    }, ...some,
  });
  const link = calls(theirs);
  assert.deepEqual(await link.ask({ form, run: JOB.run }), { form, do: 'go-on', at: 0 });
  return { link, heard, kept, theirs, messages: () => messages, now: () => now };
}

test('small files go together, a large one alone, and to a receiver of before every one by itself', async () => {
  const { link } = await open(ended(9));
  const small = Array.from({ length: 5_000 }, (_, nth) => file(`report/${nth}`, 1_000));
  assert.equal(link.together([file('report/1', 9_000_000), ...small]), 1);
  assert.equal(link.together([...small.slice(0, 3), file('report/1', 9_000_000)]), 3);
  assert.equal(link.together(small.slice(0, 7)), 7);
  assert.equal(link.together([file('report/1', 7_999_000), file('report/2', 1_000), file('report/3', 1)]), 2);
  const many = link.together(small);
  assert.ok(many > 1_000 && many < 5_000, `${many} names in one JSON`);
  const { link: before } = await open(ended(9), 1);
  assert.equal(before.together(small), 1);
});

test('each file of a call is kept with its own bytes, and one that bring does not name is not', async () => {
  const { link, heard, kept, messages } = await open(ended(4));
  assert.deepEqual(await link.files(file('src/7', 40, 7), file('report/8', 500, 8), file('report/9', 0, 9), file('report/10', 3, 10)), GO);
  assert.equal((await heard).progress.over, 'whole');
  assert.deepEqual([messages(), kept], [1, ['report/8', 'report/9', 'report/10'].map((name) => ({ name, how: 'right' }))]);
});

test('a call whose answer was lost is said again, and counts and is kept once', async () => {
  const both = [file('report/1', 5, 1), file('report/2', 6, 2)] as const;
  const first = await open(ended(3));
  assert.deepEqual(await first.link.files(...both), GO);
  first.theirs.close();
  assert.equal((await first.heard).how, 'gone');
  const next = await open(first.now());
  assert.deepEqual(await next.link.files(...both), GO);
  assert.deepEqual([next.messages(), next.now().files.came], [0, 2]);
  assert.deepEqual(await next.link.files(file('report/3', 7, 3)), GO);
  assert.equal((await next.heard).progress.over, 'whole');
});

test('a call that breaks off counts for nothing, and no file of it is there', async () => {
  const { link, heard, kept, now } = await open(ended(2));
  const broken: Bytes = { size: 6, async *pieces() { yield Uint8Array.of(1, 2); yield 'gone'; } };
  assert.equal(await link.files(file('report/1', 5), { ...file('report/2', 6), bytes: broken }), 'short');
  assert.equal((await heard).how === 'gone' || (await heard).how === 'stopped', true);
  assert.deepEqual([kept, now().files.came], [[], 0]);
});

test('a call that says other files than it may have ends the run', async () => {
  const says = async (also: unknown, files = 3) => {
    const { theirs, heard } = await open(ended(files));
    const text = JSON.stringify({ name: 'report/1', length: 1, runs: false, also });
    await theirs.write(new TextEncoder().encode(`files ${text.length} 5\n${text}12345`));
    return (await heard).how;
  };
  for (const [what, also] of Object.entries({
    'more bytes than there are': [['report/2', 1, false, 6]], 'a way up': [['../report/2', 1, false, 1]], 'another way to write a name': [['report//2', 1, false, 1]],
    'no size': [['report/2', 1, false]], 'less than nothing': [['report/2', 1, false, -1]], 'one word more': [['report/2', 1, false, 1, 1]], 'no list': 'report/2', 'too much unpacked': [['report/2', 2_000_000_000, false, 1]],
  })) assert.equal(await says(also), 'wrong', what);
  assert.equal(await says([['report/2', 1, false, 1], ['report/3', 1, false, 1]], 2), 'wrong', 'more files than it had said');
});

test('files that may go by themselves may go together', async () => {
  const names = Array.from({ length: 1_000 }, (_, nth) => ({ name: given(isFileName, `report/${nth}`), length: 0, runs: false }));
  const weight = names.reduce((sum, one) => sum + JSON.stringify(one).length, 0);
  const files: Files[] = names.map((one, nth) => ({ ...one, bytes: manyBytes(nth ? 499_000 : 500_000_000 - weight - 999 * 499_000) }));
  assert.ok(mayGo(files));
  const { link, heard } = await open(ended(1_000), 2, { file: async () => 'kept' });
  for (let rest = files; rest.length;) { const count = link.together(rest); assert.deepEqual(await link.files(...rest.slice(0, count) as [Files, ...Files[]]), GO); rest = rest.slice(count); }
  assert.equal((await heard).progress.over, 'whole');
});
