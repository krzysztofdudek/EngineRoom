// The file that says all that is said of computers, and how it is made from the files before it.
import { fieldIn, withField } from '../../../src/shared/domain/placed-json.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { chanceOf, type Chance } from '../../../sim/things/chance.ts';
import { called, hand } from '../../../sim/things/queued.ts';
import { COMPUTERS, days } from '../../../sim/worlds/queue-days.ts';
import { FIELDS, GONE } from '../../../src/line/domain/tuning.ts';
import { DEFAULTS, goneWays, made, NOTHING_KNOWN, readComputers, readMoved, readTuning, settingsAt, UNTUNED, withRented, writtenMoved, type Facts, type Settings } from '../../../src/line/offers.ts';
import { savedOf, tuningOf } from '../../driver/saved.ts';

const [HERON, SKIFF, GABLE, ANVIL] = [called('Heron'), called('Skiff'), called('Gable'), called('Anvil')];
const NOW = Date.parse('2027-04-14T20:00:00Z'), HOUR = 3_600_000;
const NOTHING_SAID = { most: null, day: null, month: null, empty_minutes: null, wait_seconds: null };
const read = (some: unknown) => { const said = readComputers(typeof some === 'string' ? some : JSON.stringify(some, null, 2), NOW); assert.ok('tuned' in said, JSON.stringify(said)); return said; };
const of = (computers: object, all?: object) => read({ form: 1, ...all && { all }, computers });
const wrongs = ({ tuned }: ReturnType<typeof read>) => tuned.wrong.map(({ path, why, line, shuts }) => [path.join('.'), why, line, ...shuts ? [shuts.on] : []]);
function madeOf(old: unknown, computers: readonly (readonly [string, Partial<Facts>])[] = [], rent: Partial<Record<keyof typeof NOTHING_SAID, number | null>> = {}) {
  const tuned = readTuning(old, UNTUNED);
  assert.ok(tuned);
  return { tuned, ...made({ tuned, written: old, gone: goneWays(old), wrong: tuned.wrong.map(({ path }) => path), computers: computers.map(([name, facts]) => ({ name: called(name), facts: { ...NOTHING_KNOWN, ...facts } })), rent: { ...NOTHING_SAID, ...rent } }, NOW) };
}

/** Two settings that decide alike say the same here: what only repeats what holds without it goes, but for `room`, where who says it counts. */
function plain({ places: _, rents: __, ...settings }: Settings) {
  const some = [...settings.some].flatMap(([name, its]) => {
    const rest = Object.entries(its).filter(([field, value]) => field === 'room' || value !== settings.everywhere[field as 'copies']);
    return rest.length ? [[name, Object.fromEntries(rest)] as const] : [];
  });
  const computers = [...settings.computers].flatMap(([name, { last: ___, takes, gives, person, ...its }]) => {
    const shares = Object.entries(gives ?? {}).filter(([mode, share]) => share !== { shared: 70, full: 100 }[mode]);
    const rest = { ...its, ...takes && takes !== 'all' && { takes }, ...shares.length && { gives: Object.fromEntries(shares) }, ...person !== undefined && person !== 10 && { person } };
    return Object.keys(rest).length ? [[name, rest] as const] : [];
  });
  const sorted = <T>(all: readonly (readonly [string, T])[]) => all.toSorted(([a], [b]) => a < b ? -1 : 1);
  return { ...settings, some: sorted(some), computers: sorted(computers) };
}
/** Any file that somebody may have left: right values and wrong ones, for a time or for good, for one computer, for some or for all. */
function anyOld(dice: Chance): Record<string, unknown> {
  const chance = () => dice(1000) / 1000;
  const one = <T>(all: readonly T[]) => all[Math.floor(chance() * all.length)] as T;
  const names = ['Heron', 'Skiff', 'Gable', '__proto__', '7'];
  const hour = () => new Date(NOW + Math.floor(chance() * 7 - 2) * HOUR).toISOString();
  const value = (some: readonly unknown[], mayName: boolean) => {
    if (chance() < 0.05) return one([null, 'much', -3, [], {}, { value: 3, until: 'noon', then: 3 }]);
    const its = one(some), [kind, on] = [chance(), mayName && chance() < 0.4 ? { on: names.filter(() => chance() < 0.5) } : {}];
    return kind < 0.4 ? 'on' in on ? { value: its, ...on } : its : kind < 0.5 ? { value: its, because: 'somebody asked', ...on } : { value: its, until: hour(), then: one([null, ...some]), ...on };
  };
  const FOR_ANY: Readonly<Record<string, readonly unknown[]>> = {
    minutes: [30, 45], quietMinutes: [5, 9], silentSeconds: [60, 90], outsideMinutes: [0, 3], leaveCores: [0, 1, 2], guestDiskGb: [0, 30], fullDiskGb: [2, 3], guessCores: [2, 3], copies: [3, 9], briefSeconds: [30, 0], briefCores: [2, 1],
    lastMemoryGb: [0, 3, 2], lastDiskGb: [0, 15, 25], room: ['by-limits', 'by-use'], memoryBrake: ['acts'], brakeLoad: [2.5], calmMinutes: [5],
  };
  const OF_ONE = { ...FOR_ANY, cores: [0, 0, 4, 8], jobs: [0, 2, 6], told: [1, 4], takes: ['all', 'own', 'bound'], person: [10, 20, 'never'] };
  const FOR_ALL = { ...FOR_ANY, agedMinutes: [30, 20], unknownSeconds: [120, 90], fillSeconds: [120, 0] };
  const some = (fields: Readonly<Record<string, readonly unknown[]>>, share: number, mayName: (name: string) => boolean) => Object.fromEntries(Object.entries(fields).filter(() => chance() < share).map(([name, values]) => [name, value(values, mayName(name))]));
  return {
    form: 1, ...some(FOR_ALL, 0.3, (name) => name in FOR_ANY), ...chance() < 0.1 && { speed: 4 }, ...chance() < 0.2 && { ahead: { 'brook/harbour': 0.5 } },
    computers: Object.fromEntries(names.filter(() => chance() < 0.7).map((name) => [name, { ...some(OF_ONE, 0.3, () => false), ...chance() < 0.3 && { gives: some({ shared: [40, 70], full: [100, 80] }, 0.6, () => false) } }])),
    setAside: { 'brook/harbour': some({ 'make *': [2, 4], make: [3] }, 0.6, () => true), ['__proto__']: some({ test: [1] }, 0.3, () => true) },
  };
}

