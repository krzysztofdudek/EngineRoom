// What the line says of its jobs to whoever will rent computers.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { DEFAULTS, atRented, freeName, newLine, toRent, type Rented, type Rents } from '../../../src/line/offers.ts';

const SIZES = { default: { cores: 4, memory_mb: 7168 }, large: { cores: 8, memory_mb: 16_384 } };
const RENTS: Rents = { sizes: SIZES, lets: { has: () => true }, there: new Map(), came: [], comes: [], pays: null, halts: null, until: null, too_large: [], no_large: false, lacks: new Set(), in_vain: new Map(), aside: new Map([[called('brook/tidebook'), 0]]) };
const paysFor = (now: number, ever = now) => { const of = (minutes: number) => ({ default: minutes, large: minutes }); return { now: of(now), day: of(ever), month: of(ever), ever: of(ever) }; };
const PAYS = paysFor(60);
const NOW = 1_000_000_000;

test('each job that waits says whether it may go to a rented computer, and what that would cost in time', () => {
  const queue = hand();
  queue.begins('Anvil');
  const seen = () => toRent(queue.state, { now: 0, awake: queue.awake, key: '' }, setting({ rents: { ...RENTS, lets: { has: (mark) => mark !== 'shut' } } }));
  queue.hands('full', { typed_on: 'Anvil', measured: { cores: 8, memory_mb: null, seconds: 60 } });
  assert.deepEqual(seen(), [], 'nobody knows yet what is free');
  queue.says('Anvil', { system: 'linux' });
  assert.deepEqual([queue.on('full'), seen()], ['Anvil', []], 'what has a place needs none');
  queue.starts('full');
  const speak = () => { queue.says('Anvil', { system: 'linux' }, [queue.there('full')]); queue.says('Heron', { system: 'macos', cores: 1 }, queue.state.jobs.some(({ run }) => run?.on === 'Heron') ? [queue.there('busy')] : []); };
  const cases = {
    plain: {}, large: { rent: 'large', system: 'linux', measured: { cores: 2, memory_mb: 9000, seconds: 30 } }, mac: { system: 'macos', gpu: false }, no: { rent: 'no', to_rented: 'no' }, older: { rent: 'no' }, new: { rent: 'no', to_rented: 'default' }, unknown: { rent: 'no', to_rented: 'unknown' }, shut: {}, wide: { measured: { cores: 2, memory_mb: 9000, seconds: 30 } },
    home: { may_go: 'home' }, own: { runs: 'asked', no_job: true }, quiet: { alone: true },
  } as const;
  speak();
  queue.hands('busy', { system: 'macos', command: 'swift test' }); queue.starts('busy');
  for (const [mark, some] of Object.entries(cases)) queue.hands(mark, { typed_on: 'Anvil', command: mark, project: `brook/${mark}`, ...some });
  queue.hands('code', { typed_on: 'Anvil', command: 'code' }, false);
  queue.pass(45); speak(); queue.pass(45); speak();
  const said = new Map(seen().map((one) => [String(one.mark), one]));
  assert.deepEqual(Object.fromEntries([...said].filter(([mark]) => mark !== 'busy').map(([mark, one]) => [mark, one.not]).sort()), {
    code: 'code-on-its-way', home: 'card-says-no', large: null, mac: 'needs-a-mac', no: 'project-says-no', older: 'older-version', own: 'own-folder', new: null, unknown: 'settings-unknown', shut: 'queue-card-says-no', plain: null, quiet: 'needs-quiet', wide: 'too-large',
  });
  assert.deepEqual(said.get('large'), { mark: 'large', number: queue.job('large').number, project: 'brook/large', area: null, size: 'large', waits_seconds: 90, expected_seconds: 30, minutes: 30, cores: 2, small: true, others_can: true, programs: [], not: null });
  queue.move({ what: 'out', of: called('Anvil'), out: { until: null, as: null, because: null }, by: null });
  assert.equal(seen().find(({ mark }) => mark === 'large')?.others_can, false);

  const grown = hand(DEFAULTS, { ...queue.state, known: [{ project: called('brook/plain'), command: 'plain' as never, arm: false, at: 0, seconds: [60], red_seconds: [], cores: [2], given: [2], memory_mb: [] }] });
  assert.equal(toRent(grown.state, { now: 0, awake: queue.awake, key: '' }, setting({ rents: RENTS })).find(({ mark }) => mark === 'plain')?.cores, 4, 'an empty computer has all that it may grow to, whatever is free here');
});

