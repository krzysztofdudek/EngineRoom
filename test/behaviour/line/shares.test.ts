// A large job in shares: into how many it is cut, whose turn comes between them, and what the whole is at its end.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand } from '../../../sim/things/queued.ts';
import { endedOf } from '../../../src/telling/offers.ts';
import { DEFAULTS, newLine, sharesOf, type Facts, type Handed, type Line, type NoResult, type Result } from '../../../src/line/offers.ts';
import type { CommandWord, CommitNumber } from '../../../src/shared/domain/texts.ts';

type Asks = NonNullable<Parameters<ReturnType<typeof hand>['hands']>[1]>;
const SHARES: NonNullable<Handed['shares']> = { words: '--share {k}/{n}' as CommandWord, most: 10 };
const TREE = 'a'.repeat(40) as CommitNumber;
const GREEN = { how: 'ran', exit: 0 } as const, RED = { how: 'ran', exit: 1 } as const;
const needs = (cores: number, seconds: number, memory_mb: number | null = null) => ({ measured: { cores, memory_mb, seconds } });

/** Invented computers that say every half minute what they have. */
function yard(its: Readonly<Record<string, Partial<Facts>>>, settings = DEFAULTS, start = newLine(null)) {
  const queue = hand(settings, start);
  const away = new Set<string>();
  const says = () => { for (const [name, one] of Object.entries(its)) if (!away.has(name)) queue.says(name, one, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark)] : [])); };
  queue.begins(...Object.keys(its));
  says();
  const shares = (mark: string) => sharesOf(queue.state, queue.job(mark));
  const markOf = (mark: string, k: number) => { const one = shares(mark).find(({ share }) => share?.k === k); if (!one) throw new Error(`no share ${k} of ${mark}`); return one.asks.mark as string; };
  const own = Object.assign(queue, {
    says_all: says, away, shares, markOf,
    waits(minutes: number, every = 30) { for (let left = minutes * 60; left > 0; left -= every) { queue.pass(every); says(); } },
    /** All that have their place begin. */
    allStart() { for (const { asks, run, over } of queue.state.jobs) if (run && !run.begun && !run.end && !over) queue.starts(asks.mark); },
    running: (mark: string) => shares(mark).flatMap(({ run, over, share }) => run && !run.end && !over && share ? [share.k] : []),
    /** A share is over, and what it printed stands with that of the others. */
    over(mark: string, k: number, end: Result | NoResult = GREEN) {
      const share = own.markOf(mark, k);
      if (!queue.job(share).run?.begun) queue.starts(share);
      queue.ends(share, end);
      if ('exit' in end) queue.move({ what: 'gathered', mark: queue.job(mark).asks.mark, k });
    },
  });
  return own;
}
const large = (more: Asks = {}): Asks => ({ command: 'npm run check', shares: SHARES, tree: TREE, ...needs(1, 600), ...more });

// The case of the last day of December: three of ten shares of one check ran on the only computer, each on one core, and whenever one
// ended the next share took its place, while two short jobs of another project waited for hours.
const TYPED = ['in shares', 'as ten jobs typed by hand'] as const;
for (const how of TYPED) test(`another project has its turn after the first part of a large check that ends, ${how}`, () => {
  const queue = yard({ Anvil: { cores: 3 } });
  if (how === 'in shares') { queue.hands('check', large()); queue.hands('seen', large({ tree: 'b'.repeat(40) as CommitNumber, project: 'brook/none', may_go: ['Kettle'] })); }
  else for (let k = 1; k <= 10; k += 1) queue.hands(`check ${k}`, { command: `npm run check -- --share ${k}/10`, tree: TREE, ...needs(1, 3_000) });
  queue.allStart();
  const parts = () => queue.state.jobs.filter(({ asks, over, run }) => asks.command?.startsWith('npm run check -') && asks.project === 'brook/tidebook' && !over && run && !run.end);
  assert.equal(parts().length, 3);
  queue.waits(8);
  for (const mark of ['short 1', 'short 2']) queue.hands(mark, { project: 'brook/other', command: mark, ...needs(1, 120) });
  queue.waits(45);
  assert.deepEqual([queue.on('short 1'), queue.on('short 2')], [null, null]);
  const [first] = parts();
  assert.ok(first);
  queue.ends(first.asks.mark);
  assert.equal([queue.on('short 1'), queue.on('short 2')].filter((on) => on === 'Anvil').length, 1, 'the next place is for the other project');
});

/** Each place is one core on Anvil and Gable. */
const PLACES = { Anvil: { cores: 3 }, Gable: { cores: 3 } } as const;
const commandsOf = (queue: ReturnType<typeof yard>, mark: string) => queue.shares(mark).map(({ asks, number, share }) => [number, asks.command, share?.k, share?.n]);

