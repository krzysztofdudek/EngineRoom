// What a person writes into `computer.json`, and what the receiver makes of it while it begins and while it runs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import type { Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { COMPUTES, its, networkless, SCRIPT, two, typed } from '../../driver/two.ts';

const file = (some: object) => JSON.stringify({ form: 1, cores: 8, ...some });
const SERVER = { address: 'kettle.example.com:4600' };
const [ALONE, IN_QUEUE] = [file({}), file({ server: SERVER })];
type Lies = ReturnType<NonNullable<Computer['lies']>>;
function writes(first: Lies, more: Partial<Computer> = {}) {
  const [clock, on] = [inventedClock(), { file: first }];
  return { clock, on, anvil: computerIn(networkless, clock, ANVIL, { facts: COMPUTES, script: SCRIPT, lies: () => on.file, ...more }) };
}
type Its = ReturnType<typeof writes>;
const ran = (over: Over | Refusal | Unsure | 'no answer') => typeof over === 'object' && 'what' in over ? over.how : JSON.stringify(over);
async function coresOf({ clock, anvil }: Pick<Its, 'clock' | 'anvil'>): Promise<number> {
  const said = await passing(clock, anvil.command.status());
  assert.ok(typeof said === 'object' && 'form' in said, JSON.stringify(said));
  return JSON.parse(new TextDecoder().decode(said.form)).groups[0].cores;
}
const no = (why: string, field: string | null = null) => ({ refused: 'cannot-begin', why, field });

