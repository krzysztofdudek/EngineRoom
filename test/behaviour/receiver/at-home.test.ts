// A job whose code stays at home: the queue knows no name of it, so the computer where it was typed remembers what its command takes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Computer } from '../../../sim/things/receiving.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { COMPUTES, its, SCRIPT, two, typed } from '../../driver/two.ts';

const MB = 2 ** 20;
/** Its command works on so many cores, or on all that it is held to when those are fewer, and holds so much memory. */
async function world({ takes = 5, holds = () => 3_000, exits = 0, ...more }: { readonly takes?: number; readonly holds?: () => number; readonly exits?: number } & Partial<Computer> = {}) {
  let [at, processor] = [0, 0];
  let its: Awaited<ReturnType<typeof two>> | undefined;
  const uses: Computer['uses'] = () => {
    const now = its?.clock.now() ?? 0;
    processor += (now - at) * Math.min(takes, its?.anvil.holds.at(-1)?.[1] ?? 0);
    at = now;
    return [{ of: 'worker', processor, memory: holds() * MB, still: null }];
  };
  its = await two({ script: { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 90_000 }], exit: exits }, anvil: { facts: COMPUTES, suffers: 'disturbed', uses, ...more } });
  const { clock, anvil } = its;
  await passes(clock, 10_000);
  const types = (mark: string, command = 'check', entry: string | null = null) => {
    const { found, picture, ...rest } = typed(mark);
    return anvil.types({ ...rest, found: { ...found, may_go: 'home', kind: { ...found.kind, command: entry as never }, job: { ...found.job, command: command.split(' ') as never } }, picture: picture && { ...picture, may_go: 'home' } });
  };
  return { ...its, types, async runs(mark: string, command?: string, entry?: string) { const over = await passing(clock, types(mark, command, entry).over); return typeof over === 'object' && 'how' in over && over.how; } };
}
const knownBy = (anvil: { readonly state: { readonly rows: ReadonlyMap<string, string> } }) => [...anvil.state.rows].filter(([name]) => name.startsWith('known')).map(([, text]) => JSON.parse(text));

