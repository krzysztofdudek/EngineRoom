// How the memory is reckoned for a job: what is free, what stays free, what its last ten runs held, and what holds once it has waited for long.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { readKnown } from '../../../src/line/domain/reads.ts';
import { tooLargeThere } from '../../../src/line/domain/renting.ts';
import type { Known } from '../../../src/line/domain/line.ts';
import { memoryKnown, secondsKnown, viewOf } from '../../../src/line/domain/view.ts';
import { DEFAULTS, newLine, toRent, type Facts, type Line, type NoResult, type Rents, type Result, type Settings } from '../../../src/line/offers.ts';

const GB = 1_024;
type Its = Readonly<Record<string, Partial<Facts>>>;
/** 64 GB, of which 6.4 always stay free. */
const anvil = (free: number, more: Partial<Facts> = {}): Its => ({ Anvil: { cores: 8, memory_mb: 64 * GB, memory_free_mb: free * GB, ...more } });
const HERE = { typed_on: 'Anvil', may_go: ['Anvil'] };
const holds = (memory_mb: number, cores = 1) => ({ ...HERE, measured: { cores, memory_mb, seconds: 600 } });
function place(first: Its, start: Partial<Line> = {}, settings: Settings = DEFAULTS) {
  const queue = hand(settings, { ...newLine(null), ...start });
  let its = first;
  const held: Record<string, number> = {};
  queue.begins(...Object.keys(first));
  const say = () => { for (const [name, one] of Object.entries(its)) queue.says(name, one, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone && !run.end ? [queue.there(asks.mark, { memory_mb: held[asks.mark] ?? 0 })] : [])); };
  say();
  return Object.assign(queue, {
    held,
    goes(seconds: number, next: Its = its) { its = next; for (let at = 0; at < seconds; at += 20) { queue.pass(20); say(); } },
    /** One run of `npm test` from its place to its end. */
    runs(mark: string, memory_mb: number, end: Result | NoResult = { how: 'ran', exit: 0 }) {
      queue.hands(mark, HERE); queue.starts(mark);
      this.goes(60);
      if (end.how === 'withdrawn') queue.move({ what: 'cancel', mark: mark as never, by: null });
      queue.ends(mark, end, { core_seconds: 30, memory_mb });
      this.goes(20);
    },
    needs: () => memoryKnown(viewOf(queue.state, { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' }, settings), { ...queue.job(queue.state.jobs[0]?.asks.mark ?? '').asks }),
    why(mark: string) { const said = queue.stands('Anvil').find((tell) => tell.tell === 'waits' && tell.mark === mark); return said?.tell === 'waits' ? said.reasons[0] : undefined; },
  });
}

/** The same with a job that runs there and holds nothing. On an empty computer the count of later holds at once. */
function busy(...its: Parameters<typeof place>) {
  const queue = place(...its);
  const on = Object.keys(its[0]).at(-1) ?? '';
  queue.hands('other', { typed_on: on, may_go: [on], command: 'other', measured: { cores: 1, memory_mb: 0, seconds: 90_000 } }); queue.starts('other');
  queue.goes(20);
  return queue;
}

test('a tenth of the memory stays free beside other jobs, whatever the size of the computer, and 1 GB on an empty one', () => {
  for (const total of [8, 16, 64, 128]) {
    const on = (free: number, starts = busy, outside = 0) => { const queue = starts(anvil(free, { memory_mb: total * GB, outside_memory_mb: outside * GB })); queue.hands('a', holds(GB)); return queue.on('a'); };
    assert.deepEqual([on(1 + total / 10 + 0.01), on(1 + total / 10 - 0.01)], ['Anvil', null], `${total}`);
    // The brake holds it back below a tenth, so there the average tells.
    const free = 1 + total / 10 - 0.01;
    assert.deepEqual([on(free, place, total - 2.01), on(free, place, total - 1.99)], ['Anvil', null], `${total}, empty`);
  }
});
test('what is free is the lower one of the last two looks, and after a silence the last one alone', () => {
  const queue = busy(anvil(8));
  queue.hands('a', holds(4 * GB));
  queue.goes(20, anvil(30));
  assert.deepEqual([queue.on('a'), queue.why('a')], [null, { on: 'Anvil', why: 'short-memory', free_mb: Math.round(1.6 * GB), needs_mb: 4 * GB, kept_mb: null }], 'one look may meet a pause');
  queue.goes(20);
  assert.equal(queue.on('a'), 'Anvil');

  const back = place(anvil(8));
  back.goes(120, {});
  back.says('Anvil', anvil(30).Anvil);
  back.hands('a', holds(4 * GB));
  assert.equal(back.on('a'), 'Anvil');
});
test('a computer that does not say what is free has its memory less the average of the rest and a tenth, and one that says nothing at all is asked nothing', () => {
  const on = (its: Partial<Facts>) => { const queue = busy({ Anvil: { cores: 8, memory_free_mb: null, ...its } }); queue.hands('a', holds(10 * GB)); return queue.on('a'); };
  assert.deepEqual([on({ memory_mb: 32 * GB, outside_memory_mb: 18.7 * GB }), on({ memory_mb: 32 * GB, outside_memory_mb: 18.9 * GB })], ['Anvil', null]);
  assert.equal(on({ memory_mb: null, outside_memory_mb: null }), 'Anvil');
});
test('a job has to fit into the memory of its virtual machine, and all of them into that of the computer around it', () => {
  const group = { name: called('Desk'), cores: 8, alone: called('Heron') };
  const both = (mill: number, heron: number): Its => ({ Heron: { system: 'macos', cores: 8, memory_mb: 64 * GB, memory_free_mb: heron * GB, group }, Mill: { cores: 8, memory_mb: 16 * GB, memory_free_mb: mill * GB, group } });
  const on = (mill: number, heron: number) => { const queue = busy(both(mill, heron)); queue.hands('a', { ...holds(6 * GB), may_go: ['Mill'] }); return queue.on('a'); };
  assert.deepEqual([on(7.7, 12.5), on(7.5, 40), on(15, 12.3)], ['Mill', null, null]);
  // Without a word of what is free inside, its own size and the average there count.
  const silent = busy({ ...both(0, 40), Mill: { cores: 8, memory_mb: 16 * GB, memory_free_mb: null, outside_memory_mb: 9 * GB, group } });
  silent.hands('a', { ...holds(6 * GB), may_go: ['Mill'] });
  assert.equal(silent.on('a'), null);
});

test('the largest of the last ten runs counts, and no longer', () => {
  const queue = place(anvil(60));
  queue.runs('large', 9_000);
  for (let nth = 0; nth < 9; nth += 1) { queue.runs(`r${nth}`, 2_000); assert.equal(queue.needs(), 9_000, `${nth}`); }
  queue.runs('last', 2_000);
  assert.equal(queue.needs(), 2_000);
  const [known] = queue.state.known;
  assert.deepEqual([known?.by_cores?.length, known?.memory_mb], [10, [2_000, 2_000, 2_000]]);
});
test('a run on fewer cores than the command takes counts too, though nobody learns its time and cores from it', () => {
  const queue = place(anvil(60, { cores: 4, outside_cores: 3, processors: 4 }), { known: [{ project: called('brook/tidebook'), command: 'npm test' as never, arm: false, at: 1_000_000_000, seconds: [60], red_seconds: [], cores: [4], given: [4], memory_mb: [2_000], by_cores: [{ cores: 4, memory_mb: 2_000, on: called('Anvil') }] }] });
  queue.hands('a', HERE);
  for (let at = 0; at < 130 && !queue.on('a'); at += 1) queue.goes(60);
  const { cores, wants } = queue.runOf('a');
  assert.ok(cores < wants, `${cores} of ${wants}`);
  queue.starts('a'); queue.goes(60);
  queue.ends('a', { how: 'ran', exit: 0 }, { core_seconds: 60, memory_mb: 7_000 });
  const [known] = queue.state.known;
  assert.deepEqual([known?.by_cores, known?.memory_mb, known?.cores], [[{ cores: 4, memory_mb: 2_000, on: 'Anvil' }, { cores, memory_mb: 7_000, on: 'Anvil' }], [2_000], [4]]);
  assert.equal(queue.needs(), 7_000);
});
test('a run that was cut off counts only when it held more than all others, and of a command that nobody knows it says nothing', () => {
  const ends: readonly (Result | NoResult)[] = [{ how: 'too-long', exit: 137 }, { how: 'hung', exit: 137 }, { how: 'no-memory' }];
  for (const end of ends) {
    const queue = place(anvil(60));
    queue.runs('first', 1_000, end);
    const known = (): Known | undefined => queue.state.known[0];
    assert.equal(known(), undefined, end.how);
    queue.move({ what: 'cancel', mark: 'first' as never, by: null });
    queue.runs('whole', 3_000);
    queue.runs('less', 2_000, end);
    if (!queue.job('less').over) queue.move({ what: 'cancel', mark: 'less' as never, by: null });
    assert.deepEqual(known()?.by_cores?.map(({ memory_mb }) => memory_mb), [3_000], end.how);
    queue.runs('more', 5_000, end);
    assert.deepEqual([known()?.by_cores?.map(({ memory_mb }) => memory_mb), known()?.memory_mb], [[3_000, 5_000], [3_000]], end.how);
  }
});

test('a run that a person withdrew teaches nothing about memory, whatever it held, and one that the last resort or the system ended does', () => {
  const after = (end: Result | NoResult) => { const queue = place(anvil(60)); queue.runs('whole', 3_000); queue.runs('more', 5_000, end); return queue.state.known[0]?.by_cores?.map(({ memory_mb }) => memory_mb); };
  assert.deepEqual(after({ how: 'withdrawn' }), [3_000]);
  assert.deepEqual(after({ how: 'no-memory' }), [3_000, 5_000]);
  assert.deepEqual(after({ how: 'ran', exit: 137 }), [3_000, 5_000]);
  assert.deepEqual(after({ how: 'full-disk', exit: 137, last_resort: { memory_free_mb: 900, disk_free_mb: 900, held_mb: 5_000 } }), [5_000]);
});
test('an unknown command that ran on fewer cores than it wants is known by its memory, and by nothing else', () => {
  const entry = { project: called('brook/tidebook'), command: 'npm *' as never, arm: false, at: 1_000_000_000, seconds: [400, 400, 400], red_seconds: [], cores: [3, 3, 3], given: [4, 4, 4], memory_mb: [1_000, 1_000, 1_000] };
  const few = { Anvil: { cores: 4, outside_cores: 3, processors: 4, memory_mb: 64 * GB, memory_free_mb: 60 * GB } };
  const queue = place(few, { known: [entry] });
  const asks = { ...HERE, entry: 'npm *' as never };
  queue.hands('a', asks);
  for (let at = 0; at < 130 && !queue.on('a'); at += 1) queue.goes(60);
  const { cores, wants } = queue.runOf('a');
  assert.ok(cores < wants, `${cores} of ${wants}`);
  queue.starts('a'); queue.goes(60);
  queue.ends('a', { how: 'ran', exit: 0 }, { core_seconds: 60, memory_mb: 20_000 });
  const row = queue.state.known.find(({ command }) => command === 'npm test' as never);
  assert.deepEqual([row?.by_cores, row?.memory_mb, row?.cores, row?.seconds], [[{ cores, memory_mb: 20_000, on: 'Anvil' }], [], [], []]);
  assert.equal(queue.needs(), 20_000);
  assert.deepEqual(readKnown(JSON.parse(JSON.stringify(row))), row);
  const view = viewOf(queue.state, { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' }, DEFAULTS);
  assert.deepEqual([memoryKnown(view, queue.job('a').asks, true, 'last'), secondsKnown(view, queue.job('a').asks), secondsKnown(view, queue.job('a').asks, true)], [20_000, 400, null], 'its entry still suggests how long it takes');
});

test('three runs on few cores do not hide what the last three held on all of them', () => {
  const queue = busy(anvil(22), { known: [{ ...OLD, cores: [8, 8, 8], given: [8, 8, 8], memory_mb: [20 * GB, 20 * GB, 20 * GB], by_cores: [3, 3, 3].map((gb) => ({ cores: 2, memory_mb: gb * GB, on: called('Anvil') })) }] });
  queue.hands('a', HERE);
  const reason = queue.why('a');
  assert.deepEqual([queue.on('a'), reason?.why === 'short-memory' && reason.needs_mb], [null, 20 * GB]);
});
test('where no job runs one large run among ten keeps nobody waiting, and beside another job it does', () => {
  const known = [{ ...OLD, memory_mb: [2 * GB, 2 * GB, 2 * GB], by_cores: [44, 2, 2, 2].map((gb) => ({ cores: 1, memory_mb: gb * GB, on: called('Anvil') })) }];
  const on = (starts: typeof place) => { const queue = starts(anvil(46, { memory_mb: 48 * GB }), { known }); queue.hands('a', HERE); return queue.on('a'); };
  assert.deepEqual([on(place), on(busy)], ['Anvil', null]);
  // A run on the computer around it is one in its group.
  const group = { name: called('Desk'), cores: 8, alone: called('Heron') };
  const desk: Its = { Anvil: { cores: 8, memory_mb: 48 * GB, memory_free_mb: 46 * GB, group }, Heron: { system: 'macos', cores: 8, memory_mb: 64 * GB, memory_free_mb: 60 * GB, group } };
  const inside = busy(desk, { known }); inside.hands('a', HERE);
  assert.equal(inside.on('a'), null);
});
test('the computer around the others is asked by its name when all of them say as much memory, and without it the sum of the group counts', () => {
  const group = (alone: string) => ({ name: called('Desk'), cores: 8, alone: called(alone) });
  const second = (heron: Partial<Facts> | null, alone = 'Heron') => {
    const of = (free: number): Partial<Facts> => ({ cores: 8, memory_mb: 16 * GB, memory_free_mb: free * GB, outside_memory_mb: GB, group: group(alone) });
    const its = (mill: number, around: number): Its => ({ Mill: of(mill), Weir: of(14.5), ...heron && { Heron: { ...of(around), cores: 0, system: 'macos', ...heron } } });
    const queue = place(its(14.5, 14));
    queue.hands('a', { typed_on: 'Mill', may_go: ['Mill'], command: 'fill', measured: { cores: 1, memory_mb: 10 * GB, seconds: 900 } }); queue.starts('a');
    queue.held.a = 10 * GB;
    queue.goes(120, its(4.5, 3.9));
    queue.hands('b', { typed_on: 'Weir', may_go: ['Weir'], measured: { cores: 1, memory_mb: 10 * GB, seconds: 900 } });
    return queue.on('b');
  };
  assert.deepEqual([second({}), second(null), second({ memory_mb: 64 * GB, memory_free_mb: 40 * GB })], [null, null, 'Weir']);
});
test('what a run inside took after the last look of the computer around it is not taken for something that this one has seen', () => {
  const group = { name: called('Desk'), cores: 8, alone: called('Heron') };
  const queue = hand(DEFAULTS, newLine(null));
  const heron = (free: number) => queue.says('Heron', { system: 'macos', cores: 8, memory_mb: 14 * GB, memory_free_mb: free * GB, group });
  const mill = (free: number, ...holds: number[]) => queue.says('Mill', { cores: 8, memory_mb: 14 * GB, memory_free_mb: free * GB, group }, holds.map((gb) => queue.there('a', { memory_mb: gb * GB })));
  const asks = (on: string, gb: number) => ({ typed_on: on, may_go: [on], command: `${on} ${gb}`, measured: { cores: 1, memory_mb: gb * GB, seconds: 900 } });
  queue.begins('Heron', 'Mill'); heron(12); mill(13);
  queue.hands('a', asks('Mill', 6)); queue.starts('a');
  queue.pass(10); heron(12);
  queue.pass(5); mill(9, 4);
  // 12 were free before it began, and it will take 6 of them. A tenth is 1.4.
  queue.hands('b', asks('Heron', 5));
  assert.equal(queue.on('b'), null);
  queue.hands('c', asks('Heron', 4));
  assert.equal(queue.on('c'), 'Heron');
});

const OLD = { project: called('brook/tidebook'), command: 'npm test' as never, arm: false, at: 1_000_000_000, seconds: [60, 60, 60], red_seconds: [], cores: [1, 1, 1], given: [2, 2, 2], memory_mb: [8_000, 3_000, 3_000] };
test('what an older version has kept counts until as many runs stand beside it, and that version reads what this one keeps', () => {
  const queue = place(anvil(60), { known: [OLD] });
  const seen: (number | null)[] = [];
  for (const mark of ['a', 'b', 'c']) { queue.runs(mark, 2_000); seen.push(queue.needs()); }
  assert.deepEqual(seen, [3_000, 3_000, 2_000], 'the old three are pushed out one after the other, as ever');
  const [row] = queue.state.known;
  assert.deepEqual(readKnown(JSON.parse(JSON.stringify(row))), row);
  const { by_cores, ...older } = row ?? OLD as Known;
  assert.equal(by_cores?.length, 3);
  assert.deepEqual(readKnown(JSON.parse(JSON.stringify(older))), older, 'and a row without them is whole');
  const [good] = by_cores ?? [];
  assert.deepEqual(readKnown({ ...older, by_cores: [good, { cores: 'many' }] })?.by_cores, [good], 'one that nobody can read is left out');
});

test('after half an hour a job may begin as before 0.12.0 too: by its last three runs, with 1 GB to spare and the last look', () => {
  // Its last ten runs held up to 20 GB, and the last three 5.
  const runs = [20, 5, 5, 5].map((gb) => ({ cores: 1, memory_mb: gb * GB, on: called('Anvil') }));
  const known = [{ ...OLD, memory_mb: [5 * GB, 5 * GB, 5 * GB], by_cores: runs }];
  const queue = busy(anvil(11, { outside_memory_mb: 53 * GB }), { known });
  queue.hands('a', HERE);
  assert.deepEqual(queue.why('a'), { on: 'Anvil', why: 'short-memory', free_mb: Math.round(4.6 * GB), needs_mb: 20 * GB, kept_mb: null });
  queue.goes(29 * 60);
  assert.equal(queue.on('a'), null);
  queue.goes(80);
  assert.equal(queue.on('a'), 'Anvil');

  const late = (outside: number) => { const other = busy(anvil(11, { outside_memory_mb: outside * GB }), { known }); other.hands('a', HERE); other.goes(31 * 60); return other.on('a'); };
  assert.deepEqual([late(57.9), late(58.1)], ['Anvil', null], 'the average of everything else counts then, as it did');
});
test('one large run never bars a computer for good, but the last ones do', () => {
  const two = (memory: readonly number[], last: readonly number[]) => {
    const queue = busy({ Gable: { cores: 0, memory_mb: 64 * GB, memory_free_mb: 60 * GB }, Anvil: { cores: 8, memory_mb: 16 * GB, memory_free_mb: 15 * GB } }, { known: [{ ...OLD, memory_mb: last.map((one) => one * GB), by_cores: memory.map((one) => ({ cores: 1, memory_mb: one * GB, on: called('Gable') })) }] });
    queue.hands('a', { ...HERE, may_go: ['Anvil', 'Gable'] });
    const { over } = queue.job('a');
    const said = queue.stands('Anvil').find((tell) => tell.tell === 'waits' && tell.mark === 'a');
    return (said?.tell === 'waits' ? said.reasons : []).find(({ on }) => on === 'Anvil')?.why ?? (over?.how === 'did-not-run' ? over.reasons.find(({ on }) => on === 'Anvil')?.why : undefined);
  };
  assert.deepEqual([two([20, 5, 5, 5], [5, 5, 5]), two([5, 20, 20, 20], [20, 20, 20])], ['short-memory', 'memory']);
});

const RENTS: Rents = { sizes: { default: { cores: 4, memory_mb: 7_168 }, large: { cores: 8, memory_mb: 16_384 } }, lets: { has: () => true }, there: new Map(), came: [], comes: [], pays: null, halts: null, until: null, too_large: [], no_large: false, lacks: new Set(), in_vain: new Map(), aside: new Map() };
test('for a rented computer only the share is reckoned that its cores have of a run on more, and never less than any run held', () => {
  const not = (...runs: readonly (readonly [cores: number, gb: number])[]) => {
    const known = [{ ...OLD, cores: [8], given: [8], memory_mb: [Math.max(...runs.map(([, gb]) => gb)) * GB], by_cores: runs.map(([cores, gb]) => ({ cores, memory_mb: gb * GB, on: called('Anvil') })) }];
    const settings = setting({ rents: RENTS });
    const queue = place({ Anvil: { cores: 8, memory_free_mb: 0, memory_mb: 32 * GB } }, { known }, settings);
    queue.hands('a', { typed_on: 'Anvil' });
    return toRent(queue.state, { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' }, settings)[0]?.not;
  };
  // Of its 7 GB a job gets 5.8.
  assert.deepEqual([not([8, 11.5], [16, 3]), not([8, 11.7], [16, 3])], [null, 'too-large'], 'half of it on half of the cores');
  assert.deepEqual([not([8, 11], [4, 5.7]), not([8, 11], [4, 5.9])], [null, 'too-large'], 'a run on as many cores tells it');
  assert.deepEqual([not([8, 11], [16, 6]), not([8, 11])], ['too-large', 'too-large'], 'none held less than 6, or than 11');
});
test('a command that ran out of memory on a rented computer may go there again once a run on no more cores has come to its end, but not for lack of memory', () => {
  const queue = place(anvil(60));
  queue.hands('a', HERE);
  const run = queue.runOf('a');
  const seen = (...ends: readonly (readonly [how: 'no-memory' | 'ran', cores: number, ended: number, on?: string, exit?: number])[]) => {
    const jobs = queue.state.jobs.map((job) => ({ ...job, run: null, before: ends.map(([how, cores, ended, on = 'Rented 1', exit = 0]) => ({ ...run, on: called(on), cores, ended, end: how === 'ran' ? { how, exit } as const : { how }, gone: true })) }));
    const { large, passed } = tooLargeThere({ ...queue.state, jobs });
    return large.length ? 'large' : passed.length ? 'passed' : null;
  };
  assert.deepEqual([seen(['no-memory', 4, 10]), seen(['no-memory', 4, 10], ['ran', 4, 20]), seen(['no-memory', 4, 10], ['ran', 8, 20]), seen(['ran', 4, 5], ['no-memory', 4, 10])], ['large', 'passed', 'large', 'large']);
  assert.deepEqual([seen(['ran', 4, 5]), seen(['no-memory', 4, 10, 'Anvil']), seen(['no-memory', 4, 10], ['ran', 4, 20], ['no-memory', 4, 30])], [null, null, 'large']);
  assert.deepEqual([137, 1].map((exit) => seen(['no-memory', 4, 10], ['ran', 4, 20, 'Rented 1', exit])), ['large', 'passed'], 'the system ended the first one, and the second one only failed');
});
