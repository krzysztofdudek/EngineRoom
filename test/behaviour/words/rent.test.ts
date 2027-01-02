// The words about rented computers: what is typed, how the key is asked for, and what somebody reads then.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LONE, nameOf, onDay, types, type Evening } from '../../../sim/things/typing.ts';
import type { RentForm } from '../../../src/telling/offers.ts';
import { typed } from '../../../src/words/offers.ts';
import { savedOf } from '../../driver/saved.ts';
import { begun, over, waits, WORDS } from '../../driver/evening.ts';

type Rented = NonNullable<RentForm['rented']>;
const at = (time: string, day = '2027-04-14') => new Date(`${day}T${time}`).toISOString();
const SAVED = JSON.parse(await savedOf('telling/rented', '1.wanted')) as RentForm & { rented: Rented };
const SINCE = ['14:03', '14:03', '14:04'];
/** The numbers and the list of computers, which an older queue does not say. */
const { wanted, hours_month, each, ...OLDER } = SAVED.rented;
const NOW: Rented = { ...OLDER, month_ends: at('11:00', '2027-04-27') as Rented['month_ends'], money_ends: at('14:58') as Rented['money_ends'], runs: SAVED.rented.runs.map((one, nth) => ({ ...one, since: at(SINCE[nth] ?? '') as typeof one.since })) };
const QUIET: Partial<Rented> = { aside: 0, money_ends: null, money_of: null, why_not: null, must_go: null, computers: 0, there: [], runs: [] };
const formOf = (more: Record<string, unknown> | null): { form: Uint8Array } => ({ form: new TextEncoder().encode(JSON.stringify({ ...SAVED, rented: more && { ...NOW, ...more } })) });
const rents = async (line: string, says: Evening['rents'], evening: Evening = {}) => { const { exit, screen, rents: asked } = await types(`rent ${line}`.trim().split(' '), { time: '14:10', rents: says ?? [], ...evening }); return { exit, out: screen.out, err: screen.err, asked }; };
const told = async (more: Record<string, unknown> | null) => (await rents('', [formOf(more)])).out.trimEnd();
const front = 'rented: on · today $4.65 of $6.00, this month $21.40 of $40.00';