test('a job in shares is cut when its first place is free, into as many as there are places while nobody knows its work, and all have its number', () => {
  const queue = yard(PLACES);
  queue.hands('check', large());
  assert.equal(queue.job('check').split?.n, 6);
  assert.deepEqual(commandsOf(queue, 'check')[0], ['1', 'npm run check --share {k}/6', 1, 6]);
  assert.deepEqual(queue.shares('check').map(({ run }) => run?.on).sort(), ['Anvil', 'Anvil', 'Anvil', 'Gable', 'Gable', 'Gable']);
  assert.equal(queue.job('check').run, null);
});

test('a share is no smaller than a minute of work, and of two numbers that end at once the smaller one counts', () => {
  for (const [seconds, cores, n] of [[100, 8, 1], [70, 8, 1], [200, 8, 3], [3_000, 8, 8], [3_000, 32, 10]] as const) {
    const queue = yard({ Anvil: { cores, processors: cores + 4, memory_mb: 131_072, memory_free_mb: 120_000 } });
    // It was run as a whole first, for all of its work and the 20 seconds that a share is thought to cost.
    queue.hands('whole', { command: 'npm run check', ...needs(1, seconds) });
    queue.starts('whole'); queue.pass(seconds + 20); queue.says_all(); queue.ends('whole', GREEN, { core_seconds: seconds * 0.7, memory_mb: 500 }); queue.waits(4);
    queue.hands('check', large());
    assert.equal(queue.job('check').split?.n ?? 1, n, `${seconds} s on ${cores} cores`);
  }
});

/** What the line knows of the command once it has run as a whole, with so many seconds of work on so many cores. */
const ranFor = (seconds: number, cores = 1, used = 0.7): Line => ({ ...newLine(null), known: [{ project: called('brook/tidebook'), command: 'npm run check' as CommandWord, arm: false, at: 1_000_000_000, seconds: [seconds + 20], red_seconds: [], cores: [cores * used], given: [cores], memory_mb: [500] }] });

test('a job that finds one free place is cut for those that come free while it runs, and its shares take them', () => {
  // One that has used all of its cores is tried on twice as many, and neither the whole nor a share waits for those.
  for (const [seconds, used] of [[3_000, 0.7], [3_000, 1]] as const) {
    const queue = yard(PLACES, DEFAULTS, ranFor(seconds, 1, used));
    for (let nth = 0; nth < 5; nth += 1) queue.hands(`other ${nth}`, { project: nth % 2 ? 'brook/other' : 'brook/third', command: `other ${nth}`, limits: { minutes: 600, quiet_minutes: null }, ...needs(1, 30) });
    queue.allStart();
    // They are late, so nobody knows any more when they end.
    queue.waits(2);
    queue.hands('check', large());
    assert.deepEqual([queue.job('check').split?.n, queue.running('check').length], [6, 1], `${seconds}`);
    for (let nth = 0; nth < 5; nth += 1) queue.ends(`other ${nth}`);
    queue.waits(1);
    assert.equal(queue.running('check').length, 6, `${seconds}`);
  }
});

test('when no other place comes free the shares cost at most a tenth of the time, and never more than two minutes', () => {
  for (const [seconds, n] of [[150, 1], [600, 4], [1_000, 6], [3_000, 7]] as const) {
    const queue = yard({ Anvil: { cores: 1 }, ...Object.fromEntries(['Gable', 'Skiff', 'Kettle'].map((name) => [name, { cores: 3 }])) }, DEFAULTS, ranFor(seconds));
    for (let nth = 0; nth < 9; nth += 1) queue.hands(`other ${nth}`, { project: `brook/other${nth}`, command: `other ${nth}`, may_go: ['Gable', 'Skiff', 'Kettle'], limits: { minutes: 600, quiet_minutes: null }, ...needs(1, 30) });
    queue.allStart(); queue.waits(2);
    queue.hands('check', large());
    assert.equal(queue.job('check').split?.n ?? 1, n, `${seconds} s`);
    // Each share costs 20 seconds, and a whole job has cost them once.
    assert.ok((n - 1) * 20 <= Math.min(120, (seconds + 20) / 10), `${seconds} s`);
  }
});

test('where a job would begin on half of its cores, because it is over sooner so, its first share does too', () => {
  const queue = yard({ Anvil: { cores: 2 }, Gable: { cores: 4 } }, DEFAULTS, ranFor(1_200, 2));
  for (const [mark, cores, on] of [['long', 1, 'Anvil'], ['wide', 4, 'Gable']] as const) queue.hands(mark, { project: 'brook/other', command: mark, may_go: [on], limits: { minutes: 600, quiet_minutes: null }, ...needs(cores, 20_000) });
  queue.allStart(); queue.waits(3);
  queue.hands('check', large());
  assert.ok((queue.job('check').split?.n ?? 1) > 1);
  assert.deepEqual(queue.running('check'), [1]);
  assert.deepEqual([queue.runOf(queue.markOf('check', 1)).cores, queue.runOf(queue.markOf('check', 1)).wants], [1, 2]);
});

