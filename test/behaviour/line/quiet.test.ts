// For how long a computer stands empty for a job that wants quiet, and that such a job still comes to its turn.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand } from '../../../sim/things/queued.ts';
import type { Facts } from '../../../src/line/offers.ts';

type Asks = NonNullable<Parameters<ReturnType<typeof hand>['hands']>[1]>;
const DESK = { name: called('Desk'), cores: 10, alone: called('Heron') };
const OWN = { areas: [called('Own work')] };
/** Anvil and Heron share a processor and work for one area. Gable works for another one. */
const ITS: Readonly<Record<string, Partial<Facts>>> = { Anvil: { group: DESK, cores: 8, processors: 10, ...OWN }, Heron: { group: DESK, cores: 4, processors: 10, system: 'macos', ...OWN }, Gable: { cores: 4, areas: [called('m4rk0fanarea')] } };

function place(more: Partial<Facts> = {}) {
  const queue = hand();
  let [anvil, gable]: Partial<Facts>[] = [more, {}];
  /** When each run is really over. */
  const ends = new Map<string, number>();
  const runs = (name: string) => queue.state.jobs.filter(({ run }) => run?.on === name && !run.gone);
  const says = () => { for (const [name, its] of Object.entries(ITS)) queue.says(name, { ...its, ...name === 'Anvil' ? anvil : name === 'Gable' ? gable : {} }, runs(name).map(({ asks }) => queue.there(asks.mark))); };
  const goes = () => { for (const { asks: { mark }, run } of queue.state.jobs) if (run && run.begun === null && !run.gone) { queue.starts(mark); ends.set(mark, queue.awake + (really.get(mark) ?? 0) * 1000); } };
  const really = new Map<string, number>();
  queue.begins(...Object.keys(ITS));
  says();
  const own = Object.assign(queue, {
    /** `usual`: what is known of it, in seconds. `takes`: how long it really runs. */
    types(mark: string, on: string, cores: number, usual: number | null, { takes = usual ?? 60, memory_mb = null, ...asks }: Asks & { readonly takes?: number; readonly memory_mb?: number | null } = {}) {
      really.set(mark, takes);
      queue.hands(mark, { command: mark, project: `brook/${mark}`, may_go: [on], area: called('Own work'), system: on === 'Heron' ? 'macos' : 'linux', measured: { cores, memory_mb, seconds: usual }, ...asks });
      goes();
      return queue.on(mark);
    },
    now(its: Partial<Facts>, others: Partial<Facts> = {}) { [anvil, gable] = [its, others]; says(); },
    /** From its beginning on it takes so many seconds. */
    takes(mark: string, seconds: number) { ends.set(mark, (queue.runOf(mark).begun ?? queue.awake) + seconds * 1000); },
    /** Half a minute after the other. In each `each` is called, and how many of them passed with nothing on the processor is given back. */
    waits(minutes: number, each: (half: number) => void = () => {}) {
      let empty = 0;
      for (let half = 0; half < minutes * 2; half += 1) {
        queue.pass(30);
        for (const [mark, at] of ends) if (at <= queue.awake) { ends.delete(mark); queue.ends(mark); }
        goes(); says(); goes(); each(half);
        if (runs('Anvil').length + runs('Heron').length === 0) empty += 1;
      }
      return empty / 2;
    },
    /** Why it does not begin on Anvil. */
    why: (mark: string) => queue.stands('Heron').flatMap((tell) => tell.tell === 'waits' && tell.mark === mark ? tell.reasons.filter(({ on }) => on === 'Anvil').map(({ why }) => why) : [])[0],
  });
  return own;
}
const PAIR: Asks = { alone: true, project: 'brook/pace', pair: called('pace'), may_go: ['Anvil', 'Gable'] };
/** Every minute one more that takes three. */
const line = (queue: ReturnType<typeof place>, name = 'n') => (half: number) => { if (half % 2 === 0) queue.types(`${name}${half}`, 'Anvil', 2, 180); };

