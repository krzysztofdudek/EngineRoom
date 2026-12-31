// What a computer has left for jobs while somebody works there on something else.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { days, type Beside } from '../../../sim/worlds/queue-days.ts';
import { freeOn, measuredFrom, memoryLeft, usesOf, viewOf } from '../../../src/line/domain/view.ts';
import type { Fresh } from '../../../src/shared/domain/texts.ts';
import { newLine, type Facts, type Line, type Reason } from '../../../src/line/offers.ts';

type Its = Partial<Facts>;
/** No spare core on top, so that the numbers here are the ones that were measured. Of the memory a tenth always stays free. */
const EXACT = setting({}, { outsideMinutes: 5, leaveCores: 0 });
const takes = (cores: number, memory_mb: number | null = null) => ({ typed_on: 'Anvil', may_go: ['Anvil'], measured: { cores, memory_mb, seconds: 60 } });

function place(first: Readonly<Record<string, Its>>, settings = EXACT, start: Partial<Line> = {}) {
  const queue = hand(settings, { ...newLine(null), ...start });
  // Jobs may have all cores of it, unless a test says that there are more.
  const all = (of: Its): Its => ({ processors: of.group?.cores ?? of.cores ?? 8, ...of });
  // What is free is what neither the rest nor the runs there hold. One that does not tell what the rest holds does not say it.
  const free = ({ memory_mb, outside_memory_mb, memory_free_mb }: Its, name: string): Its => memory_mb == null || memory_free_mb !== undefined ? {}
    : { memory_free_mb: outside_memory_mb == null ? null : memory_mb - outside_memory_mb - queue.state.jobs.reduce((sum, { asks, run }) => sum + (run?.on === name && run.heard && !run.gone ? uses[asks.mark]?.memory_mb ?? 0 : 0), 0) };
  let its = first;
  const uses: Record<string, Parameters<typeof queue.there>[1]> = {};
  queue.begins(...Object.keys(first));
  const say = () => { for (const [name, one] of Object.entries(its)) queue.says(name, { ...all(one), ...free(one, name) }, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark, uses[asks.mark])] : [])); };
  say();
  return Object.assign(queue, {
    /** What a run holds, as its computer says it from now on. */
    uses,
    /** So many minutes in which the computers say this, every ten seconds. */
    goes(minutes: number, next: Readonly<Record<string, Its>> = its) { its = next; for (let at = 0; at < minutes * 6; at += 1) { queue.pass(10); say(); } },
    why(mark: string): Reason | undefined {
      const said = queue.stands('Anvil').find((tell) => tell.tell === 'waits' && tell.mark === mark);
      return said?.tell === 'waits' ? said.reasons.find(({ on }) => on === 'Anvil') : undefined;
    },
  });
}

test('jobs get the cores that everything else on the computer leaves', () => {
  const queue = place({ Anvil: { cores: 8, outside_cores: 3 } });
  queue.hands('a', takes(3)); queue.hands('b', takes(2)); queue.hands('c', takes(1));
  assert.deepEqual([queue.on('a'), queue.on('b'), queue.on('c')], ['Anvil', 'Anvil', null]);
  assert.deepEqual(queue.why('c'), { on: 'Anvil', why: 'busy-beside', free: 0, needs: 1, uses: 3, of: 8, spare: 0 }, 'how much is used, and not by what');
});

test('what somebody uses comes off all cores of the computer, and jobs get at most their number', () => {
  const [some, most] = [place({ Anvil: { cores: 6, processors: 10, outside_cores: 3 } }), place({ Anvil: { cores: 6, processors: 10, outside_cores: 8 } })];
  for (const queue of [some, most]) { queue.hands('a', takes(4)); queue.hands('b', takes(2)); queue.hands('c', takes(1)); }
  assert.deepEqual([some.on('a'), some.on('b'), some.why('c')?.why], ['Anvil', 'Anvil', 'cores']);
  assert.deepEqual([most.runOf('a').cores, most.why('b')], [2, { on: 'Anvil', why: 'busy-beside', free: 0, needs: 2, uses: 8, of: 10, spare: 0 }]);

  // In a group it comes off all cores of the group once more. A virtual machine may see only some of them.
  const desk = { group: { name: called('Desk'), cores: 6, alone: called('Heron') } };
  const both = place({ Anvil: { cores: 6, processors: 4, outside_cores: 0, ...desk }, Heron: { system: 'macos', cores: 6, processors: 12, outside_cores: 7, ...desk } });
  both.hands('a', takes(4)); both.hands('b', takes(3));
  assert.deepEqual([both.runOf('a').cores, both.why('b')], [4, { on: 'Anvil', why: 'cores', free: 0, needs: 3, holds: [{ number: '1', project: 'brook/tidebook', cores: 4, usual_seconds: 60, runs_seconds: 0 }], tuned: null }]);
  both.hands('m', { may_go: ['Heron'], system: 'macos', typed_on: 'Anvil', measured: { cores: 2, memory_mb: null, seconds: 60 } });
  const said = both.stands('Anvil').find((tell) => tell.tell === 'waits' && tell.mark === 'm');
  assert.deepEqual(said?.tell === 'waits' && said.reasons.find(({ on }) => on === 'Heron'), { on: 'Heron', why: 'busy-beside', free: 1, needs: 2, uses: 7, of: 12, spare: 0 }, 'the numbers of the group');
});

test('what no job could have anyway is not said to be the fault of other work', () => {
  const queue = place({ Anvil: { cores: 8, outside_cores: 1 } });
  queue.hands('a', takes(7)); queue.hands('b', takes(2));
  assert.equal(queue.why('b')?.why, 'cores');
});

test('a short peak changes nothing, and work that goes on does', () => {
  const quiet = { Anvil: { cores: 8, outside_cores: 0 } };
  const busy = { Anvil: { cores: 8, outside_cores: 4 } };
  const queue = place(quiet);
  queue.goes(10); queue.goes(0.5, busy);
  queue.hands('a', takes(4)); queue.hands('b', takes(4));
  assert.deepEqual([queue.on('a'), queue.on('b')], ['Anvil', 'Anvil']);
  queue.starts('a'); queue.starts('b');
  queue.goes(12);
  assert.deepEqual([queue.on('a'), queue.on('b')], ['Anvil', 'Anvil'], 'what runs is never stopped for it');
  assert.equal(queue.stands('Anvil').some(({ tell }) => tell === 'end'), false);
  queue.ends('a');
  queue.hands('c', takes(4));
  assert.equal(queue.why('c')?.why, 'busy-beside');
  queue.goes(25, quiet);
  assert.equal(queue.on('c'), 'Anvil', 'the room comes back by itself');
});

