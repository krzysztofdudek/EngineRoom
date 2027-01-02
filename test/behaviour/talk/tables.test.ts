import assert from 'node:assert/strict';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { ANVIL, AT_HOME, HANDED, HERON, mark, name, OVER, WAITS } from '../../../sim/worlds/two-computers.ts';
import { isWholePath } from '../../../src/shared/domain/texts.ts';
import { newer, type Latest } from '../../../src/talk/domain/latest.ts';
import { fits, JSON_MOST, readLine, writeLine } from '../../../src/talk/domain/line.ts';
import { readHandIn, readHandUp, writeHandUp } from '../../../src/talk/domain/handed.ts';
import { follows } from '../../../src/talk/domain/output.ts';
import { isPrivate } from '../../../src/talk/domain/private.ts';
import { noteOf, overOf, stateOf } from '../../../src/talk/domain/becomes.ts';
import { redIn } from '../../../src/talk/domain/red.ts';
import { readTells } from '../../../src/talk/domain/said.ts';
import { spoken } from '../../../src/talk/domain/spoken.ts';
import { readOver as readKept } from '../../../src/line/domain/reads.ts';
import { readOver, readReason, readRefusal, readState } from '../../../src/talk/domain/told.ts';
import { asksOf, COMPUTER_DEFAULTS as DEFAULTS, forQueue, knownFrom, readComputer, staysHome, type ComputerSettings, type HandIn } from '../../../src/talk/offers.ts';

const HOME = given(isWholePath, '/home/alice');
const read = (file: object | string, before?: ComputerSettings) => {
  const said = readComputer(typeof file === 'string' ? file : JSON.stringify(file), HOME, before);
  assert.ok(typeof said !== 'string', JSON.stringify(said));
  return said;
};

/** The first and the last address of a network, and the two beside it. It is given by the length of its number and how that begins. */
function edgesOf([bits, ...parts]: readonly [bits: number, ...parts: number[]]) {
  const first = [0, 1, 2, 3].reduce((sum, at) => sum * 256 + (parts[at] ?? 0), 0), last = first + 2 ** (32 - bits) - 1;
  const written = (at: number) => [24, 16, 8, 0].map((shift) => Math.floor(at / 2 ** shift) % 256).join('.');
  return { inside: [first, last].map(written), beside: [first - 1, last + 1].map(written) };
}
test('an address is private when nobody outside can listen on the way to it', () => {
  const edges = ([[8, 10], [10, 100, 64], [8, 127], [12, 172, 16], [16, 192, 168]] as const).map(edgesOf);
  const inside = edges.flatMap((one) => one.inside), beside = edges.flatMap((one) => one.beside);
  const six = (...firsts: readonly string[]) => firsts.map((first) => [first, '', '1'].join(':'));
  const PRIVATE = [...inside, ...inside.map((one) => `::ffff:${one}`), '::1', ...six('fc00', 'fdff', 'FD00', 'fe80', 'febf'), ...six('fe80').map((one) => `${one}%eth0`)];
  const OPEN = [
    ...beside, ...beside.map((one) => `::ffff:${one}`), '0.0.0.0', '::', '203.0.113.7', '2001:db8::1', ...six('fbff', 'fe00', 'fe7f', 'fec0', 'ff02'),
    'localhost', 'kettle.example.com', '', ...inside.flatMap((one) => [`0${one}`, `${one}.0`, `${one}.example.com`, one.replace(/\.\d+$/, ''), one.replace(/\d+$/, '256')]), 'fd00.example.com',
  ];
  assert.deepEqual([PRIVATE.filter((one) => !isPrivate(one)), OPEN.filter(isPrivate)], [[], []]);
});

test('a computer without a file has all defaults, and a file that is none is never taken for a missing one', () => {
  assert.deepEqual(readComputer('absent', HOME), { settings: DEFAULTS, wrong: [] });
  for (const file of ['', '{', 'null', '[]', '"Heron"']) assert.equal(readComputer(file, HOME), 'wrong-file', file);
  for (const file of ['{"form":2}', '{"form":"1"}', '{"form":null}']) assert.equal(readComputer(file, HOME), 'other-form', file);
  assert.deepEqual(read('\uFEFF{"name":"Heron"}').settings, { ...DEFAULTS, name: HERON });
});

