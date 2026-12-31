// What held a job that waits, when it is likely to begin, and what is known of a computer when a run has ended there.
import assert from 'node:assert/strict';
import test from 'node:test';
import { asked, called, hand, setting } from '../../../sim/things/queued.ts';
import { soonest, type Line, type Rents, type Tell } from '../../../src/line/offers.ts';
import { heldNow } from '../../../src/line/domain/held.ts';
import { readJob, readKnown } from '../../../src/line/domain/reads.ts';
import { changed } from '../../../src/line/forms/state.ts';
import { stateOf } from '../../../src/talk/domain/becomes.ts';
import { readTells } from '../../../src/talk/domain/said.ts';
import { readState } from '../../../src/talk/domain/told.ts';
import { endedOf, tellFor } from '../../../src/telling/domain/line.ts';
import { endedForm, readEnded } from '../../../src/telling/forms/ended.ts';

type Hand = ReturnType<typeof hand>;
const rows = (queue: Hand, mark: string) => (queue.job(mark).held ?? []).map(({ why, on }) => [why, on]);
const waits = (queue: Hand, mark: string, on = 'Heron') => {
  const tell = queue.stands(on).find((one): one is Extract<Tell, { tell: 'waits' }> => one.tell === 'waits' && one.mark === mark);
  assert.ok(tell);
  return tell;
};
const known = (cores: number, seconds = 300, memory_mb = 1000) => ({ measured: { cores, memory_mb, seconds } });
const FOUR = { cores: 4, processors: 4 };
const each = <V>(some: V) => ({ default: some, large: some });
const RENTS: Rents = {
  sizes: each({ cores: 4, memory_mb: 16_384 }), lets: { has: () => true }, there: new Map(), came: [], comes: [], pays: { now: each(60), day: each(60), month: each(60), ever: each(60) },
  halts: null, until: null, too_large: [], no_large: false, lacks: new Set(), in_vain: new Map(), aside: new Map(),
};
/** So many seconds in which the computer goes on speaking. */
function goesOn(queue: Hand, seconds: number, ...runs: readonly string[]) {
  for (let left = seconds; left > 0; left -= 10) { queue.pass(Math.min(10, left)); queue.says('Heron', FOUR, runs.map((mark) => queue.there(mark))); }
}
/** One computer that a first job fills. */
function full(its: Parameters<Hand['says']>[1] = {}, settings?: Parameters<typeof hand>[0]): Hand {
  const queue = hand(settings);
  queue.begins('Heron');
  queue.says('Heron', { cores: 4, processors: 4, ...its });
  queue.hands('first', known(4));
  queue.starts('first');
  return queue;
}

test('of the reasons the one is said that ends first', () => {
  const of = (...whys: readonly (string | { readonly why: string; readonly tuned?: object | null; readonly card?: { readonly has_mb: number | null } })[]) => soonest(whys.map((one, at) => ({ on: `c${at}`, ...typeof one === 'string' ? { why: one } : one })))?.why;
  assert.equal(of('system', 'silent', 'short-memory', 'hot'), 'short-memory');
  assert.equal(of('hot', 'silent'), 'silent');
  assert.equal(of('may-not-go', 'system'), 'system');
  assert.equal(of('only-landings', 'cores'), 'cores');
  assert.equal(of({ why: 'short-memory', card: { has_mb: 47_104 } }, 'silent'), 'silent', 'a card that is too small will never do');
  assert.equal(of({ why: 'short-memory', card: { has_mb: null } }, 'silent'), 'short-memory');
  assert.deepEqual(soonest([{ on: 'Anvil', why: 'cores', tuned: { jobs: null, cores: 2 } }, { on: 'Heron', why: 'cores', tuned: null }])?.on, 'Heron');
  assert.equal(soonest([{ on: 'Anvil', why: 'cores' }, { on: 'Heron', why: 'cores' }], 'Heron')?.on, 'Heron', 'the one that was named before stays');
});

