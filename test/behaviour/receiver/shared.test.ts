// Two jobs of one computer wait for one run on another. Each gets all of it, also when the first one is taken back.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { hearing } from '../../../sim/things/talking.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import { COMPUTES, packedOf, printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

const LONG = { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 30_000 }, { print: 'out' as const, text: 'low tide\n' }] };
const same = (mark: string) => { const job = typed(mark); return { ...job, found: { ...job.found, remember: true } }; };

test('a run that two jobs share ends whole for the second, whenever the first is taken back', async () => {
  const wrong: string[] = [];
  for (const at of [20, 50, 100, 200, 300, 400, 500, 700, 900, 1_100, 1_500, 2_000, 5_000, 20_000]) {
    let asked = 0;
    const { clock, heron, anvil } = await two({ script: LONG, heron: { facts: { ...COMPUTES, cores: 0 } }, anvil: { facts: COMPUTES, refuses: () => { asked += 1; return null; } } });
    await passes(clock, 5_000);
    const first = same('j1');
    heron.types(first);
    const second = heron.types(same('j2'));
    await passes(clock, at);
    const how = await passing(clock, heron.command.order({ do: 'cancel', which: { mark: first.mark } }));
    let over: Awaited<typeof second.over> | 'never' = 'never';
    void second.over.then((its) => { over = its; });
    for (let minutes = 0; over === 'never' && minutes < 5; minutes += 1) await passes(clock, 60_000);
    const its = over as Awaited<typeof second.over> | 'never';
    const [run] = [...anvil.really.keys()].slice(-1);
    const whole = typeof its === 'object' && 'lacks' in its && its.how === 'ran' && its.on === ANVIL && its.lacks === null && run !== undefined && second.text(run) === printedBy(LONG);
    if (!whole || how !== 'done' || anvil.really.size !== 1 || asked > 60) wrong.push(`${at}: ${JSON.stringify(its)} ${JSON.stringify(how)}, ${anvil.really.size} runs, asked ${asked} times`);
  }
  assert.deepEqual(wrong, []);
});

test('a run that is handed on before its computer has asked what it is goes on, and nothing begins twice', async () => {
  for (const held of ['work', 'codeDown'] as const) {
    const [isHeld, goesOn] = [Promise.withResolvers<void>(), Promise.withResolvers<null>()];
    const { clock, heron, anvil } = await two({ heron: { facts: { ...COMPUTES, cores: 0 } }, anvil: { facts: COMPUTES, refuses: (word) => { if (word !== held) return null; isHeld.resolve(); return goesOn.promise; } } });
    await passes(clock, 5_000);
    const first = same('j1');
    heron.types(first);
    const second = heron.types(same('j2'));
    await passing(clock, isHeld.promise);
    await passes(clock, 2_000);
    assert.equal(await passing(clock, heron.command.order({ do: 'cancel', which: { mark: first.mark } })), 'done');
    goesOn.resolve(null);
    const over = await passing(clock, second.over);
    assert.ok(typeof over === 'object' && 'lacks' in over, JSON.stringify(over));
    assert.deepEqual([over.how, over.on, over.lacks, anvil.really.size, second.states().includes('back')], ['ran', ANVIL, null, 1, false], held);
  }
});

