import assert from 'node:assert/strict';
import { chmod, copyFile, mkdtemp, open, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { shelfForState } from '../../../sim/ports/shared/keeper.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { sqliteKeeper } from '../../../src/shared/adapters/keeper/sqlite.ts';
import { isWholePath } from '../../../src/shared/domain/texts.ts';
import type { Change, Kept, Keeper } from '../../../src/shared/ports/keeper.ts';

type Place = {
  readonly keeper: Keeper;
  /** The state as it lies there when its program is gone in the middle of its work. */
  crashed(): Promise<Keeper>;
  /** The lock is lost, so that a second program gets in. */
  losesLock(): Promise<void>;
  damages(): Promise<void>;
  /** From now on there is no room for more. */
  fills(): Promise<void>;
  /** How many damaged ones lie beside it. */
  aside(): Promise<number>;
  /** The system gives nobody the file, or gives it again. */
  shuts(now: boolean): Promise<void>;
};
const change = (puts: Readonly<Record<string, string>>, ...drops: readonly string[]): Change => ({ puts: new Map(Object.entries(puts)), drops });
const has = (rows: ReadonlyMap<string, string>) => Object.fromEntries([...rows].sort(([a], [b]) => a < b ? -1 : 1));
async function opened(keeper: Keeper): Promise<Kept> { const kept = await keeper.open(); assert.ok(typeof kept !== 'string', String(kept)); return kept; }

function contract(side: string, place: () => Promise<Place>) {
  const about = (what: string, does: (at: Place) => Promise<void>) => test(`${side} keeper: ${what}`, async () => { await does(await place()); });
  about('gives back what it has kept, and one program has it at a time', async ({ keeper }) => {
    const first = await opened(keeper);
    assert.deepEqual([first.was, has(first.rows)], ['new', {}]);
    assert.equal(await first.keep(change({ a: '1', b: '{"two":"\u00fc"}' })), 'kept');
    assert.equal(await first.keep(change({ a: '3', c: '4' }, 'b', 'never there')), 'kept');
    assert.deepEqual(has(await first.copy()), { a: '3', c: '4' });
    assert.equal(await keeper.open(), 'held');
    await first.close();
    const second = await opened(keeper);
    assert.deepEqual([second.was, has(second.rows)], ['there', { a: '3', c: '4' }]);
    await second.close();
  });
  about('a program that is gone leaves all that it has kept', async (at) => {
    const first = await opened(at.keeper);
    await first.keep(change({ a: '1' }));
    await first.keep(change({ b: '2' }));
    const next = await opened(await at.crashed());
    assert.deepEqual([next.was, has(next.rows)], ['there', { a: '1', b: '2' }]);
    await next.close();
    await first.close();
  });
  about('a holder that has lost its place keeps nothing more', async (at) => {
    const first = await opened(at.keeper);
    await first.keep(change({ a: '1' }));
    await at.losesLock();
    const second = await opened(at.keeper);
    assert.equal(await first.keep(change({ a: '2' })), 'another-holder');
    assert.equal(await second.keep(change({ b: '3' })), 'kept');
    assert.deepEqual(has(await second.copy()), { a: '1', b: '3' });
    await first.close();
    await second.close();
  });
  about('a damaged state lies aside, each one under a name of its own', async (at) => {
    for (const nth of [1, 2]) {
      const kept = await opened(at.keeper);
      await kept.keep(change({ a: `${nth}` }));
      await kept.close();
      await at.damages();
      const next = await opened(at.keeper);
      assert.deepEqual([next.was, has(next.rows), await at.aside()], ['damaged', {}, nth]);
      await next.close();
    }
  });
  about('a state that the system does not give stays as it is', async (at) => {
    const first = await opened(at.keeper);
    await first.keep(change({ a: '1' }));
    await first.close();
    await at.shuts(true);
    assert.deepEqual([await at.keeper.open(), await at.keeper.open(), await at.aside()], ['could not ask', 'could not ask', 0]);
    await at.shuts(false);
    const next = await opened(at.keeper);
    assert.deepEqual([next.was, has(next.rows)], ['there', { a: '1' }]);
    await next.close();
  });
  about('what goes for good is gone, and the rest stays', async ({ keeper }) => {
    const kept = await opened(keeper);
    await kept.keep(change({ a: '1', b: '2' }));
    await kept.keep(change({ c: '3' }, 'b'));
    assert.equal(await kept.wipe(), true);
    assert.deepEqual(has(await kept.copy()), { a: '1', c: '3' });
    await kept.close();
    const next = await opened(keeper);
    assert.deepEqual([next.was, has(next.rows)], ['there', { a: '1', c: '3' }]);
    await next.close();
  });
  about('without room it keeps nothing of a change, and all that was there', async (at) => {
    const kept = await opened(at.keeper);
    await kept.keep(change({ a: '1', b: '2' }));
    await at.fills();
    assert.equal(await kept.keep(change({ a: '9', c: 'x'.repeat(200_000) }, 'b')), 'no-room');
    assert.deepEqual(has(await kept.copy()), { a: '1', b: '2' });
    assert.equal(await kept.keep(change({}, 'b')), 'kept', 'what is taken away needs no room');
    assert.deepEqual(has(await kept.copy()), { a: '1' });
    await kept.close();
  });
}

contract('simulated', async () => {
  const shelf = shelfForState();
  return {
    keeper: shelf.keeper, crashed: async () => { shelf.vanishes(); return shelf.keeper; }, losesLock: async () => { shelf.vanishes(); },
    damages: async () => { shelf.damages(); }, fills: async () => { shelf.isFull(true); }, aside: async () => shelf.aside, shuts: async (now) => { shelf.isShut(now); },
  };
});

const folder = await mkdtemp(join(tmpdir(), 'keeper-'));
after(() => rm(folder, { recursive: true, force: true }));
let count = 0;
contract('real', async () => {
  const at = join(folder, `${count += 1}-`);
  // The limit takes the place of a full disk, which nobody can have here without an administrator.
  const on = (path: string) => sqliteKeeper(given(isWholePath, path), 100_000);
  return {
    keeper: on(`${at}state`),
    async crashed() { for (const more of ['', '-wal']) await copyFile(`${at}state${more}`, `${at}after${more}`); return on(`${at}after`); },
    losesLock: () => rm(`${at}state.lock`),
    damages: () => writeFile(`${at}state`, 'no state at all, but long enough to be looked at '.repeat(200)),
    fills: async () => {},
    shuts: (now) => chmod(`${at}state`, now ? 0 : 0o600),
    aside: async () => (await readdir(folder)).filter((name) => `${folder}/${name}`.startsWith(`${at}state.damaged-`) && !name.endsWith('-wal')).length,
  };
});

test('real keeper: nothing of what goes for good can be read in the file or beside it, while the state is open', async () => {
  const path = join(folder, 'wiped');
  const kept = await opened(sqliteKeeper(given(isWholePath, path)));
  const lies = async () => { let found = 0; for (const name of await readdir(folder)) if (name.startsWith('wiped') && !name.endsWith('.lock') && (await readFile(join(folder, name))).includes('a-secret-EXAMPLE')) found += 1; return found; };
  await kept.keep(change({ m: 'a-secret-EXAMPLE' }));
  // The pages are divided, so the row moves and leaves its bytes behind.
  for (let nth = 0; nth < 60; nth += 1) await kept.keep(change({ [`${nth % 2 ? 'a' : 'z'} ${nth}`]: 'x'.repeat(900) }));
  assert.ok(await lies() > 0);
  await kept.keep(change({}, 'm'));
  assert.equal(await kept.wipe(), true);
  assert.deepEqual([await lies(), (await kept.copy()).size], [0, 60]);
  await kept.close();
});

test('real keeper: a state that is damaged in its middle is not taken for a whole one', async () => {
  const path = join(folder, 'middle');
  const keeper = sqliteKeeper(given(isWholePath, path));
  const kept = await opened(keeper);
  await kept.keep(change(Object.fromEntries(Array.from({ length: 200 }, (_, nth) => [`row ${nth}`, 'x'.repeat(500)]))));
  await kept.close();
  const file = await open(path, 'r+');
  await file.write('nothing that anybody wrote '.repeat(100), 8 * 4096);
  await file.close();
  const next = await opened(keeper);
  assert.deepEqual([next.was, next.rows.size], ['damaged', 0]);
  await next.close();
});
