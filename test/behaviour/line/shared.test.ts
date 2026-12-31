// Computers that share one processor: what a place that is kept on one of them holds back on the others, and for whom a job wants quiet.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { DEFAULTS, type Facts } from '../../../src/line/offers.ts';

type Asks = NonNullable<Parameters<ReturnType<typeof hand>['hands']>[1]>;
const DESK = { name: called('Desk'), cores: 10, alone: called('Heron') };
/** Anvil has more work than cores. Heron and Skiff share its processor. */
function desk(cores: number, more: Readonly<Record<string, Partial<Facts>>> = {}, settings = DEFAULTS) {
  const queue = hand(settings);
  const its: Readonly<Record<string, Partial<Facts>>> = { Anvil: { cores }, Heron: { cores: 2, system: 'macos' }, Skiff: { cores: 4 } };
  const says = () => { for (const [name, one] of Object.entries(its)) queue.says(name, { group: DESK, ...one, ...more[name] }, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && !run.gone ? [queue.there(asks.mark)] : [])); };
  queue.begins(...Object.keys(its));
  says();
  return Object.assign(queue, {
    /** It may run on that computer and nowhere else. */
    types(mark: string, on: string, cores: number, seconds: number, { memory_mb = null, ...asks }: Asks & { readonly memory_mb?: number | null } = {}) {
      queue.hands(mark, { command: mark, project: `brook/${mark}`, may_go: [on], measured: { cores, memory_mb, seconds }, ...asks });
      if (queue.on(mark)) queue.starts(mark);
      return queue.on(mark);
    },
    waits(minutes: number) { for (let nth = 0; nth < minutes * 2; nth += 1) { queue.pass(30); says(); } },
    why: (mark: string, on: string) => queue.stands('Heron').flatMap((tell) => tell.tell === 'waits' && tell.mark === mark ? tell.reasons.filter((one) => one.on === on).map(({ why }) => why) : [])[0],
  });
}

/** A person has set the cores of both, so neither begins on fewer before its time. */
const waitsForAll = (project: string, cores: number, theirs = 1) => setting({ setAside: [{ project: called(project), command: 'wide' as never, cores, on: null }, { project: called('brook/theirs'), command: 'theirs' as never, cores: theirs, on: null }] });

test('a place that is kept on one computer of a group leaves the others what that one could never use', () => {
  const queue = desk(6);
  assert.deepEqual([queue.types('long', 'Anvil', 6, 36_000), queue.types('wide', 'Anvil', 3, 600)], ['Anvil', null]);
  queue.waits(31);
  assert.equal(queue.types('theirs', 'Skiff', 4, 36_000), 'Skiff', 'Anvil has given all its six cores, so four of the ten are nobody else\'s');
  assert.equal(queue.runOf('theirs').fills, false);
  queue.ends('long');
  assert.equal(queue.on('wide'), 'Anvil', 'and it begins no later for that');
});

test('a job on another computer of the group takes no core for which the kept one would wait longer', () => {
  for (const [given, needs, theirs, on] of [[[6], 4, 4, null], [[6], 4, 3, null], [[6], 4, 2, 'Skiff'], [[3, 3], 5, 2, 'Skiff'], [[3, 3], 5, 3, null], [[1, 5], 2, 4, null]] as const) {
    const queue = desk(given.length === 2 && given[0] === 1 ? 7 : 8, {}, waitsForAll('brook/wide', needs, theirs));
    for (const [nth, cores] of given.entries()) assert.equal(queue.types(`long ${nth}`, 'Anvil', cores, 30_000 + nth), 'Anvil');
    assert.equal(queue.types('wide', 'Anvil', needs, 600), null);
    queue.waits(31);
    assert.equal(queue.types('theirs', 'Skiff', theirs, 36_000), on, `${given.join(' and ')} given, ${needs} wanted, ${theirs} on the other one`);
  }
});

test('a job that wants quiet, a landing and a job that needs memory hold back only what would keep them waiting', () => {
  const memory = { memory_mb: 16_384, memory_free_mb: null };
  for (const [wide, theirs, on, more] of [
    [{ alone: true }, 4, null, {}],
    [{ landing: true, project: 'brook/landing' }, 4, 'Skiff', {}],
    [{ landing: true, project: 'brook/landing' }, 5, null, { Skiff: { cores: 5 } }],
    [{ memory_mb: 9_000 }, 4, 'Skiff', { Anvil: { ...memory, memory_mb: 10_000 }, Heron: memory, Skiff: memory }],
    [{ memory_mb: 14_000 }, 4, null, { Anvil: memory, Heron: memory, Skiff: memory }],
  ] as const) {
    const queue = desk(6, more, waitsForAll('brook/landing', 3, theirs));
    queue.types('long', 'Anvil', 6, 36_000, { memory_mb: 6_000 });
    assert.equal(queue.types('wide', 'Anvil', 3, 600, wide), null);
    queue.waits('landing' in wide ? 1 : 31);
    assert.equal(queue.types('theirs', 'Skiff', theirs, 36_000, 'memory_mb' in wide ? { memory_mb: 3_000 } : {}), on, JSON.stringify([wide, theirs]));
  }
});

test('a second job that has waited keeps its own computer of the group, so nobody younger takes it first', () => {
  const queue = desk(6);
  queue.types('long', 'Anvil', 6, 36_000); queue.types('other', 'Skiff', 3, 36_000);
  assert.deepEqual([queue.types('wide', 'Anvil', 3, 600), queue.types('second', 'Skiff', 4, 600)], [null, null]);
  queue.waits(31);
  assert.equal(queue.types('young', 'Skiff', 1, 36_000), null);
  assert.equal(queue.why('young', 'Skiff'), 'kept-for-another');
  queue.ends('other');
  assert.equal(queue.on('second'), 'Skiff');
});

