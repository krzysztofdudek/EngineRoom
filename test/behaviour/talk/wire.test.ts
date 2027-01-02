import assert from 'node:assert/strict';
import test from 'node:test';
import { clockOf, sleepingClock } from '../../../sim/ports/shared/clock.ts';
import { keysFrom } from '../../../sim/ports/shared/chance.ts';
import { inventedNetwork } from '../../../sim/ports/talk/wire.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { allOf, encoded, inPieces, rememberingQueue } from '../../../sim/things/talking.ts';
import type { Way } from '../../../sim/things/way.ts';
import { ANVIL, AT_HOME, HANDED, HERON, JOB, LOOK, NOTHING, OVER, RUN, SECOND_RUN, START, name } from '../../../sim/worlds/two-computers.ts';
import { isFileName, type Name } from '../../../src/shared/domain/texts.ts';
import { REFUSED, type Tell } from '../../../src/line/offers.ts';
import { readBeside, readLook } from '../../../src/talk/domain/said.ts';
import { readOver } from '../../../src/talk/domain/told.ts';
import { asksOf, forQueue, openWire, SILENT_AFTER, toQueue, type AtQueue } from '../../../src/talk/offers.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { talkOf } from '../../driver/saved.ts';

type Ending = Extract<Tell, { tell: 'over' }>['over'];
const row = (size: number) => Uint8Array.from({ length: size }, (_, at) => (at * 7 + (at >> 8)) & 0xff);
const JOB_UP = forQueue(HANDED, asksOf(HANDED, HERON, 1_000, null));

/** A queue that only remembers, and Anvil, whose way to it breaks as `ways` says. */
async function network({ ways, seed, changes = {}, listed }: { ways?: (nth: number) => Way; seed?: number; changes?: Partial<AtQueue>; listed?: readonly Name[] } = {}) {
  const clock = inventedClock();
  const port = clockOf(clock);
  const dice = seed === undefined ? undefined : chanceOf(seed);
  const net = inventedNetwork(clock, dice && ((most) => 1 + dice(most)));
  const { kept, answers } = rememberingQueue();
  const open = await openWire(net.queue, port, keysFrom(chanceOf(5)), (of) => !listed || listed.some((one) => one === of) ? net.known(of) : undefined, { ...answers, ...changes });
  assert.ok(open !== 'could not ask');
  const end = (of = ANVIL, its = ways, from = 7) => toQueue(net.from(of, its), of, port, keysFrom(chanceOf(from)));
  return { clock, net, kept, open, end, anvil: end() };
}

test('a look is answered at once with all that the computer has to know, and the next one waits for something new', async () => {
  const { clock, kept, open, anvil } = await network();
  kept.standing.set(ANVIL, [START as never]);
  assert.deepEqual(await passing(clock, anvil.look(LOOK)), { ...NOTHING, tells: [START] });
  const before = clock.now();
  assert.deepEqual(await passing(clock, anvil.look(LOOK)), { ...NOTHING, tells: [START] });
  assert.equal(clock.now() - before, 20_000);
  const waits = anvil.look(LOOK);
  await passes(clock, 5_000);
  kept.standing.set(ANVIL, []);
  open.stir(HERON, 'tells');
  open.stir(ANVIL, 'output');
  await passes(clock, 1_000);
  open.stir(ANVIL, 'tells');
  assert.deepEqual(await passing(clock, waits), NOTHING);
  assert.equal(clock.now() - before, 26_000);
});