test('a job that found its copy in use on a rented computer may go to the next one, and one that found the disk full twice may not', () => {
  const queue = hand();
  queue.begins();
  queue.says('Anvil', { system: 'linux' });
  queue.hands('a', { typed_on: 'Anvil' });
  const [run, on] = [queue.runOf('a'), freeName(queue.state, [])];
  for (const [end, not] of [[{ how: 'no-room', behind: [run.run] }, null], [{ how: 'no-room' }, 'lost-there']] as const) {
    const state = { ...queue.state, jobs: queue.state.jobs.map((job) => ({ ...job, run: null, before: [1, 2].map(() => ({ ...run, on, end, gone: true })) })) };
    assert.equal(toRent(state, { now: 0, awake: queue.awake, key: '' }, setting({ rents: RENTS }))[0]?.not, not);
  }
});

test('memory that only an entry suggests keeps no job from a rented computer, and what its own runs held does', () => {
  const known = (command: string) => ({ project: called('brook/tidebook'), command: command as never, arm: false, at: NOW, seconds: [60], red_seconds: [], cores: [1], given: [2], memory_mb: [24_000] });
  for (const [command, not] of [['npm test *', null], ['npm test a.ts', 'too-large']] as const) {
    const queue = hand(DEFAULTS, { ...newLine(null), known: [known(command)] });
    queue.begins();
    queue.says('Anvil', { system: 'linux' });
    queue.hands('full', { typed_on: 'Anvil', command: 'full', measured: { cores: 8, memory_mb: null, seconds: 60 } });
    queue.hands('a', { typed_on: 'Anvil', command: 'npm test a.ts', entry: 'npm test *' as never });
    assert.equal(toRent(queue.state, { now: 0, awake: queue.awake, key: '' }, setting({ rents: RENTS })).find(({ mark }) => mark === 'a')?.not, not, command);
  }
});

test('memory that nobody knows keeps no job from a rented computer', () => {
  const settings = setting({ rents: RENTS });
  const queue = hand(settings);
  queue.begins();
  queue.says('Anvil', { system: 'linux' });
  queue.hands('full', { typed_on: 'Anvil', command: 'full', measured: { cores: 8, memory_mb: null, seconds: 60 } });
  queue.hands('a', { typed_on: 'Anvil', command: 'new' });
  assert.equal(toRent(queue.state, { now: 0, awake: queue.awake, key: '' }, settings).find(({ mark }) => mark === 'a')?.not, null);
});