test('a job gets no more shares than could ever run side by side on its computers', () => {
  for (const [computers, n] of [[{ Anvil: { cores: 1 } }, 1], [{ Anvil: { cores: 2 } }, 2], [PLACES, 3]] as const) {
    const queue = yard(computers);
    queue.hands('check', large({ may_go: ['Anvil'] }));
    assert.equal(queue.job('check').split?.n ?? 1, n);
  }
});

test('of work that nobody has measured there are as many shares as free places, and a red run that came to its end measures it', () => {
  const queue = yard(PLACES);
  for (let nth = 0; nth < 5; nth += 1) queue.hands(`other ${nth}`, { project: `brook/other${nth}`, command: `other ${nth}`, limits: { minutes: 600, quiet_minutes: null }, ...needs(1, 30) });
  queue.allStart(); queue.waits(2);
  queue.hands('check', large());
  assert.equal(queue.job('check').split, undefined);
  queue.starts('check'); queue.waits(50, 60); queue.ends('check', RED, { core_seconds: 2_100, memory_mb: 500 }); queue.waits(1);
  queue.hands('again', large());
  assert.equal(queue.job('again').split?.n, 6);
});

test('the places that are known to come free count, and a number that could never run side by side does not', () => {
  for (const [minutes, n] of [[1, 2], [200, 2]] as const) {
    const queue = yard({ Anvil: { cores: 2 } }, DEFAULTS, ranFor(1_200, 1, 0.7));
    queue.hands('busy', { project: 'brook/other', command: 'busy', ...needs(1, minutes * 60) });
    queue.allStart(); queue.says_all();
    queue.hands('check', large());
    assert.equal(queue.job('check').split?.n, n, `${minutes} min`);
  }
});

test('the next share takes the last place of its job before any other job, and every other place goes by turns', () => {
  const queue = yard({ Anvil: { cores: 1 }, Gable: { cores: 1 } }, DEFAULTS, ranFor(900, 1, 0.7));
  queue.hands('before', { project: 'brook/third', command: 'before', ...needs(1, 30) });
  queue.starts('before'); queue.waits(2);
  queue.hands('check', large({ shares: { ...SHARES, only: { n: 4, ks: [1, 2, 3, 4] } } }));
  queue.allStart();
  const [first] = queue.running('check'), on = queue.on(queue.markOf('check', first ?? 0));
  queue.waits(1);
  for (const mark of ['old', 'landing']) queue.hands(mark, { project: 'brook/other', command: mark, landing: mark === 'landing', ...needs(1, 1_800) });
  queue.waits(40, 60);
  queue.ends('before'); queue.waits(1);
  const other = queue.on('landing');
  assert.ok(other !== null && other !== on, 'the place that the job never had goes to whoever is next');
  queue.starts('landing');
  for (let left = 3; left > 0; left -= 1) {
    const [k] = queue.running('check');
    queue.over('check', k ?? 0);
    assert.deepEqual([queue.running('check').length, queue.on(queue.markOf('check', queue.running('check')[0] ?? 0)), queue.on('old')], [1, on, null]);
  }
  queue.over('check', queue.running('check')[0] ?? 0);
  assert.equal(queue.job('check').over?.how, 'ran');
  assert.equal(queue.on('old'), on);
});

for (const how of TYPED) test(`when several places come free at once, all parts of a check take theirs before jobs that came a quarter of an hour later, ${how}`, () => {
  const queue = yard({ Anvil: { cores: 3 } });
  queue.hands('wide', { project: 'brook/third', command: 'wide', ...needs(3, 2_700) });
  queue.allStart(); queue.waits(1);
  if (how === 'in shares') queue.hands('check', large({ shares: { ...SHARES, only: { n: 3, ks: [1, 2, 3] } } }));
  else for (const k of [1, 2, 3]) queue.hands(`check ${k}`, { command: `npm run check -- --share ${k}/3`, tree: TREE, ...needs(1, 600) });
  for (const nth of [1, 2]) { queue.waits(15, 60); queue.hands(`newer ${nth}`, { project: `brook/newer${nth}`, command: `newer ${nth}`, ...needs(1, 3_000) }); }
  queue.says_all();
  queue.ends('wide');
  assert.deepEqual([1, 2].map((nth) => queue.on(`newer ${nth}`)), [null, null]);
  assert.equal(queue.state.jobs.filter(({ asks, run }) => asks.project === 'brook/tidebook' && run).length, 3);
});