test('the queue hears what a computer has begun alone, and the computer what runs beside it', async () => {
  const beside = [{ run: RUN, cores: 2, gpu: true, alone: false, seconds: 90 }];
  const { clock, kept, anvil } = await network({ changes: { neighbours: (from) => from === ANVIL ? beside : [] } });
  const { meanwhile } = readLook(talkOf('wire', 1).questions[1]?.json.look) ?? LOOK;
  assert.equal(meanwhile.length, 1);
  assert.deepEqual(await passing(clock, anvil.look({ ...LOOK, meanwhile })), { ...NOTHING, beside });
  assert.deepEqual(readBeside([{ run: RUN, cores: 2, seconds: 90 }]), [{ run: RUN, cores: 2, gpu: null, alone: null, seconds: 90 }], 'a queue of 0.3.2 says no more');
  assert.deepEqual(kept.looks.map(({ look }) => look.meanwhile), [meanwhile]);
});

test('a computer hears of every way in which a job of its own can end', async () => {
  const { clock, kept, anvil } = await network();
  const overs: readonly Ending[] = [
    ...(['ran', 'too-long', 'hung', 'full-disk', 'full-queue'] as const).map((how) => ({ how, exit: 1, on: HERON, run: RUN, of: null, from_memory: false, missing: null, had_company: null, still_seconds: null })), { how: 'full-disk', exit: 143, on: HERON, run: RUN, of: null, from_memory: false, missing: null, had_company: null, still_seconds: null, last_resort: { memory_free_mb: 2_210, disk_free_mb: 11_400, held_mb: 53_700 } }, ...(['withdrawn', 'not-now', 'not-for-here'] as const).map((how) => ({ how })),
    { how: 'replaced', by: HERON }, { how: 'did-not-run', because: 'nobody-can', reasons: [], stays: null },
    { how: 'not-now', reasons: [{ on: HERON, why: 'short-memory', free_mb: 9_000, needs_mb: 24_576, kept_mb: null, card: { spare_mb: 10_240, has_mb: null, guess: true } }] },
    { how: 'not-now', reasons: [{ on: HERON, why: 'short-memory', free_mb: 4_000, needs_mb: null, kept_mb: null, brake: { since: 1_800_000_000_000, minutes: 30 } }] },
    ...REFUSED.map((stays) => ({ how: 'did-not-run', because: stays === 'looks-like-password' ? stays : 'stays-home', reasons: [], stays } as const)),
  ];
  const tells = overs.map((over) => ({ tell: 'over', to: ANVIL, mark: JOB, number: HERON, over, minutes: 20, quiet_minutes: 5 } as const));
  kept.standing.set(ANVIL, tells);
  assert.deepEqual(await passing(clock, anvil.look(LOOK)), { ...NOTHING, tells });
});

test('why the queue refused the code can be missing in what another version says, or be a code from tomorrow, and the job ends all the same', () => {
  const over = { ...OVER, how: 'did-not-run', why: 'stays-home' } as const;
  for (const [stays, read_as] of [[undefined, null], ['from-tomorrow', null], ['card-keeps-it', 'card-keeps-it']] as const) assert.deepEqual(readOver({ ...over, stays }), { ...over, stays: read_as });
});

test('whoever has no key of its own is closed, and nothing it says is kept', async () => {
  const { clock, kept, net, end } = await network({ listed: [HERON] });
  const wires = [net.from(ANVIL), net.from(HERON, undefined, { key: net.keyOf(ANVIL) }), net.from(HERON, undefined, { key: null })];
  for (const [nth, wire] of wires.entries()) {
    const stranger = toQueue(wire, nth ? HERON : ANVIL, clockOf(clock), keysFrom(chanceOf(8)));
    assert.deepEqual([await passing(clock, stranger.look(LOOK)), await passing(clock, stranger.handIn(JOB_UP))], ['no answer', 'no answer'], `${nth}`);
  }
  assert.deepEqual([kept.looks, kept.jobs.size], [[], 0]);
  assert.deepEqual(await passing(clock, end(HERON).look(LOOK)), NOTHING);
});

