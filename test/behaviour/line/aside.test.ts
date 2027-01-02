// What a line does with a job that makes it fail, word by word. `hold` runs the line as the programs do, and the faults come from outside.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Name } from '../../../src/shared/domain/texts.ts';
import { atRented, DEFAULTS, hold, newQueue, type Handed, type Happened, type Holding, type Line, type Rents, type Tell, type There } from '../../../src/line/offers.ts';
import { spared } from '../../../src/line/domain/spare.ts';
import { keysFrom } from '../../../sim/ports/shared/chance.ts';
import { clockOf } from '../../../sim/ports/shared/clock.ts';
import { shelfForState } from '../../../sim/ports/shared/keeper.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { passes } from '../../../sim/things/passing.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { asked, called, facts } from '../../../sim/things/queued.ts';
import { faulty } from '../../driver/faulty.ts';
import { computer, job, line, mark, NOW, run, SETTINGS } from '../../driver/lines.ts';

const [HERON, ANVIL] = [called('Heron'), called('Anvil')];
const LIFE = ['life', 'step', 'starts', 'view', 'ways', 'bars', 'tell', 'room', 'follow'].map((file) => `line/domain/${file}.ts`);
type At = Partial<{ [Key in 'of']: Name | null }>;
/** A line, and the jobs called `bad` bring the fault where `fault.in` says. */
async function held({ of = null }: At = {}) {
  const world = inventedClock();
  const fault = faulty();
  fault.only.add('bad');
  const holding = await hold({ keeper: shelfForState().keeper, clock: clockOf(world), chance: keysFrom(chanceOf(1)), settings: () => DEFAULTS, of, queue: of && newQueue, expects: of ? [of] : [], tells() {} });
  if (typeof holding === 'string') throw new Error(holding);
  const moves = async (happened: Happened) => { const { refused } = await (holding as Holding).move(happened); assert.equal(refused, null, happened.what); };
  return {
    holding, fault, moves, passes: (ms: number) => passes(world, ms),
    hands: (name: string, some: Parameters<typeof asked>[1] = {}) => moves({ what: 'handed-in', asks: fault.asks(asked(name, some), true), code_here: true }),
    says: (name: Name, more = {}) => moves({ what: 'said', computer: name, facts: facts(), there: [], open: null, highest: 0, knows: [], changes: null, had: null, ...more }),
    told: (tells: readonly Tell[], more = {}) => moves({ what: 'told', tells, beside: [], changes: 1, highest: 7, ...more }),
    its: (name: string) => holding.state.jobs.find(({ asks }) => asks.mark === name),
    hears: (name: Name) => holding.standing(name).map((tell) => 'mark' in tell ? `${tell.tell} ${tell.mark}${'aside' in tell && tell.aside ? ' aside' : ''}` : tell.tell),
  };
}
const waits = (name: string, number: string): Tell => ({ tell: 'waits', to: HERON, mark: mark(name), number: called(number), place: 1, after: null, lone: false, system: 'any', usual_seconds: null, minutes: 30, stays: null, why: 'no-free-cores', reasons: [], with: null, renting: null, never_rented: null });
const start = (name: string, number: string): Tell => ({ tell: 'start', to: HERON, mark: mark(name), run: mark(`r${name}`), number: called(number), cores: 4, told: 4, given_at: 0, alone: false, gpu: false, minutes: 30, quiet_minutes: 5, last_memory_gb: 3, last_disk_gb: 15 } as unknown as Tell);

test('the queue falls silent for a line with such a job, and the line takes over all the same', async () => {
  const one = await held({ of: HERON });
  await one.hands('bad');
  await one.hands('good');
  one.fault.in(...LIFE);
  await one.moves({ what: 'silent' });
  await one.says(HERON);
  assert.equal(one.holding.state.queue?.silent, true);
  assert.ok(one.hears(HERON).includes('start good'), one.hears(HERON).join());
});

test('what the queue says is taken for all jobs, and for one that brings a fault as far as it is plain', async () => {
  const one = await held({ of: HERON });
  await one.hands('bad');
  await one.hands('good');
  one.fault.in(...LIFE);
  await one.told([waits('bad', '6'), start('good', '7')]);
  assert.ok(one.hears(HERON).includes('start good'), one.hears(HERON).join());
  await one.told([start('bad', '6'), start('good', '7')]);
  assert.ok(one.hears(HERON).includes('start bad'), 'the queue decides about it, and the queue can reckon with it');
});