test('the place that a job keeps goes to its first share that may run there, also when one for another system waits before it', () => {
  const ways = { programs: [], docker: false };
  const queue = yard({ Anvil: { cores: 1, system: 'linux' }, Gable: { cores: 1, system: 'macos' } });
  queue.hands('mac', { project: 'brook/third', command: 'mac', system: 'macos', ...needs(1, 9_000) });
  queue.allStart();
  queue.hands('check', large({ on: { linux: ways, macos: ways }, shares: { ...SHARES, only: { n: 3, ks: [1, 2, 3], on: { macos: [1], linux: [2, 3] } } } }));
  queue.allStart(); queue.pass(30); queue.says_all();
  assert.deepEqual(queue.running('check'), [2]);
  queue.hands('landing', { project: 'brook/other', command: 'landing', system: 'linux', landing: true, ...needs(1, 1_500) });
  queue.over('check', 2, RED);
  assert.deepEqual([queue.running('check'), queue.on('landing')], [[3], null]);
});

test('a place that is lost with its computer is no longer that of the job, which then waits as any other one', () => {
  const queue = yard({ Anvil: { cores: 1 } });
  queue.hands('check', large({ shares: { ...SHARES, only: { n: 3, ks: [1, 2, 3] } } }));
  queue.allStart(); queue.waits(1);
  queue.hands('other', { project: 'brook/other', command: 'other', landing: true, ...needs(1, 60) });
  queue.ends(queue.markOf('check', queue.running('check')[0] ?? 0), { how: 'lost' });
  assert.equal(queue.on('other'), 'Anvil');
});

test('a landing in shares, or one that has waited for long, keeps no computer while a share of it runs, and only one when none does', () => {
  for (const landing of [true, false]) for (const runs of [true, false]) {
    const queue = yard({ Anvil: { cores: 4 }, Gable: { cores: 4 }, Skiff: { cores: 4 } });
    const two = ['Gable', 'Skiff'];
    for (const on of two) for (const [cores, which] of [[3, 'wide'], [1, 'thin']] as const) queue.hands(`${which} ${on}`, { project: `brook/${which}`, command: `${which} ${on}`, may_go: [on], ...needs(cores, 9_000) });
    queue.allStart(); queue.says_all();
    queue.hands('check', large({ landing, ...needs(4, 1_200), shares: { ...SHARES, only: { n: 4, ks: [1, 2, 3, 4] } } }));
    queue.allStart(); queue.waits(landing ? 1 : 32, 60);
    if (!runs) { queue.away.add('Anvil'); queue.waits(10); }
    assert.equal(queue.running('check').length, runs ? 1 : 0);
    for (const on of two) queue.ends(`thin ${on}`);
    for (const nth of [1, 2]) queue.hands(`small ${nth}`, { project: `brook/small${nth}`, command: `small ${nth}`, may_go: two, ...needs(1, 9_000) });
    assert.equal([1, 2].filter((nth) => queue.on(`small ${nth}`) !== null).length, runs ? 2 : 1, `${landing ? 'landing' : 'old'}, ${runs ? 'one runs' : 'none runs'}`);
  }
});

test('a share is reckoned with at least the memory that one of the same job holds just then', () => {
  const sizes = { memory_mb: 16_384, memory_free_mb: 15_000 };
  const queue = yard({ Anvil: { cores: 1, ...sizes }, Gable: { cores: 4, ...sizes } });
  queue.hands('before', { project: 'brook/third', command: 'before', may_go: ['Gable'], ...needs(4, 60) });
  queue.starts('before');
  queue.hands('check', large({ shares: { ...SHARES, only: { n: 4, ks: [1, 2, 3, 4] } } }));
  const mark = queue.markOf('check', queue.running('check')[0] ?? 0);
  queue.starts(mark); queue.pass(20);
  queue.says('Anvil', { cores: 1, ...sizes, memory_free_mb: 5_000 }, [queue.there(mark, { memory_mb: 10_000 })]);
  queue.says('Gable', { cores: 4, ...sizes }, [queue.there('before')]);
  queue.ends('before'); queue.says('Gable', { cores: 4, ...sizes });
  assert.equal(queue.shares('check').filter(({ run }) => run?.on === 'Gable').length, 1);
});

test('a job whose shares could not begin where it may itself runs as a whole', () => {
  const queue = yard(PLACES, DEFAULTS, ranFor(3_000, 1, 0.7));
  // Each share of this number has held more than any computer has free.
  for (const n of [2, 3, 4, 5, 6]) { queue.hands(`share of ${n}`, { command: `npm run check --share {k}/${n}`, ...needs(1, 600) }); queue.starts(`share of ${n}`); queue.pass(30); queue.says_all(); queue.ends(`share of ${n}`, GREEN, { core_seconds: 20, memory_mb: 30_000 }); queue.waits(1); }
  queue.hands('check', large({ shares: { ...SHARES, most: 6 } }));
  assert.deepEqual([queue.job('check').split, queue.job('check').run !== null], [undefined, true]);
});

