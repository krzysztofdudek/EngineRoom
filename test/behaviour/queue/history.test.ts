// The code of jobs: only what is new travels, somebody looks at it, and nobody gets what is not theirs.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Judge } from '../../../src/code/offers.ts';
import type { CommitNumber } from '../../../src/shared/domain/texts.ts';
import type { HandIn } from '../../../src/talk/offers.ts';
import { back, commitsIn, inventedBundle, type InventedCommit } from '../../../sim/ports/shared/store.ts';
import { ANVIL, commit, HERON, KETTLE, mark, name } from '../../../sim/worlds/two-computers.ts';
import { allOf, inPieces } from '../../../sim/things/talking.ts';
import { desk } from '../../driver/desk.ts';
import { FACTS, job, LAPTOP, on } from '../../driver/way.ts';

const MINUTE = 60_000;
type Queue = Awaited<ReturnType<typeof desk>>;
const [FIRST, SECOND, THIRD, BROUGHT] = ['1', '2', '3', 'b'].map((sign) => commit(sign)) as [CommitNumber, CommitNumber, CommitNumber, CommitNumber];
const one = (its: CommitNumber, before: CommitNumber | null, prints: string): InventedCommit => ({ commit: its, before, prints, text: its === THIRD ? '{"form":1}' : null });
const HISTORY = new Map([one(FIRST, null, 'the first'), one(SECOND, FIRST, 'the second'), one(THIRD, SECOND, 'the third'), one(BROUGHT, null, 'what came along')].map((some) => [some.commit, some]));
/** What the computer where it was typed sends to somebody who has these commits. */
const bundle = (code: readonly CommitNumber[], has: readonly CommitNumber[]) => {
  const had = new Set(has.flatMap((from) => back(HISTORY, from) ?? []));
  return inventedBundle([...new Set(code.flatMap((from) => back(HISTORY, from) ?? []))].filter((some) => !had.has(some)));
};
const its = (called: string, work: CommitNumber, more: Parameters<typeof job>[1] = {}, brought: CommitNumber | null = null): HandIn =>
  on(job(called, { same: mark(`s${called}`), ...more }, { again: true }), { work, head: work, brought, branches: [] });
const codeOf = ({ picture }: HandIn) => picture ? [picture.work, ...picture.brought ? [picture.brought] : []] : [];
/** Hands a job in and sends what is missing. */
async function brings(queue: Queue, who: typeof HERON, some: HandIn) {
  const kept = await queue.types(who, some, null);
  assert.ok('wants' in kept, JSON.stringify(kept));
  const up = kept.wants.includes('code') ? await queue.asks.codeUp(who, { mark: some.mark, what: 'code' }, inPieces(bundle(codeOf(some), kept.has))) : null;
  return { wants: kept.wants, has: kept.has, up };
}
async function gets(queue: Queue, who: typeof ANVIL, called: string, has: readonly CommitNumber[]) {
  const down = await queue.asks.codeDown(who, { mark: mark(called), what: 'code', has });
  if ('refused' in down) return down.refused;
  const bytes = await allOf(down.bytes);
  assert.ok(bytes !== 'gone');
  return (commitsIn(bytes) ?? []).map(({ prints }) => prints);
}
const overs = async (queue: Queue, who: typeof HERON) => (await queue.tells(who)).flatMap((tell) => tell.tell === 'over' ? [tell.over] : []);
const judge = (looks: Judge['looks'], rules = 'one'): Judge => ({ rented: [], letsRent: () => true, letsRentNow: async () => true, rules: mark(rules), looks });