/** Anvil with 14 processors and what is used there, which it says every 20 seconds, as a receiver does. */
function said(facts: (second: number) => Readonly<Record<string, Its>>, settings = setting({}, { leaveCores: 0 }), away = 0) {
  const queue = hand(settings);
  queue.begins(...Object.keys(facts(0)));
  if (away > 0) { for (const name of Object.keys(facts(0))) queue.says(name, { cores: 14, processors: 14, outside_cores: 0 }); queue.pass(away); }
  let second = 0;
  const say = () => { for (const [name, one] of Object.entries(facts(second))) queue.says(name, { cores: 14, processors: 14, ...one }); };
  say();
  return Object.assign(queue, {
    until(to: number) { while (second < to) { second += 20; queue.pass(20); say(); } },
    /** The cores that the queue takes for used by work that is no job, on all with this processor. */
    beside() {
      const view = viewOf(queue.state, { now: 0, awake: queue.awake, key: '' as Fresh }, settings);
      const [first] = view.line.computers;
      assert.ok(first);
      return usesOf(view, first).uses;
    },
  });
}
test('work beside the jobs that has ended gives its cores back after two minutes, and a new peak counts slowly again', () => {
  const queue = said((at) => ({ Anvil: { outside_cores: at <= 600 || (at > 900 && at <= 940) ? 11 : 3 } }));
  queue.until(600);
  assert.equal(queue.beside(), 11);
  queue.until(700);
  assert.ok(queue.beside() >= 8, 'after a minute and a half it may still be a pause');
  queue.until(740);
  assert.equal(queue.beside(), 3);
  queue.until(940);
  assert.ok(queue.beside() <= 6, 'five minutes after the work a short peak does not bring it back');
});
test('work that comes back after a pause finds as many cores as if no pause had been seen', () => {
  for (const [works, rests] of [[75, 75], [240, 70], [300, 130]] as const) {
    const queue = said((at) => ({ Anvil: { outside_cores: at % (works + rests) < works ? 11 : 0 } }));
    let average = 11;
    for (let at = 20; at < 3000; at += 20) {
      queue.until(at);
      const works_now = at % (works + rests) < works;
      average += ((works_now ? 11 : 0) - average) * (1 - Math.exp(-20 / 180));
      if (works_now) assert.equal(queue.beside(), Math.round(average), `${works} and ${rests}, ${at}`);
    }
  }
});
test('a dip between two peaks gives no cores', () => {
  const queue = said((at) => ({ Anvil: { outside_cores: at % 80 === 40 ? 0 : 11 } }));
  for (let at = 20; at < 1200; at += 20) { queue.until(at); assert.ok(queue.beside() >= 8, `${at}: ${queue.beside()}`); }
});
test('what a computer used while it was switched on counts for no longer than two minutes after that', () => {
  // It was away for ten hours, and starts for two minutes.
  const queue = said((at) => ({ Anvil: { outside_cores: at < 120 ? 11 : 4 } }), setting({}, { leaveCores: 0 }), 36_000);
  assert.equal(queue.beside(), 11, 'the first word after a long silence is all that anybody knows');
  queue.until(100);
  assert.equal(queue.beside(), 11);
  queue.until(240);
  assert.equal(queue.beside(), 4);
});
const lasts = (cores: number, seconds: number) => ({ typed_on: 'Anvil', may_go: ['Anvil'], measured: { cores, memory_mb: null, seconds } });
/** Anvil with 14 cores, and three jobs of one project that go on. */
function threeOn(outside: number, cores: number) {
  const queue = place({ Anvil: { cores: 14, outside_cores: outside } });
  for (const mark of ['a', 'b', 'c']) { queue.hands(mark, { ...lasts(cores, 36_000), command: mark }); queue.starts(mark); }
  return queue;
}
test('while somebody works on and off, no job begins on fewer cores and none beyond the limit of its project in a pause', () => {
  const [works, rests] = [{ Anvil: { cores: 14, outside_cores: 11 } }, { Anvil: { cores: 14, outside_cores: 0 } }];
  for (const [what, asks] of [['one more of the project', lasts(1, 60)], ['one that begins on fewer', { ...lasts(10, 600), project: 'brook/harbour' }]] as const) {
    const queue = threeOn(11, 1);
    queue.hands('d', { ...asks, command: 'd' });
    for (let round = 0; round < 8; round += 1) for (const its of [rests, works]) { queue.goes(4 / 3, its); assert.equal(queue.on('d'), null, `${what}, round ${round}`); }
    queue.goes(13 / 6, rests);
    assert.equal(queue.on('d'), 'Anvil', `${what}: the work is over`);
  }
});
test('beside work that goes on steadily one project still fills a computer, and a wide job still begins on fewer cores', () => {
  const queue = threeOn(5, 1);
  queue.goes(10);
  for (const mark of ['d', 'e', 'f', 'g', 'h', 'i', 'j']) { queue.hands(mark, { ...lasts(1, 60), command: mark }); if (queue.on(mark)) queue.starts(mark); }
  assert.deepEqual([queue.on('i'), queue.on('j')], ['Anvil', null], '14 cores less 5 are 9 jobs');
  const wide = threeOn(5, 1);
  wide.goes(10);
  wide.hands('wide', { ...lasts(8, 600), command: 'wide', project: 'brook/harbour' });
  assert.equal(wide.runOf('wide').cores, 6);
});
test('that jobs in a virtual machine have just begun is no work of the computer around it, for these two rules either', () => {
  const desk = { group: { name: called('Desk'), cores: 14, alone: called('Heron') } };
  const queue = hand(setting({}, { leaveCores: 0 }));
  queue.begins('Heron', 'Anvil');
  const used = { Heron: 0, Anvil: 0 };
  // The two speak in turn, each every 20 seconds, and say the mean since their last word. Somebody works with 2 cores.
  let second = 0;
  const goes = (seconds: number) => {
    for (const to = second + seconds; second < to;) {
      second += 10; queue.pass(10);
      const jobs = queue.state.jobs.reduce((sum, { run }) => sum + (run?.begun != null ? run.cores : 0), 0);
      used.Heron += jobs * 10; used.Anvil += jobs * 10;
      const who = second % 20 === 0 ? 'Heron' : 'Anvil';
      const mean = used[who] / 20; used[who] = 0;
      const there = queue.state.jobs.flatMap(({ asks, run }) => run?.begun != null && who === 'Anvil' ? [queue.there(asks.mark)] : []);
      queue.says(who, who === 'Heron' ? { ...desk, system: 'macos', cores: 14, processors: 14, memory_mb: 49_152, outside_cores: 2 + mean, inside_cores: mean, used_cores: 2 + mean } : { ...desk, cores: 14, processors: 14, memory_mb: 24_576, outside_cores: 0, used_cores: mean }, there);
    }
  };
  goes(200);
  for (const mark of ['a', 'b', 'c']) { queue.hands(mark, { ...lasts(3, 36_000), command: mark }); queue.starts(mark); goes(50); }
  queue.hands('d', { ...lasts(3, 60), command: 'd' });
  assert.equal(queue.on('d'), 'Anvil', '14 cores less 2 and 9 leave 3');
});
const [AROUND, INSIDE] = [{ system: 'macos' as const, memory_mb: 49_152 }, { memory_mb: 24_576 }];
const TWO = { group: { name: called('Desk'), cores: 14, alone: called('Heron') } };
test('what a virtual machine used before it was first heard does not stay with the computer around it', () => {
  // Both start for 100 seconds. Skiff speaks when that is over.
  const queue = said((at) => ({ Heron: { ...TWO, ...AROUND, outside_cores: at < 100 ? 11 : 4, inside_cores: at < 100 ? 7 : 0, used_cores: at < 100 ? 11 : 4 }, ...(at >= 100 || at === 0) && { Skiff: { ...TWO, ...INSIDE, outside_cores: 0, used_cores: 0 } } }));
  queue.until(240);
  assert.equal(queue.beside(), 4);
});
test('the jobs in a virtual machine are no work of the computer around it, also when the averages of the two are not equally long', () => {
  const some = new Map([[called('Heron'), { outsideMinutes: 1 }]]);
  const queue = said((at) => { const jobs = at > 300 ? 6 : 0; return { Heron: { ...TWO, ...AROUND, outside_cores: 3 + jobs, inside_cores: jobs, used_cores: 3 + jobs }, Skiff: { ...TWO, ...INSIDE, outside_cores: 0, used_cores: jobs } }; }, setting({ some }, { leaveCores: 0 }));
  for (let at = 300; at < 900; at += 20) { queue.until(at); assert.equal(queue.beside(), 3, `${at}`); }
});