test('whoever says nothing of shares, wants quiet or stays at home is not cut', () => {
  for (const more of [{ shares: undefined }, { alone: true }, { may_go: 'home', typed_on: 'Anvil' }, { runs: 'asked', may_go: 'home', typed_on: 'Anvil' }, { pair: called('p'), alone: true }] as const) {
    const queue = yard(PLACES);
    queue.hands('check', large(more as Asks));
    assert.deepEqual([queue.job('check').split, queue.job('check').asks.command], [undefined, 'npm run check'], JSON.stringify(more));
  }
});

/** Two computers with a graphics card, and on Anvil a job for the processor of which it is known when it ends. */
const beside = (kind: Partial<Facts> = {}) => {
  const queue = yard({ Anvil: { cores: 6, gpu: true, ...kind }, Gable: { cores: 6, gpu: true, ...kind } });
  queue.hands('runs', { project: 'brook/other', command: 'npm run build', may_go: ['Anvil'], ...needs(2, 900) });
  queue.allStart();
  return queue;
};
const card = (more: Asks = {}) => large({ gpu: true, may_go: ['Anvil'], ...more });

test('a job for the graphics card runs as a whole, also when its entry says how it is cut', () => {
  for (const more of [{}, { measured: null }, { may_go: ['Anvil', 'Gable'] }, { shares: { ...SHARES, only: { n: 4, ks: [2, 3] } } }] as const) {
    const queue = beside();
    assert.equal(queue.hands('draws', card(more as Asks)).refused, null);
    const { split, run, asks } = queue.job('draws');
    assert.deepEqual([split, run !== null, run?.cores, asks.command], [undefined, true, 0, 'npm run check'], JSON.stringify(more));
    queue.starts('draws'); queue.ends('draws');
    assert.equal(queue.job('draws').over?.how, 'ran');
  }
});

test('a job for the graphics card that waited for the card begins as a whole when that is free', () => {
  const queue = beside();
  queue.hands('first', { gpu: true, may_go: ['Anvil'], command: 'draw waves', ...needs(1, 600) });
  queue.starts('first');
  queue.hands('draws', card());
  assert.equal(queue.on('draws'), null);
  queue.ends('first');
  queue.says_all();
  assert.deepEqual([queue.on('draws'), queue.job('draws').split], ['Anvil', undefined]);
});

test('the job is green with its last share, and then it is remembered as a whole, and no share alone is', () => {
  const queue = yard(PLACES);
  const exactly = 'check-on-this-code' as never;
  queue.hands('check', large({ exactly }));
  for (const k of [6, 2, 1, 4, 5]) queue.over('check', k);
  assert.equal(queue.job('check').over, null);
  queue.hands('same', large({ exactly }));
  assert.equal(queue.job('same').with, 'check');
  queue.over('check', 3);
  const { over } = queue.job('check');
  assert.deepEqual(over && 'exit' in over && [over.how, over.exit, over.run, over.shares], ['ran', 0, queue.job('check').split?.run, { n: 6, ks: [1, 2, 3, 4, 5, 6], red: [], not_run: [] }]);
  assert.equal(queue.job('same').over?.how, 'ran');
  queue.hands('later', large({ exactly }));
  const later = queue.job('later').over;
  assert.ok(later && 'from_memory' in later && later.from_memory && later.run === queue.job('check').split?.run);
});

test('the others go on after the first red one, and the job ends with the code of that', () => {
  const queue = yard(PLACES);
  queue.hands('check', large());
  queue.over('check', 4, { how: 'ran', exit: 7 });
  assert.equal(queue.running('check').length, 5);
  for (const k of [1, 2, 3]) queue.over('check', k);
  queue.over('check', 5, RED);
  queue.over('check', 6);
  const { over } = queue.job('check');
  assert.deepEqual(over && 'exit' in over && [over.exit, over.shares?.red], [7, [4, 5]]);
  const told = queue.stands('Heron').flatMap((tell) => tell.tell === 'over' ? [tell.mark] : []);
  assert.deepEqual(told, ['check'], 'nobody hears of a share');
});

test('a share whose computer goes away begins elsewhere as the same share, and that is no red', () => {
  const queue = yard(PLACES);
  queue.hands('check', large());
  queue.allStart(); queue.says_all();
  const lost = queue.shares('check').filter(({ run }) => run?.on === 'Gable').map(({ share }) => share?.k ?? 0);
  queue.away.add('Gable');
  for (const k of [1, 2, 3, 4, 5, 6]) if (!lost.includes(k)) queue.over('check', k);
  queue.waits(10);
  assert.deepEqual(queue.running('check').toSorted(), lost.toSorted());
  for (const k of lost) { const { run, share } = queue.job(queue.markOf('check', k)); assert.deepEqual([run?.on, share?.n], ['Anvil', 6]); queue.over('check', k); }
  const { over } = queue.job('check');
  assert.deepEqual(over && 'exit' in over && [over.exit, over.shares?.red], [0, []]);
});

