// Only the receiver says that a job hangs: it measures, and it knows what the job has printed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import type { Step } from '../../../sim/worlds/one-job.ts';
import { isCommandWord, isContainerNumber } from '../../../src/shared/domain/texts.ts';
import { inventedClock, stoppedClock } from '../../../sim/things/clock.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { ANVIL, HANDED } from '../../../sim/worlds/two-computers.ts';
import { COMPUTES, networkless, printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

const MINUTE = 60_000;
const [WAITS, HOUR] = [{ print: 'out', text: 'waiting for the server\n' } as const, { rest: 60 * MINUTE } as const];
type World = Awaited<ReturnType<typeof two>>;
const scriptOf = (...steps: readonly Step[]) => ({ ...SCRIPT, steps });
const long = (quiet_minutes: number | null = null) => { const job = typed('a1'); return { ...job, found: { ...job.found, limits: { minutes: 90, quiet_minutes } } }; };
/** So many milliseconds of processor time in each second, since the world began. */
const works = (each: number, clock: () => World['clock'] | undefined) => (): ReturnType<NonNullable<Computer['uses']>> => [{ of: 'worker', processor: (clock()?.now() ?? 0) / 1_000 * each, memory: 1_000_000, still: null }];
async function world(steps: readonly Step[], anvil: Partial<Computer> = {}, each = 0) {
  let its: World | undefined;
  its = await two({ script: scriptOf(...steps), anvil: { uses: works(each, () => its?.clock), ...anvil } });
  return its;
}
/** How it ended, and how many minutes after its command had begun. */
async function ends({ clock, heron, anvil }: World, quiet: number | null = null, from = heron) {
  const job = from.types(long(quiet));
  while (!job.states().includes('begun')) await passes(clock, 100);
  const begun = clock.now();
  const over = await passing(clock, job.over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  return { how: over.how, minutes: Math.round((clock.now() - begun) / MINUTE), quiet: over.quiet_minutes, text: job.text([...anvil.really.keys()][0] as never) };
}

test('a command that did nothing and printed nothing for five minutes is ended, and what it still ran is shown', async () => {
  const { how, minutes, quiet, text } = await ends(await world([WAITS, HOUR]));
  assert.deepEqual([how, minutes, quiet], ['hung', 5, 5]);
  assert.equal(text, `${printedBy(scriptOf(WAITS))}${SCRIPT.left}`);
});

test('the settings of its project can allow longer', async () => {
  const { how, minutes, quiet } = await ends(await world([HOUR]), 15);
  assert.deepEqual([how, minutes, quiet], ['hung', 15, 15]);
});

test('whoever works a little, or prints a line now and then, does not hang', async () => {
  const some = Array.from({ length: 5 }, () => [{ rest: 4 * MINUTE }, WAITS]).flat();
  for (const [each, steps, is] of [[21, [{ rest: 20 * MINUTE }], 'ran'], [19, [{ rest: 20 * MINUTE }], 'hung'], [0, some, 'ran']] as const) assert.equal((await ends(await world(steps, {}, each))).how, is, `${each}`);
});

test('a sleep of the computer does not count', async () => {
  const its = await world([{ rest: 4 * MINUTE }, WAITS]);
  const job = its.heron.types(long());
  while (!job.states().includes('begun')) await passes(its.clock, 100);
  await passes(its.clock, 2 * MINUTE);
  its.clock.sleeps(60 * MINUTE);
  const over = await passing(its.clock, job.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
});

test('while somebody has the system hold it still it does not hang, and after that it has its whole time', async () => {
  const its = await world([HOUR], { frozen: { from: 2 * MINUTE, until: 20 * MINUTE } });
  const { how } = await ends(its);
  assert.equal(how, 'hung');
  assert.ok(its.clock.now() > 25 * MINUTE && its.clock.now() < 27 * MINUTE, `${its.clock.now()}`);
});

test('nobody says that a job hangs when a container of it cannot be measured', async () => {
  const number = given(isContainerNumber, 'c1'.repeat(32));
  for (const isSeen of [true, false]) {
    const uses: Computer['uses'] = (containers) => ['worker', ...isSeen ? containers : []].map((of) => ({ of, processor: 20, memory: 1_000_000, still: null }));
    assert.equal((await ends(await world([{ container: number }, { rest: 20 * MINUTE }], { uses }))).how, isSeen ? 'hung' : 'ran');
  }
});

test('a receiver that begins anew while a job hangs gives it its time once more, and then ends it', async () => {
  const its = await world([HOUR]);
  its.clock.ring(4 * MINUTE, () => its.anvil.receivers.at(-1)?.end());
  const { how, minutes } = await ends(its);
  assert.deepEqual([how, minutes], ['hung', 9]);
});

/** A job in the person's own folder that does nothing itself for seven minutes. */
async function inFolder(command: string, { quiet = null, minutes = 90, ends, stands, ...more }: Partial<Computer> & { /** The receiver itself is held still meanwhile. */ readonly stands?: { readonly from: number; readonly until: number }; readonly quiet?: number | null; readonly minutes?: number; /** When its receiver ends. */ readonly ends?: number } = {}) {
  const [clock, job] = [inventedClock(), long()];
  const script = { ...scriptOf({ rest: 7 * MINUTE }), job: { ...SCRIPT.job, code: null, packages: null, prepare: null }, made: [] };
  const anvil = computerIn(networkless, stands ? stoppedClock(clock, stands) : clock, ANVIL, { facts: { ...COMPUTES, areas: null }, script, alone: true, ...more });
  const its = anvil.types({ ...job, picture: null, typed: { ...job.typed, no_job: true }, found: { ...job.found, limits: { minutes, quiet_minutes: quiet }, runs: 'asked', job: { ...job.found.job, command: command.split(' ').map((one) => given(isCommandWord, one)), prepare: null, keep: [], folder: HANDED.typed.folder } } });
  if (ends !== undefined) clock.ring(ends, () => { assert.ok(its.states().includes('begun')); anvil.receivers.at(-1)?.end(); });
  const over = await passing(clock, its.over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  assert.equal(anvil.receivers.length, ends === undefined ? 1 : 2);
  return [over.how, Math.floor(clock.now() / MINUTE)];
}
const [INSIDE, SCRIPT_ALONE] = ['docker exec kiln npm test', [['bash', 'checks.sh']]];
const HANDS_ON = [...SCRIPT_ALONE, INSIDE.split(' ')];

test('nobody says that a command hangs which is known to work in a container that was there already', async () => {
  assert.deepEqual([await inFolder(INSIDE), await inFolder('npm test')], [['ran', 7], ['hung', 5]]);
});

test('nor does a job in the own folder hang while a program in it hands the work on to a container, and once that one has gone it has its whole time', async () => {
  assert.deepEqual(await inFolder('bash checks.sh', { words: () => HANDS_ON }), ['ran', 7]);
  let looks = 0;
  assert.deepEqual(await inFolder('bash checks.sh', { words: () => { looks += 1; return looks <= 90 ? HANDS_ON : SCRIPT_ALONE; } }), ['hung', 6]);
});

test('for such a job the limit of minutes holds, and the time that its project names for the command', async () => {
  assert.deepEqual(await inFolder(INSIDE, { minutes: 6 }), ['too-long', 6]);
  for (const command of [INSIDE, 'bash checks.sh']) assert.deepEqual(await inFolder(command, { words: () => HANDS_ON, quiet: 6 }), ['hung', 6], command);
});

test('a job on a copy hangs all the same, because the containers that it starts are named', async () => {
  const its = await world([HOUR], { words: () => HANDS_ON });
  assert.equal((await ends(its, null, its.anvil)).how, 'hung');
});

test('a receiver that takes over such a job while it runs does not say that it hangs either', async () => {
  for (const command of [INSIDE, 'bash checks.sh']) assert.deepEqual(await inFolder(command, { words: () => HANDS_ON, ends: MINUTE }), ['ran', 7], command);
});

test('a receiver that was held still itself does not count that time, and neither that in which the system tells it nothing of the programs', async () => {
  assert.deepEqual(await inFolder('npm test', { stands: { from: MINUTE, until: 6 * MINUTE } }), ['ran', 7]);
  assert.deepEqual(await inFolder('bash checks.sh', { words: () => 'could not ask' }), ['ran', 7]);
});