test('a computer is who its key says, and hears so when it says another name', async () => {
  const { clock, kept, net } = await network({ listed: [HERON, ANVIL] });
  const asHeron = toQueue(net.from(ANVIL), HERON, clockOf(clock), keysFrom(chanceOf(8)));
  assert.deepEqual(await passing(clock, asHeron.look(LOOK)), { refused: 'other-name' });
  assert.deepEqual(await passing(clock, asHeron.handIn(JOB_UP)), { refused: 'other-name' });
  await passes(clock, SILENT_AFTER);
  assert.deepEqual(await passing(clock, asHeron.look(LOOK)), { refused: 'other-name' });
  assert.ok(asHeron.silentFor() >= SILENT_AFTER, 'asking again does not help, so the computer goes on by itself');
  assert.deepEqual([kept.looks, kept.jobs.size], [[], 0]);
});

test('a computer knows what a person has to mend before the queue lets it in, and no more once it is mended', async () => {
  const listed = [ANVIL];
  const { clock, net } = await network({ listed });
  const asks = async (one: ReturnType<typeof toQueue>) => { await passing(clock, one.look(LOOK)); return one.trouble(); };
  const heron = (wire: ReturnType<typeof net.from>, seed: number) => toQueue(wire, HERON, clockOf(clock), keysFrom(chanceOf(seed)));
  assert.equal(await asks(heron(net.from(HERON, undefined, { key: null }), 8)), 'key-absent');
  assert.equal(await asks(heron(net.from(ANVIL), 9)), 'other-name');
  const later: ReturnType<typeof net.from> = { ...net.from(ANVIL), async knock() {
    const end = await net.from(ANVIL).knock();
    return typeof end === 'string' ? end : { ...end, write: (some) => end.write(encoded(new TextDecoder().decode(some).replace('"form":1,', '"form":9,'))) };
  } };
  assert.equal(await asks(toQueue(later, ANVIL, clockOf(clock), keysFrom(chanceOf(11)))), 'too-far-apart');
  const its = heron(net.from(HERON, (nth) => nth === 2 ? 'nobody' : 'whole'), 10);
  assert.equal(its.trouble(), null);
  assert.equal(await asks(its), 'key-refused');
  listed.push(HERON);
  assert.deepEqual([await asks(its), await asks(its)], [null, null], 'nobody knows why it does not open');
  listed.pop();
  assert.equal(await asks(its), 'key-refused');
});

test('what is stirred between two looks is not missed', async () => {
  const { clock, open, anvil } = await network();
  await passing(clock, anvil.look(LOOK));
  open.stir(ANVIL, 'tells');
  const before = clock.now();
  await passing(clock, anvil.look(LOOK));
  assert.equal(clock.now(), before);
});

test('an answer that was passed over is new again', async () => {
  const { clock, open, anvil } = await network();
  await passing(clock, anvil.look(LOOK));
  open.stir(ANVIL, 'tells');
  await passing(clock, anvil.look(LOOK));
  const before = clock.now();
  await passing(clock, anvil.look(LOOK, false));
  assert.equal(clock.now(), before);
  await passing(clock, anvil.look(LOOK));
  assert.ok(clock.now() >= before + 20_000);
});

test('a look that comes a second time, after a newer one, is not heard again', async () => {
  const { clock, kept, anvil } = await network({ ways: (nth) => nth === 0 ? { again: 5_000 } : 'whole' });
  const run = { run: RUN, mark: JOB, begun: true, cores: 4, alone: false, gpu: false, most_seconds: 60, core_seconds: null, memory_mb: null };
  await passing(clock, anvil.look(LOOK));
  const second = anvil.look({ ...LOOK, there: [run] });
  await passes(clock, 10_000);
  assert.deepEqual(kept.looks.map(({ look }) => look.there.length), [0, 1]);
  await passing(clock, second);
});

test('an order that comes a second time after another one does nothing', async () => {
  const { clock, kept, anvil } = await network({ ways: (nth) => nth === 0 ? { again: 5_000 } : 'whole' });
  const orders = [{ do: 'out', of: ANVIL, until: null, as: null, because: null }, { do: 'in', of: ANVIL, as: null }] as const;
  const both = Promise.all(orders.map((order) => anvil.order(order)));
  assert.deepEqual(await passing(clock, both), ['done', 'done']);
  await passes(clock, 10_000);
  assert.deepEqual(kept.orders, orders);
});