test('one cancel ends all shares', () => {
  const queue = yard({ Anvil: { cores: 3 } });
  queue.hands('before', { command: 'before', ...needs(1, 60) });
  queue.hands('check', large());
  queue.allStart();
  queue.move({ what: 'cancel', mark: queue.job('check').asks.mark, by: null });
  assert.equal(queue.job('check').over?.how, 'withdrawn');
  assert.ok(queue.shares('check').every(({ over }) => over?.how === 'withdrawn'));
  assert.equal(queue.job('check').split?.n, 2);
  const ends = queue.stands('Anvil').filter(({ tell }) => tell === 'end').length;
  assert.equal(ends, queue.shares('check').filter(({ run }) => run).length, 'each that runs is told to end');
});

test('the shares of one project leave a place to the next job of another one once three of them run there', () => {
  const queue = yard({ Anvil: { cores: 5 } });
  queue.hands('long', { project: 'brook/other', command: 'long', ...needs(1, 6_000) });
  queue.hands('check', large({ shares: { ...SHARES, most: 8 } }));
  queue.allStart();
  const known = queue.job('check').split?.n ?? 0;
  assert.equal(known, 3);
  const red = yard({ Anvil: { cores: 4 } });
  red.hands('check', large({ shares: { ...SHARES, only: { n: 10, ks: [1, 2, 3, 4, 5, 6] } } }));
  red.allStart();
  red.hands('other', { project: 'brook/other', command: 'other', ...needs(1, 60) });
  red.over('check', 1);
  assert.equal(red.on('other'), 'Anvil');
});

test('only the red shares of an earlier job run once more, each with the number that it had', () => {
  const queue = yard(PLACES);
  queue.hands('check', large({ shares: { ...SHARES, only: { n: 8, ks: [3, 5] } } }));
  assert.deepEqual(commandsOf(queue, 'check').map(([, , k, n]) => [k, n]), [[3, 8], [5, 8]]);
  queue.over('check', 3); queue.over('check', 5);
  const { over } = queue.job('check');
  assert.deepEqual(over && 'exit' in over && over.shares, { n: 8, ks: [3, 5], red: [], not_run: [] });
});

test('a landing, a project that keeps off and a pause hold for each share, and the first of its project comes first with all of them', () => {
  const avoids = yard(PLACES);
  avoids.move({ what: 'avoid', of: called('Gable'), project: called('brook/tidebook'), until: avoids.stands.length + 2_000_000_000, because: called('a demo'), anyway: false, by: null, typed_on: called('Kettle'), lies_here: false });
  avoids.hands('check', large());
  assert.ok(avoids.shares('check').every(({ run }) => run?.on !== 'Gable'));
  assert.equal(avoids.job('check').split?.n, 3);

  const paused = yard(PLACES);
  paused.hands('check', large({ shares: { ...SHARES, only: { n: 10, ks: [1, 2, 3, 4, 5, 6, 7, 8] } } }));
  paused.allStart();
  paused.move({ what: 'pause', until: null, because: null, by: null });
  paused.over('check', 1); paused.over('check', 2);
  assert.equal(paused.running('check').length, 4);

  const first = yard({ Anvil: { cores: 1 } });
  first.hands('now', { command: 'now', ...needs(1, 60) });
  first.hands('short', { command: 'short', ...needs(1, 60) });
  first.hands('check', large({ shares: { ...SHARES, only: { n: 3, ks: [1, 2, 3] } } }));
  first.ends('now');
  assert.equal(first.on('short'), 'Anvil');
  const waits = first.move({ what: 'first', mark: first.job('check').asks.mark, by: null });
  assert.equal(waits.refused, null);

  const landing = yard(PLACES);
  landing.hands('check', large({ landing: true, tree: null }));
  assert.equal(landing.running('check').length, 6, 'two landings of one project never run at once, but the shares of one do');
});

test('a job that an older queue has held begins anew when one of its shares is missing, and an older state has none', () => {
  const queue = yard(PLACES);
  queue.hands('check', large());
  const mark = queue.markOf('check', 2);
  const torn = hand(DEFAULTS, { ...queue.state, jobs: queue.state.jobs.filter(({ asks }) => asks.mark !== mark) });
  torn.move({ what: 'time' });
  const job = torn.job('check');
  assert.deepEqual([job.over, job.split?.run === queue.job('check').split?.run], [null, false]);
});

const reds = (n: number, ...ks: readonly number[]): Asks => ({ shares: { ...SHARES, only: { n, ks } } });
/** The code of a job is given to nobody, and its own computer may run it. */
const refuses = (queue: ReturnType<typeof yard>, mark: string) => queue.move({ what: 'code-refused', mark: queue.job(mark).asks.mark, because: 'card-keeps-it' });
const alone = (queue: ReturnType<typeof yard>, mark: string) => { const { run, split, asks } = queue.job(mark); return [run?.on, split, asks.command]; };

