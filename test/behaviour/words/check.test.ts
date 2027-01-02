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
import { openHere, peeksAt, seesEnded, type KeyFiles, type Peeked, type SettingsFile, type ToOwnQueue } from '../../../src/talk/offers.ts';
import { checked, type Checked } from '../../../src/words/offers.ts';
import { savedOf } from '../../driver/saved.ts';
import saved from '../../saved/words/check/1.json' with { type: 'json' };

const HOME = given(isWholePath, '/home/alice');
const KEY = { bytes: () => new Uint8Array(32) };
const ASKS = '{"server":{"address":"kettle.example.com:4600","key_file":"~/.oma/engine-room/config/key"}}';
type There = {
  readonly laid?: Partial<Laid>; readonly settings?: string | 'absent'; readonly tuning?: string | 'absent' | 'could not ask'; readonly computers?: string | 'absent' | 'could not ask'; readonly moved?: string | 'absent'; readonly key?: 'right' | 'absent' | 'open-to-others';
  readonly peeked?: Peeked; readonly queue?: 'answers' | 'silent' | { readonly limit_day: number; readonly limit_month: number; readonly wanted: number }; readonly keys?: Awaited<ReturnType<KeyFiles['all']>>; /** What the queue here, and a receiver, say of how things stand. */ readonly stands?: object;
};
const unchanged = (lies: string): SettingsFile => ({ read: async () => lies === 'absent' || lies === 'could not ask' ? lies : { text: lies }, write: async () => assert.fail('a check changes nothing'), make: async () => assert.fail('a check changes nothing') });
const WHOLE: Partial<Laid> = { laid: { version: nameOf('1.0.0') } };
function look({ laid = WHOLE, settings = 'absent', tuning = 'absent', computers = 'absent', moved = 'absent', key = 'right', peeked = 'nobody', queue = 'answers', keys = 'absent', stands }: There = {}): Promise<Checked> {
  const own: ToOwnQueue = { settings: async () => 'nobody', rent: async () => queue === 'silent' ? { refused: 'connection-ended' } : { form: new TextEncoder().encode(JSON.stringify({ form: 1, at: '2027-04-14T12:00:00Z', fault_at: null, rented: typeof queue === 'object' ? queue : null })) }, order: async () => 'nobody', status: async () => stands ? { form: new TextEncoder().encode(JSON.stringify(stands)) } : { refused: 'may-not-steer' } };
  return checked({
    home: HOME, memory: 32 * 2 ** 30, installed: inventedInstalled(laid), settings: unchanged(settings),
    tuning: unchanged(tuning), computers: unchanged(computers), moved: unchanged(moved),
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
const KEEPS = { ...WHOLE, queue: 'runs', keeps: true } as const;
async function linesOf(there: There): Promise<readonly string[]> {
  const does = () => look({ laid: KEEPS, keys: { keys: new Map([[nameOf('Anvil'), KEY], [nameOf('Heron'), KEY]]), wrong: [] }, ...there });
  const [read, asked] = [await types(['check'], { checked: does }), await types(['check', '--json'], { checked: does })];
  assert.deepEqual([read.exit, asked.exit, JSON.parse(asked.screen.out)], [0, 0, { form: 1, ...(await does()).form }]);
  return read.screen.shown.trimEnd().split('\n').slice(1);
}
const DEFAULTS = 'lease: where nothing else is said, a computer takes the jobs of every area whose card lets it. Where "room" is "by-use", jobs get at most 70 % of its cores while somebody is there, and nobody is after 10 minutes without a touch. Elsewhere the limits hold, also those in its own computer.json';
test('the computer that keeps the queue says what holds for each computer and on which line it is said', async () => {
  assert.deepEqual(await linesOf({ computers: savedOf('line/computers', 1) }), [
    'lease: what computers.json says of each computer, and the line where its entry begins:',
    'lease: every computer: gives cores by the limits that are set, never ends a job for its memory, "limits.leaveCores" is 2, "limits.outsideMinutes" is 5, "limits.guessCores" is 3, "limits.briefSeconds" is 20, "limits.briefCores" is 1, "limits.setAside.brook/harbour.make check" is 4, "limits.setAside.brook/harbour.make *" is 2, "older.minutes" is 40, "older.quietMinutes" is 8, "older.silentSeconds" is 90, "older.guestDiskGb" is 40, "older.fullDiskGb" is 3, "older.copies" is 4, "older.lastDiskGb" is 20, "older.agedMinutes" is 20, "older.unknownSeconds" is 90, and "older.fillSeconds" is 60',
    'lease: Anvil, line 13: counts as one where nobody ever is, gives jobs at most 60 % of its cores while somebody is there, gives jobs at most 90 % of its cores while nobody is there, gives cores by what is really used, and keeps memory for modeller (24 GB) and /opt/tide/bin/tide (6 GB)',
    'lease: Heron, line 14: has Skiff inside it, takes only jobs of Own work, takes only what is typed there, counts as left by its person after 30 minutes without a touch until 20:00 on 20 April, "limits.cores" is 6, and "limits.jobs" is 2',
    'lease: Skiff, line 15: runs inside Heron and shares its cores, "older.told" is 2, takes only landings and what can run nowhere else, and "older.lastMemoryGb" is 1',
    'lease: Gable, line 16: gives no cores to jobs until 08:00 on 17 April',
    'lease: Kettle, line 17: takes a job only when no other computer could run it, and gives no cores to jobs',
    'lease: Rented, line 18: stands for the rented ones: at most 2 at once, for at most $6 a day and $40 a month, and an empty one stays for 60 min', DEFAULTS,
  ]);
});
test('a computer without an entry, a mistake, and a limit without any effect are said in the same place', async () => {
  const computers = '{\n  "form": 1,\n  "all": { "room": "by-use", "limits": { "guessCores": 3 } },\n  "computers": {\n    "Heron": { "only_for": "Osprey", "person": "never" },\n    "Gable": { "person": "nobody" }\n  }\n}\n';
  const lines = await linesOf({ computers, tuning: '{"form":1}' });
  assert.deepEqual(lines.slice(1), [
    'lease: every computer: gives cores by what is really used, and "limits.guessCores" is 3',
    'lease: Heron, line 5: gets nothing until the mistake is mended. Apart from that it counts as one where nobody ever is', 'lease: Gable, line 6: the defaults hold', 'lease: Anvil has no entry: the defaults hold', DEFAULTS,
    'lease: computers.json line 5: "computers.Heron.only_for" has a wrong value, so nothing begins on Heron until that is mended', 'lease: computers.json line 6: "computers.Gable.person" has a wrong value, so it counts as if it were not there',
    'lease: computers.json: "limits.guessCores" has no effect where "room" is "by-use"', 'lease: tuning.json has no effect any more. It stays for the way back to a version before 0.18',
  ]);
  assert.deepEqual(await linesOf({ computers: '{\n "form": 1,,\n}' }), ['lease: computers.json line 2: from here on nobody can read it. What it said before holds. If it said nothing before, nothing begins on any computer until that is mended']);
  assert.deepEqual(await linesOf({}), ['lease: computers.json is not there, though the queue runs. Either nobody can write into ~/.oma/engine-room/config, or nobody can read tuning.json, or the queue has not started anew since this version came. What was said before holds']);
  assert.deepEqual(await linesOf({ moved: savedOf('line/moved', 1) }), ['lease: computers.json is not there. What it said before holds until somebody writes it again']);
  assert.deepEqual(await linesOf({ laid: WHOLE, computers }), [], 'elsewhere nobody reads that file');
});
test('for a day each line of the first start is said, and for good what was changed since', async () => {
  const moved = savedOf('line/moved', 1), { text } = JSON.parse(moved) as { readonly text: string };
  const since = async (computers: string, more: There = {}) => { const all = await linesOf({ computers, moved, tuning: '{"form":1}', ...more }); return all.slice(all.indexOf(DEFAULTS) + 1); };
  const first = [
    'lease: the first start made computers.json:', 'lease: wrote "all.older.agedMinutes", from tuning.json', 'lease: wrote "computers.Anvil.person", from tuning.json', 'lease: wrote "computers.Anvil.limits.jobs", from tuning.json',
    'lease: wrote "computers.Skiff.inside", from the computer.json of that computer', 'lease: wrote "computers.Skiff.takes", from the computer.json of that computer',
    ...['service', 'most', 'day', 'month'].map((one) => `lease: wrote "computers.Rented.rented.${one}", from what was set for rented computers`),
    'lease: left out "ahead" of tuning.json: it has no meaning any more', 'lease: left out "computers.Gable.cores" of tuning.json: it was a mistake and had no effect', 'lease: left out "copies" of tuning.json: it says what holds without it',
  ];
  const stays = 'lease: tuning.json has no effect any more. It stays for the way back to a version before 0.18';
  assert.deepEqual(await since(text), [...first, stays]);
  const next = text.replace('"jobs": 3', '"jobs": 4').replace('"takes": "last"', '"person": 20').replace('"day": 6', '"day": 9');
  const old = moved.replace(/"at": \d+/, '"at": 1000');
  assert.deepEqual(await since(next, { moved: old }), [stays, 'lease: changed in computers.json since it was made, and unknown to a version before 0.18: "computers.Anvil.limits.jobs", "computers.Skiff.takes", and "computers.Skiff.person"']);
});
test('each mistake in the file says what holds until it is mended, and what may be meant', async () => {
  const wrongIn = async (...lines: readonly string[]) => (await linesOf({ computers: ['{', '"form": 1,', ...lines, '}'].join('\n') })).filter((line) => line.startsWith('lease: computers.json line')).map((line) => line.slice('lease: computers.json '.length));
  assert.deepEqual(await wrongIn('"computers": {', '"Anvil": { "only": ["Osprey"] },', '"Gable": { "cores": "0" },', '"Heron": { "core": 0 },', '"Rented": { "only_for": ["Osprey"], "rented": { "service": "boat" } }', '}'), [
    'line 4: "computers.Anvil.only" is no field that Engine Room knows. "only_for" may be meant, so nothing begins on Anvil until that is mended', 'line 5: "computers.Gable.cores" has a wrong value, so 0 holds until that is mended',
    'line 6: "computers.Heron.core" is no field that Engine Room knows. "cores" may be meant, so 0 holds until that is mended', 'line 7: "computers.Rented.only_for" has a wrong value, so nothing begins on Rented until that is mended',
  ]);
  assert.deepEqual(await wrongIn('"Computers": { "Anvil": { "takes": "own" } }'), ['line 3: "Computers" is no field that Engine Room knows. "computers" may be meant, so nothing begins on any computer until that is mended']);
});
test('of the rented ones the number that holds is shown, and why it is not the one in the file', async () => {
  const file = (rented: string) => `{\n"form": 1,\n"computers": { "Rented": { "rented": {\n${rented}\n} } }\n}`;
  const said = async (rented: string, queue: NonNullable<There['queue']>) => (await linesOf({ computers: file(rented), queue, laid: KEEPS })).filter((line) => line.includes('Rented')).map((line) => line.slice('lease: '.length));
  const shows = (most: number, day: number) => `Rented, line 3: stands for the rented ones: at most ${most} at once, for at most $${day} a day and $40 a month`;
  const holds = (line: number, field: string, number: number) => `computers.json line ${line}: "computers.Rented.rented.${field}" says more than was set last without this file, so ${number} holds until somebody writes another number there or sets it with lease rent`;
  const text = '"service": "boat",\n"most": 3,\n"day": 10,\n"month": 40';
  assert.deepEqual(await said(text, { limit_day: 6, limit_month: 40, wanted: 1 }), [shows(1, 6), holds(5, 'most', 1), holds(6, 'day', 6)]);
  assert.deepEqual(await said(text, { limit_day: 10, limit_month: 40, wanted: 3 }), [shows(3, 10)]);
  assert.deepEqual(await said(text, 'answers'), [shows(3, 10)], 'a queue that has set nothing yet says no number');
  const slip = '"service": "boat",\n"mots": 3,\n"day": 6,\n"month": 40';
  const isNone = 'computers.json line 5: "computers.Rented.rented.mots" is no field that Engine Room knows. "most" may be meant, so';
  assert.deepEqual(await said(slip, { limit_day: 6, limit_month: 40, wanted: 1 }), [shows(1, 6), `${isNone} 1 holds until that is mended`]);
  assert.equal((await said(slip, 'answers'))[1], `${isNone} what held last holds until that is mended`);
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
  const form = await types(['check', '--json'], { checked: async () => ({ form: { ...saved, form: undefined } as never, faults: [], number: null, unaddressed: false, queue: null, now: 0 }) });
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
    handIn: no, follow: no, order: no, rent: no, settings: no, guard: no, red: no, guardEnded: no, makeWay: no,
    status: async () => ({ form: new Uint8Array(), own: [], trouble: null, waits_to_change: false }),
    report: async () => queue ? { form: new Uint8Array() } : { refused: 'connection-ended' },
  });
  const status = new Uint8Array();
  assert.deepEqual(await asked(false), { number: holder.number, trouble: null, queue: null, status });
  assert.deepEqual(await asked(true), { number: holder.number, trouble: null, queue: 'answers', status });
  queue = false;
  assert.deepEqual(await asked(true), { number: holder.number, trouble: null, queue: 'silent', status });
});
test('a fault of Engine Room itself is said with its place in the program and its job, once, whoever told of it', async () => {
  const since = '2027-04-14T11:40:00Z';
  const faults = [
    { at: 'line/domain/bars.ts:424', job: 418, since, does: 'set-aside' }, { at: 'line/domain/room.ts:57', job: null, since, does: 'nothing-begins' },
    { at: 'telling/domain/line.ts:212', job: 419, since, does: 'not-shown' }, { at: 'line/domain/life.ts:90', job: 420, since, does: 'passed-over' },
  ];
  const stands = { form: 1, faults: [...faults, { at: 'line/domain/bars.ts:1', job: 421, since, does: 'a later word' }, null] };
  const there = () => look({ laid: KEEPS, stands, peeked: { number: null, trouble: null, queue: null, status: new TextEncoder().encode(JSON.stringify(stands)) } });
  const [read, asked] = [await types(['check'], { checked: there }), await types(['check', '--json'], { checked: there })];
  const HOW = 'lease help fault says how to report it';
  const from = ' since TIME', plain = (text: string) => text.replace(/since \d\d:\d\d/g, 'since TIME');
  const SAYS = [
    `Engine Room has a fault in itself at line/domain/bars.ts:424, and job 418 is set aside for it${from}. ${HOW}`,
    `Engine Room has a fault in itself at line/domain/room.ts:57${from}, and no job gets a place until that has passed. ${HOW}`,
    `Engine Room has a fault in itself at telling/domain/line.ts:212${from}, and lease status does not show job 419 for it. ${HOW}`,
    `Engine Room has a fault in itself at line/domain/life.ts:90${from}, and went on past it at job 420. ${HOW}`,
  ];
  assert.deepEqual(plain(read.screen.shown).split('\n').filter((one) => one.includes('fault in itself')), SAYS.map((one) => `lease: ${one}`));
  const form = JSON.parse(plain(asked.screen.out));
  assert.deepEqual([asked.exit, form.whole, form.faults, form.wrong], [1, false, faults, ['418', null, '419', '420'].map((of, at) => ({ code: 'fault-inside', of, say: SAYS[at] }))]);
  assert.equal((await look({ laid: KEEPS })).form.whole, true, 'a queue before 0.20.0 refuses the question');
});
