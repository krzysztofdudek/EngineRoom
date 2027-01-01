// A program of the person that will take much memory: the receiver sees it, says so, and its name stays there.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedHeavy } from '../../../sim/ports/guard/heavy.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn } from '../../../sim/things/receiving.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import type { Seen } from '../../../src/guard/offers.ts';
import { COMPUTES, its, networkless, SCRIPT, two, typed } from '../../driver/two.ts';

const GB = 2 ** 30;
const RUNS: Seen = { number: 10, start: 10, parent: 1, words: ['/opt/bin/image-model'], folder: '/home/alice', own: 0, gone: 0, job: false };
const machine = () => ({ memory: 32 * GB, memory_free: 26 * GB, memory_held: 6 * GB });
const file = (some: object) => JSON.stringify({ form: 1, cores: 8, ...some });
const NAMED = { own_programs: [{ program: 'image-model', memory_gb: 27 }] };
/** Counts how often the list of the programs is made. */
function counted(programs: Seen[]) {
  const [{ heavy }, looks] = [inventedHeavy(programs), { made: 0 }];
  return { looks, heavy: { ...heavy, async look() { looks.made += 1; return heavy.look(); } } };
}

test('while it runs no job begins that does not fit beside it, the job says why, and the status here names it', async () => {
  const [clock, programs] = [inventedClock(), [RUNS]];
  const anvil = computerIn(networkless, clock, ANVIL, { facts: COMPUTES, script: SCRIPT, lies: () => file(NAMED), machine, heavy: counted(programs).heavy });
  const job = anvil.types(typed('a1'));
  await passes(clock, 20_000);
  assert.equal(anvil.really.size, 0);
  const said = await passing(clock, anvil.command.status());
  assert.ok(typeof said === 'object' && 'form' in said);
  assert.deepEqual(said.kept_for, [{ program: 'image-model', with: [], memory_mb: 27 * 1024 }]);
  const form = new TextDecoder().decode(said.form);
  assert.deepEqual([JSON.parse(form).waiting[0].reasons[0].kept_mb, form.includes('image-model')], [27 * 1024, false]);
  programs.length = 0;
  const over = await passing(clock, job.over);
  assert.equal(typeof over === 'object' && 'how' in over && over.how, 'ran');
});
test('what the queue says of these programs holds here in place of the own list, and the own list again once it says nothing', async () => {
  const { clock, place, anvil } = await two({ anvil: { facts: COMPUTES, lies: () => file({ own_programs: [{ program: 'other-model', memory_gb: 27 }], server: { address: 'kettle.example.com:4600' } }), machine, heavy: counted([RUNS]).heavy } });
  const kept = async () => { const said = await passing(clock, anvil.command.status()); return typeof said === 'object' && 'form' in said ? (said.kept_for ?? []).map(({ program }) => program) : said; };
  await passes(clock, 20_000);
  assert.deepEqual(await kept(), []);
  place.sets('{"form":1,"computers":{"Anvil":{"own_programs":[{"program":"image-model","memory_gb":27}]}}}');
  await passes(clock, 30_000);
  assert.deepEqual(await kept(), ['image-model']);
  place.sets('{"form":1}');
  await passes(clock, 30_000);
  assert.deepEqual(await kept(), []);
});
test('without the setting nobody asks for the programs, and with it the receiver takes the list that its guard has just made', async () => {
  const [clock, plain] = [inventedClock(), counted([RUNS])];
  const anvil = computerIn(networkless, clock, ANVIL, { facts: COMPUTES, script: SCRIPT, lies: () => file({}), machine, heavy: plain.heavy });
  assert.ok(await passing(clock, anvil.types(typed('a1')).over));
  await passes(clock, 60_000);
  assert.equal(plain.looks.made, 0);
  const [both, guarded] = [inventedClock(), counted([RUNS])];
  const heron = computerIn(networkless, both, ANVIL, { facts: COMPUTES, script: SCRIPT, lies: () => file(NAMED), machine, heavy: guarded.heavy });
  await passes(both, 4_500);
  await passing(both, heron.command.guard('on'));
  const before = guarded.looks.made;
  await passes(both, 60_000);
  assert.ok(guarded.looks.made - before <= 13, `${guarded.looks.made - before} lists in a minute`);
});
test('a program that would take more memory than this computer has keeps nothing', async () => {
  const [clock, looked] = [inventedClock(), counted([RUNS])];
  const anvil = computerIn(networkless, clock, ANVIL, { facts: COMPUTES, script: SCRIPT, lies: () => file({ own_programs: [{ program: 'image-model', memory_gb: 33 }] }), machine, heavy: looked.heavy });
  const over = await passing(clock, anvil.types(typed('a1')).over);
  assert.deepEqual([typeof over === 'object' && 'how' in over && over.how, looked.looks.made], ['ran', 0]);
});
test('the queue hears how much is kept, and never for which program', async () => {
  const facts: string[] = [];
  const { clock, place, anvil } = await two({ anvil: { lies: () => file({ ...NAMED, server: { address: 'kettle.example.com:4600' } }), machine, heavy: counted([RUNS]).heavy } });
  const job = anvil.types(typed('a1'));
  await passes(clock, 30_000);
  for (const [, text] of place.state.rows) facts.push(text);
  assert.deepEqual([its(place).map(({ run }) => run), anvil.really.size, facts.some((text) => text.includes('image-model'))], [[null], 0, false]);
  const state = job.states().length;
  assert.ok(state > 0);
});
test('the words of an entry stand in the status here and nowhere else', async () => {
  const works: Seen = { ...RUNS, words: ['/opt/bin/image-model', '-B', '/srv/studio/main.py', '--port', '3941'] };
  const named = { own_programs: [{ program: 'image-model', with: ['main.py', '3941'], memory_gb: 27 }], server: { address: 'kettle.example.com:4600' } };
  const { clock, place, anvil } = await two({ anvil: { lies: () => file(named), machine, heavy: counted([works]).heavy } });
  anvil.types(typed('a1'));
  await passes(clock, 30_000);
  const said = await passing(clock, anvil.command.status());
  assert.ok(typeof said === 'object' && 'form' in said);
  assert.deepEqual(said.kept_for, [{ program: 'image-model', with: ['main.py', '3941'], memory_mb: 27 * 1024 }]);
  const told = [new TextDecoder().decode(said.form), ...[...place.state.rows].map(([, text]) => text)];
  assert.deepEqual([anvil.really.size, told.filter((text) => /image-model|main\.py|3941/.test(text))], [0, []]);
});
