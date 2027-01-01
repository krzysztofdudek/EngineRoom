// `lease check`: what is whole, and what is said of each thing that is not.
import assert from 'node:assert/strict';
import test from 'node:test';
import { settled } from '../../../sim/pace.ts';
import { inventedDoorway } from '../../../sim/ports/talk/here.ts';
import { clockOf } from '../../../sim/ports/shared/clock.ts';
import { inventedInstalled, type Laid } from '../../../sim/ports/words/installed.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { nameOf, types } from '../../../sim/things/typing.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isWholePath } from '../../../src/shared/domain/texts.ts';
import { openHere, peeksAt, seesEnded, type KeyFiles, type Peeked, type ToOwnQueue } from '../../../src/talk/offers.ts';
import { checked, type Checked } from '../../../src/words/offers.ts';
import saved from '../../saved/words/check/1.json' with { type: 'json' };

const HOME = given(isWholePath, '/home/alice');
const KEY = { bytes: () => new Uint8Array(32) };
const ASKS = '{"server":{"address":"kettle.example.com:4600","key_file":"~/.oma/engine-room/config/key"}}';
type There = {
  readonly laid?: Partial<Laid>; readonly settings?: string | 'absent'; readonly tuning?: string | 'absent' | 'could not ask'; readonly key?: 'right' | 'absent' | 'open-to-others';
  readonly peeked?: Peeked; readonly queue?: 'answers' | 'silent'; readonly keys?: Awaited<ReturnType<KeyFiles['all']>>;
};
const WHOLE: Partial<Laid> = { laid: { version: nameOf('1.0.0') } };
function look({ laid = WHOLE, settings = 'absent', tuning = 'absent', key = 'right', peeked = 'nobody', queue = 'answers', keys = 'absent' }: There = {}): Promise<Checked> {
  const own: ToOwnQueue = { rent: async () => queue === 'silent' ? { refused: 'connection-ended' } : { form: new Uint8Array() }, order: async () => 'nobody' };
  return checked({
    home: HOME, memory: 32 * 2 ** 30, installed: inventedInstalled(laid), settings: { read: async () => settings === 'absent' ? settings : { text: settings }, write: async () => assert.fail('a check changes nothing') },
    tuning: { read: async () => tuning === 'absent' || tuning === 'could not ask' ? tuning : { text: tuning }, write: async () => assert.fail('a check changes nothing') },
    keys: { one: async () => key === 'right' ? KEY : key, all: async () => keys, drop: async () => assert.fail('a check changes nothing') }, now: () => Date.parse('2027-04-14T12:00:00Z'), receiver: async () => peeked, queue: own,
  });
}
const wrong = async (there: There) => (await look(there)).form.wrong.map(({ code, of }) => of ? `${code} ${of}` : code);