test('a command that stays at home gets twice as many cores when it used up its own, goes back when that brings nothing, and the queue hears three coarse numbers', async () => {
  const { anvil, place, runs } = await world();
  for (const mark of ['a1', 'a2', 'a3', 'a4', 'a5']) assert.equal(await runs(mark), 'ran');
  await runs('b1', 'another');
  assert.deepEqual(anvil.holds.map(([, cores]) => cores), [2, 4, 8, 5, 5, 2]);
  const measured = its(place).map(({ asks }) => asks.measured);
  assert.deepEqual(measured.map((one) => one?.cores ?? null), [null, 4, 8, 5, 5, null]);
  assert.deepEqual(measured[4], { cores: 5, memory_mb: 2_816, seconds: 120 });
  assert.ok(![...place.state.rows].some((row) => row.join(' ').includes('check')), 'no name of it is there');
  assert.ok(![...place.state.rows].some(([name]) => name.startsWith('known')), 'and nothing that says which runs were the same');
});
test('the memory of a job is known and learned also when its receiver was changed for a new one while it ran', async () => {
  const { clock, anvil, types } = await world();
  const job = types('a1');
  while (!job.states().includes('begun')) await passes(clock, 100);
  await passes(clock, 20_000);
  anvil.receivers.at(-1)?.end();
  await passes(clock, 40_000);
  await passing(clock, job.over);
  assert.deepEqual([anvil.receivers.length, knownBy(anvil).map(({ memory_mb, cores }) => [memory_mb, cores])], [2, [[[3_000], []]]]);
});
test('one with new words there counts with what its entry has shown, and the queue hears nothing of the entry but the numbers, and that they are a guess', async () => {
  const { place, runs } = await world({ takes: 1.5 });
  for (const mark of ['a1', 'a2']) await runs(mark, `check ${mark}`, 'check *');
  assert.deepEqual(its(place).map(({ asks }) => asks.measured), [null, { cores: 4, memory_mb: 2_816, seconds: 120, guess: true }]);
  assert.ok(![...place.state.rows].some((row) => row.join(' ').includes('check')));
});
test('while others hold the cores there it asks for no more than it had, so that it need not wait for a guess', async () => {
  const { clock, anvil, runs, types } = await world();
  await runs('a1');
  const others = ['b1', 'b2', 'b3'].map((mark) => types(mark, mark));
  await passes(clock, 10_000);
  const typedNow = types('a2');
  await passes(clock, 10_000);
  assert.deepEqual([typedNow.states().at(-1), anvil.holds.at(-1)?.[1]], ['begun', 2]);
  await Promise.all([...others, typedNow].map(({ over }) => passing(clock, over)));
});
test('a red run counts too, and one that was taken back does not, as with a command that the queue knows', async () => {
  const { clock, anvil, types, runs } = await world({ exits: 1 });
  await runs('a1');
  const back = types('b1', 'taken back');
  await passes(clock, 60_000);
  await passing(clock, anvil.command.order({ do: 'cancel', which: { mark: 'b1' as never } }));
  await passing(clock, back.over);
  assert.deepEqual(knownBy(anvil).map(({ command, seconds, red_seconds, memory_mb }) => [command, seconds.length, red_seconds.length, memory_mb]), [['check', 0, 1, [3_000]]]);
});
test('after a run that held more memory than is ever free there the next one runs all the same, also when the computer has less by then', async () => {
  for (const [total, later] of [[32_000, 32_000], [32_000, 16_000]] as const) {
    let [has, held, busy]: [number, number, () => boolean] = [total, 26_500, () => false];
    const { anvil, clock, place, runs, types } = await world({ exits: 1, holds: () => held, machine: () => { const used = 5_000 + (busy() ? held : 0); return { memory: has * MB, memory_held: used * MB, memory_free: (has - used) * MB }; } });
    busy = () => anvil.groups.size > 0;
    await runs('a1');
    [has, held] = [later, 3_000];
    await passes(clock, 300_000);
    const next = types('a2');
    await passes(clock, 30_000);
    assert.equal(next.states().at(-1), 'begun', `${later}`);
    await passing(clock, next.over);
    assert.equal(its(place)[1]?.asks.measured.memory_mb, Math.floor((later - 5_000 - later / 10) / 256) * 256);
  }
});
test('what a job beside it holds takes nothing from the memory that a command says it needs', async () => {
  for (const beside of [18_000, 20_000]) {
    let [held, busy]: [number, () => boolean] = [10_000, () => false];
    const { anvil, clock, place, runs, types } = await world({ holds: () => held, machine: () => { const used = 5_000 + (busy() ? held : 0); return { memory: 32_000 * MB, memory_held: used * MB, memory_free: (32_000 - used) * MB }; } });
    busy = () => anvil.groups.size > 0;
    await runs('a1');
    held = beside;
    const other = types('b1', 'another');
    await passes(clock, 60_000);
    assert.equal(other.states().at(-1), 'begun');
    const next = types('a2');
    await passes(clock, 5_000);
    assert.equal(its(place).find(({ asks }) => asks.mark === 'a2')?.asks.measured.memory_mb, 9_984, `beside ${beside}`);
    held = 3_000;
    for (const { over } of [other, next]) await passing(clock, over);
  }
});
test('its receiver may vanish at any step around the end: each run counts once, and the next one gets what it takes', async () => {
  const whole = await world();
  const from = whole.anvil.receivers[0]?.steps() ?? 0;
  await whole.runs('a1');
  const to = whole.anvil.receivers[0]?.steps() ?? 0;
  assert.ok(to - from > 60);
  for (let at = to - 36; at <= to - 24; at += 1) {
    const { anvil, runs } = await world({ vanishes: [at] });
    assert.equal(await runs('a1'), 'ran', `${at}`);
    assert.deepEqual(knownBy(anvil).map(({ seconds }) => seconds.length), [1], `${at}`);
  }
  whole.anvil.receivers.at(-1)?.end();
  await passes(whole.clock, 10_000);
  await whole.runs('a2');
  assert.deepEqual([whole.anvil.receivers.length, whole.anvil.holds.at(-1)?.[1]], [2, 4]);
});