test('when its code goes nowhere, a job that was to repeat red shares runs as a whole where it was typed', () => {
  const queue = yard({ Heron: { cores: 2 }, Anvil: { cores: 3 } });
  queue.hands('again', large(reds(8, 3, 5)), false);
  refuses(queue, 'again');
  assert.deepEqual(alone(queue, 'again'), ['Heron', undefined, 'npm run check']);
  assert.equal(queue.state.jobs.length, 1);
  queue.starts('again'); queue.ends('again');
  assert.equal(queue.job('again').over?.how, 'ran');
});

test('a job in shares whose code is lost and then refused begins anew as a whole where it was typed, and whoever waited with it elsewhere waits for itself', () => {
  const queue = yard({ Heron: { cores: 2 }, Anvil: { cores: 3 } });
  const exactly = 'check-on-this-code' as never;
  queue.hands('check', large({ ...reds(8, 3, 5), exactly }));
  queue.hands('other', large({ exactly, typed_on: 'Anvil' }));
  assert.equal(queue.job('other').with, 'check');
  const lost = queue.markOf('check', 3);
  queue.ends(lost, { how: 'no-code' });
  refuses(queue, 'check');
  assert.deepEqual(alone(queue, 'check'), ['Heron', undefined, 'npm run check']);
  assert.equal(queue.job(lost).over?.how, 'withdrawn');
  assert.equal(queue.job('other').with, null);
});

test('a share whose code does not get to the only computer ends with that reason, and the whole says it', () => {
  const queue = yard({ Anvil: { cores: 3 } });
  queue.hands('check', large(reds(8, 3)));
  for (let nth = 0; nth < 2; nth += 1) { queue.ends(queue.markOf('check', 3), { how: 'no-code' }); queue.move({ what: 'code-here', mark: queue.job('check').asks.mark }); queue.pass(3); queue.says_all(); }
  const { over } = queue.job('check');
  assert.deepEqual(over?.how === 'did-not-run' && [over.because, over.in_vain, over.shares?.not_run], ['lost-twice', { how: 'no-code', times: 2 }, [3]]);
});

test('a share that did not run is named beside the red ones, and alone it keeps the whole from being green', () => {
  for (const red of [true, false]) {
    const queue = yard({ Anvil: { cores: 3 } });
    queue.hands('check', large({ ...reds(3, 1, 2, 3), area: called('Own work') }));
    queue.over('check', 1, red ? RED : GREEN); queue.over('check', 3);
    for (const _ of [1, 2]) { const share = queue.markOf('check', 2); if (!queue.job(share).run?.begun) queue.starts(share); queue.ends(share, { how: 'lost' }); queue.waits(1); }
    const { over } = queue.job('check');
    const { known } = endedOf(queue.job('check'), { now: 2_000_000_000, awake: queue.awake, key: 'k' as never }, null, queue.shares('check'));
    assert.deepEqual(known?.shares, { of: 3, ran: [1, 3], red: red ? [1] : [], notRun: [2] });
    const shares = over && 'shares' in over ? over.shares : undefined;
    assert.deepEqual([over?.how, over && 'exit' in over && over.exit, shares], [red ? 'ran' : 'did-not-run', red && 1, { n: 3, ks: [1, 2, 3], red: red ? [1] : [], not_run: [2] }]);
  }
});

test('commands that differ in a seed, a port or the name of a file are no parts, so a large one among them begins in its time', () => {
  for (const command of [(nth: number) => `bench --seed ${nth}`, (nth: number) => `node test/port${nth}.ts`, (nth: number) => `bench 2027/01/${nth}`, (nth: number) => `bench ${nth}/${nth + 40}`]) {
    const queue = yard({ Anvil: { cores: 8 } });
    const ends: { readonly mark: string; readonly at: number }[] = [];
    const began = new Set<string>();
    let large_at: number | null = null;
    queue.hands('small', { command: command(1), tree: TREE, ...needs(2, 600, 4_000) });
    queue.hands('large', { command: command(2), tree: TREE, ...needs(2, 600, 22_000) });
    for (let minute = 0; minute < 120 && large_at === null; minute += 1) {
      if (minute % 5 === 0) queue.hands(`part ${minute}`, { command: command(3 + minute), tree: TREE, ...needs(2, 600, 4_000) });
      if (minute % 5 === 2) queue.hands(`other ${minute}`, { project: 'brook/other', command: `other ${minute}`, ...needs(2, 900, 4_000) });
      for (const { asks: { mark, measured }, run, over } of queue.state.jobs) if (run && !run.end && !over && !began.has(mark)) { began.add(mark); queue.starts(mark); ends.push({ mark, at: minute + (measured?.seconds ?? 0) / 60 }); if (mark === 'large') large_at = minute; }
      for (const { mark, at } of ends) if (at === minute) queue.ends(mark);
      queue.waits(1);
    }
    assert.ok(large_at !== null && large_at <= 50, `${command(1)}: ${large_at}`);
  }
});