test('what is typed about renting, and what is no such command', () => {
  const rent = (line: string) => { const what = typed(['rent', ...line.split(' ').filter(Boolean)]); return what.do === 'rent' ? what.rent : what; };
  assert.equal(rent(''), null);
  for (const [line, day, month] of [['limit 6.00 40.00', 6, 40], ['limit $6 $40.5', 6, 40.5], ['limit 0.29 1.10', 0.29, 1.1]] as const) assert.deepEqual(rent(line), { do: 'limit', day: Math.round(day * 1_000_000), month: Math.round(month * 1_000_000) }, line);
  for (const [line, until] of [['on', null], ['on --until 18:00', 1080], ['on --until=9:30', 570], ['on --until 0', 0]] as const) assert.deepEqual(rent(line), { do: 'on', until }, line);
  assert.deepEqual([rent('size 0'), rent('size 100')], [{ do: 'size', most: 0 }, { do: 'size', most: 100 }]);
  assert.deepEqual([rent('off'), rent('off --now')], [{ do: 'off', now: false }, { do: 'off', now: true }]);
  for (const line of ['limit', 'limit 6', 'limit 6 40 1', 'limit -1 40', 'limit 6,00 40', 'limit 6.001 40', 'on 18:00', 'on --until', 'on --until 24:00', 'on --until 18:60', 'off --until 18:00', 'off now', 'size', 'size -1', 'size 101', 'size 1.5', 'size two', 'size 2 3', 'up', 'on --until=18 x'])
    assert.deepEqual(rent(line), { do: 'wrong', wrong: { why: 'usage', of: 'rent' } }, line);
});
test('design: part 13, the first limit asks for the key, and the key goes to the queue alone', async () => {
  const { exit, screen, rents: asked } = await types(['rent', 'limit', '6.00', '40.00'], {
    time: '10:00', rents: [{ refused: 'needs-key' }, formOf({ ...QUIET, spent_today: 0, spent_month: 16.75 })], keys: [' service-key-EXAMPLE '],
  });
  assert.equal(exit, 0);
  assert.equal(screen.out, `Rented computers may cost $6.00 a day and $40.00 a month. This month ends on 27 April, as on the bill: $16.75 is spent, today nothing.
Work goes there when the card of its area has "rented": true, and then every command of its projects may go. The card of a client never allows it. Now the card of Own work allows it.
`);
  assert.match(screen.err, /boat\.dev/);
  assert.doesNotMatch(screen.shown, /EXAMPLE/);
  assert.deepEqual(asked, [{ do: 'limit', day: 6_000_000, month: 40_000_000, key: null }, { do: 'limit', day: 6_000_000, month: 40_000_000, key: 'service-key-EXAMPLE' }]);
});
test('a limit without a key changes nothing, and says who can give one', async () => {
  const gives = (keys: Evening['keys']) => rents('limit 6 40', [{ refused: 'needs-key' }], { ...keys && { keys } });
  for (const [keys, exit, says] of [[undefined, 1, /only a person at a terminal/], [['short'], 1, /that is no key/], [['SIGINT'], 130, /no key was given/]] as const) {
    const came = await gives(keys);
    assert.deepEqual([came.exit, came.out, came.asked.length], [exit, '', 1]);
    assert.match(came.err, says);
    assert.match(came.err, /Nothing changed\n$/);
  }
});
test('a key that the service refuses is no success', async () => {
  const { exit, out } = await rents('limit 6 40', [{ refused: 'needs-key' }, formOf({ ...QUIET, why_not: 'stopped', stopped: 'refuses-key', stopped_at: at('14:10') })], { keys: ['service-key-EXAMPLE'] });
  assert.equal(exit, 1);
  assert.match(out, /nothing is rented since 14:10: the renting service refuses the key\. .*lease rent limit <day> <month>\n$/);
});
test('the month of the calendar, a service that has said nothing yet, and cards', async () => {
  const says = async (more: Partial<Rented>) => (await rents('limit 6 40', [formOf({ ...QUIET, ...more })])).out;
  assert.match(await says({ month_is_billed: false, month_ends: at('00:00', '2027-05-01') as Rented['month_ends'] }), /This month ends with April: \$21\.40 is spent, today \$4\.65\./);
  assert.match(await says({ why_not: 'unknown-money' }), /: the renting service has not said yet what is spent\./);
  assert.match(await says({ areas: [] }), /Now no card allows it\.\n$/);
  assert.match(await says({ areas: ['Own work', 'Sea'] as unknown as Rented['areas'], on: false }), /Now the cards of Own work and Sea allow it\.\nRenting is off\. Switch it on with: lease rent on\n$/);
});
test('design: part 13, how renting stands while three are at work', async () => {
  const { exit, out, asked } = await rents('', [formOf({ wanted, hours_month, each })]);
  assert.deepEqual([exit, asked], [0, [null]]);
  assert.equal(out, `${front} · $1.20 more is set aside for what runs, so nothing more is rented until two of the three have ended · at the rate of the last hour renting ends for today at about 14:58
up to 3 · there: 3 · 12.5 hours of rented computers used this month
Rented 1 (brook/harbour): runs: job 472 of Anvil "Harbour waves" since 14:03
Rented 2 (brook/harbour): runs: job 473 of Anvil "Harbour waves" since 14:03
Rented 3 (brook/harbour): runs: job 475 of Anvil "Harbour waves" since 14:04
`);
});
test('design: part 13, how it stands when the money of the day is used up', async () => {
  assert.equal(await told({ ...QUIET, wanted: 3, hours_month: 13.3, each: [], spent_today: 5.46, spent_month: 22.21, why_not: 'money-of-the-day', next_cost: 0.63, goes_on_at: at('00:00', '2027-04-15') }),
    'rented: on · today $5.46 of $6.00, this month $22.21 of $40.00 · nothing more is rented today: $0.54 is left, and the next job may cost $0.63 · renting goes on at 00:00\nup to 3 · there: 0 · 13.3 hours of rented computers used this month');
});
test('a fault of renting is told with its moment, also where no limit is set', async () => {
  const says = async (rented: Record<string, unknown> | null, fault_at: string) => (await rents('', [{ form: new TextEncoder().encode(JSON.stringify({ ...SAVED, rented: rented && { ...NOW, ...rented }, fault_at })) }])).out.trimEnd();
  assert.equal(await says(QUIET, at('14:05')), `${front} · renting had a fault at 14:05`);
  assert.match(await says(null, at('23:50', '2027-04-13')), /<month> · renting had a fault on 13 April at 23:50$/);
});
test('each reason why nothing more is rented has its words', async () => {
  const says = async (more: Record<string, unknown>) => { const line = await told({ ...QUIET, ...more }); return line.slice(line.indexOf(' of $40.00') + ' of $40.00 · '.length); };
  assert.equal(await told(QUIET), front);
  assert.equal(await told(null), 'rented: nothing, because no limit is set. Set one with: lease rent limit <day> <month>');
  assert.equal(await told({ ...QUIET, until: at('18:00') }), front.replace('on ', 'on until 18:00 '));
  assert.equal(await told({ ...QUIET, on: false, why_not: 'off' }), front.replace('on ', 'off '));
  assert.equal(await says({ why_not: 'money-of-the-month', spent_month: 40, goes_on_at: at('11:00', '2027-04-27') }), 'nothing more is rented this month: nothing is left · renting goes on from 27 April');
  assert.equal(await says({ why_not: 'most-at-once', must_go: 1, computers: 3 }), 'no more are rented at once, so nothing more is rented until one of the three has ended');
  assert.equal(await says({ why_not: 'most-at-once', must_go: 2, computers: 2 }), 'no more are rented at once, so nothing more is rented until both have ended');
  assert.equal(await says({ why_not: 'most-at-once', must_go: 1, computers: 1 }), 'no more are rented at once, so nothing more is rented until the one that is there has ended');
  assert.equal(await says({ why_not: 'pause', goes_on_at: at('14:20') }), 'nothing is rented just now, because the last computer did not come up or could run nothing, or because the renting service starts no more for now, and the next try is at 14:20');
  assert.equal(await says({ why_not: 'starts-of-the-day', goes_on_at: at('15:10') }), 'the renting service starts no more computers today without more money, and the next try is at 15:10');
  assert.equal(await says({ why_not: 'over-the-limit', next_cost: 6.6, limit_day: 6 }), 'nothing is rented for the next job: it may cost $6.60, and the limit of a whole day is $6.00. Set a higher one with: lease rent limit <day> <month>');
  assert.match(await says({ why_not: 'over-the-limit', next_cost: 41, limit_day: 50 }), / it may cost \$41\.00, and the limit of a whole month is \$40\.00\. /);
  assert.equal(await says({ why_not: 'unknown-money' }), 'nothing is rented until the renting service says what was spent this month');
  assert.match(await says({ why_not: 'stopped', stopped: 'does-not-start', stopped_at: at('11:40') }), /^nothing is rented since 11:40: five computers in a row did not come up, or could run nothing\..* lease rent on$/);
  assert.equal(await says({ on: false, why_not: 'off', computers: 2 }), 'the two that are there go when their jobs have ended');
});
test('design: part 13, on until an hour, which tomorrow has too', async () => {
  const { exit, out, asked } = await rents('on --until 18:00', [formOf(QUIET)]);
  assert.deepEqual([exit, out], [0, 'Computers are rented until 18:00. Then the last one goes, and a job that still runs there goes back into the queue.\n']);
  assert.deepEqual(asked, [{ do: 'on', until: onDay('18:00') }]);
  assert.deepEqual((await rents('on --until 14:10', [formOf(QUIET)])).asked, [{ do: 'on', until: new Date('2027-04-15T14:10').getTime() }]);
});
test('off lets them end, and with --now nothing stays', async () => {
  assert.equal((await rents('off', [formOf({ on: false })])).out, 'Nothing new is rented. 3 rented computers go when their jobs have ended.\n');
  const { out, asked } = await rents('off --now', [formOf({ ...QUIET, on: false })]);
  assert.match(out, /^Nothing is rented any more\. .* goes back into the queue\.\n$/);
  assert.deepEqual(asked, [{ do: 'off', now: true }]);
  const left = await rents('off --now', [formOf({ ...QUIET, on: false, computers: 2, there: ['Rented 1', 'Rented 3'] })]);
  assert.deepEqual([left.exit, left.out], [1, 'Nothing is rented any more, but the renting service has not said yet that Rented 1 and Rented 3 are gone. Type it again in a minute.\n']);
  assert.match((await rents('off --now', [formOf({ ...QUIET, on: false, computers: 1, there: ['Rented 2'] })])).out, / that Rented 2 is gone\. /);
  assert.deepEqual([(await rents('off --now', [formOf(null)])).exit, (await rents('off', [formOf(null)])).exit, (await rents('on', [formOf(null)])).exit], [0, 0, 1], 'where nothing was ever rented nothing is left');
});
test('whoever may not see the money, or has no queue, reads why', async () => {
  for (const [line, says, evening, err] of [
    ['', [{ refused: 'may-not-steer' }], {}, /only on the computer that keeps the queue/], ['on', [{ refused: 'no-limit' }], {}, /Set one with: lease rent limit/],
    ['off --now', [{ refused: 'rent-unknown' }], {}, /nobody knows whether a rented computer is still there\. .* boat\.dev/], ['on', [{ refused: 'rent-fault' }], {}, /renting had a fault, so nobody can say/],
    ['off --now', [{ refused: 'not-kept' }], {}, /^lease: the disk is full, so the order could not be kept\. Until the queue begins anew it holds all the same: nothing new is rented, and what was rented goes now\. Make room, and type it again$/m],
    ['off', [{ refused: 'not-kept' }], {}, /holds all the same: nothing new is rented, and what was rented goes when its jobs have ended\. /], ['on', [{ refused: 'not-kept' }], {}, /^lease: the disk is full, so the order could not be kept\. Nothing changed$/m], ['limit 6 40', [{ refused: 'not-kept' }], {}, /could not be kept\. Nothing changed$/m],
    ['size 1', [{ refused: 'computers-not-there' }], {}, /^lease: computers\.json is not there, so the order could not be kept\. Write the file again, then type the order again\. Nothing changed$/m],
    ['limit 6 40', [{ refused: 'computers-unread' }], {}, /^lease: nobody can read computers\.json, so the order could not be kept\. lease check says where the mistake is\. Mend it, then type the order again\. Nothing changed$/m],
    ['on', [{ refused: 'computers-not-written' }], {}, /^lease: nobody can write computers\.json, so the order could not be kept\. Look whether the disk is full, or whether its folder takes a change\. Nothing changed$/m],
    ['off', ['no answer'], {}, /does not answer\. Nothing changed/], ['', [{ refused: 'connection-ended' }], {}, /^lease: the queue does not answer\. Nothing changed$/m],
    ['off --now', [{ unsure: null }], {}, /^lease: the part of Engine Room that keeps the jobs of this computer does not answer, so nobody can say whether that was done\. Look with: lease rent$/m],
    ['off --now', [{ unsure: null }], { mine: LONE, keepsQueue: true }, /^lease: the queue does not answer, so nobody can say whether that was done\. Look with: lease rent$/m],
    ['on', [{ refused: 'connection-ended' }], { mine: LONE, keepsQueue: true }, /^lease: the queue does not answer\. Nothing changed$/m],
    ['on', [{ refused: 'connection-ended' }], {}, /^lease: the queue does not answer, so nobody can say whether that was done\. Look with: lease rent$/m], ['limit 6 40', [], { mine: LONE }, /with one computer nothing is rented/],
  ] as const) {
    const came = await rents(line, says, evening);
    assert.deepEqual([came.exit, came.out], [1, ''], line);
    assert.match(came.err, err);
  }
});
test('design: part 13, a job that waits says when nothing more is rented, and after a minute only', async () => {
  const full = { on: 'Anvil', why: 'cores', free: 2, needs: 4, holds: [{ number: '495', project: 'brook/harbour', cores: 6, runs_seconds: 780, usual_seconds: 1500 }], tuned: null } as unknown as ReturnType<typeof waits>['reasons'][number];
  const mac = { on: 'Heron', why: 'system', has: 'macos' } as unknown as typeof full;
  const says = async (renting: ReturnType<typeof waits>['renting'], reasons: readonly (typeof full)[], rest = 61_000) => {
    const { screen } = await types(WORDS, { says: [waits('497', { reasons, renting }), { rest }, over('497')] });
    return screen.err.split('\n').filter((line) => line.startsWith('lease: job 497 waits'));
  };
  const ANVIL = 'lease: job 497 waits for free cores: it needs 4, and Anvil has 2.';
  const END = 'When it begins is not known. Go on with other work; this command ends with the result';
  assert.deepEqual(await says('money-of-the-day', [full]), [`${ANVIL} Rented computers are off: the money of today is used up. ${END}`]);
  assert.deepEqual(await says('soon', [full]), [`${ANVIL} ${END}`]);
  assert.deepEqual(await says('comes', [full]), [`${ANVIL} ${END}`]);
  assert.deepEqual(await says('money-of-the-day', [full], 1_000), []);
  assert.deepEqual(await says('money-of-the-month', [mac], 1_000), [`lease: job 497 waits, and no computer can run it now: Heron runs macOS, and the job needs Linux. Rented computers are off: the money of this month is used up. ${END}`]);
  const [kettle, short] = [{ on: 'Kettle', why: 'others-can' }, { on: 'Anvil', why: 'only-own-jobs', free_mb: 21 * 1024 }] as unknown as readonly (typeof full)[];
  assert.ok(kettle && short);
  assert.deepEqual(await says('money-of-the-day', [kettle, short]), [`lease: job 497 waits: the disk of Anvil is nearly full. Somebody has to make room there. Rented computers are off: the money of today is used up.`]);
  assert.match((await says('comes', [kettle, short]))[0] ?? '', /waits: the disk of Anvil is nearly full\. Somebody has to make room there\. A rented computer is on its way for it\.$/);
  assert.match((await says('comes', []))[0] ?? '', /waits for a rented computer, which is on its way\. When/);
  assert.match((await says('money-of-the-day', []))[0] ?? '', /waits for a rented computer\. Rented computers are off: the money of today is used up\. When/);
  assert.deepEqual(await says('soon', []), [`lease: job 497 waits for a rented computer. ${END}`], 'nobody takes it for a hang');
});
test('a job that no rented computer takes says why, when somebody could change that', async () => {
  const [full, silent, vain] = [{ on: 'Anvil', why: 'busy-beside', free: 1, needs: 4, uses: 7, of: 8, spare: 0 }, { on: 'Heron', why: 'silent', since: null }, { on: 'Rented 2', why: 'rented-in-vain' }] as unknown as ReturnType<typeof waits>['reasons'];
  assert.ok(full && silent && vain);
  const WAITS = 'lease: job 497 waits: other programs use 7 of the 8 cores of Anvil.';
  const END = 'When it begins is not known. Go on with other work; this command ends with the result';
  const says = async (never_rented: ReturnType<typeof waits>['never_rented'], reasons: ReturnType<typeof waits>['reasons']) => {
    const { screen } = await types(WORDS, { says: [waits('497', { reasons, never_rented }), { rest: 61_000 }, over('497')] });
    return screen.err.split('\n').filter((line) => line.startsWith('lease: job 497 waits'));
  };
  assert.deepEqual(await says('project-says-no', [full]), [`${WAITS} ${END}`], 'the project has decided it');
  assert.match((await says('card-says-no', [full]))[0] ?? '', /\. No rented computer may take it, because the card of its area does not allow it\. When it begins/);
  for (const [never, because] of [
    ['queue-card-says-no', 'no card on the computer that keeps the queue allows it'],
    ['older-version', 'the computer where it was typed, or the one that keeps the queue, has an Engine Room older than 0.9.5'],
    ['brings-packages', 'it runs with the packages from its folder, and those go to no rented computer'],
    ['client-file', 'a client has a file of it too'],
    ['not-compared', 'nobody could look whether a client has files of it'],
  ] as const) assert.deepEqual(await says(never, [full]), [`${WAITS} No rented computer may take it, because ${because}. ${END}`]);
  assert.deepEqual(await says('came-in-vain', [vain]), [`lease: job 497 waits, and no computer can run it now: Rented 2 was the second rented computer that came for this job and could not run it. ${END}`]);
  assert.deepEqual(await says(null, [silent]), ['lease: job 497 waits for a computer, and none is on. It begins by itself when one is back. No longer needed: lease cancel 497']);
});
test('news about renting is said again, and a computer that comes as it should is none', async () => {
  const mac = { on: 'Heron', why: 'system', has: 'macos' } as unknown as ReturnType<typeof waits>['reasons'][number];
  const { screen } = await types(WORDS, { says: (['soon', 'comes', 'service-pauses', 'comes'] as const).flatMap((renting) => [waits('497', { reasons: [mac], renting }), { rest: 1_000 }]).concat(over('497') as never) });
  assert.deepEqual([...screen.err.matchAll(/Heron runs macOS, and the job needs Linux\. (.*?)\. When it/g)].map(([, one]) => one), ['A rented computer comes for it', 'The renting service starts no computer just now', 'A rented computer is on its way for it']);
});