test('a pause between two words counts for as long as it was', () => {
  const queue = place({ Anvil: { cores: 8, outside_cores: 0 } });
  queue.goes(1);
  queue.pass(40);
  queue.says('Anvil', { cores: 8, outside_cores: 8 });
  const once = queue.state.computers[0]?.outside.cores ?? 0;
  assert.ok(Math.abs(once - 8 * (1 - Math.exp(-50 / 300))) < 1.1 && once > 0.9, `${once}`);
});

test('a job as wide as the computer is not kept waiting for ever by work that never stops', () => {
  const queue = place({ Anvil: { cores: 8, outside_cores: 2 } });
  queue.hands('wide', takes(8));
  assert.deepEqual([queue.on('wide'), queue.runOf('wide').cores], ['Anvil', 6]);
  const heavy = place({ Anvil: { cores: 8, outside_cores: 6 } });
  heavy.hands('wide', takes(8));
  assert.deepEqual(heavy.why('wide'), { on: 'Anvil', why: 'busy-beside', free: 2, needs: 4, uses: 6, of: 8, spare: 0 }, 'on less than half of its cores it would only be slow');
});

test('after an hour a job begins with what is free, is told so, and gets more time', () => {
  const queue = place({ Anvil: { cores: 8, outside_cores: 6 } });
  queue.hands('wide', takes(8));
  queue.goes(59);
  assert.equal(queue.why('wide')?.why, 'busy-beside');
  queue.goes(2);
  const { cores, wants, told } = queue.runOf('wide');
  assert.deepEqual([cores, wants, told], [2, 8, 2], 'it takes no core of the other work');
  const start = queue.stands('Anvil').find(({ tell }) => tell === 'start');
  assert.ok(start?.tell === 'start' && start.cores === 2 && start.told === 2 && start.minutes === 120 && start.quiet_minutes === 20);
  const begun = () => queue.stands('Anvil').flatMap((tell) => tell.tell === 'begun' ? [tell.fewer] : []);
  queue.starts('wide');
  assert.deepEqual(begun(), [{ cores: 2, usual_cores: 8, minutes: 120, usual_minutes: 30 }]);
  // Nobody learns from one that was silent either, so it goes on speaking.
  queue.goes(4);
  queue.ends('wide', undefined, { core_seconds: 480, memory_mb: 500 });
  assert.deepEqual(queue.state.known.map(({ cores, given, seconds }) => [cores, given, seconds]), [[[], [], []]], 'what it used is not what the command takes');
  queue.goes(40, { Anvil: { cores: 8, outside_cores: 0 } });
  queue.hands('again', takes(8)); queue.starts('again');
  assert.deepEqual(begun(), [null], 'one with its usual cores hears nothing of it');
});

test('no job waits for ever: beside work that takes the whole computer the old one begins alone, on one core', () => {
  const queue = place({ Anvil: { cores: 8, outside_cores: 9 } });
  queue.hands('a', takes(4)); queue.hands('b', takes(4)); queue.hands('c', takes(1));
  queue.goes(59);
  assert.deepEqual([queue.on('a'), queue.on('b'), queue.on('c')], [null, null, null]);
  queue.goes(3);
  assert.deepEqual([queue.on('a'), queue.runOf('a').cores, queue.on('b'), queue.on('c')], ['Anvil', 1, null, null], 'and only one of them');
});

test('an old job for the computer where somebody works gets its turn before new ones of the others with its processor', () => {
  const desk = { group: { name: called('Desk'), cores: 8, alone: called('Heron') } };
  const linux = { typed_on: 'Heron', may_go: ['Heron'], measured: { cores: 2, memory_mb: null, seconds: 300 } };
  // In the second row nothing is left on its own computer, while the others with that processor still have room and are never empty.
  for (const [own, outside] of [[8, 5], [4, 4]] as const) {
    const queue = place({ Anvil: { system: 'macos', cores: own, outside_cores: outside, ...desk }, Heron: { cores: 8, outside_cores: 0, ...desk } });
    queue.hands('old', { ...takes(8), system: 'macos' });
    for (let nth = 0; nth < 30; nth += 1) {
      queue.hands(`l${nth}`, { ...linux, command: `npm run part${nth}`, project: `brook/part${nth}` });
      queue.goes(1);
      if (nth > 0 && queue.on(`l${nth - 1}`)) queue.ends(`l${nth - 1}`);
      if (queue.on(`l${nth}`) && !queue.runOf(`l${nth}`).heard) queue.starts(`l${nth}`);
      queue.goes(1);
    }
    assert.equal(queue.on('old'), 'Anvil', `${own} cores`);
  }
});

test('an old job that lacks a core beside other work gets it before new ones, which would never leave it that one', () => {
  const queue = place({ Anvil: { cores: 8, outside_cores: 4 } });
  const begins = (nth: number) => {
    queue.hands(`${nth}`, { ...takes(1), measured: { cores: 1, memory_mb: null, seconds: null }, command: `part ${nth}`, project: `brook/part${nth}` });
    if (queue.on(`${nth}`)) queue.starts(`${nth}`);
  };
  begins(0); begins(1);
  // Old enough it begins with half of its cores, and here one of these lacks.
  queue.hands('old', takes(6));
  assert.equal(queue.why('old')?.why, 'busy-beside');
  // A new one comes before one of those that run ends, so two always run.
  for (let nth = 2; nth < 12; nth += 1) { queue.goes(4); begins(nth); if (queue.on(`${nth - 2}`)) queue.ends(`${nth - 2}`); }
  assert.equal(queue.on('old'), 'Anvil');
});