test('each field of the file says what it should', () => {
  const all = {
    form: 1, name: 'Heron', server: { address: 'https://kettle.example.com:4600', key_file: '~/.oma/engine-room/config/key' }, cores: 0, group: { name: 'the desk', cores: 10, alone: 'Heron' },
    last: true, of_others: 2, secret_files: ['~/.netrc', '/srv/passwords'], own_programs: [{ program: 'image-model', memory_gb: 27 }, { program: '~/bin/cutter', with: ['main.py', '3941'], memory_gb: 4 }],
    who: ['~/bin/who-types', '~/as it stands', ''],
  };
  assert.deepEqual(read(all), {
    settings: {
      name: 'Heron', server: { host: 'kettle.example.com', port: 4_600, key_file: '/home/alice/.oma/engine-room/config/key' }, cores: 0, group: all.group, last: true, of_others: 2,
      secret_files: ['/home/alice/.netrc', '/srv/passwords'], own_programs: [{ program: 'image-model', with: [], memory_gb: 27 }, { program: '/home/alice/bin/cutter', with: ['main.py', '3941'], memory_gb: 4 }],
      who: ['/home/alice/bin/who-types', '~/as it stands', ''],
    }, wrong: [],
  });
});

test('a wrong field keeps what held before it, a field that is gone has its default, and both leave the others alone', () => {
  const before = read({ name: 'Heron', cores: 6, server: { address: '127.0.0.1:4600' } }).settings;
  const said = read({ name: 7, cores: 'six', last: 'yes', of_others: 1, colour: 'red' }, before);
  assert.deepEqual(said.settings, { ...DEFAULTS, name: HERON, cores: 6, of_others: 1 });
  assert.deepEqual(said.wrong.map(({ field, why }) => `${field} ${why}`), ['name wrong-value', 'cores wrong-value', 'last wrong-value', 'colour no-such-field']);
});

test('the program that says who types is a list of words, and its first is a whole path', () => {
  for (const who of ['/home/alice/bin/who-types', [], ['who-types'], ['bin/who-types'], ['/home/alice/../bob/who'], ['/bin/who', 7], ['/bin/who', 'a\0b'], null, { program: '/bin/who' }]) {
    assert.deepEqual(read({ cores: 6, who }), { settings: { ...DEFAULTS, cores: 6 }, wrong: [{ field: 'who', why: 'wrong-value' }] }, JSON.stringify(who));
  }
});

test('a wrong entry among the programs of the person is reported and keeps the others', () => {
  const right = { program: 'image-model', with: ['main.py'], memory_gb: 27 };
  const before = read({ own_programs: [right] }).settings;
  for (const no of ['image-model', {}, { program: 'bin/image-model', memory_gb: 27 }, { program: '', memory_gb: 27 }, ...['27', 0, -1, 2.5].map((memory_gb) => ({ program: 'cutter', memory_gb })), ...['main.py', [], [''], [3941], ['main.py', 'a\0b'], null].map((words) => ({ program: 'cutter', with: words, memory_gb: 4 }))]) {
    const { settings, wrong } = read({ cores: 6, own_programs: [no, right] });
    assert.deepEqual([settings, wrong], [{ ...DEFAULTS, cores: 6, own_programs: [right] }, [{ field: 'own_programs', why: 'wrong-value' }]], JSON.stringify(no));
  }
  assert.deepEqual(read({ own_programs: right }, before), { settings: before, wrong: [{ field: 'own_programs', why: 'wrong-value' }] }, 'no list at all keeps what held before');
});