test('while the queue answers, a mark of before counts for nothing: the job is handed in, and its command hears what the queue says', async () => {
  const one = await held({ of: HERON });
  await one.told([]);
  await one.moves({ what: 'silent' });
  one.fault.in('line/domain/bars.ts', 'line/domain/view.ts');
  await one.hands('bad');
  await one.says(HERON);
  assert.ok(one.its('bad')?.aside, 'nobody else decides, so it is set aside');
  await one.told([]);
  assert.deepEqual(one.hears(HERON), ['hand-in bad']);
  await one.told([waits('bad', '6')]);
  assert.deepEqual(one.hears(HERON), ['waits bad']);
  one.fault.in();
  await one.told([waits('bad', '6')]);
  assert.equal(one.its('bad')?.aside, undefined);
});

test('the code of a job comes, or is refused, whatever else cannot be reckoned', async () => {
  const one = await held();
  one.fault.in(...LIFE);
  const asks = one.fault.asks(asked('bad', { typed_on: 'Heron' }), true);
  await one.moves({ what: 'handed-in', asks, code_here: false });
  await one.moves({ what: 'code-here', mark: mark('bad') });
  assert.equal(one.its('bad')?.code_here, true);
  await one.moves({ what: 'handed-in', asks: one.fault.asks(asked('bad', { typed_on: 'Heron' })), code_here: false });
  await one.moves({ what: 'code-refused', mark: mark('bad'), because: 'looks-like-password' });
  assert.equal(one.its('bad')?.refused, 'looks-like-password');
});

test('a computer that leaves is gone, and what it ran is lost, each run by itself', async () => {
  const one = await held();
  await one.moves({ what: 'begins', expects: [HERON, ANVIL] });
  for (const name of [HERON, ANVIL]) await one.says(name);
  for (const name of ['bad', 'good']) await one.hands(name, { may_go: ['Anvil'] });
  const on = () => ['bad', 'good'].map((name) => one.its(name)?.run?.on ?? null);
  assert.deepEqual(on(), ['Anvil', 'Anvil']);
  one.fault.in(...LIFE);
  await one.moves({ what: 'leaves', computer: ANVIL, asked: null });
  assert.deepEqual([on(), one.holding.state.computers.map(({ name }) => name)], [[null, null], ['Heron']]);
});

test('an old job that brings a fault only beside another one is found, and those that paid for it go on', async () => {
  const one = await held();
  await one.moves({ what: 'begins', expects: [HERON] });
  await one.says(HERON, { facts: facts({ cores: 0 }) });
  for (const name of ['before', 'bad', 'a', 'b', 'c']) await one.hands(name);
  const looks = () => one.holding.looks(({ jobs }) => { if (jobs.length > 1 && jobs.some(({ asks }) => asks.mark === 'bad')) throw new Error('beside another'); return jobs.length; }, 'reckons');
  assert.equal(looks()?.is, 4);
  await one.moves({ what: 'time' });
  const aside = () => one.holding.state.jobs.flatMap(({ aside: its, asks }) => its ? [asks.mark] : []);
  assert.deepEqual(aside(), ['bad']);
  assert.equal(looks()?.is, 4);
  // The same when the others come later, one at each move.
  const other = await held();
  await other.moves({ what: 'begins', expects: [HERON] });
  const meets = () => other.holding.looks(({ jobs }) => { if (jobs.length > 1 && jobs.some(({ asks }) => asks.mark === 'bad')) throw new Error('beside another'); return jobs.length; }, 'reckons');
  for (const name of ['bad', 'a', 'b', 'c']) { await other.hands(name); meets(); await other.moves({ what: 'time' }); }
  assert.deepEqual(other.holding.state.jobs.flatMap(({ aside: its, asks }) => its ? [asks.mark] : []), ['bad']);
});

test('a job that is over and brings a fault beside each that waits is left out before any of them', async () => {
  const one = await held();
  for (const name of ['bad', 'a', 'b']) await one.hands(name);
  await one.moves({ what: 'cancel', mark: mark('bad'), by: null });
  one.holding.looks(({ jobs }) => { if (jobs.length > 1 && jobs.some(({ asks }) => asks.mark === 'bad')) throw new Error('beside another'); return jobs.length; }, 'reckons');
  await one.moves({ what: 'time' });
  assert.deepEqual(one.holding.state.jobs.flatMap(({ aside: its, asks }) => its ? [asks.mark] : []), ['bad']);
});

test('a fault under limits that only somebody supposes sets no job aside', async () => {
  const one = await held();
  await one.hands('bad');
  await one.hands('good');
  const at = ({ jobs }: Line) => { if (jobs.some(({ asks }) => asks.mark === 'bad')) throw new Error('too much'); return jobs.length; };
  assert.equal(one.holding.looks(at, 'supposes')?.is, 1, 'whoever asks has an answer');
  await one.moves({ what: 'time' });
  assert.equal(one.its('bad')?.aside, undefined);
  assert.deepEqual(one.holding.faults.map(({ does, number }) => [does, number]), [['passed-over', one.its('bad')?.number]], 'and the fault is noted');
});