test('those that share a processor count what each of them says, once', () => {
  const desk = { group: { name: called('Desk'), cores: 10, alone: called('Heron') } };
  const queue = place({ Anvil: { cores: 8, outside_cores: 2, ...desk }, Heron: { system: 'macos', cores: 8, outside_cores: 3, ...desk } });
  queue.hands('a', takes(5)); queue.hands('b', takes(1));
  assert.equal(queue.on('a'), 'Anvil');
  assert.deepEqual(queue.why('b'), { on: 'Anvil', why: 'busy-beside', free: 0, needs: 1, uses: 5, of: 10, spare: 0 });
  // The spare is for one person at one desk, however many computers stand on it.
  const spare = place({ Anvil: { cores: 10, outside_cores: 1, ...desk }, Heron: { system: 'macos', cores: 10, outside_cores: 1, ...desk } }, setting({}, { leaveCores: 1 }));
  spare.hands('a', takes(6)); spare.hands('b', takes(1)); spare.hands('c', takes(1));
  assert.deepEqual([spare.on('a'), spare.on('b'), spare.why('c')], ['Anvil', 'Anvil', { on: 'Anvil', why: 'busy-beside', free: 0, needs: 1, uses: 2, of: 10, spare: 1 }]);
  const none = place({ Anvil: { cores: 8, outside_cores: 9 } }, setting({}, { leaveCores: 2 }));
  none.hands('a', takes(1));
  assert.deepEqual(none.why('a'), { on: 'Anvil', why: 'busy-beside', free: 0, needs: 1, uses: 9, of: 8, spare: 0 }, 'nothing stays free where everything is used');
});

test('one that is not heard any more takes nothing from the others of its group', () => {
  const desk = { group: { name: called('Desk'), cores: 8, alone: called('Anvil') } };
  const queue = place({ Anvil: { cores: 8, outside_cores: 0, ...desk }, Heron: { system: 'macos', cores: 8, outside_cores: 6, ...desk } });
  queue.hands('a', takes(6));
  assert.equal(queue.why('a')?.why, 'busy-beside');
  queue.goes(3, { Anvil: { cores: 8, outside_cores: 0, ...desk } });
  assert.deepEqual([queue.on('a'), queue.why('a')], ['Anvil', undefined]);
});

test('memory counts the same way, and nothing said takes nothing off', () => {
  const queue = place({ Anvil: { cores: 8, memory_mb: 16_000, outside_cores: 0, outside_memory_mb: 7_400 } });
  queue.hands('a', takes(1, 4_000)); queue.hands('b', takes(1, 4_000));
  assert.deepEqual([queue.on('a'), queue.on('b'), queue.why('b')?.why], ['Anvil', null, 'short-memory']);
  const quiet = place({ Anvil: { cores: 8, memory_mb: 16_000, outside_cores: null, outside_memory_mb: null } });
  quiet.hands('a', takes(4, 8_000)); quiet.hands('b', takes(4, 7_000));
  assert.deepEqual([quiet.on('a'), quiet.on('b')], ['Anvil', 'Anvil']);
});

test('without free memory no job begins, however long it waits, and what others need less of goes first', () => {
  const queue = place({ Anvil: { cores: 8, memory_mb: 16_000, outside_memory_mb: 9_400 } });
  queue.hands('big', takes(2, 6_000));
  queue.goes(60);
  assert.deepEqual(queue.why('big'), { on: 'Anvil', why: 'short-memory', free_mb: 5_576, needs_mb: 6_000, kept_mb: null }, 'not even alone there, and with a spare of 1 GB, as it has waited for long');
  queue.hands('small', takes(8, 2_000));
  assert.equal(queue.on('small'), 'Anvil', 'nothing is kept for one that work outside of the jobs keeps waiting');
  queue.ends('small');
  queue.goes(30, { Anvil: { cores: 8, memory_mb: 16_000, outside_memory_mb: 7_400 } });
  assert.equal(queue.on('big'), 'Anvil');
});

test('the memory that other jobs hold is kept for the one that has waited for long', () => {
  const queue = place({ Anvil: { cores: 8, memory_mb: 16_000 } });
  queue.hands('a', takes(1, 9_000)); queue.starts('a');
  queue.hands('big', takes(1, 10_000));
  queue.goes(31);
  queue.hands('small', { ...takes(1, 3_000), measured: { cores: 1, memory_mb: 3_000, seconds: 900 } });
  assert.deepEqual([queue.why('big')?.why, queue.why('small')?.why], ['short-memory', 'kept-for-another']);
  queue.ends('a');
  assert.equal(queue.on('big'), 'Anvil');
});

test('what a job said of its earlier runs counts for fourteen days, as what the queue knows of a command', () => {
  const queue = place({ Anvil: { cores: 8, memory_mb: 16_000, outside_memory_mb: 9_400 } });
  queue.hands('big', { ...takes(2, 6_000), may_go: 'home' });
  for (const [days, on] of [[13, null], [1, 'Anvil']] as const) { queue.pass(days * 86_400); queue.goes(1); assert.equal(queue.on('big'), on, `${days}`); }
});