test('a job that was to have a large computer says that it has a usual one, and why', async () => {
  const { screen } = await types(['cpu', '--', 'npm', 'run', 'check'], { says: [begun('418', { on: nameOf('Rented 1'), smaller: { cores: 4, memory_mb: 7168 } }), over('418', { on: nameOf('Rented 1') })] });
  assert.match(screen.err, /^lease: job 418 runs, .*\nlease: job 418 runs on a usual rented computer, with 4 cores and 7 GB of memory, because the renting service has no large one for this account\nlease: job 418 ran on Rented 1\n$/);
});

test('on a computer that names no queue, and keeps one, the same is said as anywhere else', async () => {
  const at = { mine: LONE, keepsQueue: true } as const;
  const left = await rents('off --now', [formOf({ ...QUIET, there: ['Rented 1', 'Rented 3'] })], at);
  assert.equal(left.exit, 1);
  assert.match(left.out + left.err, /Rented 1 and Rented 3/);
  assert.equal((await rents('off --now', [formOf({ ...QUIET, on: false })], at)).exit, 0);
  assert.deepEqual((await rents('limit 6 40', [{ refused: 'needs-key' }, formOf(QUIET)], { ...at, keys: ['service-key-EXAMPLE'] })).asked.length, 2);
  const none = await rents('off --now', [], { mine: LONE });
  assert.deepEqual([none.exit, none.asked.length], [1, 0]);
});