/** Anvil and Heron work for one area. The jobs of Skiff's never leave it, so the queue knows that area only by a mark. */
const AREAS = { Anvil: { areas: [called('Own work')] }, Heron: { areas: [called('Own work')] }, Skiff: { areas: [called('m4rk0fanarea')] } };
const HOME = { may_go: 'home', project: null, typed_on: 'Skiff' } as const;
const OWN = { area: called('Own work') };
for (const [how, more, waits] of [
  ['works only for another area', AREAS, false],
  ['works for its area too', { ...AREAS, Skiff: { areas: [called('m4rk0fanarea'), called('Own work')] } }, true],
  ['has not said for whom it works', { ...AREAS, Skiff: { areas: null } }, true],
  ['works for nobody that it knows', { ...AREAS, Skiff: { areas: [] } }, true],
] as const) test(`a job that wants quiet ${waits ? 'has it' : 'leaves everybody alone'} on a computer with the same processor that ${how}`, () => {
  const company = (queue: ReturnType<typeof desk>, mark: string) => { const { over } = queue.job(mark); return over && 'had_company' in over ? over.had_company : over; };
  const runs = desk(6, more);
  assert.equal(runs.types('quiet', 'Anvil', 2, 600, { ...OWN, alone: true }), 'Anvil');
  assert.equal(runs.types('ours', 'Heron', 1, 600, { ...OWN, system: 'macos' }), null, 'one of its own area waits in any case');
  assert.equal(runs.types('theirs', 'Skiff', 4, 600, HOME), waits ? null : 'Skiff');
  runs.waits(1); runs.ends('quiet');
  assert.equal(company(runs, 'quiet'), !waits, 'what it measured says so');

  const theirs = desk(6, more);
  theirs.types('ours', 'Anvil', 2, 600, OWN);
  assert.equal(theirs.types('quiet', 'Skiff', 4, 600, { ...HOME, alone: true }), waits ? null : 'Skiff', 'and the other way round');
  assert.equal(theirs.types('more', 'Anvil', 2, 600, OWN), 'Anvil');
  theirs.waits(1);
  assert.deepEqual(theirs.beside('Heron').map(({ cores, alone }) => [cores, alone]), waits ? [[2, false], [2, false]] : [[2, false], [2, false], [4, false]], 'the one that goes on by itself owes it no quiet either');
  if (waits) return;
  theirs.ends('quiet'); theirs.ends('ours');
  assert.deepEqual([company(theirs, 'quiet'), company(theirs, 'ours')], [true, null], 'who has not asked for quiet hears nothing of it');

  const kept = desk(6, more);
  kept.types('long', 'Anvil', 6, 36_000, OWN); kept.types('quiet', 'Anvil', 2, 600, { ...OWN, alone: true });
  kept.waits(31);
  assert.deepEqual([kept.types('ours', 'Heron', 1, 36_000, { ...OWN, system: 'macos' }), kept.types('theirs', 'Skiff', 4, 36_000, HOME)], [null, 'Skiff'], 'nor while it waits');
  kept.ends('long');
  assert.equal(kept.on('quiet'), 'Anvil');
});

test('whoever waits beside a job that wants quiet hears on which computer of the group that one is', () => {
  const alone = (queue: ReturnType<typeof desk>, mark: string) => queue.stands('Heron').flatMap((tell) => tell.tell === 'waits' && tell.mark === mark ? tell.reasons.flatMap((one) => 'alone' in one && one.alone ? [[one.on, one.why, one.alone.on]] : []) : []);
  const runs = desk(6);
  runs.types('quiet', 'Skiff', 2, 600, { alone: true });
  runs.types('b', 'Anvil', 2, 600);
  assert.deepEqual(alone(runs, 'b'), [['Anvil', 'needs-quiet', 'Skiff']]);
  const kept = desk(6);
  kept.types('long', 'Anvil', 6, 36_000); kept.types('quiet', 'Anvil', 2, 600, { alone: true });
  kept.waits(31);
  kept.types('b', 'Skiff', 2, 36_000);
  assert.deepEqual(alone(kept, 'b'), [['Skiff', 'kept-for-another', 'Anvil']]);
});

test('a job that had its quiet says nothing of company, and one that nobody here knows counts as company too', () => {
  const beside = (when: 'before' | 'unknown' | 'waits') => {
    const queue = desk(6, AREAS);
    if (when === 'before') { queue.types('theirs', 'Skiff', 1, 60, HOME); queue.waits(1); queue.ends('theirs'); }
    queue.types('quiet', 'Anvil', 2, 600, { ...OWN, alone: true });
    queue.waits(1);
    if (when !== 'before') queue.says('Skiff', { group: DESK, cores: 4, ...AREAS.Skiff }, [{ ...queue.there('quiet'), run: 'r9' as never, mark: 'm9' as never, alone: true, begun: when === 'unknown' }]);
    assert.equal(queue.types('ours', 'Anvil', 1, 60, OWN), null, 'a job beside it on its own computer waits');
    queue.ends('quiet');
    assert.equal(queue.on('ours'), 'Anvil', 'the quiet that somebody unknown wants on a computer of another area is not wanted here');
    const { over } = queue.job('quiet');
    return over && 'had_company' in over && over.had_company;
  };
  assert.deepEqual([beside('before'), beside('unknown'), beside('waits')], [false, true, false]);
});