test('an order about rented computers takes its turn among the orders, and one that comes late does nothing', async () => {
  const { clock, kept, anvil } = await network({ ways: (nth) => nth === 0 ? { again: 5_000 } : 'whole' });
  const orders = [{ do: 'on', until: null }, { do: 'off', now: true }] as const;
  await passing(clock, Promise.all(orders.map((order) => anvil.rent(order))));
  await passes(clock, 10_000);
  assert.deepEqual(kept.rents, orders);
});

test('a setting takes its turn among the orders too, so that one which comes late takes nothing back', async () => {
  const { clock, kept, anvil } = await network({ ways: (nth) => nth === 0 ? { again: 5_000 } : 'whole' });
  const order = { id: name('rent.month'), of: null, value: 55.25, until: 1_807_826_400_000, was: 40, tries: false, through: name('page') };
  const orders = [order, { ...order, id: name('rent.on'), value: false, until: null, was: true }];
  await passing(clock, Promise.all(orders.map((one) => anvil.settings(one))));
  await passes(clock, 10_000);
  assert.deepEqual(kept.settings, orders);
});

test('what comes a second time, with nothing after it, counts once', async () => {
  const { clock, kept, anvil } = await network({ ways: () => ({ again: 5_000 }) });
  assert.equal(await passing(clock, anvil.order({ do: 'first', which: { mark: JOB } })), 'done');
  await passing(clock, anvil.look(LOOK));
  await passes(clock, 10_000);
  assert.deepEqual([kept.orders.length, kept.looks.length], [1, 1]);
});

test('whatever a computer asks, the queue hears its name and no other', async () => {
  const askers = new Map<string, Name>();
  const { answers } = rememberingQueue();
  const listens = Object.fromEntries(Object.entries(answers).map(([what, answer]) => [what, (from: Name, ...rest: unknown[]) => { askers.set(what, from); return (answer as (...all: unknown[]) => unknown)(from, ...rest); }])) as unknown as AtQueue;
  const { clock, end } = await network({ changes: listens });
  const heron = end(HERON);
  const [its, file] = [{ mark: JOB, run: RUN }, { mark: JOB, run: RUN, nth: 0, name: given(isFileName, 'out'), length: 3, runs: false }];
  const asked = [
    () => heron.look(LOOK), () => heron.handIn(JOB_UP), () => heron.work(JOB), () => heron.codeUp({ mark: JOB, what: 'code' }, inPieces(row(3))), () => heron.codeDown({ mark: JOB, what: 'packages', has: [] }),
    () => heron.outputUp({ ...its, from: 'out', at: 0 }, row(3)), () => heron.outputDown({ ...its, at: 0 }), () => heron.fileUp(file, inPieces(row(3))), () => heron.fileDown({ ...its, nth: 1 }),
    () => heron.order({ do: 'in', of: ANVIL, as: null }), () => heron.rent(null), () => heron.settings(null), () => heron.status(), () => heron.report(0),
  ];
  for (const ask of asked) assert.notEqual(await passing(clock, ask() as Promise<unknown>), 'no answer');
  assert.deepEqual([...askers].filter(([, from]) => from !== HERON), []);
  assert.deepEqual([...askers.keys()].sort(), Object.keys(answers).sort());
});

test('a receiver that starts anew is heard from its first look, and what the one before had said is over', async () => {
  const { clock, kept, anvil, end } = await network();
  for (let nth = 0; nth < 3; nth += 1) await passing(clock, anvil.look(LOOK));
  const anew = end(ANVIL, undefined, 8);
  assert.deepEqual(await passing(clock, anew.look({ ...LOOK, highest: 9 })), NOTHING);
  assert.equal(await passing(clock, anvil.look(LOOK)), 'no answer');
  assert.deepEqual(kept.looks.map(({ look }) => look.highest), [0, 0, 0, 9]);
});