test('the next job of a project brings only what is new, whoever has the rest gets only that, and the same code comes from nobody', async () => {
  const queue = await desk();
  assert.deepEqual(await brings(queue, HERON, its('j1', SECOND)), { wants: ['code'], has: [], up: 'kept' });
  assert.deepEqual(await brings(queue, HERON, its('j2', THIRD)), { wants: ['code'], has: [SECOND], up: 'kept' });
  assert.deepEqual(await brings(queue, HERON, its('j3', THIRD)), { wants: [], has: [], up: null });
  assert.equal((await queue.begins(ANVIL)).length, 3);
  assert.deepEqual([await gets(queue, ANVIL, 'j2', [SECOND]), await gets(queue, ANVIL, 'j2', []), await gets(queue, ANVIL, 'j3', [THIRD])], [['the third'], ['the third', 'the second', 'the first'], []]);
});

test('nobody hears of or gets code that another area brought, not even by the name of its store and its commits', async () => {
  const FERRIES = name('Osprey Ferries');
  const queue = await desk({ computers: [[HERON, LAPTOP], [ANVIL, FACTS], [KETTLE, { ...FACTS, areas: [FERRIES] }]] });
  await brings(queue, HERON, its('j1', THIRD));
  const theirs = { area: FERRIES, may_go: { computers: [KETTLE], rented: false } };
  const mine = { may_go: { computers: [KETTLE, ANVIL], rented: false } };
  // The second one names the area of others, and its computer does not say that it is of that area.
  for (const some of [its('o1', THIRD, theirs), its('o2', THIRD, mine)]) {
    const kept = await queue.types(KETTLE, some, null);
    assert.deepEqual('wants' in kept && [kept.wants, kept.has], [['code'], []]);
    assert.deepEqual(await queue.asks.codeUp(KETTLE, { mark: some.mark, what: 'code' }, inPieces(new Uint8Array(0))), { refused: 'not-there' });
  }
  assert.deepEqual(await brings(queue, HERON, its('j2', THIRD)), { wants: [], has: [], up: null }, 'what the first one brought is still there');
});

test('whether the queue has heard of a computer yet does not change where the code of its jobs lies', async () => {
  const queue = await desk({ silent: [HERON] });
  const first = its('j1', SECOND);
  await brings(queue, HERON, first);
  queue.quiet.delete(HERON);
  await queue.says(HERON);
  await brings(queue, HERON, first);
  assert.deepEqual((await queue.begins(ANVIL)).map(({ mark: of }) => of), [first.mark]);
  assert.deepEqual(await brings(queue, HERON, its('j2', THIRD)), { wants: ['code'], has: [SECOND], up: 'kept' });
  assert.equal(queue.place.store.names().length, 1);
});

test('code that somebody keeps never reaches another computer, and is not asked for again', async () => {
  const queue = await desk();
  const saw: unknown[] = [];
  queue.place.judges(judge(async ({ held, ...what }) => { saw.push({ ...what, now: held.files.map(({ name: file }) => file), behind: held.commits }); return 'stays'; }));
  assert.deepEqual((await brings(queue, HERON, its('j1', THIRD))).up, { refused: 'stays-home' });
  assert.deepEqual(await overs(queue, HERON), [{ how: 'did-not-run', because: 'stays-home', reasons: [{ on: HERON, why: 'no-jobs' }], stays: 'card-keeps-it' }], 'it ends at once, because its own computer runs nothing');
  assert.deepEqual((await brings(queue, HERON, its('j1', THIRD))).wants, []);
  for (let at = 0; at < 3; at += 1) { await queue.later(MINUTE); assert.deepEqual(await queue.begins(ANVIL), []); }
  assert.deepEqual(saw, [{ project: 'brook/tidebook', area: 'Own work', loose: false, settings: '{"form":1}', now: ['third', 'second', 'first'], behind: [THIRD, SECOND, FIRST] }]);
  queue.place.judges(judge(async () => 'may leave'));
  assert.deepEqual((await brings(queue, HERON, its('j2', THIRD))).has, [], 'nothing of it was kept');
});