test('from any file of before a new one is made that decides the same at every hour, and has no mistake', () => {
  for (let seed = 1; seed <= 150; seed += 1) {
    const old = JSON.parse(JSON.stringify(anyOld(chanceOf(seed)))) as Record<string, unknown>;
    const { tuned, text } = madeOf(old);
    const next = read(text);
    assert.deepEqual(wrongs(next), [], `seed ${seed}\n${text}`);
    for (let hour = 0; hour <= 6; hour += 1) assert.deepEqual(plain(settingsAt(next.tuned, NOW + hour * HOUR)), plain(settingsAt(tuned, NOW + hour * HOUR)), `seed ${seed}, in ${hour} hours\n${JSON.stringify(old, null, 1)}\n${text}`);
  }
});
test('what each computer said of itself stands in the new file, and a whole day with many computers goes as before, whoever still says it', async () => {
  const old = { form: 1, guessCores: 3, leaveCores: 0, computers: { Anvil: { jobs: 3 }, Heron: { gives: { shared: 80 } } } };
  const facts = Object.entries(COMPUTERS);
  const { tuned, text, wrote } = madeOf(old, facts);
  assert.deepEqual(wrote.filter(({ from }) => from === 'computer').map(({ path }) => path.join('.')), ['computers.Skiff.inside', 'computers.Kettle.takes']);
  const [before, after] = [settingsAt(tuned, NOW), settingsAt(read(text).tuned, NOW)];
  const day = { seed: 3, jobs: 14, hours: 1, mishaps: { sleeps: 300 } };
  const [then, now] = [await days({ ...day, settings: before }), await days({ ...day, settings: after })];
  assert.deepEqual(now.journal, then.journal);
});
test('a group and the last one hold by the file alone, before anything that the computer says', () => {
  const settings = settingsAt(of({ Skiff: { inside: 'Heron' }, Kettle: { takes: 'last' }, Gable: { takes: 'all' } }).tuned, NOW);
  const queue = hand(settings);
  queue.begins('Heron', 'Skiff', 'Kettle', 'Gable');
  queue.says('Skiff', { cores: 4 });
  queue.says('Heron', { cores: 6, processors: 10 });
  queue.says('Kettle');
  queue.says('Gable', { last: true });
  const seen = (name: string) => { const its = queue.state.computers.find((one) => one.name === name)?.facts; return [its?.group, its?.last]; };
  queue.move({ what: 'time' });
  const group = { name: 'Heron', cores: 10, alone: 'Heron', placed: true };
  assert.deepEqual(['Heron', 'Skiff', 'Kettle', 'Gable'].map(seen), [[group, false], [group, false], [null, true], [null, false]]);
});
test('a computer that works for some areas alone gets nothing of another one, and runs of it go on', () => {
  const settings = settingsAt(of({ Anvil: { only_for: ['Osprey'] } }).tuned, NOW);
  const queue = hand(settings);
  queue.begins('Anvil');
  queue.says('Anvil', { areas: [called('Osprey'), called('Own work')] });
  queue.hands('a', { may_go: ['Anvil'], area: called('Own work') });
  queue.hands('b', { may_go: ['Anvil'], area: called('Osprey') });
  queue.hands('c', { may_go: ['Anvil'], area: called('Osprey'), also: [called('Own work')] });
  assert.deepEqual([queue.on('a'), queue.on('b'), queue.on('c')], [null, 'Anvil', null], 'nor one of its own that takes code of another one along');
});

