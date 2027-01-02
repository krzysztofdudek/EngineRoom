// A job that is done in another way on each system, from its command to the worker: that one hears of a single way, and of the right one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { given, type Script } from '../../../sim/worlds/one-job.ts';
import { ANVIL, HERON, name } from '../../../sim/worlds/two-computers.ts';
import { asksOf, type HandIn } from '../../../src/talk/offers.ts';
import { isCommandWord, isFileName, isMark, isVariable } from '../../../src/shared/domain/texts.ts';
import { KINDS, KNOWS_WAYS, only, QUEUE_KNOWS_WAYS, WAYS_ARE_GONE, type Kind } from '../../../src/shared/domain/ways.ts';
import { COMPUTES, its, networkless, SCRIPT, two, typed } from '../../driver/two.ts';

type Ways = NonNullable<HandIn['found']['on']>;
const word = (text: string) => given(isCommandWord, text), file = (text: string) => given(isFileName, text);
const bring = SCRIPT.job.bring;
const sign = { name: KNOWS_WAYS, least: null };
const LINUX: NonNullable<Ways['linux']> = {
  programs: [sign], docker: true, copy: given(isMark, 'c0linux'),
  job: { prepare: null, keep: [], command: ['sh', 'tools/in-container.sh', '--only', 'high tide'].map(word), folder: '' as never, variables: [given(isVariable, 'TIDE=linux')], docker: true, bring },
};
const MAC: NonNullable<Ways['macos']> = {
  programs: [sign], docker: false, copy: given(isMark, 'c0macos'),
  job: { prepare: { text: word('npm ci'), again_for: [file('package-lock.json')] }, keep: [file('node_modules')], command: ['npm', 'run', 'check', '--only', 'high tide'].map(word), folder: '' as never, variables: [given(isVariable, 'TIDE=mac')], docker: false, bring },
};
function both(mark = 'a1', more: Partial<HandIn['found']> = {}): HandIn {
  const job = typed(mark);
  const plain = { ...job.found.job, prepare: null, keep: [], variables: [WAYS_ARE_GONE], docker: false, bring: [], command: MAC.job.command };
  return { ...job, typed: { ...job.typed, words: ['cpu', '--', 'npm', 'run', 'check'].map(word) }, found: { ...job.found, same: given(isMark, 'same1'), needs: { ...job.found.needs, programs: [{ name: QUEUE_KNOWS_WAYS, least: null }] }, copy: null, job: plain, on: { linux: LINUX, macos: MAC }, ...more } };
}
const on = (system: Kind, more: Partial<Computer> = {}): Partial<Computer> => ({ facts: { ...COMPUTES, system }, docker: () => ({ answers: system === 'linux', starts: system === 'linux' }), ...more });
/** What each worker there heard of its job, without what every job has. */
const heardBy = ({ really }: { readonly really: ReadonlyMap<unknown, { readonly job?: unknown }> }) => [...really.values()].map(({ job }) => { const { command, prepare, keep, variables, docker, copy } = job as Script['job']; return { command, prepare, keep, variables: variables.filter((one) => one.startsWith('TIDE=')), docker, copy }; });
const heardOf = ({ job: { command, prepare, keep, variables, docker }, copy }: typeof LINUX) => ({ command, prepare, keep, variables, docker, copy });
const howOf = (over: unknown) => { const { how, on: where, system, exit } = over as Record<string, unknown>; return [how, where, system, exit]; };
const RAN = SCRIPT.exit;