test('the record says what held a job, with the numbers of that moment, and a look that finds the same adds nothing', () => {
  const queue = full();
  queue.hands('waits', known(2, 300, 5000));
  for (const _ of Array(5)) { queue.pass(10); queue.says('Heron', { cores: 4, processors: 4 }, [queue.there('first')]); }
  const [row, ...more] = queue.job('waits').held ?? [];
  assert.equal(more.length, 0);
  assert.deepEqual({ ...row, from: 0, from_at: 0, free_memory_mb: 0 }, { why: 'cores', on: 'Heron', from: 0, from_at: 0, free_cores: 0, needs_cores: 2, ceiling: 4, ceiling_by: 'computer', free_memory_mb: 0, needs_memory_mb: 5000 });
  assert.ok((row?.free_memory_mb ?? 0) > 0);
  const before = queue.state.jobs;
  queue.says('Heron', { cores: 4, processors: 4 }, [queue.there('first')]);
  assert.equal(queue.state.jobs, before, 'and no job is written anew');
});
test('another reason, and a wait after a lost run, is a row of its own', () => {
  const queue = full();
  queue.hands('waits', known(2));
  queue.move({ what: 'out', of: called('Heron'), by: null, out: { as: null, because: null, until: null } } as never);
  assert.deepEqual(rows(queue, 'waits'), [['cores', 'Heron'], ['out', 'Heron']]);
  const again = full();
  again.hands('second', known(4));
  goesOn(again, 60, 'first');
  again.ends('first');
  again.says('Heron', FOUR);
  again.starts('second');
  goesOn(again, 60, 'second');
  again.hands('landing', { ...known(4), landing: true });
  again.move({ what: 'over', computer: called('Heron'), run: again.runOf('second').run, end: { how: 'lost' }, used: null });
  assert.deepEqual(rows(again, 'second'), [['cores', 'Heron'], ['cores', 'Heron']]);
});
test('a computer that never sees the job is not named', () => {
  const queue = hand();
  queue.begins('Heron', 'Anvil');
  queue.says('Heron', { system: 'macos' });
  queue.says('Anvil', {});
  queue.hands('closed', { may_go: ['Heron'], system: 'linux' });
  queue.hands('waits', { may_go: ['Heron'], runs: 'copy' });
  for (const job of queue.state.jobs) for (const { on } of job.held ?? []) assert.notEqual(on, 'Anvil');
});
test('a job that only a rented computer can take says that, and no numbers', () => {
  const queue = hand({ ...setting({}), rents: RENTS });
  queue.says('Anvil', { system: 'macos', cores: 9 });
  queue.says('Heron', { system: 'macos' });
  queue.hands('waits', { may_go: ['Heron'], system: 'linux', area: called('brook') });
  const [row, ...more] = queue.job('waits').held ?? [];
  assert.equal(more.length, 0);
  assert.deepEqual([row?.why, row?.on, row?.free_cores, row?.needs_cores, row?.free_memory_mb], ['rented-only', null, null, null, null]);
  const form = JSON.parse(JSON.stringify(endedForm(endedOf({ ...queue.job('waits'), over: { how: 'withdrawn' } as never, over_at: 1_000_000_000 }, { now: 1_000_000_000, awake: queue.awake, key: '' as never }, null))));
  assert.equal(form.held_by[0].why, 'rented-only');
  assert.equal(readEnded(form)?.known?.heldBy?.length, 1);
});
test('it keeps twenty rows and joins the shortest neighbours', () => {
  const queue = full();
  queue.hands('waits', { ...known(2), area: called('brook') });
  let job = { ...queue.job('waits'), held: [] as NonNullable<Line['jobs'][number]['held']> };
  const given = { view: { line: { ...queue.state, listens: null, computers: [] }, now: { now: 0, awake: 0, key: '' }, settings: setting({}), held: new Map() }, kept: [] } as never;
  const lasted = [...Array(20)].map((_, at) => at === 6 || at === 7 ? 1000 : 60_000);
  let awake = 0;
  for (const [at, ms] of [...lasted, 0].entries()) {
    job = { ...job, held: heldNow(given, job, { why: at % 2 ? 'needs-quiet' : 'no-free-memory', on: null, reasons: [] }, { now: awake, awake, key: '' as never }) as never };
    awake += ms;
    assert.ok(job.held.length <= 20);
  }
  assert.equal(job.held[0]?.from, 0);
  assert.equal(job.held.at(-1)?.from, lasted.reduce((sum, ms) => sum + ms, 0));
  assert.equal(job.held.some(({ from }) => from === 361_000), false, 'the two short ones are one row now, or part of a neighbour');
  const count = (all: typeof job.held) => all.reduce((sum, { joined }) => sum + (joined ?? 1), 0);
  assert.equal(count(job.held), 21, 'and it says how many it was');
  assert.ok(job.held.filter(({ joined }) => joined !== undefined).length === 1);
  const form = JSON.parse(JSON.stringify(endedForm(endedOf({ ...job, over: { how: 'withdrawn' } as never, over_at: awake }, { now: awake, awake, key: '' as never }, null))));
  assert.deepEqual(form.held_by.flatMap((row: { joined?: number }) => row.joined ?? []), job.held.flatMap(({ joined }) => joined ?? []));
  assert.deepEqual(readEnded(form)?.known?.heldBy?.flatMap(({ joined }) => joined ?? []), job.held.flatMap(({ joined }) => joined ?? []));
  const whole = JSON.parse(JSON.stringify(changed(null, { ...queue.state, jobs: [job] }).puts.find((one) => one.kind === 'job')));
  assert.deepEqual(readJob(whole.holds)?.held, job.held, 'and the state keeps that');
});