test('a second look ends the one that waits', async () => {
  const { clock, anvil } = await network();
  await passing(clock, anvil.look(LOOK));
  const first = anvil.look(LOOK);
  await passes(clock, 1_000);
  const second = anvil.look(LOOK);
  assert.equal(await passing(clock, first), 'no answer');
  assert.ok(clock.now() < 2_000);
  assert.deepEqual(await passing(clock, second), NOTHING);
});

test('a queue that answers nothing is silent after 30 seconds, and one answer ends that', async () => {
  for (const way of ['never', 'nobody'] as const) {
    const { clock, anvil } = await network({ ways: (nth) => nth === 0 ? way : 'whole' });
    assert.equal(await passing(clock, anvil.look(LOOK)), 'no answer');
    if (way === 'never') assert.equal(anvil.silentFor(), 30_000); else await passes(clock, 30_000);
    assert.ok(anvil.silentFor() >= SILENT_AFTER);
    assert.equal(SILENT_AFTER, 30_000);
    await passing(clock, anvil.look(LOOK));
    assert.equal(anvil.silentFor(), 0);
  }
});

test('a night asleep does not make a queue silent', async () => {
  for (const from of [500, 19_999, 20_500]) {
    const { clock, net } = await network();
    const until = from + 8 * 3_600_000;
    const wire = net.from(HERON);
    const asleep: typeof wire = { ...wire, async knock() { if (clock.now() >= from) await clock.until(Math.max(clock.now(), until)); return wire.knock(); } };
    const lid = toQueue(asleep, HERON, sleepingClock(clock, { from, until }), keysFrom(chanceOf(9)));
    let woken = -1;
    clock.ring(until, () => { woken = lid.silentFor(); });
    while (clock.now() < until + 60_000) {
      await passing(clock, lid.look(LOOK));
      assert.ok(lid.silentFor() < 30_000);
    }
    assert.ok(woken >= 0 && woken <= 21_000, `${from}: ${woken}`);
  }
});

test('code that breaks off anywhere is no code, and the next time it comes whole', async () => {
  const code = row(20_000);
  for (let after = 0; after < 21_000; after += 1_501) {
    const { clock, kept, anvil } = await network({ ways: (nth) => nth === 0 ? { cut: 'up', after } : 'whole', seed: after + 1 });
    const up = () => anvil.codeUp({ mark: JOB, what: 'code' }, inPieces(code));
    const first = await passing(clock, up());
    assert.equal(first === 'kept', kept.code.size === 1, `${after}`);
    if (first !== 'kept') assert.equal(await passing(clock, up()), 'kept');
    assert.deepEqual(kept.code.get(`${JOB} code`), code);
  }
});

test('code whose file is shorter than it said is not heard as kept', async () => {
  const { clock, kept, anvil } = await network();
  assert.equal(await passing(clock, anvil.codeUp({ mark: JOB, what: 'code' }, inPieces(row(9_000), 1_000, 10))), 'no answer');
  assert.deepEqual([kept.code.size, kept.half], [0, 1]);
});

test('code comes down whole, or says at its end that it did not', async () => {
  const code = row(20_000);
  for (let after = 0; after < 22_000; after += 1_501) {
    const { clock, kept, anvil } = await network({ ways: () => ({ cut: 'down', after }) });
    kept.code.set(`${JOB} code`, code);
    const down = await passing(clock, anvil.codeDown({ mark: JOB, what: 'code', has: [] }));
    if (down === 'no answer') { assert.ok(after < 100); continue; }
    assert.ok('bytes' in down);
    const all = await passing(clock, allOf(down.bytes));
    if (after < 20_000) assert.equal(all, 'gone'); else assert.deepEqual(all, code);
  }
});