test('a guess about memory brings no rented computer, sends no job to one, and keeps none of them empty', () => {
  const rented = called('Rented 1');
  const mac = { system: 'macos' as const, cores: 8, processors: 8, memory_mb: 16_384, memory_free_mb: 3_687, outside_memory_mb: 12_697, outside_cores: 0 };
  const start = (there: Rents['there'], home: object = mac) => {
    const settings = setting({ rents: { ...RENTS, pays: PAYS, there } });
    const queue = hand(settings);
    const speak = () => {
      const on = (name: string) => queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard ? [queue.there(asks.mark, { memory_mb: 100, core_seconds: (queue.awake - (run.begun ?? 0)) / 1000 })] : []);
      queue.says('Anvil', home, on('Anvil'));
      if (there.size) queue.says('Rented 1', { cores: 4, processors: 4, memory_mb: 7_168, memory_free_mb: 6_868, outside_memory_mb: 300, outside_cores: 0 }, on('Rented 1'));
    };
    queue.begins(); speak();
    const hands = (mark: string, more: object = {}) => { queue.hands(mark, { typed_on: 'Anvil', may_go: ['Anvil'], command: mark, ...more }); if (queue.on(mark)) queue.starts(mark); };
    return { queue, hands, passes: (seconds: number) => { for (let at = 0; at < seconds; at += 10) { queue.pass(10); speak(); } }, rents: () => toRent(queue.state, { now: NOW + queue.awake, awake: queue.awake, key: '' }, settings).map(({ mark }) => mark) };
  };
  const there = new Map([[rented, one({ goes_at: NOW + 36_000_000 })]]);

  const alone = start(new Map());
  alone.hands('a'); alone.hands('b');
  const said = alone.queue.stands('Anvil').find((tell) => tell.tell === 'waits');
  assert.deepEqual([alone.queue.on('b'), alone.rents(), said?.tell === 'waits' && said.renting], [null, [], null], 'nothing is rented for it');
  alone.passes(60);
  assert.equal(alone.queue.on('b'), 'Anvil');

  const both = start(there);
  both.hands('a');
  assert.equal(both.queue.on('a'), 'Anvil', 'an empty computer at home comes first');
  both.hands('b');
  assert.equal(both.queue.on('b'), null, 'nor does it go to the one that is there');
  both.passes(60);
  assert.equal(both.queue.on('b'), 'Anvil');

  const full = start(there, { ...mac, cores: 0 });
  full.hands('a'); full.hands('b'); full.passes(120);
  full.hands('c');
  assert.deepEqual(['a', 'b', 'c'].map((mark) => full.queue.on(mark)), ['Rented 1', 'Rented 1', 'Rented 1']);
});

/** Anvil runs something that fills it, and Kettle computes only when no other one does. `rents` can be changed between two moves. */
function withRents(first: Partial<Rents>) {
  const settings = { ...setting({}), rents: { ...RENTS, ...first } as Rents };
  const queue = hand(settings);
  queue.begins();
  const speak = () => {
    queue.says('Anvil', { system: 'linux', cores: 4 }, queue.job('full').over ? [] : [queue.there('full')]);
    queue.says('Kettle', { system: 'linux', cores: 4, last: true }, queue.state.jobs.filter(({ run }) => run?.on === 'Kettle').map(({ asks }) => queue.there(asks.mark)));
  };
  queue.says('Anvil', { system: 'linux', cores: 4 });
  queue.hands('full', { typed_on: 'Anvil', may_go: ['Anvil'], rent: 'no', measured: { cores: 4, memory_mb: null, seconds: 5000 } });
  queue.starts('full');
  speak();
  return { queue, speak, rents: (some: Partial<Rents>) => { settings.rents = { ...settings.rents, ...some }; }, passes: (seconds: number) => { for (let at = 0; at < seconds; at += 30) { queue.pass(30); speak(); } } };
}
const one = (some: Partial<Rented> = {}): Rented => ({ project: called('brook/tidebook'), size: 'default', takes: true, goes_at: NOW + 3_600_000, prepares: 0, ...some });
const LONG = { typed_on: 'Anvil', may_go: ['Anvil', 'Kettle'], measured: { cores: 4, memory_mb: null, seconds: 300 } };

test('a computer that works last steps back for five minutes when one may be rented, and no longer: a promise is no computer', () => {
  const { queue, passes } = withRents({ pays: PAYS });
  // Anvil could take it too, and then Kettle waits for that one.
  queue.hands('a', { ...LONG, may_go: ['Kettle'] });
  assert.equal(queue.on('a'), null);
  passes(240);
  assert.equal(queue.on('a'), null);
  passes(60);
  assert.equal(queue.on('a'), 'Kettle');
});