test('one laptop alone without services is whole, with a receiver and without one', async () => {
  assert.deepEqual((await look()).form, { version: '1.0.0', receiver_version: null, whole: true, wrong: [], computers: null });
  assert.deepEqual(await wrong({ peeked: { number: null, trouble: null, queue: null } }), []);
  for (const server of ['{}', '{"key_file":"~/.oma/engine-room/config/key"}']) assert.deepEqual(await wrong({ settings: `{"server":${server}}`, key: 'absent' }), [], 'one without an address names no queue');
});
test('a server without an address is said in one more line, and changes neither the exit code nor the form', async () => {
  const LINE = 'lease: this computer asks no queue: "server" in ~/.oma/engine-room/config/computer.json has no address\n';
  const WHOLE_LINE = 'lease: the installation here is whole, version 1.0.0\n';
  for (const [settings, more] of [['{"server":{}}', LINE], ['{"server":{"key_file":"~/.oma/engine-room/config/key"}}', LINE], ['{}', ''], ['absent', '']] as const) {
    const there = () => look({ settings, key: 'absent' });
    const [read, asked] = [await types(['check'], { checked: there }), await types(['check', '--json'], { checked: there })];
    assert.deepEqual([read.exit, read.screen.shown], [0, WHOLE_LINE + more], settings);
    assert.deepEqual([asked.exit, JSON.parse(asked.screen.out)], [0, { form: 1, ...(await there()).form }], settings);
  }
  const broken = await types(['check'], { checked: () => look({ settings: '{"server":{}}', peeked: 'silent' }) });
  assert.equal(broken.exit, 1);
  assert.ok(broken.screen.shown.endsWith(LINE) && broken.screen.shown.split('\n').length === 3, broken.screen.shown);
});
test('the computer that keeps the queue names the settings that have no meaning any more in one more line, and is whole all the same', async () => {
  const keeps = { ...WHOLE, queue: 'runs', keeps: true } as const;
  const lines = async (tuning: string, laid: Partial<Laid> = keeps) => {
    const there = () => look({ laid, tuning, keys: { keys: new Map(), wrong: [] } });
    const [read, asked] = [await types(['check'], { checked: there }), await types(['check', '--json'], { checked: there })];
    assert.deepEqual([read.exit, asked.exit, JSON.parse(asked.screen.out)], [0, 0, { form: 1, ...(await there()).form }]);
    return read.screen.shown.trimEnd().split('\n').slice(1);
  };
  assert.deepEqual(await lines('{"form":1,"calmMinutes":5}'), ['lease: tuning.json: "calmMinutes" has no meaning any more. It can be taken out']);
  assert.deepEqual(await lines('{"form":1,"calmMinutes":5,"computers":{"Anvil":{"leaveMemoryGb":2}}}'), ['lease: tuning.json: "leaveMemoryGb" and "calmMinutes" have no meaning any more. They can be taken out']);
  assert.deepEqual(await lines('{"form":1,"room":"by-use","jobs":5,"leaveCores":2}'), ['lease: tuning.json: "leaveCores" has no effect where "room" is "by-use"']);
  assert.deepEqual(await lines('{"form":1,"calmMinutes":5,"computers":{"Anvil":{"room":"by-use","jobs":2,"cores":6}}}'), ['lease: tuning.json: "calmMinutes" has no meaning any more. It can be taken out', 'lease: tuning.json: "cores" and "jobs" have no effect where "room" is "by-use"']);
  for (const tuning of ['{"form":1,"agedMinutes":20}', '{"form"', 'null', 'absent', 'could not ask']) assert.deepEqual(await lines(tuning), [], tuning);
  assert.deepEqual(await lines('{"form":1,"calmMinutes":5}', WHOLE), [], 'elsewhere nobody reads that file');
});
test('each thing that is not whole has its code', async () => {
  assert.deepEqual(await wrong({ laid: {} }), ['not-installed']);
  assert.deepEqual(await wrong({ laid: { laid: 'incomplete' }, settings: '{"cores":"many"}' }), ['program-incomplete', 'settings-wrong cores']);
  assert.deepEqual(await wrong({ settings: '{"own_programs":[{"program":"image-model","memory_gb":64}]}' }), ['settings-wrong own_programs']);
  assert.deepEqual(await wrong({ settings: ASKS, laid: { ...WHOLE, receiver: 'stopped' }, key: 'open-to-others' }), ['receiver-service-stopped', 'key-open-to-others', 'receiver-silent']);
  assert.deepEqual(await wrong({ settings: ASKS, peeked: { number: 7, trouble: 'key-refused', queue: 'silent' }, laid: { ...WHOLE, receiver: 'runs', runs: new Map([[7, nameOf('0.9.0')]]) } }), ['receiver-other-version', 'key-refused']);
  assert.deepEqual(await wrong({ settings: ASKS, peeked: { number: 7, trouble: null, queue: 'silent' }, laid: { ...WHOLE, receiver: 'runs' } }), ['queue-silent']);
  assert.deepEqual(await wrong({ peeked: 'silent' }), ['receiver-silent']);
  assert.deepEqual(await wrong({ peeked: 'cannot-begin' }), ['receiver-cannot-begin']);
});
test('the computer that keeps the queue names each computer that has a key there, and whether the queue can use it', async () => {
  const keys = { keys: new Map([[nameOf('Heron'), KEY]]), wrong: [{ name: nameOf('Anvil'), why: 'open-to-others' as const }] };
  const { form } = await look({ laid: { ...WHOLE, queue: 'runs', keeps: true }, keys, queue: 'silent' });
  assert.deepEqual(form.computers, [{ name: 'Anvil', usable: false, why: 'open-to-others' }, { name: 'Heron', usable: true, why: null }]);
  assert.deepEqual(form.wrong.map(({ code }) => code), ['queue-silent', 'computer-key-unusable']);
});
test('a check prints one line for each thing with what to do, or the form, and ends with 0 or 1', async () => {
  const whole = await types(['check']);
  assert.deepEqual([whole.exit, whole.screen.shown], [0, 'lease: the installation here is whole, version 1.0.0\n']);
  const not = await types(['check'], { checked: () => look({ peeked: 'silent', laid: { laid: 'incomplete' } }) });
  assert.equal(not.exit, 1);
  assert.equal(not.screen.shown, 'lease: what is installed is not all there. Type the first command of the installation again, with --from an older release if the newest does not mend it\n'
    + 'lease: the program that runs the jobs of this computer does not answer. What it said stands in ~/.oma/engine-room/data/receiver.log; lease status starts it where no service does\n');
  const form = await types(['check', '--json'], { checked: async () => ({ form: { ...saved, form: undefined } as never, faults: [], number: null, unaddressed: false, gone: [], idle: [] }) });
  const SAY = ['the program that runs the jobs here is of 0.9.0, and 1.0.0 is installed. Restart this computer', 'the queue cannot use the key file of Anvil: it is open to others, so close it with chmod 600'];
  assert.deepEqual([form.exit, JSON.parse(form.screen.out)], [1, { ...saved, wrong: saved.wrong.map((one, at) => ({ ...one, say: SAY[at] })) }]);
  const there = () => look({ settings: '{"cores":"many","colour":"red"}', peeked: 'silent', laid: { laid: 'incomplete' } });
  const [read, asked] = [await types(['check'], { checked: there }), await types(['check', '--json'], { checked: there })];
  const { wrong: all } = JSON.parse(asked.screen.out) as { wrong: readonly { say: string }[] };
  assert.equal(all.length, 4);
  assert.equal(all.map(({ say }) => `lease: ${say}\n`).join(''), read.screen.shown, 'a program gets the sentences that a person reads');
  const typo = await types(['check', '--yaml']);
  assert.deepEqual([typo.exit, typo.screen.shown], [2, 'lease: lease check [--json]. Nothing ran\n']);
});
test('a receiver of before that does not know what is asked after a failed command closes the door, and that is no news', async () => {
  const world = inventedClock();
  const doorway = inventedDoorway({ clock: world, starts: () => assert.fail('nobody is started') });
  await doorway.receiver(doorway.next()).hang((end) => end.close());
  assert.equal(await seesEnded(doorway.command, clockOf(world))(nameOf('s1')), null);
});
test('a receiver that is there is asked how it stands and whether its queue answers, and where none is, nobody is started', async () => {
  const world = inventedClock();
  const clock = { now: world.now, awake: world.now, ring: (after: number, what: () => void) => world.ring(world.now() + after, what) };
  const doorway = inventedDoorway({ clock: world, starts: () => assert.fail('a check starts no receiver') });
  const peek = peeksAt(doorway.command, clock);
  const asked = async (asksQueue: boolean) => {
    let came: Peeked | undefined;
    void peek(asksQueue).then((it) => { came = it; });
    for (;;) { await settled(); if (came !== undefined) return came; assert.ok(world.next(), 'nothing goes on any more'); }
  };
  assert.equal(await asked(true), 'nobody');
  const holder = doorway.next();
  let queue = true;
  const no = async () => assert.fail('a check only asks');
  await openHere(doorway.receiver(holder), clock, {
    handIn: no, follow: no, order: no, rent: no, guard: no, red: no, guardEnded: no, makeWay: no,
    status: async () => ({ form: new Uint8Array(), own: [], trouble: null, waits_to_change: false }),
    report: async () => queue ? { form: new Uint8Array() } : { refused: 'connection-ended' },
  });
  assert.deepEqual(await asked(false), { number: holder.number, trouble: null, queue: null });
  assert.deepEqual(await asked(true), { number: holder.number, trouble: null, queue: 'answers' });
  queue = false;
  assert.deepEqual(await asked(true), { number: holder.number, trouble: null, queue: 'silent' });
});