test('output goes on from what the queue has, over any break, without a gap', async () => {
  const all = row(5_000);
  for (let seed = 1; seed < 30; seed += 1) {
    const dice = chanceOf(seed);
    const ways = (): Way => [{ cut: 'up', after: dice(900) }, { cut: 'down', after: dice(90) }, { again: dice(3_000) }, 'whole', 'nobody'][dice(5)] as Way;
    const { clock, kept, anvil } = await network({ ways, seed });
    for (let at = 0, tries = 0; at < all.length; tries += 1) {
      assert.ok(tries < 200);
      const have = await passing(clock, anvil.outputUp({ mark: JOB, run: RUN, from: 'out', at }, all.subarray(at, at + 1 + dice(700))));
      if (typeof have === 'object' && 'at' in have) at = have.at;
    }
    await passes(clock, 5_000);
    assert.deepEqual(kept.output.get(RUN), all, `seed ${seed}`);
  }
});

test('whoever waits for output gets it as soon as it is there, and then the end', async () => {
  const { clock, kept, open, anvil, end } = await network();
  const heron = end(HERON);
  const from = { mark: JOB, run: RUN, at: 0 };
  assert.deepEqual(await passing(clock, heron.outputDown(from)), { what: 'nothing yet' });
  assert.equal(clock.now(), 20_000);
  const waits = heron.outputDown(from);
  await passes(clock, 1_000);
  await passing(clock, anvil.outputUp({ mark: JOB, run: RUN, from: 'out', at: 0 }, encoded('24 passed\n')));
  open.stir(HERON, 'output');
  const piece = await passing(clock, waits);
  assert.ok(typeof piece === 'object' && 'what' in piece && piece.what === 'printed');
  assert.deepEqual([new TextDecoder().decode(piece.bytes), clock.now()], ['24 passed\n', 21_000]);
  kept.ended.set(RUN, 10);
  assert.deepEqual(await passing(clock, heron.outputDown({ ...from, at: 10 })), { what: 'end', printed: 10, files: { count: 0 } });
});

test('whoever waits for output gets it as soon as it is there, also when another one on the same computer has just had its own', async () => {
  const { clock, kept, open, anvil } = await network();
  const [one, other] = [RUN, SECOND_RUN].map((run) => anvil.outputDown({ mark: JOB, run, at: 0 }));
  assert.ok(one && other);
  for (const [run, waits] of [[RUN, one], [SECOND_RUN, other]] as const) {
    await passes(clock, 1_000);
    kept.output.set(run, encoded('24 passed\n'));
    open.stir(ANVIL, 'output');
    const piece = await passing(clock, waits);
    assert.deepEqual([typeof piece === 'object' && 'what' in piece && piece.what, clock.now()], ['printed', run === RUN ? 1_000 : 2_000]);
  }
});

test('a file goes up and comes down as it was', async () => {
  const { clock, anvil, end } = await network();
  const file = { mark: JOB, run: RUN, nth: 0, name: given(isFileName, 'report/1.html'), length: 9_000, runs: false };
  assert.equal(await passing(clock, anvil.fileUp(file, inPieces(row(3_000)))), 'kept');
  const down = await passing(clock, end(HERON).fileDown({ mark: JOB, run: RUN, nth: 0 }));
  assert.ok(typeof down === 'object' && 'file' in down);
  assert.deepEqual([down.file, await passing(clock, allOf(down.bytes))], [file, row(3_000)]);
  assert.deepEqual(await passing(clock, anvil.fileDown({ mark: JOB, run: RUN, nth: 1 })), { refused: 'not-there' });
});

