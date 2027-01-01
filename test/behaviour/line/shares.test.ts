// A large job in shares: into how many it is cut, whose turn comes between them, and what the whole is at its end.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand } from '../../../sim/things/queued.ts';
import { DEFAULTS, sharesOf, type Facts, type Handed, type NoResult, type Result } from '../../../src/line/offers.ts';
import type { CommandWord, CommitNumber } from '../../../src/shared/domain/texts.ts';

type Asks = NonNullable<Parameters<ReturnType<typeof hand>['hands']>[1]>;
const SHARES: NonNullable<Handed['shares']> = { words: '--share {k}/{n}' as CommandWord, most: 10 };
const TREE = 'a'.repeat(40) as CommitNumber;
const GREEN = { how: 'ran', exit: 0 } as const, RED = { how: 'ran', exit: 1 } as const;
const needs = (cores: number, seconds: number, memory_mb: number | null = null) => ({ measured: { cores, memory_mb, seconds } });

/** Invented computers that say every half minute what they have. */
function yard(its: Readonly<Record<string, Partial<Facts>>>, settings = DEFAULTS) {
  const queue = hand(settings);
  const away = new Set<string>();
  const says = () => { for (const [name, one] of Object.entries(its)) if (!away.has(name)) queue.says(name, one, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark)] : [])); };
  queue.begins(...Object.keys(its));
  says();
  const shares = (mark: string) => sharesOf(queue.state, queue.job(mark));
  const markOf = (mark: string, k: number) => { const one = shares(mark).find(({ share }) => share?.k === k); if (!one) throw new Error(`no share ${k} of ${mark}`); return one.asks.mark as string; };
  const own = Object.assign(queue, {
    says_all: says, away, shares, markOf,
    waits(minutes: number) { for (let nth = 0; nth < minutes * 2; nth += 1) { queue.pass(30); says(); } },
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
    queue.starts('whole'); queue.pass(seconds + 20); queue.says_all(); queue.ends('whole', GREEN, { core_seconds: seconds, memory_mb: 500 }); queue.waits(4);
    queue.hands('check', large());
    assert.equal(queue.job('check').split?.n ?? 1, n, `${seconds} s on ${cores} cores`);
  }
});

test('whoever says nothing of shares, wants quiet or stays at home is not cut', () => {
  for (const more of [{ shares: undefined }, { alone: true }, { may_go: 'home', typed_on: 'Anvil' }, { runs: 'asked', may_go: 'home', typed_on: 'Anvil' }, { pair: called('p'), alone: true }] as const) {
    const queue = yard(PLACES);
    queue.hands('check', large(more as Asks));
    assert.deepEqual([queue.job('check').split, queue.job('check').asks.command], [undefined, 'npm run check'], JSON.stringify(more));
  }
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
  assert.deepEqual(over && 'exit' in over && [over.how, over.exit, over.run, over.shares], ['ran', 0, queue.job('check').split?.run, { n: 6, ks: [1, 2, 3, 4, 5, 6], red: [] }]);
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
  assert.deepEqual(over && 'exit' in over && over.shares, { n: 8, ks: [3, 5], red: [] });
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