test('a program of the person that would take more memory than the computer has is reported and does not count', () => {
  const [fits, all, more] = [{ program: 'cutter', with: [], memory_gb: 4 }, { program: 'image-model', with: [], memory_gb: 32 }, { program: 'image-model', with: [], memory_gb: 33 }];
  const text = JSON.stringify({ own_programs: [fits, all, more].map(({ program, memory_gb }) => ({ program, memory_gb })) });
  // The system keeps some of 32 GB for itself and names less.
  const said = knownFrom({ text }, HOME, 31.3 * 2 ** 30);
  assert.deepEqual([said.settings.own_programs, said.faults], [[fits, all], [{ field: 'own_programs', why: 'wrong-value' }]]);
  assert.deepEqual(knownFrom({ text }, HOME, 64 * 2 ** 30).faults, []);
});

test('the address of the queue', () => {
  const server = (address: unknown, more: object = {}) => { const { settings, wrong } = read({ server: { address, ...more } }); return settings.server ? `${settings.server.host} ${settings.server.port}` : wrong.map(({ why }) => why).join(); };
  const TABLE: readonly (readonly [unknown, string])[] = [
    ['kettle.example.com:4600', 'kettle.example.com 4600'], ['https://kettle.example.com:4600/', 'kettle.example.com 4600'], ['127.0.0.1:65535', '127.0.0.1 65535'], ['[::1]:4600', '::1 4600'],
    ['203.0.113.7:4600', 'not-private'], ['[2001:db8::1]:4600', 'not-private'],
    ['127.0.0.1', 'wrong-value'], ['127.0.0.1:0', 'wrong-value'], ['127.0.0.1:65536', 'wrong-value'], ['http://127.0.0.1:4600', 'wrong-value'], ['127.0.0.1:4600/queue', 'wrong-value'], ['alice@127.0.0.1:4600', 'wrong-value'], ['', 'wrong-value'], [4_600, 'wrong-value'],
  ];
  for (const [address, is] of TABLE) assert.equal(server(address), is, String(address));
  assert.equal(server('127.0.0.1:4600', { key_file: 'key' }), 'wrong-value');
  const before = read({ server: { address: '127.0.0.1:4600' } }).settings;
  assert.deepEqual(read({ server: { address: '203.0.113.7:4600' } }, before).settings.server, before.server);
  for (const none of [{}, { key_file: '~/.oma/engine-room/config/key' }, { key_file: 7 }]) assert.deepEqual(read({ server: none }, before), { settings: DEFAULTS, wrong: [] }, JSON.stringify(none));
  for (const none of [{}, { key_file: '~/key' }]) assert.deepEqual(read({ server: none }), { settings: DEFAULTS, wrong: [] }, JSON.stringify(none));
  for (const no of [{ adress: 'kettle.example.com:4600' }, null, [], 'kettle.example.com:4600', { address: null }]) assert.deepEqual(read({ server: no }), { settings: DEFAULTS, wrong: [{ field: 'server', why: 'wrong-value' }] }, JSON.stringify(no));
});

test('the first line of a message is judged letter by letter', () => {
  assert.deepEqual(readLine('hand-in 12 0'), { word: 'hand-in', json: 12, bytes: 0 });
  assert.equal(writeLine({ word: 'hand-in', json: 12, bytes: 0 }), 'hand-in 12 0\n');
  for (const text of ['', 'hand-in', 'hand-in 12', 'hand-in 12 0 ', ' hand-in 12 0', 'hand-in  12 0', 'hand-in +12 0', 'hand-in 012 0', 'hand-in 1e3 0', 'hand-in -1 0', 'Hand-in 1 0', '-hand 1 0', 'hand-in 1 0\r']) assert.equal(readLine(text), undefined, JSON.stringify(text));
  const most = { code: 5 };
  const FITS: readonly (readonly [string, number, number, boolean])[] = [['code', JSON_MOST, 5, true], ['code', JSON_MOST + 1, 5, false], ['code', 1, 6, false], ['look', 1, 0, true], ['look', 1, 1, false], ['constructor', 1, 1, false]];
  for (const [word, json, bytes, is] of FITS) assert.equal(fits({ word, json, bytes }, most), is, `${word} ${json} ${bytes}`);
});

test('two numbers of the form understand each other when they are neighbours', () => {
  assert.deepEqual([[4, 4], [4, 5], [4, 3], [4, 6], [4, 2], [1, 0]].map(([mine = 0, theirs = 0]) => spoken(mine, theirs)), [4, 4, 3, undefined, undefined, undefined]);
});