const lines = (from: number, to: number) => Array.from({ length: to - from }, (_, nth) => `line ${from + nth}\n`).join('');
/** A line a second, and much at once at its end. */
const LOUD = { ...SCRIPT, steps: [...Array.from({ length: 20 }, (_, nth) => [{ print: 'out', text: lines(nth, nth + 1) }, { rest: 1_000 }] as const).flat(), { print: 'out' as const, text: lines(20, 40_000) }] };
const MEANT = LOUD.made.filter(({ meant }) => meant).length;
type Shared = { /** So long each piece takes, on one connection after the other. */ readonly slow?: readonly number[]; readonly gap: number; readonly keepsIn?: number; readonly vanishes?: readonly number[] };
/** Both of them, and for each what is wrong with what it got. The first one has a second command that waits for it. */
async function both({ slow = [25], gap, keepsIn = 0, vanishes = [] }: Shared) {
  let fetched = 0;
  const { clock, heron, anvil } = await two({ script: LOUD, heron: { facts: { ...COMPUTES, cores: 0 }, refuses: (word) => { if (word === 'fileDown') fetched += 1; return null; }, keepsIn, vanishes, suffers: 'loss', ways: (nth) => ({ slow: slow[nth % slow.length] ?? 0 }) }, anvil: { facts: COMPUTES } });
  await passes(clock, 5_000);
  const first = heron.types(same('j1'));
  await passes(clock, gap);
  const second = heron.types(same('j2'));
  await passes(clock, 5_000);
  const again = hearing();
  const waits = heron.command.follow({ mark: same('j1').mark }, null, again.hears);
  const wrong: string[] = [];
  for (const [who, heard, end] of [['first', first, first.over], ['second', second, second.over], ['waits', again, waits]] as const) {
    const over = await passing(clock, end);
    if (typeof over !== 'object' || !('lacks' in over)) { wrong.push(`${who}: ${JSON.stringify(over)}`); continue; }
    const [run] = [...anvil.really.keys()];
    const files = over.files;
    const home = files && 'folder' in files ? LOUD.made.flatMap(({ meant, name }, nth) => meant ? [heron.disk.get(`${files.folder}/${name.replace('$TMPDIR/', '')}`)?.text === packedOf(LOUD, nth)] : []) : [];
    const its = [over.how, over.exit, over.lacks, run !== undefined && heard.text(run) === printedBy(LOUD), home.length === MEANT && home.every(Boolean)];
    if (JSON.stringify(its) !== JSON.stringify(['ran', 3, null, true, true])) wrong.push(`${who}: ${JSON.stringify(its)} ${JSON.stringify(files)}`);
  }
  await passes(clock, 5_000);
  const left = [...anvil.really.keys()].length === 1 ? await heron.shelf.list(`runs/${[...anvil.really.keys()][0]}/files`) : 'more than one run';
  if (left.length) wrong.push(`left: ${JSON.stringify(left)}`);
  // All of them are small, so they come in one answer.
  if (!vanishes.length && fetched !== 1) wrong.push(`files were fetched ${fetched} times`);
  return { wrong, steps: heron.receivers[0]?.steps() ?? 0 };
}

test('two commands of one computer that share a run elsewhere each get every byte and every file, however long the way is', async () => {
  const wrong: Record<string, readonly string[]> = {};
  for (const its of [{ gap: 0 }, { gap: 700, slow: [3, 200, 25, 70] }, { gap: 10_000 }, { gap: 19_000, slow: [200] }, { gap: 50, slow: [3, 90] }, { gap: 1_000, keepsIn: 40 }]) wrong[JSON.stringify(its)] = (await both(its)).wrong;
  assert.deepEqual(Object.values(wrong).flat(), [], JSON.stringify(wrong, null, 1));
});

test('they do so when the receiver there vanishes at any moment, and begins again', async () => {
  const its = { gap: 700, slow: [3, 90] };
  const { steps } = await both(its);
  const wrong: Record<number, readonly string[]> = {};
  for (let nth = 1; nth <= 24; nth += 1) { const step = Math.floor((steps * nth) / 25); const said = (await both({ ...its, vanishes: [step] })).wrong; if (said.length) wrong[step] = said; }
  assert.deepEqual(wrong, {});
});

test('one of them that is taken back ends at once, whichever it is, while the other one goes on', async () => {
  for (const back of [0, 1] as const) {
    const { clock, heron, anvil } = await two({ script: LONG, heron: { facts: { ...COMPUTES, cores: 0 } }, anvil: { facts: COMPUTES } });
    await passes(clock, 5_000);
    const jobs = [heron.types(same('j1')), heron.types(same('j2'))] as const;
    while (!jobs[0].states().includes('begun')) await passes(clock, 100);
    await passes(clock, 25_000);
    const since = clock.now();
    assert.equal(await passing(clock, heron.command.order({ do: 'cancel', which: { mark: (['j1', 'j2'] as const).map((mark) => same(mark).mark)[back] as never } })), 'done');
    const over = await passing(clock, jobs[back].over);
    assert.deepEqual([typeof over === 'object' && 'how' in over && over.how, clock.now() - since < 1_000], ['withdrawn', true], `${back}: ${JSON.stringify(over)}, after ${clock.now() - since}`);
    const its = await passing(clock, jobs[1 - back]?.over as typeof jobs[0]['over']);
    const [run] = [...anvil.really.keys()];
    assert.deepEqual([typeof its === 'object' && 'how' in its && its.how, run && jobs[1 - back]?.text(run) === printedBy(LONG)], ['ran', true]);
  }
});