test('nobody steps back when nothing can be rented for the job (mistake 7), or only for as long as one can be on its way', () => {
  const cases: readonly (readonly [string, Partial<Rents>, object, number])[] = [
    ['the service refuses, or renting is off', { pays: null }, {}, 0],
    ['no money for it', { pays: paysFor(29, 60) }, {}, 0],
    ['its project says no', { pays: PAYS }, { rent: 'no' }, 0],
    ['too small', { pays: PAYS }, { short: true }, 0],
    ['the hour is too near', { pays: PAYS, until: NOW + 300_000 }, {}, 0],
    ['one is on its way', { comes: [{ project: called('brook/tidebook'), size: 'default' }] }, {}, 900],
    ['one of another project is on its way', { comes: [{ project: called('brook/harbour'), size: 'default' }] }, {}, 0],
  ];
  for (const [what, rents, some, seconds] of cases) {
    const { queue, passes } = withRents(rents);
    queue.hands('a', { ...LONG, may_go: ['Kettle'], ...some });
    let waited = 0;
    while (!queue.on('a') && waited < 3000) { passes(30); waited += 30; }
    assert.equal(waited, seconds, what);
  }
});

test('without money for a rented one a job waits for the computer that is held up, and not for cores', () => {
  const queue = hand({ ...setting({}), rents: { ...RENTS, pays: paysFor(0, 60) } });
  queue.begins();
  queue.says('Kettle', { cores: 2, last: true }); queue.says('Anvil', { disk_free_mb: 21 * 1024 });
  queue.hands('a', { typed_on: 'Heron' });
  const said = queue.stands('Heron').find((one) => one.tell === 'waits');
  assert.ok(said?.tell === 'waits');
  assert.deepEqual([said.why, said.renting, said.reasons.map(({ on, why }) => [on, why])], ['nobody-can', 'money-set-aside', [['Kettle', 'others-can'], ['Anvil', 'only-own-jobs']]]);
});

test('a rented computer that is busy is one that others wait for (mistake 10)', () => {
  const { queue, speak, rents } = withRents({ there: new Map([[called('Rented 1'), one()]]) });
  queue.says('Rented 1', { cores: 4 });
  queue.hands('a', { ...LONG, may_go: ['Kettle'] });
  assert.equal(queue.on('a'), 'Rented 1');
  queue.starts('a');
  queue.hands('b', { ...LONG, may_go: ['Kettle'] });
  assert.equal(queue.on('b'), null);
  rents({ there: new Map([[called('Rented 1'), one({ takes: false })]]) });
  speak();
  assert.equal(queue.on('b'), 'Kettle', 'nobody waits for one that is about to go');
});

test('a job whose code does not arrive runs where it was typed, although a rented computer is there (mistake 10)', () => {
  const { queue, passes } = withRents({ there: new Map([[called('Rented 1'), one()]]) });
  queue.ends('full');
  queue.says('Rented 1', { cores: 4 });
  queue.hands('a', { ...LONG, may_go: ['Anvil'] }, false);
  for (let at = 0; at < 60; at += 30) { passes(30); queue.says('Rented 1', { cores: 4 }); }
  assert.equal(queue.on('a'), 'Anvil');
});

test('a job for which nobody is there waits while renting could still help, and ends when it cannot', () => {
  const cases: readonly (readonly [string, Partial<Rents>, object, boolean])[] = [
    ['for the money of tomorrow', { pays: paysFor(0, 60) }, {}, true],
    ['a short one too, because one comes for it after a while', { pays: PAYS }, { short: true }, true],
    ['its limit is more than a whole day may cost', { pays: paysFor(20) }, {}, false],
    ['renting is off', {}, {}, false],
    ['its card says no', { pays: PAYS }, { may_go: 'home' }, false],
  ];
  for (const [what, rents, some, waits] of cases) {
    const queue = hand({ ...setting({}), rents: { ...RENTS, ...rents } });
    queue.begins();
    queue.says('Heron', { system: 'macos' });
    queue.hands('a', { typed_on: 'Heron', may_go: ['Heron'], system: 'linux', measured: LONG.measured, ...some });
    queue.pass(1000); queue.says('Heron', { system: 'macos' });
    assert.equal(queue.job('a').over === null, waits, what);
  }
});