test('what is late or comes again is not the newest, and a series that is over never comes back', () => {
  const [one, two] = [mark('0ne'), mark('tw0')];
  let latest: Latest | undefined;
  const come = (kind: 'look' | 'order', series: typeof one, at: number) => { const now = newer(latest, kind, { series, at }); latest = now ?? latest; return now !== undefined; };
  assert.deepEqual([come('look', one, 1), come('look', one, 1), come('look', one, 3), come('look', one, 2), come('order', one, 1), come('order', one, 1)], [true, false, true, false, true, false]);
  assert.deepEqual([come('look', two, 1), come('look', one, 9), come('order', one, 9), come('order', two, 1), come('look', two, 2)], [true, false, false, true, true]);
});

test('a piece of output is new from where the kept ones end', () => {
  assert.deepEqual([follows(10, 10, 5), follows(10, 7, 5), follows(10, 2, 5), follows(10, 11, 5), follows(0, 0, 0)], [{ skip: 0 }, { skip: 3 }, { skip: 5 }, 'gap', { skip: 0 }]);
});

test('a code that only a newer version knows becomes other, and a known one with a wrong field is wrong', () => {
  assert.deepEqual(readReason({ on: ANVIL, why: 'full-moon', phase: 3 }), { on: ANVIL, why: 'other' });
  assert.equal(readReason({ on: ANVIL, why: 'cores', free: 'two', holds: [] }), undefined);
  assert.equal(readReason({ on: ANVIL }), undefined);
  assert.deepEqual(readState({ what: 'back', number: '412', on: ANVIL, why: 'full-moon' }), { what: 'back', number: '412', on: ANVIL, why: 'other' });
  assert.equal(readState({ what: 'back', number: '412', on: ANVIL, why: 'not-prepared' }), undefined);
  assert.deepEqual([readRefusal({ refused: 'full-moon' }), readRefusal({ refused: 'constructor' }), readRefusal({ refused: 'output-gone' }), readRefusal({})], [{ refused: 'other' }, { refused: 'other' }, undefined, undefined]);
  assert.equal(readOver({ ...OVER, why: 'full-moon' })?.why, 'other');
  assert.equal(readState({ ...WAITS, reasons: [{ on: ANVIL, why: 'full-moon' }] })?.what, 'waits');
});

test('what the tuning holds a computer to comes to the command, and without it only cores are missing', () => {
  const full = { on: ANVIL, why: 'cores', free: 0, needs: 2, holds: [] };
  const held = { ...full, tuned: { jobs: 1, cores: null } };
  assert.deepEqual([readReason(held), readReason(full), readReason({ ...full, tuned: { phases: 1 } })], [held, { ...full, tuned: null }, { ...full, tuned: null }]);
  const over = (reasons: readonly object[]) => ({ how: 'did-not-run', because: 'nobody-can', reasons, stays: null });
  assert.deepEqual([readKept(over([held])), readKept(over([full]))], [over([held]), over([{ ...full, tuned: null }])]);
});

test('how much is free on a disk that is getting full comes all the way to the command, and is kept', () => {
  const its = { on: ANVIL, why: 'only-own-jobs', free_mb: 22_000 };
  const over = { how: 'did-not-run', because: 'nobody-can', reasons: [its], stays: null };
  assert.deepEqual([readReason(its), readKept(over)], [its, over]);
  const [told] = readTells([{ tell: 'over', to: HERON, mark: 'm', number: '412', minutes: 20, quiet_minutes: 5, over }]) ?? [];
  assert.deepEqual(told?.tell === 'over' && told.over, over);
});