test('design: part 13, how many there may be', async () => {
  const each = [1, 2].map((nth) => ({ name: `Rented ${nth}`, state: 'runs', leaves: true }));
  const { exit, out, asked } = await rents('size 1', [formOf({ each })]);
  assert.deepEqual([exit, asked], [0, [{ do: 'size', most: 1 }]]);
  assert.equal(out, 'Up to 1 rented computer from now on, when jobs wait and the money lasts. 2 of those that are there go: an empty one at once, a busy one when its job has ended.\n');
  assert.equal((await rents('size 0', [formOf({ each: [], on: false })])).out, 'No computer is rented from now on. Renting is off. Switch it on with: lease rent on\n');
  assert.equal((await rents('size 2', [formOf({ each: [], why_not: 'stopped' , stopped: 'does-not-start' })])).exit, 0, 'the number is kept also while nothing comes');
});
test('the numbers, a line for each computer, and money under a cent', async () => {
  const each = [['Rented 1', 'runs', false], ['Rented 4', 'comes', false], ['Rented 5', 'free', false], ['Rented 6', 'free', true], ['Rented 7', 'runs', true]].map(([name, state, leaves]) => ({ name, state, leaves }));
  const out = await told({ ...QUIET, wanted: 0, hours_month: 0.01, each, why_not: 'most-at-once', spent_today: 0.0003, runs: NOW.runs.slice(0, 1) });
  assert.equal(out, `rented: on \u00b7 today under $0.01 of $6.00, this month $21.40 of $40.00
up to 0 \u00b7 there: 5 \u00b7 under 0.1 hours of rented computers used this month
Rented 1 (brook/harbour): runs: job 472 of Anvil "Harbour waves" since 14:03
Rented 4: is coming up
Rented 5: free
Rented 6: goes
Rented 7: runs: a job of another computer, and goes then`);
  assert.equal((await told({ ...QUIET, wanted: undefined, hours_month: undefined, each: undefined })), front, 'an older queue says none of this');
});
test('design: part 13, one that stays empty because of the tuning says since when, until when, and by which number', async () => {
  const one = (nth: number, minutes: number, since: string, until: string | null = null) => ({ name: `Rented ${nth}`, state: 'free', leaves: false, empty: { project: 'brook/tidebook', since, until, minutes, money_ends: false } });
  const each = [one(1, 0, at('12:20')), one(2, 0, at('22:20', '2027-04-13')), one(3, 60, at('13:40'), at('14:40')), { ...one(4, 0, at('12:20')), leaves: true }];
  const out = await told({ ...QUIET, wanted: 4, hours_month: 12.5, each, money_ends: at('14:58'), money_of: 'day' });
  assert.equal(out, `${front} \u00b7 as it goes now renting ends for today at about 14:58
up to 4 \u00b7 there: 4 \u00b7 12.5 hours of rented computers used this month
Rented 1 (brook/tidebook): empty since 12:20, stays (empty_minutes 0)
Rented 2 (brook/tidebook): empty since 22:20 on 13 April, stays (empty_minutes 0)
Rented 3 (brook/tidebook): empty since 13:40, stays until 14:40 (empty_minutes 60)
Rented 4: goes`);
  const last = { ...one(1, 0, at('12:20'), at('15:43')) };
  const short = await told({ ...QUIET, wanted: 4, hours_month: 12.5, each: [{ ...last, empty: { ...last.empty, money_ends: true } }] });
  assert.equal(short.split('\n').at(-1), 'Rented 1 (brook/tidebook): empty since 12:20, stays until 15:43, then the money is used up (empty_minutes 0)');
});
test('with an empty one there nobody reads that one has to end first', async () => {
  const each = [{ name: 'Rented 1', state: 'free', leaves: false }];
  const says = async (more: Record<string, unknown>) => (await told({ ...QUIET, wanted: 1, hours_month: 1, each, computers: 1, ...more })).split('\n')[0]?.slice(`${front} \u00b7 `.length);
  assert.equal(await says({ why_not: 'most-at-once' }), 'no more are rented at once, and an empty one goes for a job that needs its place');
  assert.equal(await says({ why_not: 'money-set-aside', aside: 0.9 }), '$0.90 more is set aside for what is there, and an empty one goes for a job that needs its money');
});
test('a code that only a newer queue knows changes nothing of what the status says', async () => {
  const wanted = JSON.parse(await savedOf('telling/status', '1.wanted')) as { rented: object };
  const shown = async (why_not_more: string | null) => { const { exit, screen } = await types(['status'], { time: '14:10', form: JSON.stringify({ ...wanted, rented: { ...wanted.rented, why_not_more } }) }); assert.equal(exit, 0); return screen.out; };
  const plain = await shown(null);
  for (const code of ['over-the-limit', 'unknown-money', 'service-pauses', 'the-moon-is-full']) assert.equal(await shown(code), plain, code);
});