test('the rows stand in the record as held_by, also of a job that never began, and are read back', () => {
  const queue = full();
  queue.hands('waits', { ...known(2), area: called('brook') });
  queue.pass(90);
  queue.move({ what: 'cancel', mark: 'waits' as never, by: null });
  const ended = endedOf(queue.job('waits'), { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' as never }, null);
  const form = JSON.parse(JSON.stringify(endedForm(ended)));
  assert.equal(form.started_at, null);
  assert.equal(form.held_by.length, 1);
  assert.deepEqual([form.held_by[0].why, form.held_by[0].on, form.held_by[0].seconds, form.held_by[0].needs_cores, form.held_by[0].ceiling_by], ['cores', 'Heron', 90, 2, 'computer']);
  assert.deepEqual(readEnded(form), ended);
  assert.deepEqual(readEnded({ ...form, held_by: [{ why: 'a-newer-code' }] })?.known?.heldBy, [], 'a row that nobody here knows costs no line');
  assert.equal(JSON.stringify(form.held_by).includes('first'), false);
});
test('the state keeps the rows, and one without them is read as before', () => {
  const queue = full();
  queue.hands('waits', known(2));
  const row = changed(null, queue.state).puts.find((one) => one.kind === 'job' && one.key === 'waits');
  assert.ok(row?.kind === 'job');
  const kept = JSON.parse(JSON.stringify(row.holds));
  assert.deepEqual(readJob(kept)?.held, queue.job('waits').held);
  const { held, ...older } = kept;
  assert.equal(readJob(older)?.held, undefined);
  assert.deepEqual(readJob({ ...kept, held: [...held, { why: 'a-newer-code' }] })?.held, queue.job('waits').held);
});

test('a ceiling is named only while more cores stand idle than the job needs', () => {
  const held = full({ cores: 4, processors: 10 });
  held.hands('waits', known(2));
  const [reason] = waits(held, 'waits').reasons;
  assert.deepEqual(reason?.why === 'cores' && reason.ceiling, { idle: 6, most: 4, used: 4, by: 'computer' });
  assert.deepEqual(held.job('waits').held?.map(({ ceiling, ceiling_by }) => [ceiling, ceiling_by]), [[4, 'computer']]);
  const plain = full();
  plain.hands('waits', known(2));
  assert.equal('ceiling' in (waits(plain, 'waits').reasons[0] ?? {}), false);
  const desk = { name: called('Desk'), cores: 4, alone: called('Heron') };
  const grouped = full({ cores: 6, processors: 10, group: desk });
  grouped.hands('waits', known(2));
  const [ofGroup] = waits(grouped, 'waits').reasons;
  assert.equal(ofGroup?.why === 'cores' && ofGroup.ceiling?.by, 'group');
  const tuned = full({ cores: 8, processors: 10 }, setting({ computers: new Map([[called('Heron'), { cores: 4 }]]) } as never));
  tuned.hands('waits', known(2));
  const [byTuning] = waits(tuned, 'waits').reasons;
  assert.equal(byTuning?.why === 'cores' && byTuning.ceiling?.by, 'tuning');
});

/** Five green runs of the same command, each so many seconds long. */
function learned(...seconds: readonly number[]): Hand {
  const queue = hand();
  queue.begins('Heron');
  queue.says('Heron', { cores: 4, processors: 4 });
  for (const [at, long] of seconds.entries()) {
    queue.hands(`run${at}`, { command: 'make harbour' });
    queue.starts(`run${at}`);
    goesOn(queue, long, `run${at}`);
    queue.ends(`run${at}`, { how: 'ran', exit: 0 }, { core_seconds: 4 * long, memory_mb: 100 });
    queue.says('Heron', { cores: 4, processors: 4 });
  }
  queue.hands('runs', { command: 'make harbour' });
  queue.starts('runs');
  queue.says('Heron', { cores: 4, processors: 4 }, [queue.there('runs')]);
  return queue;
}
test('an hour is said only after five measured runs that took about as long, and for the next in the line', () => {
  const queue = learned(300, 310, 290, 305, 320);
  goesOn(queue, 60, 'runs');
  queue.hands('waits', known(4));
  assert.deepEqual(waits(queue, 'waits').starts, { at: 1_000_000_000 + queue.awake + 245_000, after: ['6'] });
  queue.hands('later', known(4));
  assert.equal(waits(queue, 'later').starts, undefined, 'another one stands before it');
  goesOn(queue, 300, 'runs');
  assert.equal(waits(queue, 'waits').starts, undefined, 'a run that is late has no end that anybody knows');
  const four = learned(300, 310, 290, 305);
  four.hands('waits', known(4));
  assert.equal(waits(four, 'waits').starts, undefined);
  const apart = learned(300, 310, 100, 305, 320);
  apart.hands('waits', known(4));
  assert.equal(waits(apart, 'waits').starts, undefined);
});
test('a landing behind another one of its project has no hour, and says which one is before it', () => {
  const landings = (anvil: 'landing' | 'other') => {
    const queue = learned(300, 310, 290, 305, 320);
    queue.says('Anvil', FOUR);
    const [there, here] = [{ ...known(4), may_go: ['Anvil'] }, { ...known(4), may_go: ['Heron'], landing: true }];
    if (anvil === 'other') { queue.hands('other', there); queue.starts('other'); }
    queue.hands('first', { ...there, landing: true });
    if (anvil === 'landing') queue.starts('first');
    queue.hands('second', here);
    return { queue, second: waits(queue, 'second') };
  };
  const { queue, second } = landings('landing');
  assert.equal(second.starts, undefined);
  assert.deepEqual(second.comes_first, { what: 'landing', number: queue.job('first').number });
  const [sent] = readTells([tellFor(queue.state, { self: called('Heron'), areas: 'all', steers: true } as never, second)]) ?? [];
  assert.ok(sent?.tell === 'waits');
  const state = stateOf(sent, null, { to_rented: 'default', may_go: 'home' } as never);
  assert.deepEqual(readState(JSON.parse(JSON.stringify(state))), state, 'and the command hears it');
  assert.deepEqual('comes_first' in state && state.comes_first, second.comes_first);
  const { second: behind } = landings('other');
  assert.equal(behind.starts, undefined, 'the one before it only waits');
  assert.equal(behind.comes_first, undefined);
  const alone = learned(300, 310, 290, 305, 320);
  alone.hands('second', { ...known(4), landing: true });
  assert.ok(waits(alone, 'second').starts, 'and without another one it has its hour');
});
test('what an older version kept of a command is read without its last five runs', () => {
  const [one] = learned(300, 310).state.known;
  assert.ok(one);
  const { lasted, ...older } = JSON.parse(JSON.stringify(one));
  assert.deepEqual(lasted, [300, 310]);
  assert.equal(readKnown(older)?.lasted, undefined);
  assert.deepEqual(readKnown({ ...older, lasted })?.lasted, [300, 310]);
});

test('a red result says whether its computer was in order meanwhile', () => {
  const inOrder = (during: (queue: Hand) => void, exit = 1) => {
    const queue = full();
    queue.pass(30);
    during(queue);
    queue.ends('first', { how: 'ran', exit });
    const { over } = queue.job('first');
    return over && 'in_order' in over ? over.in_order : null;
  };
  const says = (queue: Hand, its = {}) => queue.says('Heron', { cores: 4, processors: 4, ...its }, [queue.there('first')]);
  assert.equal(inOrder((queue) => says(queue)), true);
  assert.equal(inOrder((queue) => says(queue), 137), false, 'the system has ended it');
  assert.equal(inOrder((queue) => says(queue, { memory_spent: true })), false, 'its memory was used up');
  assert.equal(inOrder((queue) => { queue.pass(3000); says(queue); }), false, 'it was silent');
  assert.equal(inOrder((queue) => { queue.begins(); says(queue); }), false, 'a new holder does not know');
});
test('fewer cores say whether the job is over sooner so', () => {
  const queue = hand();
  queue.begins('Heron');
  queue.says('Heron', { cores: 6, processors: 6 });
  queue.hands('long', known(3, 3000));
  queue.starts('long');
  queue.says('Heron', { cores: 6, processors: 6 }, [queue.there('long')]);
  queue.move({ what: 'handed-in', asks: asked('wide', { ...known(5, 100), command: 'make wide' }), code_here: true });
  assert.deepEqual([queue.runOf('wide').cores, queue.runOf('wide').wants, queue.runOf('wide').sooner], [3, 5, true]);
});