/** One large run under an entry stands for all whose own words are new: known here, or said by the computer where a job stays at home. */
const LARGE = { project: called('brook/tidebook'), command: 'npm test *' as never, arm: false, at: 1_000_000_000, seconds: [900], red_seconds: [], cores: [1], given: [2], memory_mb: [12_000] };
const GUESSES = {
  'by its entry': { typed_on: 'Anvil', may_go: ['Anvil'], command: 'npm test src/a.test.ts', entry: 'npm test *' as never },
  'at home': { typed_on: 'Anvil', may_go: 'home', command: 'npm test src/a.test.ts', measured: { cores: 1, memory_mb: 12_000, seconds: 900, guess: true } },
} as const;
test('memory that only an entry suggests holds a job back beside others alone, and not when it has waited for long', () => {
  const mac = { cores: 8, memory_mb: 16_000, outside_memory_mb: 3_400 };
  for (const [what, guessed] of Object.entries(GUESSES)) {
    const alone = place({ Anvil: mac }, EXACT, { known: [LARGE] });
    alone.hands('new', guessed);
    assert.equal(alone.on('new'), 'Anvil', `${what}: nothing runs there`);
    const queue = place({ Anvil: mac }, EXACT, { known: [LARGE] });
    queue.hands('other', { ...takes(1, 2_000), command: 'other' }); queue.starts('other');
    queue.hands('new', guessed);
    queue.hands('sure', { ...takes(1, 10_000), command: 'sure' });
    assert.deepEqual(queue.why('new'), { on: 'Anvil', why: 'short-memory', free_mb: 9_000, needs_mb: 12_000, kept_mb: null }, what);
    queue.goes(29);
    assert.equal(queue.on('new'), null, what);
    queue.goes(2);
    assert.deepEqual([queue.on('new'), queue.on('sure')], ['Anvil', null], `${what}: what was measured is needed however long it takes`);
  }
});
const NOBODY_KNOWS = { typed_on: 'Anvil', may_go: ['Anvil'] };
const unknown = (command: string, more: object = {}) => ({ ...NOBODY_KNOWS, command, ...more });
const known = (command: string, memory_mb: number, more: object = {}) => ({ ...takes(1, memory_mb), command, ...more });
/** With the tuning that everybody has. It speaks every ten seconds, and so does `uses` of what each run holds. */
const usual = (first: Readonly<Record<string, Its>>, start: Partial<Line> = {}) => {
  const queue = place(first, setting({}), start);
  const begins = (mark: string, asks: Parameters<typeof queue.hands>[1], memory_mb = 100) => { queue.uses[mark] = { memory_mb }; queue.hands(mark, asks); assert.ok(queue.on(mark), mark); queue.starts(mark); };
  return Object.assign(queue, { begins });
};
const LAPTOP = { cores: 8, memory_mb: 16_000, outside_memory_mb: 10_304 };
test('several commands of which nobody knows the memory do not start into the same free memory: each counts with 2 GB for about a minute', () => {
  const three = () => { const queue = place({ Anvil: { cores: 8, memory_mb: 16_000, outside_memory_mb: 9_400 } }); for (const mark of ['a', 'b', 'c']) { queue.uses[mark] = { memory_mb: 100 }; queue.hands(mark, unknown(mark)); if (queue.on(mark)) queue.starts(mark); } return queue; };
  const queue = three();
  assert.deepEqual([queue.on('a'), queue.on('b'), queue.on('c')], ['Anvil', 'Anvil', null]);
  assert.deepEqual(queue.why('c'), { on: 'Anvil', why: 'short-memory', free_mb: 5_000 - 2 * 2_048, needs_mb: null, kept_mb: null }, 'nobody says what it needs, because nobody knows');
  queue.goes(0.5);
  assert.equal(queue.on('c'), null);
  queue.goes(0.5);
  assert.equal(queue.on('c'), 'Anvil', 'the others were measured for a minute');
});
test('what a command that has just begun holds counts when that is more than 2 GB', () => {
  const queue = usual({ Anvil: LAPTOP });
  queue.begins('a', unknown('a'), 3_000);
  queue.goes(0.2);
  queue.hands('b', known('b', 1_200));
  assert.deepEqual(queue.why('b'), { on: 'Anvil', why: 'short-memory', free_mb: 4_096 - 3_000, needs_mb: 1_200, kept_mb: null });
});
test('a job that somebody knows waits for a guess for a minute or two at most, also while new unknown ones go on coming', () => {
  const small = usual({ Anvil: { cores: 4, memory_mb: 4_096, outside_memory_mb: 1_214 } });
  small.begins('a', unknown('a', { runs: 'asked', no_job: true }));
  small.hands('b', known('b', 900));
  small.goes(1);
  assert.equal(small.on('b'), 'Anvil');
  const mac = usual({ Anvil: { ...LAPTOP, outside_memory_mb: 12_352 } });
  mac.begins('a', unknown('a', { landing: true }));
  for (const mark of ['b', 'c']) mac.hands(mark, known(mark, 100));
  mac.goes(1);
  assert.deepEqual([mac.on('b'), mac.on('c')], ['Anvil', 'Anvil']);

  const busy = usual({ Anvil: { ...LAPTOP, outside_memory_mb: 9_840 } });
  busy.begins('n0', unknown('n0', { project: 'brook/harbour' }));
  busy.hands('b', known('b', 3_000));
  assert.equal(busy.on('b'), null);
  for (let nth = 1; nth < 5; nth += 1) { busy.goes(0.5); if (busy.on('b') === null) busy.begins(`n${nth}`, unknown(`n${nth}`, { project: `brook/part${nth}` })); }
  assert.equal(busy.on('b'), 'Anvil');
});
test('one that takes long to begin counts for a minute, and once more when it begins', () => {
  const queue = usual({ Anvil: { ...LAPTOP, outside_memory_mb: 12_352 } });
  queue.hands('a', unknown('a'));
  queue.goes(1);
  queue.hands('b', known('b', 500));
  assert.equal(queue.on('b'), 'Anvil');
  queue.starts('a');
  queue.hands('c', known('c', 600));
  assert.equal(queue.why('c')?.why, 'short-memory');
  queue.goes(1);
  assert.equal(queue.on('c'), 'Anvil');
});
const DESK_OF_TWO = { group: { name: called('Desk'), cores: 8, alone: called('Heron') } };
test('what nobody knows of a computer that is switched off keeps nothing from the others of its group', () => {
  const heron = { ...DESK_OF_TWO, system: 'macos' as const, cores: 8, memory_mb: 16_384, outside_memory_mb: 2_886 };
  const queue = usual({ Anvil: { ...DESK_OF_TWO, cores: 8, memory_mb: 8_192, outside_memory_mb: 0 }, Heron: heron });
  queue.begins('a', unknown('a', { runs: 'asked', no_job: true }));
  queue.goes(2, { Heron: heron });
  queue.hands('b', { ...known('b', 11_264), typed_on: 'Heron', may_go: ['Heron'] });
  assert.equal(queue.on('b'), 'Heron');
});
test('an unknown job waits beside others until 2 GB are free, however long these have run, and no longer than half an hour', () => {
  const heron = { ...DESK_OF_TWO, system: 'macos' as const, cores: 8, memory_mb: 32_768, outside_memory_mb: 4_096 };
  const beside = (free: number) => {
    const queue = usual({ Anvil: { ...DESK_OF_TWO, cores: 8, memory_mb: 5_000, memory_free_mb: 500 + free }, Heron: heron });
    queue.begins('a', unknown('a', { typed_on: 'Heron', may_go: ['Heron'] }));
    queue.goes(2);
    queue.hands('b', unknown('b'));
    return queue;
  };
  assert.equal(beside(2_048).on('b'), 'Anvil');
  const queue = beside(2_047);
  assert.deepEqual(queue.why('b'), { on: 'Anvil', why: 'short-memory', free_mb: 2_047, needs_mb: null, kept_mb: null });
  queue.goes(29);
  assert.equal(queue.on('b'), null);
  queue.goes(2);
  assert.equal(queue.on('b'), 'Anvil');
});
test('a guess never makes a job give up that starts now or not at all', () => {
  for (const [what, first, asks] of [
    ['beside a known one', known('a', 300), unknown('b')], ['beside one that has just begun', unknown('a'), unknown('b')],
    ['with a guess from its entry', known('a', 300), unknown('b', { entry: 'npm test *' })],
  ] as const) {
    const queue = usual({ Anvil: { ...LAPTOP, outside_memory_mb: 12_557 } }, { known: [LARGE] });
    queue.begins('a', first);
    queue.hands('b', { ...asks, now: true });
    assert.equal(queue.on('b'), 'Anvil', what);
  }
});
test('no computer is kept for a landing that waits for a guess alone', () => {
  for (const [what, first, landing] of [['nobody knows it', unknown('a'), unknown('l')], ['its entry suggests it', known('a', 300), unknown('l', { entry: 'npm test *' })]] as const) {
    const queue = usual({ Anvil: LAPTOP }, { known: [LARGE] });
    queue.begins('a', first, 2_500); queue.goes(0.2);
    queue.hands('l', { ...landing, landing: true });
    assert.equal(queue.why('l')?.why, 'short-memory', what);
    queue.hands('b', known('b', 200, { measured: { cores: 1, memory_mb: 200, seconds: 900 } }));
    assert.equal(queue.on('b'), 'Anvil', what);
  }
});
test('after a minute what a run holds counts, and not what its entry suggested', () => {
  const queue = usual({ Anvil: LAPTOP }, { known: [{ ...LARGE, memory_mb: [4_000] }] });
  queue.begins('a', unknown('a', { entry: 'npm test *' }));
  queue.hands('b', known('b', 1_000));
  assert.equal(queue.why('b')?.why, 'short-memory');
  queue.goes(1);
  assert.equal(queue.on('b'), 'Anvil');
});
test('a job that has just begun has the memory of its earlier runs set aside, and one that takes more has that', () => {
  const queue = hand(EXACT);
  queue.begins('Anvil');
  const says = (free: number, used: number) => queue.says('Anvil', { cores: 8, memory_mb: 16_000, memory_free_mb: free }, queue.state.jobs.flatMap(({ asks, run }) => run?.heard && !run.gone ? [queue.there(asks.mark, { memory_mb: used })] : []));
  says(12_000, 0);
  queue.hands('a', takes(1, 8_000)); queue.starts('a');
  says(11_500, 500);
  queue.hands('b', takes(1, 5_000));
  assert.equal(queue.on('b'), null, '7,500 of what is free belong to the first one');
  says(5_600, 8_000);
  queue.hands('c', takes(1, 3_900));
  assert.equal(queue.on('c'), 'Anvil', 'and it holds nothing any more when it has filled it');
  const grows = place({ Anvil: { cores: 8, memory_mb: 16_000 } });
  grows.hands('a', takes(1, 2_000)); grows.starts('a');
  grows.says('Anvil', { cores: 8, memory_mb: 16_000, memory_free_mb: null }, [grows.there('a', { memory_mb: 12_000 })]);
  grows.hands('b', takes(1, 5_000));
  assert.equal(grows.why('b')?.why, 'short-memory');
});