test('a rented computer is kept for as long as a job that is set aside may still run there', () => {
  const RENTED = 'Rented 1';
  const there = new Map([[called(RENTED), { project: called('brook/tidebook'), size: 'default', takes: true, goes_at: NOW.now + 3_600_000, prepares: 0 } as const]]);
  const RENTS: Rents = { sizes: { default: { cores: 4, memory_mb: 7168 }, large: { cores: 8, memory_mb: 16_384 } }, lets: { has: () => true }, there, came: [], comes: [], pays: null, halts: null, until: null, too_large: [], no_large: false, lacks: new Set(), in_vain: new Map(), aside: new Map() };
  const asks: Partial<Handed> = { limits: { minutes: 240, quiet_minutes: null } };
  const before = line([computer(RENTED, {}, { there: [{ run: mark('r1'), mark: mark('m1'), begun: true, cores: 4, alone: false, gpu: false, most_seconds: 60, core_seconds: null, memory_mb: null }] })], [job('1', asks, { run: run('r1', RENTED, 600) })]);
  const lasts = (one: Line) => atRented(one, NOW, { ...SETTINGS, rents: RENTS }).get(called(RENTED))?.lasts_ms;
  const usual = lasts(before);
  assert.ok(usual !== undefined && usual > 220 * 60_000, `${usual}`);
  const left = lasts(spared(before, new Set([mark('m1')]), NOW, SETTINGS)) ?? 0;
  assert.ok(Math.abs(left - usual) < 10_000, `${left} and not ${usual}`);
});

/** Jobs of each kind, as they are typed beside those that are like all others. */
const KINDS: Readonly<Record<string, Parameters<typeof asked>[1]>> = {
  shares: { shares: { words: '--shard={k}/{n}', most: 3 } as never }, landing: { landing: true }, here: { runs: 'asked', no_job: true },
  on: { system: 'any', on: { linux: { programs: [], docker: false }, macos: { programs: [], docker: false } } },
};
/** Lets the computers begin and end all that they are told to, and says which runs began. */
async function served(one: Awaited<ReturnType<typeof held>>, began: string[]) {
  for (const name of [HERON, ANVIL]) {
    const there: There[] = [];
    for (const tell of one.holding.standing(name)) if (tell.tell === 'start') {
      began.push(tell.mark);
      there.push({ run: tell.run, mark: tell.mark, begun: true, cores: tell.cores, alone: false, gpu: false, most_seconds: 1_800, core_seconds: null, memory_mb: null });
    }
    await one.says(name, { there });
    for (const { run: its } of there) {
      await one.moves({ what: 'over', computer: name, run: its, end: { how: 'ran', exit: 0 }, used: null });
      await one.moves({ what: 'gone', computer: name, run: its });
    }
  }
  for (const { share, over } of one.holding.state.jobs) if (share && over) await one.moves({ what: 'gathered', mark: share.of, k: share.k });
}
test('a job in shares, a landing, one in the person\'s folder and one with a way for each system: each may bring the fault, and each is well beside one that does', async () => {
  for (const [kind, some] of Object.entries(KINDS)) for (const bad of ['kind', 'other']) {
    const one = await held();
    if (bad === 'kind') one.fault.only.add('kind');
    await one.moves({ what: 'begins', expects: [HERON, ANVIL] });
    for (const name of [HERON, ANVIL]) await one.says(name);
    const began: string[] = [];
    const ended = () => one.holding.state.jobs.flatMap(({ asks, over, share }) => !share && over?.how === 'ran' ? [asks.mark] : []).toSorted();
    const healthy = bad === 'kind' ? ['other', 'third'] : ['kind', 'third'];
    one.fault.in(...LIFE, 'line/domain/shares.ts');
    await one.hands(bad === 'kind' ? 'other' : 'bad', { command: 'npm run docs' });
    await one.hands('kind', { command: 'npm run waves', ...some });
    await one.hands('third', { command: 'npm run check' });
    for (let round = 0; round < 4; round += 1) { await one.passes(5_000); await served(one, began); }
    assert.deepEqual(ended(), healthy, `${kind}, ${bad} brings it`);
    one.fault.in();
    for (let round = 0; round < 50; round += 1) { await one.passes(15_000); await served(one, began); }
    assert.equal(ended().length, 3, `${kind}, ${bad} brings it, and then it has passed`);
    assert.deepEqual([new Set(began).size, one.holding.faults.filter(({ does }) => does === 'set-aside')], [began.length, []], `${kind}: nothing began twice`);
  }
});