test('what a job waits for with renting came later: a version from before does not say it, and a later one may say a new code', () => {
  const { renting: _, ...before } = WAITS as Extract<typeof WAITS, { what: 'waits' }>;
  for (const some of [before, { ...before, renting: 'full-moon' }, { ...before, renting: 7 }]) assert.deepEqual(readState(some), { ...before, renting: null });
  const { stays: __, ...old } = WAITS as Extract<typeof WAITS, { what: 'waits' }>;
  for (const some of [old, { ...old, stays: 'full-moon' }]) assert.deepEqual(readState(some), { ...old, stays: null });
  const { never_rented: ___, ...earlier } = WAITS as Extract<typeof WAITS, { what: 'waits' }>;
  for (const some of [earlier, { ...earlier, never_rented: 'full-moon' }]) assert.deepEqual(readState(some), { ...earlier, never_rented: null });
  const { reasons: _reasons, ...without } = before;
  assert.equal(readState(without), undefined, 'and every other field has to be there');
  const { what: _what, ...rest } = before;
  const tell = { ...rest, tell: 'waits', to: HERON, mark: 'm', why: 'no-free-cores', reasons: [], with: null };
  assert.deepEqual(readTells([tell])?.map((one) => one.tell === 'waits' && [one.renting, one.stays]), [[null, null]]);
});

test('of what the queue tells, a kind that only a newer version knows is passed over', () => {
  const given = { tell: 'given', to: HERON, mark: 'm', number: '412', on: ANVIL, run: 'r' };
  const over = { tell: 'over', to: HERON, mark: 'm', number: '412', minutes: 20, quiet_minutes: 5, over: { how: 'did-not-run', because: 'nobody-can', reasons: [{ on: ANVIL, why: 'full-moon' }] } };
  assert.deepEqual(readTells([{ tell: 'full-moon' }, given])?.map(({ tell }) => tell), ['given']);
  assert.equal(readTells([over])?.length, 1);
  assert.equal(readTells([given, { ...given, run: 1 }]), undefined);
});

test('a missing program is told with the computer that has it, or as found nowhere, and an earlier queue says neither', () => {
  const says = (there_is: object, missing: object) => {
    const to = { to: HERON, mark: 'm', number: '412' };
    const [note, over] = readTells([
      { tell: 'note', ...to, nth: 0, note: { note: 'back', on: ANVIL, run: 'r', end: { how: 'lacks', program: 'pandoc', exit: 127 }, ...there_is } },
      { tell: 'over', ...to, minutes: 20, quiet_minutes: 5, over: { how: 'ran', exit: 127, on: ANVIL, run: 'r', of: null, from_memory: false, ...missing } },
    ]) ?? [];
    assert.ok(note?.tell === 'note' && over?.tell === 'over');
    const [back, ended] = [noteOf(note), overOf(over, HERON, null)];
    return [back?.what === 'back' && back.why === 'lacks' && back.there_is, ended !== 'not-for-here' && ended.missing];
  };
  assert.deepEqual(says({ there_is: HERON }, { missing: 'pandoc' }), [HERON, 'pandoc']);
  assert.deepEqual(says({}, {}), [null, null]);
});

test('whoever measured something hears whether other jobs ran beside it', () => {
  const says = (more: object) => {
    const [over] = readTells([{ tell: 'over', to: HERON, mark: 'm', number: '412', minutes: 20, quiet_minutes: 5, over: { how: 'ran', exit: 0, on: ANVIL, run: 'r', of: null, from_memory: false, missing: null, ...more } }]) ?? [];
    assert.ok(over?.tell === 'over');
    const ended = overOf(over, HERON, null);
    return ended !== 'not-for-here' && ended.had_company;
  };
  assert.deepEqual([says({ had_company: true }), says({ had_company: false }), says({})], [true, false, null], 'an earlier queue does not say it');
});

test('a job has a picture when it runs on a copy, and only then', () => {
  const { found, picture } = HANDED;
  const inFolder = { ...HANDED, found: { ...found, runs: 'asked', job: { ...found.job, folder: '/home/alice/tidebook' } } };
  assert.deepEqual([HANDED, { ...inFolder, picture: null }, inFolder, { ...HANDED, picture: null }, { ...HANDED, found: inFolder.found }, { ...HANDED, found: { ...found, job: { ...found.job, command: [] } } }].map((job) => readHandIn(job) !== undefined), [true, true, false, false, false, false]);
  assert.deepEqual(['typed', 'settings', 'nobody'].map((system_by) => readHandIn({ ...HANDED, found: { ...found, system_by } })?.found.system_by), ['typed', 'settings', undefined]);
  assert.deepEqual(readHandIn({ ...HANDED, password: 'x', picture: { ...picture, folder: '/home/alice' } }), HANDED);
});