test('files go up and come down together, and only whoever says that it could send several hears that it may', async () => {
  const { clock, kept, anvil, end } = await network();
  const file = { mark: JOB, run: RUN, nth: 0, name: given(isFileName, 'report/1.html'), length: 9_000, runs: false };
  const also = [{ name: given(isFileName, 'report/2.html'), length: 40, runs: true, size: 1_000 }];
  assert.equal(await passing(clock, anvil.fileUp({ ...file, several: true }, inPieces(row(3_000)))), 'takes several');
  assert.equal(await passing(clock, anvil.fileUp({ ...file, also }, inPieces(row(3_000)))), 'kept');
  assert.deepEqual([...kept.files.values()], [{ file: { ...file, also }, bytes: row(3_000) }]);
  const down = await passing(clock, end(HERON).fileDown({ mark: JOB, run: RUN, nth: 0, several: true }));
  assert.ok(typeof down === 'object' && 'file' in down);
  assert.deepEqual([down.file, await passing(clock, allOf(down.bytes))], [{ ...file, also }, row(3_000)]);
  // Others with more bytes than there are cannot be told apart, so nobody answers.
  assert.equal(await passing(clock, anvil.fileUp({ ...file, also: [{ ...also[0] as typeof also[number], size: 3_001 }] }, inPieces(row(3_000)))), 'no answer');
});

test('a job goes up with everything another computer needs, and the one that runs it asks for its work', async () => {
  const { clock, kept, anvil, end } = await network();
  assert.deepEqual(await passing(clock, end(HERON).handIn(JOB_UP)), { number: '412', wants: ['code'], has: [] });
  assert.deepEqual(kept.jobs.get(JOB), JOB_UP);
  assert.deepEqual(await passing(clock, anvil.work(JOB)), JOB_UP.work);
});

test('a job of somebody else is not taken from a computer', async () => {
  const { clock, kept, anvil } = await network();
  assert.equal(await passing(clock, anvil.handIn(JOB_UP)), 'no answer');
  assert.equal(kept.jobs.size, 0);
});

test('the folder and the command as it is shown stay where they were typed', async () => {
  const { clock, kept, end } = await network();
  const job = { ...HANDED, typed: { ...HANDED.typed, whole: 'npm test, for Alice alone' as never } };
  const asks = asksOf(job, HERON, 1_000, null);
  assert.ok(!('whole' in asks));
  await passing(clock, end(HERON).handIn(forQueue(job, asks)));
  assert.doesNotMatch(JSON.stringify(kept.jobs.get(JOB)), /for Alice alone|home.alice/);
});

test('of a job that stays at home nothing with a name leaves the computer', async () => {
  const { clock, kept, end } = await network();
  await passing(clock, end(HERON).handIn(forQueue(AT_HOME, asksOf(AT_HOME, HERON, 1_000, null))));
  const heard = JSON.stringify(kept.jobs.get(AT_HOME.mark));
  for (const known of ['brook', 'tidebook', 'npm', 'Tides', 'node', 'Own work', 'alice', AT_HOME.picture?.tree ?? '']) assert.ok(!heard.includes(known), known);
});

test('a queue that refuses while the code still comes is heard', async () => {
  const { clock, anvil } = await network({ changes: { codeUp: async () => ({ refused: 'stays-home' }) } });
  assert.deepEqual(await passing(clock, anvil.codeUp({ mark: JOB, what: 'code' }, inPieces(row(3_000_000), 100_000))), { refused: 'stays-home' });
  assert.ok(clock.now() < 1_000);
  assert.deepEqual(await passing(clock, anvil.status()).then((said) => typeof said === 'object' && 'form' in said && said.form), encoded('{"form":1}'));
});

test('whoever is refused in the middle of what it sends may send on until it has read the answer', async () => {
  const { clock, net } = await network();
  const end = await net.from(ANVIL).knock();
  assert.ok(typeof end !== 'string');
  const head = JSON.stringify({ form: 99, computer: ANVIL });
  await end.write(encoded(`code-up ${head.length} 1000000\n${head}`));
  await passes(clock, 1_000);
  assert.equal(await end.write(new Uint8Array(1_000)), 'written');
  const answer = await end.line(64);
  assert.match(typeof answer === 'object' ? answer.line : answer, /^refused /);
  end.close();
});