test('a job that runs where it was typed goes on when its code is refused, and after a lost run waits for that computer', async () => {
  const queue = await desk({ computers: [[HERON, LAPTOP], [ANVIL, FACTS]] });
  queue.place.judges(judge(async () => 'looks-like-password'));
  const some = its('j1', THIRD);
  await queue.types(ANVIL, some, null);
  for (let at = 0; at < 6 && !queue.there.get(ANVIL)?.length; at += 1) { await queue.later(10_000); await queue.begins(ANVIL); }
  const [run] = queue.there.get(ANVIL) ?? [];
  assert.ok(run, 'it runs there without waiting for the queue to have its code');
  assert.deepEqual((await brings(queue, ANVIL, some)).up, { refused: 'stays-home' });
  await queue.later(MINUTE);
  assert.deepEqual(await overs(queue, ANVIL), []);
  await queue.asks.order(ANVIL, { do: 'out', of: null, until: null, as: null, because: null });
  await queue.ends(ANVIL, run, 0, { end: { how: 'lost' } });
  assert.deepEqual((await brings(queue, ANVIL, some)).wants, []);
  assert.deepEqual(await overs(queue, ANVIL), []);
  await queue.asks.order(ANVIL, { do: 'in', of: null, as: null });
  assert.deepEqual((await queue.begins(ANVIL)).map(({ mark: of }) => of), [some.mark]);
});

for (const verdict of ['stays', 'nothing-to-compare', 'card-unread', 'nobody-can-judge', 'looks-like-password'] as const) test(`${verdict}: a job whose code is refused waits for the computer where it was typed, and nobody else gets its code, also after a restart and when it is typed again`, async () => {
  const queue = await desk({ computers: [[HERON, { ...FACTS, cores: 2 }], [ANVIL, FACTS]] });
  queue.place.judges(judge(async () => verdict));
  const own = (called: string) => its(called, THIRD, { may_go: { computers: [HERON], rented: false } });
  const some = its('j1', THIRD);
  await queue.types(HERON, own('first'), null);
  const [first] = await queue.begins(HERON);
  assert.ok(first, 'Heron is full');
  assert.deepEqual((await brings(queue, HERON, some)).up, { refused: 'stays-home' });
  /** What an older receiver does too: it asks what is missing, and sends that. */
  const nowhere = async () => {
    assert.deepEqual((await brings(queue, HERON, some)).wants, []);
    assert.deepEqual(await queue.asks.codeUp(HERON, { mark: some.mark, what: 'code' }, inPieces(bundle([THIRD], []))), { refused: 'stays-home' });
    await queue.later(MINUTE);
    assert.deepEqual([await queue.begins(ANVIL), await overs(queue, HERON)], [[], []]);
    assert.equal(await gets(queue, ANVIL, 'j1', []), 'unknown-job');
  };
  await nowhere();
  await queue.again();
  await queue.speak();
  queue.place.judges(judge(async () => 'may leave'));
  await nowhere();
  assert.equal(await queue.ends(HERON, first), 'kept');
  assert.deepEqual((await queue.begins(HERON)).map(({ mark: of }) => of), [some.mark]);
});

test('code that is refused after another computer got the job does not go down to it', async () => {
  const queue = await desk();
  const some = its('j1', THIRD);
  await brings(queue, HERON, some);
  assert.equal((await queue.begins(ANVIL)).length, 1);
  queue.place.judges(judge(async () => 'stays', 'two'));
  assert.deepEqual(await queue.asks.codeUp(HERON, { mark: some.mark, what: 'code' }, inPieces(bundle([THIRD], []))), { refused: 'stays-home' });
  assert.equal(await gets(queue, ANVIL, 'j1', []), 'not-there');
});