test('a job for every computer goes only where its area is seen, and in the code of a client that word names nobody', () => {
  const queue = hand(settingsAt(of({}).tuned, NOW));
  queue.begins('Anvil', 'Gable');
  queue.says('Anvil', { areas: [called('Own work'), called('Osprey')] });
  queue.says('Gable', { areas: [called('Osprey')] });
  queue.hands('a', { may_go: ['*'], area: called('Own work') });
  queue.hands('b', { may_go: ['*'], area: called('Osprey'), client: true });
  queue.hands('c', { may_go: ['*', 'Gable'], area: called('Own work') });
  assert.deepEqual([queue.on('a'), queue.on('b'), ['Anvil', 'Gable'].includes(queue.on('c') ?? '')], ['Anvil', null, true]);
});
test('a mistake counts as if it was not there and is named by its line, and the rest of the file holds', () => {
  const said = read('{\n "form": 1,\n "all": { "rom": "by-use", "limits": { "leaveCores": -1, "guessCores": 3 } },\n "computers": {\n  "Anvil": { "gives": { "shared": 5 }, "person": "never", "colour": 1 },\n  "Gable": { "limits": { "jobs": "many" }, "takes": "own" },\n  "Heron": { "cores": 4 },\n  "Skiff": { "person": 9, "person": 12 }\n } }');
  assert.deepEqual(wrongs(said), [
    ['all.rom', 'unknown-field', 3], ['all.limits.leaveCores', 'wrong-value', 3], ['computers.Anvil.gives.shared', 'wrong-value', 5], ['computers.Anvil.colour', 'unknown-field', 5],
    ['computers.Gable.limits.jobs', 'wrong-value', 6], ['computers.Heron.cores', 'wrong-value', 7], ['computers.Skiff.person', 'wrong-value', 8],
  ]);
  const settings = settingsAt(said.tuned, NOW);
  assert.deepEqual([settings.everywhere.guessCores, settings.everywhere.leaveCores], [3, DEFAULTS.everywhere.leaveCores]);
  assert.deepEqual([settings.computers.get(ANVIL)?.person, settings.computers.get(GABLE)?.takes, settings.computers.get(HERON), settings.computers.get(SKIFF)], ['never', 'own', { cores: 0 }, undefined]);
});
test('with a mistake in what keeps something away from a computer it gets nothing, and the others go on', () => {
  for (const [its, field] of [[{ only_for: 'Osprey' }, 'only_for'], [{ only_for: [] }, 'only_for'], [{ onlyfor: ['Osprey'] }, 'onlyfor'], [{ inside: 7 }, 'inside'], [{ inside: 'Anvil' }, 'inside'], [{ takes: 'mine' }, 'takes'], [{ take: 'own' }, 'take'], [{ only: ['Osprey'] }, 'only'], [{ Only_For: ['Osprey'] }, 'Only_For'], [{ older: { takes: 'some' } }, 'older.takes'], [7, '']] as const) {
    const said = of({ Anvil: its, Gable: {} });
    assert.deepEqual(wrongs(said).map(([path, , , on]) => [path, on]), [[`computers.Anvil${field && `.${field}`}`, 'Anvil']], JSON.stringify(its));
    const queue = hand(settingsAt(said.tuned, NOW));
    queue.begins('Anvil', 'Gable');
    queue.says('Anvil'); queue.says('Gable');
    queue.hands('a', { may_go: ['Anvil'] }); queue.hands('b', { may_go: ['Gable'] });
    assert.deepEqual([queue.on('a'), queue.on('b')], [null, 'Gable'], JSON.stringify(its));
  }
  assert.deepEqual(wrongs(of({ Anvil: { inside: 'Heron' }, Heron: { inside: 'Gable' } })).map(([path, , , on]) => [path, on]), [['computers.Anvil.inside', 'Anvil']], 'and one inside another one that is inside a third');
  assert.deepEqual(wrongs(read({ form: 1, Anvil: { only_for: ['Osprey'] } })).map(([path, why, , on]) => [path, why, on]), [['Anvil', 'unknown-field', 'Anvil']], 'also beside the others');
  assert.deepEqual(wrongs(read({ form: 1, computers: [] })).map(([path, , , on]) => [path, on]), [['computers', null]], 'and none gets anything when nobody can tell of whom it speaks');
  for (const block of ['computer', 'Computers', 'machines']) assert.deepEqual(wrongs(read({ form: 1, [block]: { Anvil: { only_for: ['Osprey'] } } })).map(([path, why, , on]) => [path, why, on]), [[block, 'unknown-field', null]]);
  assert.deepEqual(wrongs(read({ form: 1, old: { machines: { Anvil: { inside: 'Heron' } } } })).map(([path, , , on]) => [path, on]), [['old', null]], 'however deep it stands');
  for (const some of [{ a: 'b' }, 'Anvil is loud', { Anvil: { colour: 'red', tags: ['loud'] } }, []]) assert.deepEqual(wrongs(read({ form: 1, notes: some, computers: {} })).map(([path, why, , on]) => [path, why, on]), [['notes', 'unknown-field', undefined]], `nothing in it keeps anything away: ${JSON.stringify(some)}`);
  for (const [field, on] of [['tags', undefined], ['name', undefined], ['takse', 'Anvil'], ['taeks', 'Anvil'], ['taken', 'Anvil'], ['insdie', 'Anvil']] as const) assert.deepEqual(wrongs(of({ Anvil: { [field]: 'own' } })).map(([path, why, , shuts]) => [path, why, shuts]), [[`computers.Anvil.${field}`, 'unknown-field', on]], field);
  assert.deepEqual(wrongs(read({ form: 1, al: { room: 'by-use' } })).map(([path, why, , on]) => [path, why, on]), [['al', 'unknown-field', undefined]], 'what is said for all keeps nothing away');
});
test('a computer whose word on its cores is a mistake gives none', () => {
  for (const [its, field] of [[{ cores: '0' }, 'cores'], [{ cores: false }, 'cores'], [{ cores: 4 }, 'cores'], [{ core: 0 }, 'core'], [{ cores: { value: 0, until: 'noon' } }, 'cores']] as const) {
    const { tuned } = of({ Anvil: its });
    assert.deepEqual([tuned.wrong.map(({ path, holds, shuts }) => [path.at(-1), holds, shuts]), settingsAt(tuned, NOW).computers.get(ANVIL)?.cores], [[[field, 0, undefined]], 0], JSON.stringify(its));
  }
});
test('a file that nobody can read names the line', () => {
  for (const [text, line] of [['', 1], ['{\n "form": 1,\n "all": { "room": by-use }\n}', 3], ['{\n "form": 1\n "computers": {}\n}', 2], ['{\n "form": 1,\n "computers": {\n', 3], ['{ "form": 2 }', 1], ['{ "computers": {} }', 1], ['[]', 1], ['{\n "form": 1\n}\n}', 4]] as const) assert.deepEqual(readComputers(text, NOW), { line }, text);
});
test('what a command sets of rented ones takes the place of the number in the file and leaves all else as somebody wrote it', () => {
  const text = '{\n  "form": 1,\n  "computers": {\n    "Anvil":   { "person": "never" },\n    "Cloud": { "rented": { "service": "boat", "day": 6, "month": 40 } }\n  }\n}\n';
  assert.equal(withRented(text, { day: 9, month: 40, most: 2 }), text.replace('"day": 6, "month": 40', '"day": 9, "month": 40, "most": 2'));
  for (const bare of ['{"form":1}', '{\n  "form": 1,\n  "computers": {}\n}\n', '{\n  "form": 1,\n  "computers": {\n    "Rented": { "person": "never" }\n  }\n}\n']) {
    const next = read(withRented(bare, { day: 1, month: 2 }));
    assert.deepEqual([wrongs(next), next.rented?.money], [[], { day: 1, month: 2 }], bare);
  }
  assert.equal(withRented('{', { day: 1, month: 2 }), undefined);
});
test('a value can end at an hour, and what comes then can end too', () => {
  const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();
  const { tuned } = of({ Anvil: { cores: { value: 0, until: at(2) } }, Heron: { person: { value: 'never', until: at(1), then: { value: 30, until: at(3), then: 10 } } } });
  assert.deepEqual([0, 1, 2, 3].map((hour) => { const { computers } = settingsAt(tuned, NOW + hour * HOUR); return [computers.get(ANVIL)?.cores, computers.get(HERON)?.person]; }), [[0, 'never'], [0, 30], [undefined, 30], [undefined, 10]]);
});
test('the example says everything that can be said, without a mistake', () => {
  const said = read(savedOf('line/computers', 1));
  assert.deepEqual(wrongs(said), []);
  const { everywhere, some, computers, setAside } = settingsAt(said.tuned, NOW);
  const fields = new Set([...Object.entries(everywhere).filter(([name, value]) => value !== DEFAULTS.everywhere[name as 'copies']).map(([name]) => name), ...[...some.values(), ...computers.values()].flatMap((its) => Object.keys(its))]);
  assert.deepEqual([...Object.keys(FIELDS.computer), ...Object.keys(FIELDS.only), 'gives', 'last'].filter((name) => !fields.has(name)), []);
  assert.deepEqual([setAside.length, said.rented?.most, said.wait_seconds, [...said.own_programs.keys()], [...said.tuned.places?.inside ?? []], [...said.tuned.places?.only_for ?? []]], [2, 2, 30, ['Anvil'], [['Skiff', 'Heron']], [['Heron', ['Own work']]]]);
  const moved = readMoved(JSON.parse(savedOf('line/moved', 1)));
  assert.ok(moved);
  assert.deepEqual(writtenMoved(moved), JSON.parse(savedOf('line/moved', 1)));
});
test('the number of rented ones that a later command has changed is named among what was left out', () => {
  const droppedOf = (most: number | null) => madeOf({ form: 1, rent: { most: 7 } }, [], { most }).dropped.filter(({ path }) => path[0] === 'rent').map(({ path, why }) => [path.join('.'), why]);
  assert.deepEqual([droppedOf(7), droppedOf(2), droppedOf(null)], [[], [['rent.most', 'later']], [['rent.most', 'later']]]);
  assert.deepEqual(madeOf({ form: 1, rent: { most: 3 } }).dropped, [{ path: ['rent', 'most'], why: 'default' }]);
});
test('what has no meaning any more is left behind, and named', () => {
  const { dropped, text } = madeOf(tuningOf(1));
  assert.deepEqual(new Set(dropped.filter(({ why }) => why === 'gone').map(({ path }) => path.at(-1))), new Set(GONE));
  for (const name of GONE) assert.ok(!text.includes(`"${name}"`), name);
});
test('one field is put in, changed and taken away, and all others stay as somebody wrote them', () => {
  const wide = '{\n  "form": 1,\n  "computers": {\n    "Anvil": { "person": 5, "gives": { "shared": 50 } },\n    "Heron": {\n      "person": "never",\n      "takes": "last"\n    }\n  }\n}\n';
  const [anvil, heron] = [['computers', 'Anvil', 'person'], ['computers', 'Heron', 'takes']] as const;
  assert.deepEqual([fieldIn(wide, anvil), fieldIn(wide, ['computers', 'Anvil', 'gives', 'shared']), fieldIn(wide, ['computers', 'Gable', 'person']), fieldIn('{', anvil)], [5, 50, undefined, undefined]);
  assert.equal(withField(wide, anvil, 20), wide.replace('"person": 5', '"person": 20'));
  assert.equal(withField(wide, anvil, undefined), wide.replace('"person": 5, ', ''));
  assert.equal(withField(wide, heron, undefined), wide.replace(',\n      "takes": "last"', ''));
  assert.equal(withField(wide, ['computers', 'Anvil', 'gives', 'shared'], undefined), wide.replace('{ "shared": 50 }', '{}'));
  assert.equal(withField(wide, ['computers', 'Gable', 'person'], undefined), wide, 'what is not there stays so');
  assert.deepEqual(JSON.parse(withField(wide, ['computers', 'Gable', 'gives', 'shared'], 40) ?? '').computers.Gable, { gives: { shared: 40 } });
  for (const broken of ['{', '{ "form": 1, "computers": { "Anvil": 7 } }', '{ "form": 1, "computers": [] }']) assert.equal(withField(broken, anvil, 5), undefined, broken);
});