test('a rented computer takes what is over before it goes, of its project alone, and with a small disk too', () => {
  const HOUR = NOW + 600_000;
  const cases: readonly (readonly [string, Partial<Rented>, Partial<Rents>, object, string | null])[] = [
    ['there is time', { goes_at: NOW + 1_801_000 }, {}, {}, 'Rented 1'],
    ['its limit is longer', { goes_at: NOW + 1_799_000 }, {}, {}, null],
    ['before the hour counts what it mostly takes', { goes_at: HOUR }, { until: HOUR }, {}, 'Rented 1'],
    ['and that is too long', { goes_at: HOUR }, { until: HOUR }, { measured: { cores: 4, memory_mb: null, seconds: 700 } }, null],
    ['another project', { project: called('brook/harbour') }, {}, {}, null],
    ['its copy is prepared in time', { goes_at: NOW + 1_981_000, prepares: 3 }, {}, {}, 'Rented 1'],
    ['and that would take too long', { goes_at: NOW + 1_979_000, prepares: 3 }, {}, {}, null],
    ['a command that needed too much memory', {}, { too_large: [{ project: called('brook/tidebook'), command: 'npm test' as never }] }, {}, null],
    ['somebody else decides that it goes', { takes: false }, {}, {}, null],
  ];
  for (const [what, its, rents, some, on] of cases) {
    const { queue } = withRents({ there: new Map([[called('Rented 1'), one(its)]]), ...rents });
    queue.says('Rented 1', { cores: 4, disk_free_mb: 10_000 });
    queue.hands('a', { ...LONG, may_go: ['Anvil'], ...some });
    assert.equal(queue.on('a'), on, what);
  }
});

test('a job that gets half of its cores may run twice as long, and begins only where there is time for that', () => {
  for (const [seconds, on] of [[3_601, 'Rented 1'], [3_599, null]] as const) {
    const { queue } = withRents({ there: new Map([[called('Rented 1'), one({ goes_at: NOW + (300 + seconds) * 1000 })]]) });
    // Something else always runs there, and with what stays free beside it two cores are left.
    for (let at = 0; at < 10; at += 1) { queue.pass(30); queue.move({ what: 'time' }); queue.says('Rented 1', { cores: 4, processors: 4, outside_cores: 1 }); }
    queue.hands('a', { ...LONG, may_go: ['Anvil'] });
    assert.equal(queue.on('a'), on, `${seconds}`);
  }
});

test('a job for a large one runs on no usual one, unless the service has none, and then its command hears of it', () => {
  for (const [no_large, rent, on, smaller] of [[false, 'large', null, null], [true, 'large', 'Rented 1', { cores: 4, memory_mb: 7168 }], [true, 'default', 'Rented 1', null]] as const) {
    const { queue } = withRents({ no_large, there: new Map([[called('Rented 1'), one()]]) });
    queue.says('Rented 1', { cores: 4 });
    queue.hands('a', { ...LONG, may_go: ['Anvil'], rent });
    assert.equal(queue.on('a'), on);
    if (on === null) continue;
    queue.starts('a');
    assert.deepEqual(queue.stands('Anvil').flatMap((tell) => tell.tell === 'begun' && tell.mark === 'a' ? [tell.smaller] : []), [smaller]);
  }
});

test('without a large one a job that is known to need more memory goes to none', () => {
  const measured = { cores: 2, memory_mb: 9000, seconds: 300 };
  const notOf = (no_large: boolean) => {
    const queue = hand({ ...setting({}), rents: { ...RENTS, no_large } });
    queue.begins();
    queue.says('Anvil', { system: 'linux', cores: 1 });
    queue.hands('full', { typed_on: 'Anvil', measured: { cores: 1, memory_mb: null, seconds: 60 } });
    queue.hands('a', { typed_on: 'Anvil', rent: 'large', measured });
    return toRent(queue.state, { now: 0, awake: queue.awake, key: '' }, setting({ rents: { ...RENTS, no_large } })).filter(({ mark }) => mark === 'a').map(({ size, not }) => [size, not]);
  };
  assert.deepEqual([notOf(false), notOf(true)], [[['large', null]], [['default', 'too-large']]]);
});