test('a job whose code is refused ends when its own computer can never run it, also when it shared the run of another one, and is given to no computer', async () => {
  const queue = await desk({ computers: [[HERON, LAPTOP], [KETTLE, LAPTOP], [ANVIL, FACTS]] });
  await queue.asks.order(ANVIL, { do: 'out', of: null, until: null, as: null, because: null });
  const same = (called: string, work: CommitNumber): HandIn => on(job(called, { remember: true, may_go: { computers: [HERON, KETTLE, ANVIL], rented: false } }), { work, head: work, brought: null, branches: [] });
  assert.equal((await brings(queue, HERON, same('j1', FIRST))).up, 'kept');
  queue.place.judges(judge(async () => 'looks-like-password'));
  assert.deepEqual((await brings(queue, KETTLE, same('j2', THIRD))).up, { refused: 'stays-home' });
  await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j1') } });
  await queue.tick();
  await queue.asks.order(ANVIL, { do: 'in', of: null, as: null });
  assert.deepEqual(await queue.begins(ANVIL), []);
  assert.deepEqual(await overs(queue, KETTLE), [{ how: 'did-not-run', because: 'looks-like-password', reasons: [{ on: KETTLE, why: 'no-jobs' }], stays: 'looks-like-password' }]);
});

test('what a command took along, and code without a repository, are looked at as what lies anywhere', async () => {
  const queue = await desk();
  const saw: string[] = [];
  queue.place.judges(judge(async ({ loose }, printed) => { let all = ''; for await (const some of printed) all += some === 'could not ask' ? some : new TextDecoder().decode(some); saw.push(`${loose} ${all.split('\n')[3]}`); return 'may leave'; }));
  await brings(queue, HERON, its('j1', FIRST, {}, BROUGHT));
  await brings(queue, HERON, its('j2', SECOND, {}, BROUGHT));
  await brings(queue, HERON, on(its('j3', FIRST, { project: name('letters'), in_repository: false }), { store: mark('77') }));
  assert.deepEqual(saw, ['false the first', 'true what came along', 'false the second', 'true the first']);
  queue.place.judges(judge(async () => 'looks-like-password', 'two'));
  const next = await brings(queue, HERON, its('j4', SECOND));
  assert.deepEqual([next.wants, next.up], [['code'], { refused: 'stays-home' }], 'other rules hold for what is here too');
});

test('the computer that types a job says whether its code lies in a repository, and only where it says nothing the slash in the name counts', async () => {
  for (const [called, project, in_repository, loose] of [
    ['a repository without an address', 'letters', true, false], ['a folder', 'letters', false, true], ['a folder with a slash in its name', 'brook/letters', false, true],
    ['an older version, without a slash', 'letters', null, true], ['an older version, with one', 'brook/letters', null, false],
  ] as const) {
    const queue = await desk();
    const saw: boolean[] = [];
    queue.place.judges(judge(async (what) => { saw.push(what.loose); return 'may leave'; }));
    await brings(queue, HERON, its('j1', FIRST, { project: name(project), in_repository }, BROUGHT));
    assert.deepEqual(saw, [loose, true], called);
  }
});

test('what was looked at as a repository without an address is looked at again when it comes as a folder', async () => {
  const queue = await desk();
  const saw: boolean[] = [];
  queue.place.judges(judge(async ({ loose }) => { saw.push(loose); return loose ? 'stays' : 'may leave'; }));
  assert.equal((await brings(queue, HERON, its('j1', FIRST, { project: name('letters'), in_repository: true }))).up, 'kept');
  assert.deepEqual((await brings(queue, HERON, its('j2', FIRST, { project: name('letters'), in_repository: false }))).up, { refused: 'stays-home' });
  assert.deepEqual(saw, [false, true]);
});

test('while nobody can look, code is not asked for each second, and later it comes', async () => {
  const queue = await desk();
  queue.place.judges('could not ask');
  assert.deepEqual((await brings(queue, HERON, its('j1', THIRD))).wants, []);
  queue.place.judges(judge(async () => 'could-not-look'));
  assert.deepEqual((await brings(queue, HERON, its('j1', THIRD))).up, { refused: 'not-kept' });
  assert.deepEqual((await brings(queue, HERON, its('j1', THIRD))).wants, []);
  queue.place.judges(judge(async () => 'may leave'));
  for (let at = 0; at < 10; at += 1) await queue.later(MINUTE);
  assert.equal((await brings(queue, HERON, its('j1', THIRD))).up, 'kept');
});