test('the worker of each system hears its own way and nothing of the other one', async () => {
  for (const [system, way] of [['linux', LINUX], ['macos', MAC]] as const) {
    const world = await two({ anvil: on(system) });
    const job = world.heron.types(both());
    assert.deepEqual(howOf(await passing(world.clock, job.over)), ['ran', ANVIL, system, RAN]);
    assert.deepEqual(heardBy(world.anvil), [heardOf(way)], system);
    const begun = job.said.find((said) => 'what' in said && said.what === 'begun');
    assert.ok(begun && 'system' in begun && begun.system === system);
  }
});
test('a job that Linux could not begin goes to the Mac, prepared from the start as the Mac needs it', async () => {
  const world = await two({ anvil: on('linux', { script: { ...SCRIPT, notReady: 'no-docker' } }), heron: on('macos', { facts: { ...COMPUTES, system: 'macos', last: true }, suffers: 'disturbed' }) });
  assert.deepEqual(howOf(await passing(world.clock, world.heron.types(both()).over)), ['ran', HERON, 'macos', RAN]);
  assert.deepEqual([heardBy(world.anvil), heardBy(world.heron)], [[heardOf(LINUX)], [heardOf(MAC)]]);
});
test('a laptop that is in no queue does the way of its system', async () => {
  for (const [system, way] of [['linux', LINUX], ['macos', MAC]] as const) {
    const clock = inventedClock();
    const heron = computerIn(networkless, clock, HERON, { script: SCRIPT, alone: true, ...on(system), facts: { ...COMPUTES, system, areas: null } });
    assert.deepEqual(howOf(await passing(clock, heron.types(both()).over))[0], 'ran');
    assert.deepEqual(heardBy(heron), [heardOf(way)], system);
  }
});
test('code that only its own computer may see says to the queue neither of its ways', async () => {
  const world = await two({ heron: on('macos'), anvil: on('linux') });
  const job = both('h1', { may_go: 'home' });
  assert.deepEqual(howOf(await passing(world.clock, world.heron.types({ ...job, picture: job.picture && { ...job.picture, may_go: 'home' } }).over)).slice(0, 2), ['ran', HERON]);
  assert.deepEqual(heardBy(world.heron), [heardOf(MAC)]);
  assert.ok(!JSON.stringify(its(world.place)).includes('in-container') && ![...world.place.state.rows.values()].some((row) => row.includes('tools/in-container.sh')));
});
test('what was red last goes first on the system where it was red, and nowhere else', async () => {
  const red: Script = { ...SCRIPT, steps: [{ print: 'out', text: 'LEASE_RED: low tide\n' }], exit: 1, made: [] };
  const world = await two({ script: red, anvil: on('linux') });
  for (const mark of ['a1', 'a2']) assert.equal(howOf(await passing(world.clock, world.heron.types(both(mark)).over))[3], 1);
  const { on: ways } = JSON.parse(world.place.state.rows.get('beside work a2') ?? '').work as { readonly on: Ways };
  const reds = KINDS.map((kind) => ways[kind]?.job.variables.filter((one) => one.startsWith('LEASE_RED_LAST')));
  assert.deepEqual(reds, [['LEASE_RED_LAST=low tide'], []]);
  assert.equal([...world.anvil.really.values()].at(-1)?.job?.variables.includes(given(isVariable, 'LEASE_RED_LAST=low tide')), true);
  const again = await passing(world.clock, world.heron.command.red({ number: name('2') }));
  assert.equal(typeof again === 'object' && 'words' in again && again.system, 'linux', 'and there --red runs it once more');
});
test('a job with only one way goes to its system alone', async () => {
  const world = await two({ anvil: on('linux') });
  const over = await passing(world.clock, world.heron.types(both('a1', { system: 'macos', on: only({ linux: LINUX, macos: MAC }, 'macos') })).over);
  assert.deepEqual(howOf(over).slice(0, 2), ['did-not-run', null]);
});
test('a job that stays at home says on which system it runs, and what was red there goes first the next time', async () => {
  const red: Script = { ...SCRIPT, steps: [{ print: 'out', text: 'LEASE_RED: low tide\n' }], exit: 1, made: [] };
  const world = await two({ script: red, heron: on('macos') });
  for (const mark of ['h1', 'h2']) {
    const job = both(mark, { may_go: 'home' });
    const typing = world.heron.types({ ...job, picture: job.picture && { ...job.picture, may_go: 'home' } });
    assert.deepEqual(howOf(await passing(world.clock, typing.over)), ['ran', HERON, 'macos', 1]);
    assert.deepEqual(typing.said.flatMap((said) => 'what' in said && said.what === 'begun' ? [said.system] : []), ['macos']);
  }
  const reds = [...world.heron.really.values()].map(({ job }) => job?.variables.filter((one) => one.startsWith('LEASE_RED_LAST')));
  assert.deepEqual(reds, [[], ['LEASE_RED_LAST=low tide']]);
});
test('an older queue, which passes over the ways, reads that no rented computer may take the job', () => {
  const asks = asksOf(both('a1', { rent: 'large', to_rented: 'packages' }), HERON, 0, null);
  assert.deepEqual([asks.rent, asks.to_rented, asks.on?.linux?.to_rented, 'to_rented' in (asks.on?.macos ?? {})], ['no', 'no', 'packages', false]);
});
test('work that lost its ways at a queue that went back to an older version is done by nobody', async () => {
  const lost = async (more: Partial<HandIn['found']>) => {
    const world = await two({ anvil: on('linux') });
    const { on: _, ...found } = both('a1', { needs: typed('a1').found.needs, ...more }).found;
    void passing(world.clock, world.heron.types({ ...both(), found }).over);
    await passes(world.clock, 60_000);
    return world.anvil.really.size;
  };
  assert.deepEqual([await lost({}), await lost({ job: typed('a1').found.job })], [0, 1]);
});
test('of a job with ways that stays at home nobody elsewhere reads a way or a system, and no answer shows a mark', async () => {
  const missing: Script = { ...SCRIPT, steps: [{ print: 'err', text: 'sh: 1: spy-missing: not found\n' }], exit: 127, made: [] };
  const world = await two({ script: missing, heron: on('macos'), anvil: on('linux') });
  const job = both('h1', { may_go: 'home' });
  const typing = world.heron.types({ ...job, picture: job.picture && { ...job.picture, may_go: 'home' } });
  const over = await passing(world.clock, typing.over);
  await passes(world.clock, 60_000);
  assert.match(JSON.stringify(over), /spy-missing/);
  const answers: string[] = [JSON.stringify([typing.said, over])];
  for (const one of [world.heron, world.anvil]) for (const ask of [one.command.status(), one.command.report(0)]) {
    const said = await passing(world.clock, ask);
    assert.ok(typeof said === 'object' && 'form' in said, JSON.stringify(said));
    answers.push(new TextDecoder().decode(said.form));
  }
  for (const text of answers) assert.doesNotMatch(text, /unnamed-|engine-room-with/);
  assert.doesNotMatch(answers.slice(1).join(), /on_system|in-container/);
  const rows = [...world.place.state.rows].filter(([, row]) => row.includes('"h1"')).map(([, row]) => row).join();
  assert.match(rows, /h1/);
  assert.doesNotMatch(rows, /engine-room-with|in-container|spy-missing|LEASE_WAYS|"on":\{/);
});