test('a job that waits hears why no rented computer comes for it now', () => {
  const money = (now: number, day: number, month: number) => ({ ...paysFor(now, 60), day: { default: day, large: day }, month: { default: month, large: month } });
  const cases: readonly (readonly [Partial<Rents>, object, string | null])[] = [
    [{ pays: PAYS }, {}, 'soon'],
    [{ pays: PAYS, comes: [{ project: called('brook/tidebook'), size: 'default' }] }, {}, 'comes'],
    [{ pays: PAYS, halts: 'most-at-once' }, {}, 'most-at-once'],
    [{ pays: money(0, 60, 60) }, {}, 'money-set-aside'],
    [{ pays: money(0, 0, 60) }, {}, 'money-of-the-day'],
    [{ pays: money(0, 0, 0) }, {}, 'money-of-the-month'],
    [{ pays: PAYS, halts: 'most-at-once' }, { rent: 'no' }, null],
    [{ pays: PAYS, halts: 'none-wanted' }, {}, null],
    [{ halts: 'service-pauses' }, {}, null],
  ];
  for (const [rents, some, renting] of cases) {
    const queue = hand({ ...setting({}), rents: { ...RENTS, ...rents } });
    queue.begins();
    queue.says('Anvil', { system: 'linux', cores: 4 });
    queue.hands('full', { typed_on: 'Anvil', may_go: ['Anvil'], rent: 'no', measured: { cores: 4, memory_mb: null, seconds: 5000 } });
    queue.starts('full');
    queue.says('Anvil', { system: 'linux', cores: 4 }, [queue.there('full')]);
    queue.hands('a', { ...LONG, may_go: ['Anvil'], ...some });
    assert.deepEqual(queue.stands('Anvil').flatMap((tell) => tell.tell === 'waits' && tell.mark === 'a' ? [tell.renting] : []), [renting], JSON.stringify([rents.halts, some, renting]));
  }
});

test('a short job hears of renting once a computer may come for it: after three minutes, or when several fill one', () => {
  const says = (many: number, seconds: number, pays = PAYS) => {
    const { queue, passes } = withRents({ pays });
    for (let nth = 0; nth < many; nth += 1) queue.hands(`a${nth}`, { ...LONG, may_go: ['Anvil'], measured: { cores: 4, memory_mb: null, seconds: 20 } });
    passes(seconds);
    return queue.stands('Anvil').flatMap((tell) => tell.tell === 'waits' && tell.mark === 'a0' ? [tell.renting] : [])[0];
  };
  assert.deepEqual([says(1, 150), says(1, 180), says(5, 0), says(6, 0), says(1, 180, paysFor(0, 60))], [null, 'soon', null, 'soon', 'money-set-aside']);
});

test('a job for which two computers came in vain says so while it waits, also when both are gone', () => {
  const rents = { ...RENTS, pays: PAYS, in_vain: new Map([['a' as never, called('Rented 2')]]) };
  const queue = hand({ ...setting({}), rents });
  queue.begins();
  queue.says('Anvil', { system: 'linux', cores: 4 });
  queue.hands('full', { typed_on: 'Anvil', may_go: ['Anvil'], rent: 'no', measured: { cores: 4, memory_mb: null, seconds: 5000 } });
  queue.starts('full');
  queue.says('Anvil', { system: 'linux', cores: 4 }, [queue.there('full')]);
  for (const mark of ['a', 'b']) queue.hands(mark, { ...LONG, may_go: ['Anvil'] });
  const vain = (mark: string) => queue.stands('Anvil').flatMap((tell) => tell.tell === 'waits' && tell.mark === mark ? tell.reasons.filter(({ why }) => why === 'rented-in-vain') : []);
  assert.deepEqual([vain('a'), vain('b')], [[{ on: 'Rented 2', why: 'rented-in-vain' }], []]);
});

test('an own computer that is free goes before a rented one', () => {
  const { queue } = withRents({ there: new Map([[called('Rented 1'), one()]]) });
  queue.ends('full');
  queue.says('Rented 1', { cores: 4 });
  queue.hands('a', { ...LONG, measured: { cores: 1, memory_mb: null, seconds: 300 }, typed_on: 'Anvil' });
  assert.equal(queue.on('a'), 'Anvil');
});