test('the parts of a check that was cut by hand wait since they were handed in, and only the turn between projects is a new one', () => {
  const queue = yard({ Anvil: { cores: 1 } });
  for (let k = 1; k <= 3; k += 1) queue.hands(`part ${k}`, { command: `npm run check -- --share=${k}/3`, tree: TREE, ...needs(1, 600) });
  const { since } = queue.job('part 2');
  queue.starts('part 1'); queue.waits(20);
  queue.hands('other', { project: 'brook/other', command: 'other', ...needs(1, 60) });
  queue.waits(11);
  queue.ends('part 1');
  assert.equal(queue.on('part 2'), 'Anvil', 'the other one has only just come');
  assert.equal(queue.job('part 3').since, since);
  queue.starts('part 2'); queue.waits(40, 60); queue.ends('part 2');
  assert.equal(queue.on('other'), 'Anvil');
  queue.starts('other'); queue.ends('other');
  assert.equal(queue.on('part 3'), 'Anvil');
});

test('two landings of one project go one after the other, also when the first is in parts, and one of another project comes between them', () => {
  for (const how of TYPED) for (const another of [false, true]) {
    const queue = yard({ Anvil: { cores: 1 } });
    const landing = { landing: true, ...needs(1, 60) };
    if (how === 'in shares') queue.hands('first', large({ ...landing, ...reds(4, 1, 2, 3, 4) }));
    else for (let k = 1; k <= 4; k += 1) queue.hands(`first ${k}`, { ...landing, command: `npm run check -- --share ${k}/4`, tree: TREE });
    queue.waits(1);
    queue.hands('second', { ...landing, command: 'npm run check', tree: 'b'.repeat(40) as CommitNumber });
    queue.waits(1);
    if (another) { queue.hands('another', { ...landing, project: 'brook/other', command: 'other' }); queue.waits(1); }
    const order: string[] = [];
    for (let nth = 0; nth < 8; nth += 1) {
      const its = queue.state.jobs.find(({ run, over }) => run && !run.end && !over);
      if (!its) break;
      order.push(its.share ? `first ${its.share.k}` : its.asks.mark);
      if (its.share) queue.over('first', its.share.k); else { queue.starts(its.asks.mark); queue.ends(its.asks.mark); }
      queue.waits(1);
    }
    // In shares the job keeps its only place, as it would in one piece.
    assert.deepEqual(order, another ? how === 'in shares' ? ['first 1', 'first 2', 'first 3', 'first 4', 'second', 'another'] : ['first 1', 'another', 'first 2', 'first 3', 'first 4', 'second'] : ['first 1', 'first 2', 'first 3', 'first 4', 'second'], how);
  }
});

test('another job of the same project that has waited as long does not wait behind its parts', () => {
  const queue = yard({ Anvil: { cores: 1 } });
  for (let k = 1; k <= 3; k += 1) queue.hands(`part ${k}`, { command: `npm run check -- --share ${k}/3`, tree: TREE, ...needs(1, 600) });
  queue.starts('part 1'); queue.waits(1);
  queue.hands('own', { command: 'own', ...needs(1, 600) }); queue.waits(1);
  queue.hands('other', { project: 'brook/other', command: 'other', ...needs(1, 600) }); queue.waits(40, 60);
  const order: string[] = [];
  for (let last = 'part 1', nth = 0; nth < 4; nth += 1) {
    queue.ends(last);
    const next = queue.state.jobs.find(({ run, over }) => run && !run.end && !over);
    assert.ok(next);
    order.push(last = next.asks.mark);
    queue.starts(last); queue.waits(1);
  }
  assert.deepEqual(order, ['own', 'other', 'part 2', 'part 3']);
});

test('a part lets only those go first that came at most half an hour after it, so newer work never pushes it back again and again', () => {
  for (const landing of [false, true]) {
    const queue = yard({ Anvil: { cores: 1 } });
    for (let k = 1; k <= 4; k += 1) queue.hands(`part ${k}`, { command: `npm run check -- --share ${k}/4`, tree: TREE, landing, ...needs(1, 600) });
    queue.starts('part 1'); queue.waits(29);
    queue.hands('soon', { project: 'brook/other', command: 'soon', landing, ...needs(1, 600) }); queue.waits(2);
    queue.hands('later', { project: 'brook/third', command: 'later', landing, ...needs(1, 600) }); queue.waits(60);
    const order: string[] = [];
    for (let last = 'part 1', nth = 0; nth < 5; nth += 1) {
      queue.ends(last);
      const next = queue.state.jobs.find(({ run, over }) => run && !run.end && !over);
      assert.ok(next);
      order.push(last = next.asks.mark);
      queue.starts(last); queue.waits(1);
    }
    assert.deepEqual(order, ['soon', 'part 2', 'part 3', 'part 4', 'later']);
  }
});
