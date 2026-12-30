// `--remove` where the queue is kept, while computers may be rented. Design, part 1, "Getting rid of it".
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { SERVICE_KEY } from '../../../sim/things/queue.ts';
import { KETTLE, name } from '../../../sim/worlds/two-computers.ts';
import { sqliteKeeper } from '../../../src/shared/adapters/keeper/sqlite.ts';
import type { Rows } from '../../../src/shared/ports/keeper.ts';
import type { WholePath } from '../../../src/shared/domain/texts.ts';
import { say } from '../../../src/words/offers.ts';
import { desk } from '../../driver/desk.ts';
import { HERE, home } from '../../driver/installing.ts';
import { NOT_REAL } from '../../driver/real.ts';

type Home = ReturnType<typeof home>;
/** What the command says when these may be left. */
const off = (...there: readonly string[]) => say({ say: 'rent-off', now: true, there: there.map((one) => name(one)) });
const ASKED = 'lease rent off --now';
const LINE = '.oma/engine-room/data/queue/line';
/** What a version says that rents nothing. A person who has rented can have gone back to one. */
const OLDER = 'lease: lease rent is not in this version yet. Nothing changed';
const NO_ANSWER = 'the queue does not answer';
const nobody = (why: string) => `Engine Room: Nobody knows whether a computer is still rented, because ${why}. The site of boat.dev shows it. When none is left there, type --remove --nothing-rented`;

/** What a queue keeps on its disk before and after a person has given the first limit, which asks for the key of the service. */
async function kept(): Promise<{ readonly before: Rows; readonly after: Rows }> {
  const queue = await desk({ self: KETTLE });
  const before = new Map(queue.place.state.rows);
  await queue.asks.rent(KETTLE, { do: 'limit', day: 6_000_000, month: 40_000_000, key: SERVICE_KEY });
  return { before, after: queue.place.state.rows };
}
const about = (what: string, does: (at: Home, keeps: (rows: Rows) => Promise<void>) => Promise<void>) => test(`real installer: ${what}`, { skip: NOT_REAL }, async (t) => {
  const at = home(HERE);
  t.after(at.leaves);
  at.offers('1.0.0');
  await at.types(['--queue', '127.0.0.1', '4700']);
  // On a Mac the installation takes a service away too, before it lays it anew.
  at.put('asked', '');
  at.takes(LINE);
  await does(at, async (rows) => {
    const state = await sqliteKeeper(at.path(LINE) as WholePath).open();
    assert.ok(typeof state === 'object');
    t.after(() => state.close());
    // The queue that has it runs on, so the state stays open while the installer looks into it.
    assert.equal(await state.keep({ puts: rows, drops: [] }), 'kept');
  });
});
const removes = async (at: Home, ...more: readonly string[]) => {
  const { exit, out } = await at.types(['--remove', ...more]);
  return { exit, last: out.trim().split('\n').at(-1), out, asked: at.asked().filter((words) => words === ASKED).length, stands: at.has(LINE) && at.lies().length > 0 && !at.asked().some((words) => /disable|bootout/.test(words)) };
};

about('--remove asks nobody about rented computers where no limit was ever set', async (at, keeps) => {
  await keeps((await kept()).before);
  const { exit, asked } = await removes(at);
  assert.deepEqual([exit, asked, at.lies()], [0, 0, []]);
});
about('--remove has the rented computers ended before the queue goes', async (at, keeps) => {
  await keeps((await kept()).after);
  at.put('rents', `0 ${off()}`);
  const { exit, asked } = await removes(at);
  assert.deepEqual([exit, asked, at.lies()], [0, 1, []]);
  const all = at.asked();
  assert.ok(all.indexOf(ASKED) < all.findIndex((words) => /disable|bootout/.test(words)), all.join('\n'));
});
about('--remove asks about rented computers also where only an older version has left its key in the state', async (at, keeps) => {
  await keeps(new Map([...(await kept()).before, ['beside rent service', SERVICE_KEY]]));
  at.put('rents', `0 ${off()}`);
  const { exit, asked } = await removes(at);
  assert.deepEqual([exit, asked, at.lies()], [0, 1, []]);
});
about('--remove stops before anything goes while a rented computer may be left, and names it', async (at, keeps) => {
  await keeps((await kept()).after);
  for (const [there, names] of [[['Rented 2'], 'Rented 2'], [['Rented 1', 'Rented 3', 'Rented 12'], 'Rented 1, Rented 12, Rented 3']] as const) {
    at.put('rents', `1 ${off(...there)}`);
    const { exit, last, stands } = await removes(at);
    assert.deepEqual([exit, last, stands], [1, `Engine Room: These rented computers may still run: ${names}. Renting is off now, and the queue still stands. Type the same again in a minute, or end them at boat.dev and type --remove --nothing-rented`, true]);
  }
});
about('--remove stops when nobody can say what is rented, and goes on once a person has looked', async (at, keeps) => {
  await keeps((await kept()).after);
  for (const [said, why] of [[`1 lease: ${NO_ANSWER}. Nothing changed`, NO_ANSWER], ['1 lease: the disk is full', 'renting could not be switched off'], ['70 it broke', 'renting could not be switched off'], [`2 ${OLDER}`, 'renting could not be switched off']] as const) {
    at.put('rents', said);
    const { exit, last, out, stands } = await removes(at);
    assert.deepEqual([exit, last, stands], [1, nobody(why), true]);
    assert.ok(why === NO_ANSWER || out.includes(said.replace(/^\d+ /, '')), out);
  }
  at.takes('rents');
  const { exit } = await removes(at, '--nothing-rented', '--with-jobs');
  assert.deepEqual([exit, at.lies()], [0, []]);
});
about('--remove takes no state for one that never rented when it cannot read it, or when an older one lies aside', async (at, keeps) => {
  at.put(LINE, 'this is no state');
  at.put('rents', `1 lease: ${NO_ANSWER}. Nothing changed`);
  assert.deepEqual([(await removes(at)).last, at.has(LINE)], [nobody(NO_ANSWER), true]);
  await keeps((await kept()).before);
  assert.ok(readdirSync(at.path('.oma/engine-room/data/queue')).includes('line.damaged-1'), 'the queue sets aside what it cannot read');
  const { exit, last, stands } = await removes(at);
  assert.deepEqual([exit, last, stands], [1, nobody('the state of the queue was damaged once, and it began a new one'), true]);
});
about('--remove knows its own words and no others', async (at) => {
  for (const words of [['--with-job'], ['--nothing-rented', 'x']]) assert.deepEqual((await removes(at, ...words)).last, 'Engine Room: behind --remove stands nothing, --with-jobs or --nothing-rented. Nothing changed');
  assert.ok(at.lies().includes('1.0.0'));
});