test('whoever rents hears what each of its computers does', () => {
  const its = new Map([[called('Rented 1'), one({ goes_at: NOW + 60_000 })]]);
  const { queue } = withRents({ there: its });
  const seen = () => atRented(queue.state, { now: NOW, awake: queue.awake, key: '' }, setting({ rents: { ...RENTS, there: its } })).get(called('Rented 1'));
  assert.equal(seen(), undefined);
  queue.says('Rented 1', { cores: 4 });
  queue.hands('b', LONG);
  queue.hands('other', { ...LONG, project: 'brook/harbour' });
  assert.deepEqual(seen(), { speaks: true, runs: false, free: 4, soon: 4, begun_at: null, spared_at: null, failed_at: null, programs: [], lasts_ms: 0, waits: ['b'], looks_for_docker: false, no_docker: [] }, 'b could go there if it stayed');
  assert.equal(freeName(queue.state, [called('Rented 2')]), 'Rented 3');
});

test('a run that counts no more, was withdrawn or could not be prepared speaks for its rented computer, and no other one does', () => {
  const its = new Map([[called('Rented 1'), one()]]);
  const { queue } = withRents({ there: its });
  queue.says('Rented 1', { cores: 4 });
  queue.hands('a', LONG);
  assert.equal(queue.on('a'), 'Rented 1');
  const { run } = queue.job('a');
  const spared = (some: object) => atRented({ ...queue.state, jobs: queue.state.jobs.map((job) => job.run === run && run ? { ...job, run: { ...run, ...some } } : job) }, { now: NOW, awake: queue.awake, key: '' }, setting({ rents: { ...RENTS, there: its } })).get(called('Rented 1'))?.spared_at;
  const given = run?.given_at;
  assert.deepEqual([{ ends: 'not-counting' }, { ends: 'withdrawn' }, { end: { how: 'not-prepared', exit: 1 } }, { end: { how: 'withdrawn' } }, { end: { how: 'lost' } }, {}].map(spared), [given, given, given, given, null, null]);
});

test('a rented computer is asked only for the programs of jobs that may go to it', () => {
  const { queue } = withRents({ there: new Map([[called('Rented 1'), one()], [called('Rented 2'), one({ project: called('brook/harbour') })]]) });
  for (const name of ['Rented 1', 'Rented 2']) queue.says(name, { system: 'linux', cores: 4 });
  const needs = (name: string) => ({ needs: { programs: [{ name, least: null }], arm: false, memory: false, docker: false } }) as never as object;
  queue.hands('goes', { typed_on: 'Anvil', project: 'brook/tidebook', ...needs('tides') });
  queue.hands('stays', { typed_on: 'Anvil', project: 'brook/tidebook', may_go: 'home', ...needs('harbour') });
  assert.deepEqual(['Rented 1', 'Rented 2'].map((name) => queue.stands(name).flatMap((tell) => tell.tell === 'look-for' ? tell.programs : [])), [['tides'], []]);
});

test('a job whose code is refused, and whose card does not name the computer where it was typed, waits for no rented one', () => {
  const queue = hand(setting({ rents: { ...RENTS, pays: PAYS } }));
  queue.begins();
  queue.says('Heron');
  queue.says('Anvil', { system: 'macos' });
  queue.hands('a', { may_go: ['Anvil'], system: 'linux' }, false);
  assert.equal(queue.job('a').over, null, 'a rented one could take it');
  queue.move({ what: 'code-refused', mark: queue.job('a').asks.mark, because: 'stays-home' });
  assert.deepEqual(queue.job('a').over, { how: 'did-not-run', because: 'stays-home', reasons: [{ on: 'Heron', why: 'may-not-go' }], stays: 'stays-home' });
});