test('a receiver that cannot tell which queue it asks takes no job, says why at once, and begins when the file is mended', async () => {
  const TABLE: readonly (readonly [Lies, object])[] = [
    [file({ server: { address: 'kettle:46O0' } }), no('wrong-value', 'server')], [file({ server: { adress: 'kettle:4600' } }), no('wrong-value', 'server')], [file({ server: { address: '203.0.113.7:4600' } }), no('not-private', 'server')],
    [file({ sever: SERVER }), no('no-such-field', 'sever')], ['{"form":1,"cores":12', no('wrong-file')], ['{"form":2}', no('other-form')], ['could not ask', no('unread-file')],
  ];
  for (const [lies, why] of TABLE) {
    const { clock, on, anvil } = writes(lies);
    const about = String(lies);
    const [job, before] = [typed('a1'), clock.now()];
    assert.deepEqual([await passing(clock, anvil.types(job).over), await passing(clock, anvil.command.status())], [why, why], about);
    assert.ok(clock.now() - before < 1_000, `${about}: nobody waits for half a minute`);
    await passes(clock, 60_000);
    assert.deepEqual([anvil.really.size, anvil.receivers.length, anvil.stopped], [0, 1, []], about);
    on.file = ALONE;
    await passes(clock, 2_000);
    assert.equal(ran(await passing(clock, anvil.types(job).over)), 'ran', about);
    assert.deepEqual([anvil.receivers.length, anvil.stopped], [1, []], about);
  }
});
test('an unknown field beside a queue, and a wrong one that says nothing of the queue, keep nobody from working', async () => {
  for (const [lies, cores] of [[file({ colour: 'red', server: SERVER }), 8], [file({ cores: '8' }), 1], ['absent', 1]] as const) {
    const { clock, anvil } = lies === 'absent' || !lies.includes('server') ? writes(lies) : { ...await two({ anvil: { lies: () => lies } }) };
    assert.equal(ran(await passing(clock, anvil.types(typed('a1')).over)), 'ran', lies);
    if (cores === 1) { const [first, second] = [anvil.types(typed('a2')), anvil.types(typed('a3'))]; await passes(clock, 3_000); assert.equal(anvil.groups.size, 1, `${lies}: one at a time`); await passing(clock, Promise.all([first.over, second.over])); }
  }
});
test('the cores of a file that changes count at the next look, a wrong one keeps the last, and no receiver ends for it', async () => {
  const at = writes(ALONE);
  const { clock, on, anvil } = at;
  await passes(clock, 1_000);
  const cores = [];
  for (const next of [ALONE, file({ cores: 4 }), file({ cores: 'four' }), '{', 'could not ask', file({ cores: 3, sever: SERVER }), file({ cores: 6 })]) { on.file = next; await passes(clock, 11_000); cores.push(await coresOf(at)); }
  assert.deepEqual([cores, anvil.receivers.length, anvil.stopped], [[8, 4, 4, 4, 4, 4, 6], 1, []]);
});
test('a computer that gets a queue asks it without anybody who starts something, and a file that is away for a moment changes nothing', async () => {
  const on = { file: IN_QUEUE };
  const { clock, place, anvil } = await two({ anvil: { lies: () => on.file } });
  await passes(clock, 5_500);
  on.file = ALONE;
  await passes(clock, 5_000);
  on.file = IN_QUEUE;
  await passes(clock, 30_000);
  assert.deepEqual(anvil.stopped, []);
  on.file = ALONE;
  await passes(clock, 20_000);
  assert.deepEqual([anvil.stopped, anvil.receivers.length], [['new-settings'], 2]);
  assert.equal(ran(await passing(clock, anvil.types(typed('a1')).over)), 'ran');
  assert.equal(its(place).length, 0, 'the queue has heard nothing of it');
  on.file = IN_QUEUE;
  await passes(clock, 20_000);
  assert.equal(ran(await passing(clock, anvil.types(typed('a2')).over)), 'ran');
  assert.ok(its(place).some(({ asks }) => asks.mark === 'a2'), 'the queue has given it');
});
test('a receiver makes way for one with other settings only when nothing waits or runs', async () => {
  const { clock, on, anvil } = writes(ALONE);
  const job = anvil.types(typed('a1'));
  while (!job.states().includes('begun')) await passes(clock, 100);
  const waits = async () => { const said = await passing(clock, anvil.command.status()); return typeof said === 'object' && 'waits_to_change' in said && said.waits_to_change; };
  assert.equal(await waits(), false);
  on.file = file({ secret_files: ['~/.netrc'] });
  await passes(clock, 11_000);
  assert.deepEqual([await waits(), anvil.groups.size], [true, 1], 'and says so while it waits');
  assert.equal(ran(await passing(clock, job.over)), 'ran');
  assert.deepEqual(anvil.stopped, []);
  await passes(clock, 20_000);
  assert.deepEqual([anvil.stopped, [...anvil.really.values()].map(({ began }) => began)], [['new-settings'], [1]]);
});
test('a line that a newer version has written, or that the system does not give, is said at the door until that is over', async () => {
  for (const [bars, why] of [['isNewer', 'newer-state'], ['isShut', 'unread-state']] as const) {
    const { clock, anvil } = writes(ALONE);
    anvil.state[bars](true);
    await passes(clock, 100);
    assert.deepEqual([await passing(clock, anvil.types(typed('a1')).over), await passing(clock, anvil.command.status())], [no(why), no(why)]);
    assert.ok(clock.now() < 1_000);
    anvil.state[bars](false);
    await passes(clock, 6_000);
    assert.equal(ran(await passing(clock, anvil.types(typed('a1')).over)), 'ran');
    assert.deepEqual(anvil.stopped, []);
  }
});
test('while another receiver has the line, one that finds a wrong file leaves its door alone', async () => {
  const { clock, anvil } = writes('{');
  const kept = await anvil.state.keeper.open();
  assert.ok(typeof kept === 'object');
  await passes(clock, 20_000);
  assert.equal(await anvil.knocks(), 'nobody');
  assert.ok(anvil.stopped.length > 1 && anvil.stopped.every((why) => why === 'held'), JSON.stringify(anvil.stopped));
});
test('a computer that gets another name while a job runs there ends that job once, and its command hears of it', async () => {
  for (const next of [file({ name: 'Heron' }), file({ name: 'Heron', server: SERVER })]) {
    const { clock, on, anvil } = writes(ALONE);
    const [job, waits] = [anvil.types(typed('a1')), anvil.types(typed('a2'))];
    while (!job.states().includes('begun')) await passes(clock, 100);
    on.file = next;
    anvil.receivers.at(-1)?.end();
    assert.deepEqual([ran(await passing(clock, job.over)), ran(await passing(clock, waits.over))], ['ran', 'ran'], next);
    await passes(clock, 60_000);
    assert.deepEqual([...anvil.really.values()].map(({ began }) => began), [1, 1], next);
  }
});
