// What a job printed last, of which its next run begins with what was red.
import assert from 'node:assert/strict';
import test from 'node:test';
import { written } from '../../../src/shared/domain/noted.ts';
import type { Mark, Name } from '../../../src/shared/domain/texts.ts';
import type { Kind } from '../../../src/shared/domain/ways.ts';
import { lastOf } from '../../../src/talk/offers.ts';

type Shelf = Parameters<typeof lastOf>[0];
type Piece = Exclude<Awaited<ReturnType<Shelf['piece']>>, 'nothing'>;
const bytes = (text: string) => new TextEncoder().encode(text);
function shelfOf(printed: readonly (readonly [Piece['from'], Uint8Array])[]): Shelf {
  let end = 0;
  const pieces = printed.map(([from, some]) => { const at = end; end += some.length; return { at, from, bytes: some }; });
  return { length: () => Promise.resolve(end), piece: (_, at) => { const its = pieces.find((one) => at < one.at + one.bytes.length); return Promise.resolve(its ? { ...its, at: Math.max(at, its.at), bytes: its.bytes.subarray(Math.max(0, at - its.at)) } as Piece : 'nothing'); } };
}
const share = (k: number, system: Kind) => ['programs', written({ note: 'share', k, n: 3, on: 'Anvil' as Name, system, seconds: 1, red: true })] as const;
const SHARES = [share(1, 'linux'), ['out', bytes('LEASE_RED: low tide\n')], share(2, 'macos'), ['out', bytes('LEASE_RED: high tide\n')], ['err', bytes('a warning\n')], share(3, 'linux'), ['out', bytes('LEASE_RED: harbour\n')]] as const;
const last = async (by?: Kind, most = 10_000) => await lastOf(shelfOf(SHARES), 'r1' as Mark, most, by);

test('of a job in shares each system hears only what its own shares have printed', async () => {
  assert.deepEqual(await last('linux'), ['', 'LEASE_RED: low tide\nLEASE_RED: harbour\n']);
  assert.deepEqual(await last('macos'), ['a warning\n', 'LEASE_RED: high tide\n']);
});
test('what was printed before the first share that is seen belongs to no system', async () => {
  const from = bytes('LEASE_RED: harbour\n').length + share(3, 'linux')[1].length;
  assert.deepEqual([await last('linux', from + 15), await last('macos', from + 15)], [['', 'LEASE_RED: harbour\n'], ['', '']]);
});