const ON_HERON = { group: { name: called('Desk'), cores: 8, alone: called('Heron') } };
const [GB, FREE] = [1024, 32 * 1024];
/** Heron has 40 GB, of which 8 are in use and 4 stay free, and Anvil is a virtual machine on it. The program of the person has taken `held` of its 27. */
const beside = (held: number | null, spoken = true) => ({
  Anvil: { ...ON_HERON, cores: 8, memory_mb: 16 * GB, memory_free_mb: 15 * GB, outside_memory_mb: 0 },
  Heron: { ...ON_HERON, system: 'macos' as const, cores: 8, memory_mb: 40 * GB, outside_memory_mb: (8 + (held ?? 0)) * GB, memory_free_mb: FREE - (held ?? 0) * GB, ...held !== null && spoken && { kept_memory: { will_mb: (27 - held) * GB, held_mb: held * GB } } },
});
test('what a program of the person will still take is set aside at once, for all that share its memory, and what runs goes on', () => {
  const queue = place(beside(null));
  queue.hands('runs', takes(1, 2 * GB)); queue.starts('runs');
  queue.goes(1, beside(0));
  queue.hands('large', takes(1, 6 * GB)); queue.hands('unknown', takes(1));
  assert.deepEqual([queue.on('runs'), queue.on('large'), queue.on('unknown')], ['Anvil', null, null], 'of 28 GB 27 are for the program and 2 for the job that runs');
  assert.deepEqual(queue.why('large'), { on: 'Anvil', why: 'short-memory', free_mb: 0, needs_mb: 6 * GB, kept_mb: 27 * GB });
  queue.ends('runs');
  queue.hands('small', takes(1, 900));
  assert.deepEqual([queue.on('unknown'), queue.why('small')?.why], ['Anvil', 'short-memory'], 'nothing ran there, so the unknown one begins, and 2 GB are set aside for it until it was measured');
  queue.starts('unknown'); queue.goes(1);
  assert.equal(queue.on('small'), 'Anvil', 'a job that fits beside it begins');
  for (const held of [10, 27]) { queue.goes(1, beside(held)); assert.equal(queue.why('large')?.why === 'short-memory' && (queue.why('large') as { kept_mb: unknown }).kept_mb, 27 * GB, `it holds ${held} GB, and nothing counts twice`); }
  queue.goes(20, beside(null));
  assert.equal(queue.on('large'), 'Anvil');
});
test('a receiver that says nothing of such a program has nothing set aside, and one that lacks the memory anyway does not blame it', () => {
  const older = place(beside(0, false));
  older.hands('large', takes(1, 6 * GB));
  assert.equal(older.on('large'), 'Anvil');
  const queue = place(beside(2));
  queue.hands('huge', takes(1, 15.5 * GB));
  assert.deepEqual(queue.why('huge'), { on: 'Anvil', why: 'short-memory', free_mb: 4 * GB, needs_mb: 15.5 * GB, kept_mb: null });
});
test('a job that stays at home says all that it needs, also while a program of the person takes the memory', () => {
  for (const held of [0, 12, 27]) {
    const queue = place(beside(held));
    const view = viewOf(queue.state, { now: 0, awake: queue.state.awake, key: '' as Fresh }, EXACT);
    const heron = view.line.computers.find(({ name }) => name === 'Heron');
    assert.ok(heron);
    assert.equal(memoryLeft(view, heron, 'now', true), GB, `${held}`);
    const known = { ...queue.state, known: [{ project: called('brook/tidebook'), command: 'npm test' as never, arm: false, at: 0, seconds: [60], red_seconds: [], cores: [1], given: [1], memory_mb: [10 * GB] }] };
    const asks = { project: 'brook/tidebook', command: 'npm test', needs: { arm: false }, short: false, limits: {} } as never;
    assert.equal(measuredFrom(view.with({ line: known }), asks, heron)?.memory_mb, 10 * GB, `${held}`);
  }
});

const HOURS = 2;
const STEADY: readonly Beside[] = ['Anvil', 'Heron', 'Skiff'].map((on) => ({ on, from: 0, to: HOURS * 3600, cores: 2, memory_mb: 6_000 }));
const HEAVY: readonly Beside[] = ['Anvil', 'Heron'].flatMap((on) => Array.from({ length: HOURS }, (_, hour) => ({ on, from: hour * 3600 + 900, to: hour * 3600 + 1500, cores: 6, memory_mb: 8_000 })));
const BUILDS: readonly Beside[] = ['Anvil', 'Heron'].flatMap((on) => Array.from({ length: HOURS * 6 }, (_, nth) => ({ on, from: nth * 600 + 200, to: nth * 600 + 230, cores: 6, memory_mb: 4_000 })));