test('a job of which nobody says whose code it is counts as a client\'s, all the way to the computer that runs it', () => {
  const { of_client: _, ...found } = HANDED.found;
  assert.deepEqual([HANDED.found.of_client, readHandIn({ ...HANDED, found })?.found.of_client, readHandIn({ ...HANDED, found: { ...found, of_client: 'no' } })], [false, true, undefined]);
  for (const of_client of [true, false]) {
    const job = { ...HANDED, found: { ...found, of_client } };
    const up = readHandUp(writeHandUp(forQueue(job, asksOf(job, HERON, 1_000, null))));
    assert.deepEqual([up?.asks.client, up?.work?.leaves_nothing], [of_client, of_client]);
  }
  const { asks, work } = forQueue(HANDED, asksOf(HANDED, HERON, 1_000, null));
  const [{ client: _client, ...unsaid }, { leaves_nothing: _stays, ...its }] = [asks, work as NonNullable<typeof work>];
  const heard = readHandUp({ asks: unsaid, work: its });
  assert.deepEqual([heard?.asks.client, heard?.work?.leaves_nothing], [true, true]);
});

test('whether a job lies in a repository goes with it to the queue as it was found, and of one that stays at home not even that', () => {
  const up = (one: typeof HANDED) => readHandUp(writeHandUp(forQueue(one, asksOf(one, HERON, 1_000, null))))?.in_repository;
  for (const in_repository of [true, false, null]) assert.deepEqual([up({ ...HANDED, found: { ...HANDED.found, in_repository } }), up({ ...AT_HOME, found: { ...AT_HOME.found, in_repository } })], [in_repository, null]);
  const { in_repository: _, ...found } = HANDED.found;
  assert.deepEqual([readHandIn({ ...HANDED, found })?.found.in_repository, readHandIn({ ...HANDED, found: { ...found, in_repository: 'no' } })], [null, undefined]);
});

test('of a job that stays at home the queue hears numbers, and it cannot be said in any other way', () => {
  assert.deepEqual([staysHome(HANDED), staysHome(AT_HOME), staysHome({ ...HANDED, picture: HANDED.picture && { ...HANDED.picture, may_go: 'home' } }), staysHome({ ...HANDED, found: { ...HANDED.found, may_go: 'home' } })], [false, true, true, true]);
  const asks = asksOf(HANDED, HERON, 1_000, null);
  assert.deepEqual([asks.command, asks.tree, asks.exactly], ['npm test --config=0/quick.json', HANDED.picture?.tree, HANDED.picture?.exactly]);
  const up = forQueue(HANDED, asks);
  assert.deepEqual(readHandUp(writeHandUp(up)), up);
  const atHome = forQueue(AT_HOME, asksOf(AT_HOME, HERON, 1_000, null));
  // Whoever forgets `forQueue` says no name either.
  const forgets = writeHandUp({ ...up, asks: { ...asks, may_go: 'home' } });
  for (const said of [atHome, forgets]) for (const known of ['tidebook', 'npm', 'Tides', 'node', 'Own work', '/home']) assert.ok(!JSON.stringify(said).includes(known), known);
  assert.deepEqual(readHandUp(writeHandUp(atHome)), atHome);
  assert.equal(readHandUp({ asks: { ...asks, may_go: 'home' }, work: null }), undefined);
  assert.equal(readHandUp({ ...writeHandUp(up), work: null }), undefined);
  assert.equal(name('Heron'), HERON);
});