test('a job whose project does not name the command says so, although whoever handed it in took the word of the card back for it too', () => {
  const { queue, passes, rents } = withRents({ pays: PAYS });
  queue.hands('unnamed', { ...LONG, may_go: 'home', rent: 'no' });
  queue.hands('kept', { ...LONG, may_go: 'home' });
  passes(30);
  const says = () => ['unnamed', 'kept'].map((mark) => queue.stands('Anvil').flatMap((tell) => tell.tell === 'waits' && tell.mark === mark ? [tell.never_rented] : [])[0]);
  assert.deepEqual(says(), ['project-says-no', 'card-says-no']);
  rents({ pays: null });
  assert.deepEqual(says(), [null, null], 'and nothing while nothing is rented');
});

test('the brake for memory alone brings no rented computer, but a job goes to one that is there', () => {
  const rented = called('Rented 1');
  for (const isThere of [false, true]) {
    const settings = setting({ rents: { ...RENTS, pays: PAYS, there: new Map(isThere ? [[rented, one({ goes_at: NOW + 36_000_000 })]] : []) } });
    const queue = hand(settings);
    queue.begins();
    // It is below a sixth for five minutes, and more than a tenth, so the job would fit.
    for (let at = 0; at <= 300; at += 20) { queue.pass(20); queue.says('Anvil', { system: 'linux', memory_mb: 65_536, memory_free_mb: 9_216 }); }
    if (isThere) queue.says('Rented 1', { cores: 4, processors: 4, memory_mb: 7_168, memory_free_mb: 6_868, outside_memory_mb: 300, outside_cores: 0 });
    queue.hands('a', { typed_on: 'Anvil', may_go: ['Anvil'], command: 'a', measured: { cores: 1, memory_mb: 100, seconds: 600 } });
    assert.deepEqual([queue.on('a'), toRent(queue.state, { now: NOW + queue.awake, awake: queue.awake, key: '' }, settings)], [isThere ? 'Rented 1' : null, []]);
  }
});

test('what a job on the graphics card may still take brings no rented computer for the others', () => {
  const settings = setting({ rents: RENTS });
  const queue = hand(settings);
  queue.begins();
  queue.says('Anvil', { system: 'linux', gpu: true, memory_mb: 98_304, memory_free_mb: 36_864 });
  queue.hands('card', { typed_on: 'Anvil', may_go: ['Anvil'], command: 'draw waves', gpu: true }); queue.starts('card');
  queue.hands('a', { typed_on: 'Anvil', may_go: ['Anvil'], command: 'a', measured: { cores: 1, memory_mb: 14_336, seconds: 600 } });
  assert.deepEqual([queue.on('card'), queue.on('a'), toRent(queue.state, { now: 0, awake: queue.awake, key: '' }, settings)], ['Anvil', null, []]);
});

test('a short share brings no computer while another one of its job runs, and a long one or a job whose place is lost does', () => {
  for (const [seconds, isLost, comes] of [[120, false, 0], [1_200, false, 2], [120, true, 3]] as const) {
    const queue = hand();
    queue.begins('Anvil');
    const speaks = () => queue.says('Anvil', { system: 'linux', cores: 1 }, queue.state.jobs.flatMap(({ run, asks }) => run && !run.gone ? [queue.there(asks.mark)] : []));
    speaks();
    queue.hands('check', { command: 'check', shares: { words: '--share {k}/{n}' as never, most: 4, only: { n: 3, ks: [1, 2, 3] } } });
    const first = queue.state.jobs.find(({ run }) => run)?.asks.mark ?? '';
    queue.starts(first); speaks();
    if (isLost) { queue.move({ what: 'out', of: called('Anvil'), out: { until: null, as: null, because: null }, by: null }); queue.ends(first, { how: 'lost' }); }
    const known = [{ project: called('brook/tidebook'), command: 'check --share {k}/3' as never, arm: false, at: NOW, seconds: [seconds], red_seconds: [], cores: [1], given: [2], memory_mb: [500] }];
    const all = toRent({ ...queue.state, known }, { now: NOW, awake: queue.awake, key: '' }, setting({ rents: RENTS }));
    assert.equal(all.length, comes, `${seconds} s${isLost ? ', and its place is lost' : ''}`);
  }
});
