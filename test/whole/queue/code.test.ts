// The code of jobs with real Git from end to end: a repository of Alice's, the store of the queue, and the look at what came up.
import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { clockOf } from '../../../sim/ports/shared/clock.ts';
import { allOf, inPieces } from '../../../sim/things/talking.ts';
import { ANVIL, HERON, mark, name } from '../../../sim/worlds/two-computers.ts';
import { cardsOn } from '../../../src/code/adapters/cards/disk.ts';
import { foldersOf } from '../../../src/code/adapters/folder/git.ts';
import { judge } from '../../../src/code/offers.ts';
import { storesIn } from '../../../src/shared/adapters/store/git.ts';
import type { CommitNumber } from '../../../src/shared/domain/texts.ts';
import type { HandIn } from '../../../src/talk/offers.ts';
import { desk } from '../../driver/desk.ts';
import { onDisk } from '../../driver/people.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { CLIENT, hereOf, KEY, lays, OWN, STILL } from '../../driver/typing.ts';
import { job, on } from '../../driver/way.ts';

async function opened(t: TestContext, cards: Readonly<Record<string, unknown>> = { own: OWN }) {
  const computer = await onDisk(t, foldersOf, cardsOn);
  await lays(computer, cards);
  await computer.repository('tidebook');
  const store = await storesIn(join(computer.root, 'kept'), clockOf(inventedClock()));
  assert.ok(store !== 'no git');
  const queue = await desk({ silent: [HERON], real: { store, judge: () => judge({ folder: computer.folder, cards: computer.cards, clock: STILL, here: hereOf(computer) }) } });
  let files = 0;
  return {
    queue,
    async commits(text: string) { await computer.puts({ 'tidebook/a.ts': text }); return (await computer.commits('tidebook')).commit; },
    /** Hands a job in as a receiver does: what goes up is made for what the queue says that it has. */
    async brings(called: string, work: CommitNumber, client = false, more: Partial<HandIn['found']> = {}) {
      const some: HandIn = on(job(called, { of_client: client, same: mark(`s${called}`), ...more }, { again: true }), { work, head: work, brought: null, branches: [] });
      const kept = await queue.types(HERON, some, null);
      assert.ok('wants' in kept, JSON.stringify(kept));
      if (!kept.wants.includes('code')) return { has: kept.has, up: null };
      const file = join(computer.root, `bundle-${files += 1}`);
      await computer.git('tidebook', ['bundle', 'create', '-q', file, 'main', ...kept.has.map((one) => `^${one}`)]);
      return { has: kept.has, up: await queue.asks.codeUp(HERON, { mark: some.mark, what: 'code' }, inPieces(await readFile(file))) };
    },
    /** Every file and folder that has to do with code, on the disk of the queue. */
    async left() { return (await Promise.all(['stores', 'coming', 'ready'].map((below) => readdir(join(computer.root, 'kept', below), { recursive: true }).catch(() => [])))).flat(); },
    /** The files of a job as the computer lays them that was told to run it. */
    async lays(called: string, work: CommitNumber) {
      const down = await queue.asks.codeDown(ANVIL, { mark: mark(called), what: 'code', has: [] });
      assert.ok(!('refused' in down), JSON.stringify(down));
      const bytes = await allOf(down.bytes);
      assert.ok(bytes !== 'gone');
      const file = join(computer.root, `bundle-${files += 1}`);
      await writeFile(file, bytes);
      return computer.unpacks([file], work);
    },
  };
}

test('real queue: each job runs on its own code, also when the first one was typed before the queue had heard of its computer', { skip: NOT_REAL }, async (t) => {
  const { queue, commits, brings, lays: laid } = await opened(t);
  const first = await commits('one');
  await brings('j1', first);
  queue.quiet.delete(HERON);
  await queue.says(HERON);
  await brings('j1', first);
  assert.equal((await queue.begins(ANVIL)).length, 1);
  assert.deepEqual(await laid('j1', first), { 'a.ts': 'one' });
  const second = await commits('two');
  assert.deepEqual(await brings('j2', second), { has: [first], up: 'kept' });
  assert.deepEqual((await queue.begins(ANVIL)).map(({ mark: of }) => of), [mark('j2')]);
  assert.deepEqual(await laid('j2', second), { 'a.ts': 'two' });
});

test('real queue: a job whose code holds a password ends at once where its own computer runs nothing, and says why', { skip: NOT_REAL }, async (t) => {
  const { queue, commits, brings } = await opened(t);
  queue.quiet.delete(HERON);
  await queue.says(HERON);
  await brings('j1', await commits('one'));
  assert.deepEqual((await brings('j2', await commits(KEY))).up, { refused: 'stays-home' });
  const [over] = (await queue.tells(HERON)).flatMap((tell) => tell.tell === 'over' ? [tell.over] : []);
  assert.deepEqual(over, { how: 'did-not-run', because: 'looks-like-password', reasons: [{ on: HERON, why: 'no-jobs' }], stays: 'looks-like-password' });
  assert.deepEqual((await queue.begins(ANVIL)).map(({ mark: of }) => of), [mark('j1')]);
});

test('real queue: nothing of a client\'s code is on its disk when the job is over', { skip: NOT_REAL }, async (t) => {
  const { queue, commits, brings, lays: laid, left } = await opened(t);
  queue.quiet.delete(HERON);
  await queue.says(HERON);
  const first = await commits('one');
  assert.equal((await brings('j1', first, true)).up, 'kept');
  const [run] = await queue.begins(ANVIL);
  assert.ok(run);
  assert.deepEqual(await laid('j1', first), { 'a.ts': 'one' });
  assert.ok((await left()).length > 0);
  assert.equal(await queue.ends(ANVIL, run), 'kept');
  await queue.tick();
  assert.deepEqual(await left(), []);
  assert.deepEqual(await brings('j2', await commits('two'), true), { has: [], up: 'kept' });
});

test('real queue: a repository without an address leaves although a card there has no words, and the same from a folder does not', { skip: NOT_REAL }, async (t) => {
  const { queue, commits, brings } = await opened(t, { own: OWN, client: CLIENT });
  queue.quiet.delete(HERON);
  await queue.says(HERON);
  const first = await commits('one');
  assert.equal((await brings('j1', first, false, { project: name('tides'), in_repository: true })).up, 'kept');
  assert.deepEqual((await queue.begins(ANVIL)).map(({ mark: of }) => of), [mark('j1')]);
  for (const [called, in_repository] of [['j2', false], ['j3', null]] as const) assert.deepEqual((await brings(called, first, false, { project: name('tides'), in_repository })).up, { refused: 'stays-home' }, called);
});