test('the entry with a star that named a job goes with its words, and never further or with more than they say', () => {
  const as = (entry: string | null, words: HandIn['found']['job']['command'], from = HANDED) => ({ ...from, found: { ...from.found, kind: { command: entry as never, name: null }, job: { ...from.found.job, command: words } } });
  const entryOf = (job: HandIn) => asksOf(job, HERON, 1_000, null).entry;
  const words = ['tools/check', '--files', 'a file.ts'] as never;
  for (const entry of ['tools/check *', './tools/check --files *', "tools/check --files 'a file.ts' *", '*']) assert.equal(entryOf(as(entry, words)), entry);
  for (const entry of [null, 'tools/check --files "a file.ts"']) assert.equal(entryOf(as(entry, words)), null, `${entry}`);
  assert.equal(entryOf(as('sh /tmp/of-alice/probe.sh *', ['sh', { brought: '0/probe.sh' }] as never)), null, 'the words do not say where that file lies');
  const up = (job: HandIn) => writeHandUp(forQueue(job, asksOf(job, HERON, 1_000, null)));
  assert.equal(readHandUp(up(as('tools/check *', words)))?.asks.entry, 'tools/check *');
  assert.ok(!JSON.stringify(up(as('tools/check *', words, AT_HOME))).includes('tools'));
  const { entry: _, ...older } = asksOf(HANDED, HERON, 1_000, null);
  assert.equal(readHandUp({ ...up(HANDED), asks: older })?.asks.entry, null, 'an older version does not say it');
});

test('what is red stands on a line of its own, once, and without what is meant for a terminal', () => {
  const rows: readonly (readonly [printed: readonly string[], names: readonly string[]])[] = [
    [['LEASE_RED: one\nLEASE_RED: two\n'], ['one', 'two']],
    [['LEASE_RED: errors\n', 'LEASE_RED: output\nLEASE_RED: errors'], ['errors', 'output']],
    [['LEASE_RED: \x1b[31mred\x1b[0m\r\nLEASE_RED:  a > b \0\n'], ['red', 'a > b']],
    [['LEASE_RED:\nLEASE_RED:  \n not LEASE_RED: one\nLEASE_REDS: two'], []],
    [[`LEASE_RED: ${'x'.repeat(301)}\nLEASE_RED: ${'y'.repeat(300)}`], ['y'.repeat(300)]],
    [[Array.from({ length: 201 }, (_, at) => `LEASE_RED: ${at}`).join('\n')], Array.from({ length: 200 }, (_, at) => `${at}`)],
    [[''], []],
  ];
  for (const [printed, names] of rows) assert.equal(redIn(printed), names.length ? `LEASE_RED_LAST=${names.join('\n')}` : null);
  const long = redIn([Array.from({ length: 200 }, (_, at) => `LEASE_RED: ${at}${'\u20ac'.repeat(290)}`).join('\n')]);
  assert.ok(long !== null && Buffer.byteLength(long) < 100_100 && long.split('\n').length === 114, `${long?.split('\n').length}`);
});

test('why no rented computer takes a job says the computer where it was typed, when the queue cannot know it', () => {
  const [goes, stays] = [{ computers: [HERON], rented: true }, { computers: [HERON], rented: false }];
  const table = [
    ['project-says-no', 'no', goes, 'project-says-no'], ['card-says-no', 'no', 'home', 'project-says-no'], ['card-says-no', 'default', 'home', 'card-says-no'], ['card-says-no', 'unknown', stays, 'settings-unknown'],
    // What a queue from before 0.9.5 says of a command that no lease.json names.
    ['project-says-no', 'default', goes, 'older-version'], ['project-says-no', 'default', stays, 'card-says-no'], ['project-says-no', undefined, goes, 'older-version'],
    ['project-says-no', 'packages', stays, 'brings-packages'], ['card-says-no', 'client-file', stays, 'client-file'], ['card-says-no', 'not-compared', 'home', 'not-compared'],
    ['too-large', 'default', goes, 'too-large'], [null, 'default', goes, null],
  ] as const;
  for (const [said, to_rented, may_go, hears] of table) {
    const tell = { tell: 'waits', number: '7', mark: HANDED.mark, never_rented: said } as unknown as Parameters<typeof stateOf>[0];
    const state = stateOf(tell, null, { project: name('brook/harbour'), may_go, ...to_rented && { to_rented } });
    assert.equal(state.what === 'waits' && state.never_rented, hears, JSON.stringify([said, to_rented, may_go]));
  }
});