test('on days with agents at work, ten heavy minutes and short builds all jobs end, and nothing stands empty', async () => {
  for (const seed of [4, 5]) for (const beside of [STEADY, [...STEADY, ...HEAVY, ...BUILDS]]) {
    const day = await days({ seed, jobs: 50, hours: HOURS, mishaps: {}, beside });
    assert.deepEqual([day.wrong, day.ended.never ?? 0], [[], 0], `seed ${seed}`);
    assert.ok(day.beside > 0);
  }
});

const ON_ONE = { group: { name: called('Desk'), cores: 12, alone: called('Anvil') }, cores: 12, memory_mb: 16_000, memory_free_mb: null };
/** A Mac with two virtual machines on it. Heron is one of them, and nobody hears of the other. */
const MAC: Its = { ...ON_ONE, outside_cores: 6, inside_cores: 5, outside_memory_mb: 9_000, inside_memory_mb: 6_000 };
const MACHINE: Its = { ...ON_ONE, outside_cores: 1, used_cores: 3, outside_memory_mb: 1_000, used_memory_mb: 2_500 };
/** What is used beside the jobs, as a job that wants everything hears it or finds it, and how much memory is left. */
function seen(first: Readonly<Record<string, Its>>, later?: Readonly<Record<string, Its>>) {
  const queue = place(first);
  if (later) queue.goes(3, later);
  queue.hands('wide', takes(12, 0));
  queue.hands('large', takes(1, 15_900));
  const [wide, large] = [queue.why('wide'), queue.why('large')];
  return [wide?.why === 'busy-beside' ? wide.uses : 12 - queue.runOf('wide').cores, large?.why === 'short-memory' ? large.free_mb : large?.why];
}

test('what the machines on a Mac use counts once, and what nobody else tells of stays counted', () => {
  const TABLE: readonly (readonly [what: string, computers: Readonly<Record<string, Its>>, uses: readonly unknown[]])[] = [
    ['one is in the queue and one is not', { Anvil: MAC, Heron: MACHINE }, [4, 6_900]],
    ['it looked and found none', { Anvil: { ...MAC, inside_cores: 0, inside_memory_mb: 0 }, Heron: MACHINE }, [7, 4_976]],
    ['it cannot tell', { Anvil: { ...MAC, inside_cores: null, inside_memory_mb: null }, Heron: MACHINE }, [7, 4_976]],
    ['the machine is of an earlier version', { Anvil: MAC, Heron: { ...MACHINE, used_cores: null, used_memory_mb: null } }, [7, 4_976]],
    ['the machine says that it uses more than the Mac sees of all', { Anvil: MAC, Heron: { ...MACHINE, used_cores: 9, used_memory_mb: 9_900 } }, [2, 10_400]],
    ['both are in no queue', { Anvil: MAC }, [6, 5_400]],
    ['the Mac stands in no group', { Anvil: { ...MAC, group: null }, Heron: { ...MACHINE, group: null } }, [6, 5_400]],
  ];
  for (const [what, computers, uses] of TABLE) assert.deepEqual(seen(computers), uses, what);
  assert.deepEqual(seen({ Anvil: MAC, Heron: MACHINE }, { Anvil: MAC }), [6, 5_400], 'the machine is silent, and the Mac still sees what it uses');
});

test('a job that ends on a machine leaves nothing behind that the Mac would count', () => {
  const busy = { Anvil: { ...MAC, outside_cores: 8, inside_cores: 8 }, Heron: { ...MACHINE, outside_cores: 0, used_cores: 8 } };
  const queue = place(busy);
  queue.goes(30);
  queue.goes(0.2, { Anvil: { ...MAC, outside_cores: 0, inside_cores: 0 }, Heron: { ...MACHINE, outside_cores: 0, used_cores: 0 } });
  queue.hands('wide', takes(12));
  assert.equal(queue.on('wide'), 'Anvil');
});

const TRIO = { group: { name: called('Desk'), cores: 10, alone: called('Heron') }, cores: 10, processors: 14, memory_mb: 48_000, memory_free_mb: null };
/** A Mac on which somebody uses 2 cores, and two machines on it that use 5 and 3. Of these, jobs use 3 and 2. */
const ITSELF: Its = { ...TRIO, system: 'macos', outside_cores: 10, inside_cores: 8, used_cores: 10, outside_memory_mb: 26_000, inside_memory_mb: 20_000, used_memory_mb: 26_000 };
const ONE: Its = { ...TRIO, outside_cores: 2, used_cores: 5, outside_memory_mb: 5_000, used_memory_mb: 13_000 };
const OTHER: Its = { ...TRIO, outside_cores: 1, used_cores: 3, outside_memory_mb: 2_000, used_memory_mb: 7_000 };
test('on a Mac with two machines nothing counts twice, also while one of them is silent', () => {
  const queue = place({ Heron: ITSELF, Anvil: ONE, Skiff: OTHER });
  const on = (cores: number, memory_mb: number, name: string) => ({ typed_on: 'Anvil', may_go: [name], system: 'linux' as const, measured: { cores, memory_mb, seconds: 3600 } });
  queue.hands('a', on(3, 8_000, 'Anvil')); queue.starts('a');
  queue.hands('b', on(2, 5_000, 'Skiff')); queue.starts('b');
  const { on: computer, run } = queue.runOf('b');
  queue.goes(5);
  const beside = () => {
    const view = viewOf(queue.state, { now: queue.awake, awake: queue.awake, key: '' as Fresh }, EXACT);
    return view.line.computers.filter(({ name }) => name === 'Heron').map((mac) => [usesOf(view, mac).uses, memoryLeft(view, mac)]);
  };
  assert.deepEqual(beside(), [[5, 17_200]], '2 on the Mac, 2 and 1 on the machines, and 48 GB less a tenth, 13 for the jobs and 13 for the rest');
  queue.goes(4, { Heron: ITSELF, Anvil: ONE });
  assert.deepEqual(beside(), [[5, 17_200]], 'the jobs of the silent one hold their places, and what they use is no other work');
  queue.move({ what: 'gone', computer, run });
  assert.deepEqual(beside(), [[7, 17_200]], 'without a job there nobody tells what the Mac sees');
});

