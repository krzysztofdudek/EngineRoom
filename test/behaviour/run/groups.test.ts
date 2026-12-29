import assert from 'node:assert/strict';
import test from 'node:test';
import { endsOf, type Seen } from '../../../src/run/domain/group.ts';
import { ownOf, type Looked } from '../../../src/run/domain/own.ts';

const WORKER = ['/opt/engine-room/bin/node', '/opt/engine-room/src/programs/worker.ts'];
const seen = (number: number, parent: number, words: readonly string[], start = number): Seen => ({ number, parent, words, start });
const worker = seen(50, 40, WORKER);
const front = (words: readonly string[]) => seen(40, 1, words);

test('a worker ends its whole group only when nobody else stood in it', () => {
  const alone: readonly (readonly Seen[])[] = [
    [worker],
    [front(['/bin/sh', '-c', '"$0" "$@"; exit $?', ...WORKER]), worker],
    [worker, front(['sh', '-c', 'exec "$0" "$@"', ...WORKER])],
  ];
  for (const members of alone) assert.equal(endsOf(members, 50), 'the group', JSON.stringify(members));
  const shared: readonly (Parameters<typeof endsOf>[0])[] = [
    'could not ask',
    [],
    [seen(7, 1, ['somebody'])],
    // Whoever started it, and beside it.
    [seen(40, 1, ['agent']), worker],
    [worker, seen(60, 1, ['editor'])],
    [front(['/bin/sh', '-c', '"$0" "$@"; exit $?', ...WORKER]), worker, seen(60, 40, ['editor'])],
    // Nobody can look at one of them.
    [worker, 'unknown'],
    // Shells that a person or an agent works in.
    [front(['bash']), worker],
    [front(['sh', '-c', `${WORKER.join(' ')}; make`]), worker],
    [front(['sh', '-c', ...WORKER]), worker],
    [front(['sh', '-c', '"$0" "$@"', ...WORKER, 'more']), worker],
    [front(['python', '-c', 'text', ...WORKER]), worker],
    [front(['sh', '-e', '"$0" "$@"', ...WORKER]), worker],
    [seen(41, 1, ['sh', '-c', '"$0" "$@"', ...WORKER]), worker],
  ];
  for (const members of shared) assert.equal(endsOf(members, 50), 'only its own', JSON.stringify(members));
  assert.equal(endsOf([front(['sh', '-c', 'text', 'node']), seen(50, 40, ['node'])], 50), 'only its own', 'one word may stand anywhere');
});

test('in a group with others only the programs of the job are its own', () => {
  const looked = (number: number, parent: number, more: Partial<Looked> = {}): Looked => ({ ...seen(number, parent, ['x']), processes: number, marked: 'no', ...more });
  const me = { number: 50, start: 50 };
  const around = [looked(1, 0), looked(40, 1), looked(50, 40)];
  const table: readonly (readonly [string, Looked, boolean, { number: number; start: number }[]?])[] = [
    ['a child', looked(60, 50), true],
    ['the child of a child', looked(61, 60), true],
    ['one that has lost its parent, and was seen before', looked(62, 1), true, [{ number: 62, start: 62 }]],
    ['another one that got the number later', looked(62, 1, { start: 99 }), false, [{ number: 62, start: 62 }]],
    ['one in the group of processes of a child', looked(63, 1, { processes: 60 }), true],
    ['one whose leader has ended', looked(63, 1, { processes: 70 }), true, [{ number: 70, start: 70 }]],
    ['one that carries our mark', looked(64, 1, { marked: 'ours' }), true],
    ['one of another run that has the number of a group that was ours', looked(65, 1, { processes: 70, marked: 'of another run' }), false, [{ number: 70, start: 70 }]],
    ['a neighbour', looked(66, 40), false],
    ['a neighbour in the group of processes of the one that started the worker', looked(66, 40, { processes: 40 }), false],
    ['one that was there before, with our mark', looked(30, 1, { marked: 'ours' }), false],
    ['the one that started the worker, even with our mark', looked(40, 1, { start: 50, marked: 'ours' }), false],
  ];
  for (const [what, one, expected, noted = []] of table) {
    const all = [...around.filter(({ number }) => number !== one.number), ...one.parent === 60 || one.processes === 60 ? [looked(60, 50)] : [], one];
    assert.equal(ownOf(all, me, noted).some(({ number }) => number === one.number), expected, what);
    assert.ok(ownOf(all, me, noted).every(({ number }) => ![1, 40, 50].includes(number)), what);
  }
});