test('while a long look goes on nobody sends the same again, and whoever does hears what became of the first', async () => {
  const queue = await desk();
  const looks = Promise.withResolvers<'may leave'>();
  queue.place.judges(judge(() => looks.promise));
  const some = its('j1', THIRD);
  await queue.types(HERON, some, null);
  const up = () => queue.asks.codeUp(HERON, { mark: some.mark, what: 'code' }, inPieces(bundle([THIRD], [])));
  const first = up();
  const meanwhile = await queue.types(HERON, some, null);
  assert.deepEqual('wants' in meanwhile && meanwhile.wants, []);
  assert.deepEqual(await queue.begins(ANVIL), [], 'nobody gets it before');
  const second = up();
  looks.resolve('may leave');
  assert.deepEqual(await Promise.all([first, second]), ['kept', 'kept']);
  assert.equal((await queue.begins(ANVIL)).length, 1);
});

test('when the history here is damaged it goes, its code comes whole, and the job runs', async () => {
  const queue = await desk();
  await brings(queue, HERON, its('j1', SECOND));
  const [run] = await queue.begins(ANVIL);
  assert.ok(run);
  const [place] = queue.place.store.names();
  assert.ok(place);
  queue.place.store.breaks(place);
  assert.equal(await gets(queue, ANVIL, 'j1', []), 'not-there');
  assert.equal(await queue.ends(ANVIL, run, 0, { end: { how: 'no-code' } }), 'kept');
  assert.ok((await queue.tells(HERON)).some((tell) => tell.tell === 'code' && tell.mark === mark('j1')), 'whoever typed it is asked for the code');
  assert.deepEqual(await brings(queue, HERON, its('j1', SECOND)), { wants: ['code'], has: [], up: 'kept' });
  assert.equal((await queue.begins(ANVIL)).length, 1);
  assert.deepEqual(await gets(queue, ANVIL, 'j1', []), ['the second', 'the first']);
});

test('a bundle that does not fit is brought whole the next time', async () => {
  const queue = await desk();
  await brings(queue, HERON, its('j1', FIRST));
  const some = its('j2', THIRD);
  await queue.types(HERON, some, null);
  assert.deepEqual(await queue.asks.codeUp(HERON, { mark: some.mark, what: 'code' }, inPieces(bundle([THIRD], [SECOND]))), { refused: 'not-there' });
  assert.deepEqual(await brings(queue, HERON, some), { wants: ['code'], has: [], up: 'kept' });
});

test('a history that nobody uses goes with a full disk, and one in too many parts as soon as no job needs it', async () => {
  const queue = await desk();
  const { store } = queue.place;
  await brings(queue, HERON, its('j1', FIRST));
  const [run] = await queue.begins(ANVIL);
  assert.ok(run);
  await queue.asks.order(ANVIL, { do: 'out', of: null, until: null, as: null, because: null });
  store.full(true);
  assert.deepEqual((await brings(queue, HERON, on(its('j2', SECOND), { store: mark('77') }))).up, { refused: 'no-room' });
  await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j2') } });
  await queue.later(MINUTE);
  assert.equal(store.names().length, 1, 'the job that runs needs it');
  await queue.ends(ANVIL, run);
  assert.deepEqual((await brings(queue, HERON, on(its('j3', SECOND), { store: mark('77') }))).up, { refused: 'no-room' });
  await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j3') } });
  await queue.later(MINUTE);
  assert.deepEqual(store.names(), []);
  store.full(false);
  await brings(queue, HERON, its('j4', FIRST));
  for (let at = 0; at < 500; at += 1) await store.gather(mark('x1'), inPieces(bundle([FIRST], []))).then(() => store.take(store.names()[0] as never, mark('x1'), { work: FIRST, others: [], brought: null }, { rules: 'none', file: name('lease.json') as never, looks: async () => true }));
  await queue.later(11 * MINUTE);
  assert.equal(store.names().length, 1);
  await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j4') } });
  await queue.later(11 * MINUTE);
  assert.deepEqual(store.names(), []);
});