const DESK = { name: called('Desk'), cores: 10, alone: called('Heron') };
const ONE_MAC = { Heron: { cores: 8, system: 'macos', arm: true, group: DESK }, Skiff: { cores: 8, group: DESK } } as const;
/** Two hours in which a machine that stands in no queue works too, or in which the same is done on the Mac itself. */
const strangerOn = (on: string): readonly Beside[] => [{ on, from: 0, to: 4 * 3600, cores: 3, memory_mb: 4_000 }, { on, from: 3600, to: 2 * 3600, cores: 3, memory_mb: 6_000 }];
test('on days of a Mac with one machine in the queue and one outside it, jobs run as if somebody worked on the Mac itself', async () => {
  for (const seed of [1, 2]) {
    const ask = { seed, jobs: 60, hours: 4, mishaps: {}, computers: ONE_MAC, memory: true };
    const [day, plain] = [await days({ ...ask, beside: strangerOn('Wren'), machines: { Heron: ['Skiff', 'Wren'] } }), await days({ ...ask, beside: strangerOn('Heron') })];
    const waited = ({ waits }: typeof day) => waits.reduce((sum, { seconds }) => sum + seconds, 0) / waits.length;
    assert.deepEqual([day.wrong, day.ended.never ?? 0, day.beside], [[], 0, plain.beside], `seed ${seed}`);
    assert.ok(Math.abs(waited(day) - waited(plain)) <= 0.15 * waited(plain) + 20, `seed ${seed}: ${waited(day)} and ${waited(plain)} seconds`);
  }
});

/** A job on the card of Anvil that uses so many cores, as its computers say it every ten seconds. */
function withCard(first: Readonly<Record<string, Its>>) {
  const queue = hand(EXACT);
  let used = 0;
  const say = (all: Readonly<Record<string, Its>> = first) => {
    for (const [name, its] of Object.entries(all)) queue.says(name, { processors: 10, gpu: true, ...its }, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark, asks.gpu ? { core_seconds: used } : {})] : []));
  };
  queue.begins(...Object.keys(first));
  say();
  queue.hands('card', { gpu: true, typed_on: 'Anvil', may_go: ['Anvil'], command: 'speak' });
  queue.starts('card');
  say();
  return Object.assign(queue, {
    goes(minutes: number, cores: number, all = first) { for (let at = 0; at < minutes * 6; at += 1) { queue.pass(10); used += cores * 10; say(all); } },
    reason(mark: string, on = 'Anvil') {
      const said = queue.stands('Anvil').find((tell) => tell.tell === 'waits' && tell.mark === mark);
      return said?.tell === 'waits' ? said.reasons.find((one) => one.on === on) : undefined;
    },
  });
}

test('the cores that a job on the graphics card uses are given to no other job while it runs', () => {
  const queue = withCard({ Anvil: { cores: 10, outside_cores: 0 } });
  queue.goes(30, 1.6);
  queue.hands('a', takes(8)); queue.starts('a');
  queue.hands('b', takes(1));
  assert.deepEqual([queue.runOf('a').cores, queue.runOf('card').cores], [8, 0]);
  const why = queue.reason('b');
  assert.deepEqual(why?.why === 'cores' && [why.free, why.holds.map(({ cores }) => cores)], [0, [2, 8]]);
  queue.goes(30, 6);
  assert.equal(queue.stands('Anvil').some(({ tell }) => tell === 'end'), false, 'nothing is ended for it');
  queue.ends('card');
  assert.equal(queue.on('b'), 'Anvil', 'they come back at once');
});

test('the others of a group hear what a job on the graphics card uses, also when the queue does not know that job', () => {
  const group = { cores: 10, outside_cores: 0, group: { name: called('Desk'), cores: 10, alone: called('Heron') } };
  const queue = withCard({ Anvil: group, Heron: group });
  queue.goes(30, 4);
  assert.deepEqual(queue.beside('Heron').map(({ cores, gpu }) => [cores, gpu]), [[4, true]]);
  const there = (core_seconds: number) => [{ run: 'r7' as never, mark: 'own' as never, begun: true, cores: 0, alone: false, gpu: true, most_seconds: 900, core_seconds, memory_mb: null }];
  const strange = hand(EXACT);
  strange.begins('Anvil', 'Heron');
  strange.says('Heron', group);
  for (let at = 0; at < 180; at += 1) { strange.pass(10); strange.says('Anvil', { ...group, gpu: true }, there(at * 30)); }
  assert.deepEqual(strange.beside('Heron').map(({ cores }) => cores), [3]);
});

test('after a restart of the queue a job on the graphics card counts at once with what it has used on average', () => {
  const queue = withCard({ Anvil: { cores: 10, outside_cores: 0 } });
  queue.goes(30, 4);
  const again = hand(EXACT, { ...queue.state, computers: queue.state.computers.map((one) => ({ ...one, heard: null, there: [], on_card: [] })) });
  again.pass(5_400);
  again.begins('Anvil');
  again.says('Anvil', { processors: 10, gpu: true, cores: 10, outside_cores: 0 }, [again.there('card', { core_seconds: 28_800 })]);
  again.hands('a', takes(8));
  const [waits] = again.stands('Anvil').filter((tell) => tell.tell === 'waits');
  assert.deepEqual([again.on('a'), waits?.tell === 'waits' && waits.reasons.map((one) => one.why === 'cores' && one.free)], [null, [6]]);
});

test('a short peak of a job on the graphics card changes nothing, also when it has just begun', () => {
  const queue = withCard({ Anvil: { cores: 10, outside_cores: 0 } });
  queue.goes(1 / 6, 8);
  queue.hands('a', takes(10));
  assert.equal(queue.on('a'), 'Anvil');
});

test('a job for the graphics card waits for no cores and gets the same number beside others', () => {
  const queue = place({ Anvil: { cores: 8, gpu: true, outside_cores: 0 } });
  queue.hands('a', takes(8)); queue.starts('a');
  queue.hands('card', { gpu: true, typed_on: 'Anvil', may_go: ['Anvil'] });
  const { cores, wants } = queue.runOf('card');
  assert.deepEqual([queue.on('card'), cores, wants], ['Anvil', 0, 0]);
});

test('on computers with one processor what a job on the graphics card uses counts once, also while its computer is silent', () => {
  const group = { group: { name: called('Desk'), cores: 10, alone: called('Heron') }, cores: 10 };
  const mac: Its = { ...group, system: 'macos', outside_cores: 3, inside_cores: 3, used_cores: 3 };
  const queue = withCard({ Heron: mac, Anvil: { ...group, outside_cores: 0, used_cores: 3 } });
  const { on: computer, run } = queue.runOf('card');
  queue.goes(40, 3);
  const free = () => {
    const view = viewOf(queue.state, { now: queue.awake, awake: queue.awake, key: '' as Fresh }, EXACT);
    return view.line.computers.filter(({ name }) => name === 'Heron').map((one) => [freeOn(view, one), usesOf(view, one).uses]);
  };
  assert.deepEqual(free(), [[7, 0]]);
  queue.goes(4, 3, { Heron: mac });
  assert.deepEqual(free(), [[7, 0]], 'Anvil is silent');
  queue.move({ what: 'gone', computer, run });
  assert.deepEqual(free(), [[7, 3]], 'without the job only the Mac sees it');
});