test('the second half of a pair keeps no computer empty on which work outside the queue leaves it too few cores', () => {
  const queue = place();
  assert.equal(queue.types('first', 'Anvil', 8, 60, PAIR), 'Anvil');
  queue.waits(2);
  queue.now({ outside_cores: 6 });
  queue.types('before', 'Anvil', 2, 180);
  assert.equal(queue.types('second', 'Anvil', 8, 60, PAIR), null);
  const empty = queue.waits(58, line(queue));
  assert.ok(empty <= 3, `${empty} minutes empty while others waited`);
  assert.deepEqual([queue.on('second'), queue.why('second')], [null, 'busy-beside'], 'it says what it waits for');
  queue.waits(15, line(queue, 'm'));
  assert.deepEqual([queue.job('second').over?.how, queue.job('second').run?.on, queue.job('second').notes], ['ran', 'Anvil', []], 'after an hour it begins with what is free, where the first half ran');
});

test('memory that others than jobs hold keeps no computer empty, and the job that wants quiet begins once it is free', () => {
  const queue = place({ memory_free_mb: 8_000 });
  queue.types('before', 'Anvil', 2, 180);
  queue.types('quiet', 'Anvil', 4, 60, { alone: true, memory_mb: 20_000 });
  const empty = queue.waits(90, line(queue));
  assert.ok(empty <= 1, `${empty} minutes empty while others waited`);
  assert.deepEqual([queue.on('quiet'), queue.why('quiet'), queue.job('quiet').waited.at(-1)?.why], [null, 'short-memory', 'no-free-memory']);
  queue.now({});
  queue.waits(10, line(queue, 'm'));
  assert.equal(queue.job('quiet').over?.how, 'ran');
});

test('while a run on another computer of the group takes longer than usual, others go on that are over before it has to be', () => {
  const queue = place();
  queue.types('late', 'Heron', 1, 600, { takes: 1_700 });
  queue.waits(5);
  queue.types('before', 'Anvil', 2, 180);
  queue.types('quiet', 'Anvil', 4, 60, { alone: true, landing: true });
  queue.waits(10);
  assert.deepEqual([queue.types('known', 'Anvil', 2, 300), queue.types('longer', 'Anvil', 2, 1_200), queue.types('unknown', 'Anvil', 2, null)], ['Anvil', null, null], 'it is five minutes late, so it may take five more');
  queue.waits(16);
  assert.equal(queue.job('quiet').over?.how, 'ran');
});

test('a job that wants quiet comes to its turn in a line that never ends, and the computer is empty for a few minutes at most', () => {
  for (const [usual, takes] of [[180, 180], [180, 400], [600, 600]] as const) {
    const queue = place();
    queue.types('before', 'Anvil', 2, usual, { takes });
    queue.types('quiet', 'Anvil', 4, 600, { alone: true });
    let [from, beside] = [0, 0];
    const empty = queue.waits(60, (half) => {
      if (half % 2 === 0) queue.types(`n${half}`, 'Anvil', 2, usual, { takes });
      if (queue.on('quiet') && !queue.job('quiet').over) { from ||= half / 2; beside += queue.state.jobs.filter(({ run, asks }) => run && !run.gone && !asks.alone).length; }
    });
    assert.ok(from >= 29 && from <= 30 + (usual === takes ? 1 : 2) * takes / 60 + 1, `${usual}, really ${takes}: after ${from} minutes`);
    assert.ok(empty <= 2, `${usual}, really ${takes}: ${empty} minutes empty`);
    assert.equal(beside, 0, 'nothing runs beside it');
  }
});

