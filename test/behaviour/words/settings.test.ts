// Something in `computer.json` is wrong, or this computer cannot keep its line: the person hears what it is, and what mends it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedDoorway } from '../../../sim/ports/talk/here.ts';
import { LONE, nameOf, PICTURE, types } from '../../../sim/things/typing.ts';
import { toReceiver, type CannotBegin, type Fault } from '../../../src/talk/offers.ts';
import { over, WORDS } from '../../driver/evening.ts';

const FILE = '~/.oma/engine-room/config/computer.json';
const fault = (why: Fault['why'], field: string | null = null) => ({ why, field: field === null ? null : nameOf(field) }) as Fault;
const no = (its: { readonly why: CannotBegin['why']; readonly field: Fault['field'] }) => ({ refused: 'cannot-begin', ...its }) as const;
const SERVER = `"server" in ${FILE} has to be like { "address": "kettle.example.com:4600", "key_file": "~/.oma/engine-room/config/key" }`;
const KEPT = { what: 'kept', number: '412' } as const;
const STAYS = { picture: { ...PICTURE, may_go: 'home', stays: { why: 'no-card' } } } as const;

test('a receiver that cannot tell which queue it asks: nothing runs, and the field and the file are named', async () => {
  const UNSURE = 'Until somebody mends that, nobody knows which queue this computer asks, and it begins no job';
  const TABLE: readonly (readonly [Fault, string])[] = [
    [fault('wrong-value', 'server'), SERVER], [fault('not-private', 'server'), `"server" in ${FILE} names an address that anybody can reach, and a queue has a private one`],
    [fault('no-such-field', 'sever'), `"sever" in ${FILE} is no field that Engine Room knows, and "server" is missing`], [fault('wrong-file'), `${FILE} holds no JSON object`],
    [fault('other-form'), `${FILE} has a "form" that this Engine Room does not know. Perhaps a newer one has written it`], [fault('unread-file'), `${FILE} could not be read`],
  ];
  for (const [its, what] of TABLE) {
    const line = `lease: ${what}. ${UNSURE}\n`;
    // This code has no card, and a job that is kept says that it runs here. No other line may stand beside the one that nothing ran.
    const job = await types(WORDS, { says: [{ ends: no(its) }], faults: [its], ...STAYS });
    assert.deepEqual([job.exit, job.ran, job.screen.shown], [2, [], line.replace(/\n$/, '. Nothing ran\n')], its.why);
    const status = await types(['status'], { form: no(its), faults: [its] });
    assert.deepEqual([status.exit, status.screen.out, status.screen.err], [1, '', line], its.why);
  }
  for (const says of [[KEPT, over('412')], [over('412')]]) assert.match((await types(WORDS, { says, ...STAYS })).screen.shown, /^lease: .* The job runs here on Heron, on a copy beside.*\nlease: job 412 ran on Anvil\n$/, 'once, and before the end');
  const waits = await types(WORDS, { says: [KEPT, { ends: no(fault('wrong-file')) }] });
  const unnamed = await types(WORDS, { says: [{ ...KEPT, number: null }, { ends: no(fault('wrong-file')) }] });
  assert.match(unnamed.screen.shown, /begins no job\. The job keeps its place: lease status shows it\n$/);
  assert.deepEqual([waits.exit, waits.ran], [75, []]);
  assert.match(waits.screen.shown, /begins no job\. Job 412 keeps its place\. Go on with: lease wait 412\n$/);
});
test('a computer that cannot keep its line runs the command, and only a file that stands in the way is to be deleted', async () => {
  const TABLE = [
    ['newer-state', 'a newer Engine Room has written its file, and this one cannot read it', 'type the first command of the installation again to mend it'],
    ['unread-state', 'its file cannot be read', 'delete ~/.oma/engine-room/data/line to mend it'],
    ['no-services', 'the systemd of this account, which starts the program that keeps it, does not answer', 'it goes again once "systemctl --user status" answers'],
  ] as const;
  for (const [why, what, mends] of TABLE) {
    const { exit, ran, screen } = await types(WORDS, { says: [{ ends: no({ why, field: null }) }], does: { exit: 3 } });
    assert.deepEqual([exit, ran.length, screen.shown], [3, 1, `lease: !!! THE LINE IS BROKEN: ${what}: running WITHOUT A QUEUE, in your folder, perhaps beside another heavy run (${mends}) !!!\n`]);
    assert.equal((await types(['status'], { form: no({ why, field: null }) })).screen.err, `lease: this computer cannot keep its line: ${what} (${mends})\n`);
  }
  for (const ends of ['no answer', { refused: 'not-kept' }] as const) assert.doesNotMatch((await types(WORDS, { says: [{ ends }], does: { exit: 0 } })).screen.shown, /delete/);
});
test('a wrong field that says nothing of the queue is named with each job once it is kept, and an unknown one only in the status', async () => {
  const faults = [fault('wrong-value', 'cores'), fault('wrong-value', 'secret_files'), fault('no-such-field', 'colour')];
  const [cores, secret, colour] = [
    `"cores" in ${FILE} has to be a whole number. What it says now does not count`, `"secret_files" in ${FILE} has to be a list of files, each with its whole path. What it says now does not count`, `"colour" in ${FILE} is no field that Engine Room knows`,
  ];
  const own = await types(WORDS, { faults: [fault('wrong-value', 'own_programs')], says: [KEPT, over('412')] });
  assert.ok(own.screen.shown.startsWith(`lease: "own_programs" in ${FILE} has to be a list of programs, each like { "program": "image-model", "memory_gb": 27 } or { "program": "python3", "with": ["main.py"], "memory_gb": 27 }, and none with more memory than this computer has. An entry that is not like that does not count\n`), own.screen.shown);
  const who = await types(WORDS, { faults: [fault('wrong-value', 'who')], says: [KEPT, over('412')] });
  assert.ok(who.screen.shown.startsWith(`lease: "who" in ${FILE} has to be a program that prints who types a job, as a list of its words, and the first is its whole path, like ["/home/alice/bin/who-types"]. What it says now does not count\n`), who.screen.shown);
  const { exit, screen } = await types(WORDS, { faults, says: [KEPT, over('412')] });
  assert.equal(exit, 0);
  assert.ok(screen.shown.startsWith(`lease: ${cores}\nlease: ${secret}\n`) && !screen.shown.includes('colour'), screen.shown);
  const form = JSON.stringify({ form: 1, at: '2027-04-14T14:10:00Z', groups: [], waiting: [], waiting_hidden: 0, rented: null, unusual: [] });
  assert.equal((await types(['status', '--all'], { form, faults })).screen.out, `${cores}\n${secret}\n${colour}\nwaiting: nothing\n`);
  assert.equal((await types(['status'], { form, faults, mine: LONE })).screen.out, `${cores}\n${secret}\n${colour}\nnothing runs, and nothing waits\n`);
  assert.deepEqual(JSON.parse((await types(['status', '--json'], { form, faults })).screen.out), { ...JSON.parse(form), own: [] });
});
test('where the system starts nothing for this account, a command does not wait for a receiver', async () => {
  const receiver: NonNullable<Parameters<typeof types>[1]>['receiver'] = (world, clock) => toReceiver(inventedDoorway({ clock: world, can: () => false }).command, clock);
  const { exit, ran, took, screen } = await types(WORDS, { receiver, does: { exit: 0 } });
  assert.deepEqual([exit, ran.length, took], [0, 1, 0]);
  assert.match(screen.shown, /^lease: !!! THE LINE IS BROKEN: the systemd of this account/);
});