test('both halves of a pair that have waited run one after the other on the same computer', () => {
  const queue = place();
  queue.types('there', 'Gable', 2, 900);
  queue.types('before', 'Anvil', 2, 180);
  queue.types('one', 'Anvil', 4, 120, PAIR); queue.types('two', 'Anvil', 4, 120, PAIR);
  const order: string[] = [];
  queue.waits(45, (half) => {
    line(queue)(half);
    queue.types(`g${half}`, 'Gable', 4, 180);
    if (queue.on('one')) for (const { asks: { mark }, run } of queue.state.jobs) if (run?.on === queue.on('one') && !run.gone && !order.includes(mark)) order.push(mark);
  });
  assert.deepEqual([queue.job('one').over?.how, queue.job('two').over?.how, queue.on('two')], ['ran', 'ran', queue.on('one')]);
  assert.deepEqual(order.slice(0, 2), ['one', 'two'], 'and nothing runs between them');
});

test('a job that wants quiet on any of two computers comes to its turn although every other job there takes longer than usual', () => {
  const queue = place();
  for (const on of ['Anvil', 'Gable']) queue.types(`before ${on}`, on, 2, 180, { takes: 500 });
  queue.types('quiet', 'Anvil', 4, 60, { alone: true, may_go: ['Anvil', 'Gable'] });
  queue.waits(60, (half) => { for (const on of ['Anvil', 'Gable']) if (half % 2 === 0) queue.types(`${on} ${half}`, on, 2, 180, { takes: 300 + half * 67 % 400 }); });
  assert.equal(queue.job('quiet').over?.how, 'ran');
});

test('others that get fewer cores than they use, and so take longer, do not put off a job that wants quiet for as long as they come', () => {
  const queue = place();
  queue.now({}, { cores: 10, processors: 12 });
  /** Whatever begins on fewer cores takes so many times as long. */
  const seen = new Set<string>();
  const slows = () => { for (const { asks: { mark }, run } of queue.state.jobs) if (run && !run.gone && run.cores < run.wants && !seen.has(mark)) { seen.add(mark); queue.takes(mark, 600 * run.wants / run.cores); } };
  queue.types('before', 'Gable', 5, 2_400);
  for (let nth = 0; nth < 45; nth += 1) queue.types(`w${nth}`, 'Gable', 10, 600);
  queue.waits(45, slows);
  assert.equal(seen.size, 2, 'two run beside each other, each on half of its cores');
  queue.types('quiet', 'Gable', 4, 60, { alone: true, landing: true });
  let from = 0;
  queue.waits(90, (half) => { slows(); if (queue.on('quiet')) from ||= half / 2; });
  assert.ok(from > 0 && from <= 20, `after ${from} minutes`);
});

test('a wide job that has waited keeps no computer empty on which work outside the queue leaves it too few cores, and begins after its hour', () => {
  const queue = place({ outside_cores: 6 });
  queue.types('before', 'Anvil', 2, 180);
  assert.equal(queue.types('wide', 'Anvil', 8, 60), null);
  const empty = queue.waits(58, line(queue));
  assert.ok(empty <= 1, `${empty} minutes empty while others waited`);
  assert.equal(queue.on('wide'), null);
  queue.waits(12, line(queue, 'm'));
  assert.equal(queue.job('wide').over?.how, 'ran');
});

test('memory that others hold in every other minute only does not keep a job that wants quiet from its turn', () => {
  const queue = place();
  const free = (is: boolean) => queue.now(is ? { memory_free_mb: 28_000, outside_memory_mb: 4_000 } : { memory_free_mb: 4_000, outside_memory_mb: 28_000 });
  queue.types('before', 'Anvil', 2, 180);
  queue.types('quiet', 'Anvil', 4, 60, { alone: true, memory_mb: 8_000 });
  let from = 0;
  const empty = queue.waits(90, (half) => { free(half % 4 < 2); line(queue)(half); if (queue.on('quiet')) from ||= half / 2; });
  assert.ok(from >= 29 && from <= 45, `after ${from} minutes`);
  assert.ok(empty <= 2, `${empty} minutes empty`);
});
