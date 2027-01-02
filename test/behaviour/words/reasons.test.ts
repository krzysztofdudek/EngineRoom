// Why a job waits: the one sentence that its command says of it, and when it says another one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { nameOf, onDay, types } from '../../../sim/things/typing.ts';
import type { Reason } from '../../../src/talk/offers.ts';
import { rankOf } from '../../../src/line/offers.ts';
import { COULD_NOT, type CouldNot } from '../../../src/telling/domain/codes.ts';
import { say } from '../../../src/words/offers.ts';
import { passes } from '../../../sim/things/passing.ts';
import { begun, over, waits, WORDS } from '../../driver/evening.ts';
import { COMPUTES, SCRIPT, two, typed } from '../../driver/two.ts';

const [ANVIL, HERON, KETTLE] = [nameOf('Anvil'), nameOf('Heron'), nameOf('Kettle')];
const FULL: Reason = { on: ANVIL, why: 'cores', free: 1, needs: 4, holds: [{ number: nameOf('415'), project: null, cores: 6, runs_seconds: 60, usual_seconds: null }], tuned: null };
const reasonOf = (why: CouldNot, on = HERON): Reason => {
  switch (why) {
    case 'cores': return { ...FULL, on };
    case 'system': return { on, why, has: 'macos' };
    case 'out': case 'silent': return { on, why, since: onDay('09:12') };
    case 'lacks': return { on, why, program: nameOf('pandoc'), least: nameOf('3.1'), has: nameOf('2.9') };
    case 'busy-beside': return { on, why, free: 1, needs: 3, uses: 8, of: 10, spare: 1 };
    case 'short-memory': return { on, why, free_mb: 3072, needs_mb: 6144, kept_mb: null };
    case 'with-its-pair': return { on, why, pair: ANVIL };
    case 'needs-quiet': case 'kept-for-another': return { on, why, alone: null };
    case 'group-waits': return { on, why, head: ANVIL };
    case 'only-own-jobs': return { on, why, free_mb: 22_000 };
    case 'kept-off': return { on, why, project: nameOf('brook/harbour'), until: onDay('18:00'), because: nameOf('harbour release') };
    default: return { on, why } as Reason;
  }
};
type More = NonNullable<Parameters<typeof waits>[1]>;
const saysAll = async (rest: number, more: More, wait: readonly string[] = WORDS) => {
  const { screen } = await types(wait, { says: [waits('418', more), { rest }, over('418')] });
  return screen.shown.split('\n').filter((line) => /^lease: job 418 (waits|can)/.test(line)).map((line) => line.slice('lease: job 418 '.length));
};
const saysAfter = async (rest: number, ...reasons: Reason[]) => (await saysAll(rest, { reasons }))[0];
const END = 'When it begins is not known. Go on with other work; this command ends with the result';
const BACK = 'It begins by itself when one is back. No longer needed: lease cancel 418';
const MENDS = 'Whoever looks after Heron has to mend it; tell the person if nobody does.';
const nobody = (says: string) => `waits, and no computer can run it now: Heron ${says}. ${END}`;
const SAID: Readonly<Record<CouldNot, string>> = {
  cores: `waits for free cores: it needs 4, and Heron has 1. ${END}`, 'one-at-a-time': `waits: Heron runs one job at a time now, and one runs there. ${END}`,
  'enough-of-others': `waits: Heron already runs as many jobs of other computers as it takes. ${END}`, 'enough-copies': `waits: Heron already runs as many jobs of its project as one project may have there. ${END}`,
  'busy-beside': `waits: other programs use 8 of the 10 cores of Heron. ${END}`, 'kept-for-another': `waits: the next cores of Heron are for another job, which is before it. ${END}`,
  'short-memory': `waits for memory: it needs 6 GB, and Heron has 3 to give. ${END}`, 'gpu-busy': `waits for the graphics card of Heron. Another job has it. ${END}`,
  'needs-quiet': `waits: a job on Heron measures time, and nothing may run beside it. ${END}`, 'copy-in-use': `waits: the disk of Heron has no room for a second copy of its folder, and another job has the first. ${END}`,
  'short-disk': 'waits: the disk of Heron is nearly full. Somebody has to make room there.', 'only-own-jobs': 'waits: the disk of Heron is nearly full. Somebody has to make room there.',
  out: 'waits for Heron, which is out of the queue since 09:12. It begins by itself when Heron is back. No longer needed: lease cancel 418',
  silent: `waits for a computer, and none is on. ${BACK}`, 'group-waits': 'waits for Anvil, which shares its processor with Heron and is not on. It begins by itself when Anvil is back. No longer needed: lease cancel 418',
  'kept-off': `waits for a computer. brook/harbour keeps off Heron until 18:00: "harbour release". ${END}`,
  'just-back': 'waits for Heron, which has just come back and takes new jobs two minutes later. It begins by itself when Heron takes jobs again. No longer needed: lease cancel 418',
  docker: `waits: only Heron can run it, and Docker does not work there. ${MENDS}`, 'no-tools': `waits: only Heron can run it, and Apple's command line tools are missing there. ${MENDS}`, 'old-version': `waits: only Heron can run it, and it has an older Engine Room. ${MENDS}`,
  'on-battery': 'waits: Heron runs on battery. It begins when Heron is plugged in', hot: 'waits: Heron is too hot. It begins when Heron has cooled down',
  'code-on-its-way': 'waits until its code has reached the queue', 'queue-full': `waits until the disk of the queue has room to hand out its code. ${END}`, 'looks-for-program': 'waits until Heron has said what it can run', 'looks-for-card': 'waits until Heron has said what it can run', 'not-heard-yet': 'waits until Heron has said what it can run',
  system: nobody('runs macOS, and the job needs Linux'), lacks: nobody('lacks pandoc 3.1 or newer (it has 2.9)'), chip: nobody('has another processor'), memory: nobody('has too little memory'), gpu: nobody('has no graphics card for jobs'),
  'may-not-go': nobody('may not get this code'), 'no-jobs': nobody('runs no jobs'), 'lost-twice': nobody('has lost this job twice'), 'not-prepared': nobody('could not prepare the copy'), 'takes-no-others': nobody('runs only what was typed on it'),
  'rented-in-vain': nobody('was the second rented computer that came for this job and could not run it'), 'over-the-limit': nobody('would cost more for this job than the limit for rented computers allows'),
  'only-landings': nobody('takes only landings now'), 'others-can': nobody('takes a job only when no other computer can'), 'went-silent': nobody('went silent twice with this job, so another computer is first'), 'with-its-pair': nobody('did not run the other half of the pair'),
};

test('each code has its sentence: at once when it does not end by itself, else after a minute', async () => {
  for (const why of COULD_NOT) {
    const reason = reasonOf(why);
    assert.equal(await saysAfter(1_000, reason), rankOf(reason) <= 3 ? undefined : SAID[why], why);
    assert.equal(await saysAfter(61_000, reason), SAID[why], why);
  }
});
test('the computers that lack the same are named together, and how many jobs stand before it', async () => {
  const none = { ...FULL, free: 0, needs: 2 };
  assert.equal((await saysAll(61_000, { place: 4, reasons: [none, { ...none, on: HERON }] }))[0], `waits for free cores: it needs 2, and Anvil and Heron have none. 3 jobs are before it. ${END}`);
  assert.equal((await saysAll(61_000, { place: 2, reasons: [none, { ...none, on: HERON, free: 1 }, reasonOf('hot', KETTLE)] }))[0], `waits for free cores: it needs 2, and Anvil has none and Heron 1. 1 job is before it. ${END}`);
  assert.equal((await saysAll(61_000, { lone: true, after: nameOf('415'), reasons: [{ ...none, on: null }] }))[0], `waits for free cores: it needs 2, and this computer has none. Job 415 is before it. ${END}`);
});
test('the reason that ends first is said: busy before held back, before away, before never', async () => {
  const held = { ...FULL, on: KETTLE, free: 0, needs: 2, ceiling: { idle: 5, most: 6, used: 6, by: 'computer' } } as const;
  assert.equal(await saysAfter(61_000, reasonOf('system'), reasonOf('silent'), held, reasonOf('gpu-busy')), SAID['gpu-busy']);
  assert.equal(await saysAfter(61_000, reasonOf('system'), reasonOf('silent'), held), `waits: Kettle has 5 free cores, but jobs may use no more than 6 there, and they do now. ${END}`);
  assert.equal(await saysAfter(61_000, reasonOf('system'), reasonOf('hot', KETTLE), reasonOf('out')), SAID.out);
  assert.equal(await saysAfter(61_000, reasonOf('only-landings'), { ...FULL, free: 0 }), `waits for free cores: it needs 4, and Anvil has none. Heron takes only landings. ${END}`);
  assert.equal(await saysAfter(61_000, reasonOf('with-its-pair'), { ...FULL, free: 0 }), `waits for Anvil, where the other measurement of the pair ran. ${END}`);
});
test('a ceiling says what it is, whoever has set it', async () => {
  const cores = { ...FULL, free: 1, needs: 4 };
  assert.equal(await saysAfter(61_000, { ...cores, ceiling: { idle: 5, most: 6, used: 5, by: 'group' } }), `waits: Anvil has 5 free cores, but jobs may use no more than 6 there, and they use 5 now, while it needs 4. ${END}`);
  assert.equal(await saysAfter(61_000, { ...cores, tuned: { jobs: 1, cores: null } }), `waits: Anvil may run no more than 1 job at once, and it does now. ${END}`);
  assert.equal(await saysAfter(61_000, { ...cores, tuned: { jobs: null, cores: 4 } }), `waits: jobs may use no more than 4 cores of Anvil, and too few of them are free. ${END}`, 'an older queue sends no more');
});
test('all computers that a project keeps off are named, those with the same word together', async () => {
  const off = reasonOf('kept-off');
  assert.equal((await saysAll(1_000, { system: 'macos', reasons: [off, { ...off, on: KETTLE }, { ...off, on: ANVIL, until: onDay('20:00'), because: nameOf('films') } as Reason] }))[0], `waits for a Mac. brook/harbour keeps off Heron and Kettle until 18:00: "harbour release" and Anvil until 20:00: "films". ${END}`);
  assert.equal(await saysAfter(61_000, off, { ...FULL, free: 0 }), `waits for free cores: it needs 4, and Anvil has none. ${END}`);
});
test('the job that is in the way is named as far as it may be known', async () => {
  const quiet = (number: string | null, on: string | null): Reason => ({ on: HERON, why: 'needs-quiet', alone: { on: on === null ? null : nameOf(on), number: number === null ? null : nameOf(number), project: null, since: null } });
  assert.equal(await saysAfter(61_000, quiet('405', 'Heron')), `waits: job 405 on Heron measures time, and nothing may run beside it. ${END}`);
  assert.equal(await saysAfter(61_000, quiet(null, null)), `waits: another job on the same processor measures time, and nothing may run beside it. ${END}`);
  assert.equal((await saysAll(61_000, { alone: true, reasons: [reasonOf('needs-quiet')] }))[0], `waits until nothing else runs on Heron, because it was typed with --alone. ${END}`);
  assert.equal(await saysAfter(61_000, { on: HERON, why: 'gpu-busy', by: nameOf('409') }), `waits for the graphics card of Heron. Job 409 has it. ${END}`);
  assert.equal(await saysAfter(61_000, { on: HERON, why: 'kept-for-another', alone: null, by: nameOf('402') }), `waits: the next cores of Heron are for job 402, which is before it. ${END}`);
});
test('of memory it says how much the job needs and how much there is, and only what is known', async () => {
  const memory = (free_mb: number | null, needs_mb: number | null, more: object = {}) => saysAfter(61_000, { on: HERON, why: 'short-memory', free_mb, needs_mb, kept_mb: null, ...more });
  assert.equal(await memory(1_000, 1_024), `waits for memory: it needs 1 GB, and Heron has less than 1 to give. ${END}`);
  assert.equal(await memory(3_100, 6_100, { kept_mb: 600 }), `waits for memory: it needs 6 GB, and Heron has 3 to give. Some is kept for the person's own work there. ${END}`);
  assert.equal(await memory(null, 6_000), `waits for memory: Heron has too little to give. ${END}`);
  assert.equal(await memory(2_048, null, { brake: { since: onDay('09:12'), minutes: 30 } }), `waits for memory: Heron has 2 GB left, and no new job begins there until more is free, for half an hour at most. ${END}`);
  assert.equal(await memory(7_168, 12_288, { card: { spare_mb: 2_048, has_mb: null, guess: false } }), `waits for memory: it needs 12 GB and 2 more that stay free, and Heron has 7 to give. ${END}`);
  assert.match(await memory(7_168, 24_576, { card: { spare_mb: 2_048, has_mb: 16_384, guess: false } }) ?? '', /^can never begin on Heron: for the graphics card it needs 24 GB and 2 more that stay free, and Heron has 16 GB in all\. Take a smaller model, .* Withdraw this one: lease cancel 418$/);
});
test('a Mac that nobody has on, and a computer that is not the only one', async () => {
  assert.equal((await saysAll(1_000, { system: 'macos', reasons: [reasonOf('silent'), { on: ANVIL, why: 'system', has: 'linux' }] }))[0], `waits for a Mac, and none is on. ${BACK}`);
  assert.equal(await saysAfter(1_000, reasonOf('silent'), reasonOf('docker', ANVIL)), 'waits for Heron, which is not on. It begins by itself when Heron is back. No longer needed: lease cancel 418');
  for (const why of ['may-not-go', 'takes-no-others', 'no-jobs'] as const) assert.match(await saysAfter(1_000, reasonOf('silent'), reasonOf(why, ANVIL)) ?? '', /^waits for Heron, which is not on\./, 'nobody says that Anvil is off');
  assert.equal(await saysAfter(1_000, reasonOf('docker'), reasonOf('hot', ANVIL)), `waits for Heron, and Docker does not work there. ${MENDS}`);
});

test('an hour stands there only when the queue foresees it, and is said anew when it moves or has passed', async () => {
  const full = { reasons: [{ ...FULL, free: 0 }] };
  const at = onDay('10:12') + 3_600_000;
  const lines = (...says: readonly object[]) => types(WORDS, { time: '10:12', says: says as never }).then(({ screen }) => screen.shown.split('\n').filter((line) => line.includes('job 418 waits')));
  const foreseen = (moment: number, ...after: readonly (string | null)[]) => waits('418', { ...full, starts: { at: moment, after: after.map((one) => one === null ? null : nameOf(one)) } });
  const [first] = await lines(foreseen(at, '409', '412'), { rest: 61_000 }, over('418'));
  assert.equal(first, 'lease: job 418 waits for free cores: it needs 4, and Anvil has none. Likely to begin at about 11:12, after jobs 409 and 412. Go on with other work; this command ends with the result');
  assert.match((await lines(foreseen(at, null), { rest: 61_000 }, over('418')))[0] ?? '', /Likely to begin at about 11:12\. Go on/, 'a job that the reader may not see is not counted either');
  assert.equal((await lines(foreseen(at, '409'), { rest: 61_000 }, foreseen(at + 300_000, '409'), waits('418', full), { rest: 61_000 }, over('418'))).length, 1, 'a few minutes are no news');
  assert.equal((await lines(foreseen(at, '409'), { rest: 61_000 }, foreseen(at + 900_000, '409'), { rest: 1_000 }, over('418'))).length, 2);
  const passed = await lines(foreseen(at, '409'), { rest: 61_000 }, waits('418', full), { rest: 3_700_000 }, over('418'));
  assert.equal(passed.length, 2);
  assert.match(passed[1] ?? '', /When it begins is not known/, 'and it comes by the clock, without any news');
});
test('an hour that has passed is taken back, though the queue foresees another one close by', async () => {
  const at = onDay('10:12') + 600_000;
  const foreseen = (moment: number) => waits('418', { reasons: [{ ...FULL, free: 0 }], starts: { at: moment, after: [] } });
  const { screen } = await types(WORDS, { time: '10:12', says: [foreseen(at), { rest: 725_000 }, foreseen(at + 300_000), { rest: 10_000 }, over('418')] as never });
  assert.deepEqual([...screen.shown.matchAll(/job 418 waits.*?(at about \d+:\d+|is not known)/g)].map(([, when]) => when), ['at about 10:22', 'is not known', 'at about 10:27']);
});
test('another cause is said once it has held for a minute, and at once when somebody is needed', async () => {
  const lines = async (...all: readonly (readonly [Reason, number])[]) => {
    const { screen } = await types(WORDS, { says: [...all.flatMap(([reason, rest]) => [waits('418', { reasons: [reason] }), { rest }]), over('418')] });
    return [...screen.shown.matchAll(/^lease: job 418 (waits for free cores|waits for memory|waits for the graphics card|waits: only)/gm)].map(([, says]) => says);
  };
  const memory = reasonOf('short-memory', ANVIL);
  assert.deepEqual(await lines([FULL, 61_000], [memory, 20_000], [FULL, 20_000], [memory, 50_000], [FULL, 5_000]), ['waits for free cores'], 'in turn');
  assert.deepEqual(await lines([FULL, 61_000], [memory, 59_000]), ['waits for free cores']);
  assert.deepEqual(await lines([FULL, 61_000], [memory, 61_000]), ['waits for free cores', 'waits for memory'], 'by the clock, without any news');
  assert.deepEqual(await lines([FULL, 61_000], [reasonOf('docker'), 1_000]), ['waits for free cores', 'waits: only']);
  // The minute counts from when the cause that was said held no more, whatever came after it.
  const turns = Array.from({ length: 6 }, (_, at) => [at % 2 ? memory : FULL, 40_000] as const);
  assert.deepEqual((await lines([reasonOf('docker'), 5_000], ...turns)).slice(0, 2), ['waits: only', 'waits for memory']);
  assert.equal((await lines([FULL, 61_000], [memory, 40_000], [reasonOf('gpu-busy'), 40_000], [memory, 10_000])).length, 2);
  assert.deepEqual(await lines([FULL, 61_000], [memory, 40_000], [FULL, 5_000], [memory, 40_000]), ['waits for free cores'], 'and anew once that cause was back');
  const hour = await lines([FULL, 61_000], ...Array.from({ length: 40 }, (_, at) => [at % 2 ? FULL : memory, 90_000] as const));
  assert.ok(hour.length >= 5 && hour.length <= 7, `${hour.length} lines in an hour`);
  assert.deepEqual((await lines([FULL, 61_000], [memory, 90_000], [FULL, 90_000], [reasonOf('docker'), 1_000])).at(-1), 'waits: only', 'what needs somebody waits for nothing');
});
test('the same wait is said once, whatever its numbers and computers, and another one again', async () => {
  const lines = async (...all: readonly Reason[][]) => (await types(WORDS, { says: [...all.flatMap((reasons) => [waits('418', { reasons }), { rest: 90_000 }]), over('418')] })).screen.shown.match(/^lease: job 418 waits/gm)?.length;
  assert.equal(await lines([FULL], [{ ...FULL, free: 0, needs: 2 }], [{ ...FULL, on: HERON }], [reasonOf('enough-copies')], [reasonOf('busy-beside')]), 1);
  assert.equal(await lines([FULL], [reasonOf('short-memory')], [reasonOf('docker')]), 3);
  const [silent, back] = [reasonOf('silent'), reasonOf('just-back')];
  assert.equal(await lines([silent], [back], [silent], [back], [silent]), 1, 'a laptop that wakes for a moment all night long');
  assert.equal(await lines([silent, reasonOf('may-not-go', ANVIL)], [silent, reasonOf('no-jobs', ANVIL)]), 1);
});
test('a computer whose cores only the tuning keeps from jobs is said before one that is off, and again when its hour changes', async () => {
  const none = (hour: string | null): Reason => ({ on: ANVIL, why: 'no-jobs', tuned: { until: hour === null ? null : onDay(hour) } });
  assert.equal(await saysAfter(61_000, reasonOf('silent'), none('23:30')), `waits: Anvil gives no cores to jobs until 23:30, by computers.json. ${END}`);
  assert.equal(await saysAfter(61_000, reasonOf('silent'), none(null)), `waits: Anvil gives no cores to jobs, by computers.json. ${END}`);
  assert.equal(await saysAfter(61_000, none(null), { ...FULL, on: HERON }), SAID.cores, 'one that will take it is what it waits for');
  const { screen } = await types(WORDS, { says: [...['23:30', '23:30', '23:45'].flatMap((hour) => [waits('418', { reasons: [none(hour)] }), { rest: 90_000 }]), over('418')] });
  assert.equal(screen.shown.match(/^lease: job 418 waits/gm)?.length, 2);
});
test('of rented computers it says only what somebody could change', async () => {
  const full = { reasons: [{ ...FULL, free: 0 }] };
  const front = 'waits for free cores: it needs 4, and Anvil has none.';
  const says = async (more: object) => (await saysAll(61_000, { ...full, ...more }))[0];
  assert.equal(await says({ renting: 'money-of-the-month' }), `${front} Rented computers are off: the money of this month is used up. ${END}`);
  assert.equal(await says({ never_rented: 'project-says-no' }), `${front} ${END}`);
  assert.equal(await says({ never_rented: 'card-says-no' }), `${front} No rented computer may take it, because the card of its area does not allow it. ${END}`);
  assert.equal(await says({ renting: 'comes', reasons: [reasonOf('system')] }), `waits: Heron runs macOS, and the job needs Linux. A rented computer is on its way for it. ${END}`);
  assert.equal(await says({ renting: 'money-of-the-month', reasons: [reasonOf('docker')] }), `waits for Heron, and Docker does not work there. ${MENDS} Rented computers are off: the money of this month is used up.`);
  assert.equal(await says({ renting: 'money-of-the-month', reasons: [reasonOf('on-battery')] }), 'waits: Heron runs on battery. It begins when Heron is plugged in. Rented computers are off: the money of this month is used up.');
  for (const renting of ['most-at-once', 'money-set-aside'] as const) assert.equal(await says({ renting, reasons: [reasonOf('silent'), reasonOf('docker', ANVIL)] }), 'waits for Heron, which is not on. It begins by itself when Heron is back or a rented computer is free. Nothing more is rented until a rented computer has ended. No longer needed: lease cancel 418');
  assert.equal(await says({ renting: 'soon', reasons: [reasonOf('out')] }), 'waits for Heron, which is out of the queue since 09:12. It begins by itself when Heron is back. Otherwise a rented computer comes for it. No longer needed: lease cancel 418');
});
const TOO_BIG = { why: 'short-memory', free_mb: 7_168, needs_mb: 40_960, kept_mb: null, card: { spare_mb: 8_192, has_mb: 47_104, guess: false } } as const;
test('of computers that it was not told of it says nothing', async () => {
  const says = async (...reasons: Reason[]) => (await saysAll(61_000, { left_out: true, reasons }))[0];
  assert.equal(await says(reasonOf('docker')), 'waits for Heron, and Docker does not work there. Whoever looks after Heron has to mend it.');
  assert.equal(await says(reasonOf('silent')), 'waits for Heron, which is not on. It begins by itself when Heron is back. No longer needed: lease cancel 418');
  assert.equal(await says(reasonOf('no-jobs')), `waits: Heron runs no jobs. ${END}`);
  assert.equal(await says({ on: HERON, ...TOO_BIG }), `waits: for the graphics card it needs 40 GB and 8 more that stay free, and Heron has 46 GB in all. ${END}`);
});
test('rented computers that are on and full are what it waits for', async () => {
  const rented: Reason = { ...FULL, on: nameOf('Rented 1') };
  const says = async (more: object, ...reasons: Reason[]) => (await saysAll(61_000, { ...more, reasons: [...reasons, rented] }))[0];
  const those = 'waits for a rented computer, and those that are on are full.';
  assert.equal(await says({}, reasonOf('silent')), `${those} ${END}`);
  assert.equal(await says({ renting: 'money-of-the-month' }, reasonOf('system')), `${those} Nothing more is rented: the money of this month is used up. ${END}`);
  assert.equal(await says({}, reasonOf('docker')), 'waits for Heron, and Docker does not work there. Whoever looks after Heron has to mend it; tell the person if nobody does. The rented computers that are on are full.');
  assert.match(await says({}, FULL) ?? '', /^waits for free cores: it needs 4, and Anvil and Rented 1 have 1\./);
});
test('to give a job up is advice only when no other computer is left', async () => {
  assert.equal(await saysAfter(61_000, { on: HERON, ...TOO_BIG }, { ...FULL, on: ANVIL }), `waits for free cores: it needs 4, and Anvil has 1. ${END}`);
  assert.match(await saysAfter(1_000, { on: HERON, ...TOO_BIG }, reasonOf('silent', ANVIL)) ?? '', /^waits for Anvil, which is not on/);
  assert.match(await saysAfter(1_000, reasonOf('system', ANVIL), { on: HERON, ...TOO_BIG }) ?? '', /^can never begin on Heron: for the graphics card it needs 40 GB and 8 more that stay free, and Heron has 46 GB in all\./);
});

test('a run on fewer cores says why, once for each run', async () => {
  const fewer = { cores: 2, usual_cores: 4, minutes: 60, usual_minutes: 30 };
  const said = async (more: object) => (await types(WORDS, { says: [begun('418', { fewer: { ...fewer, ...more } }), begun('418', { fewer: { ...fewer, ...more } }), over('418')] })).screen.shown.split('\n').filter((line) => line.includes(' of its '));
  assert.deepEqual(await said({ sooner: true }), ['lease: job 418 runs on Anvil on 2 of its 4 cores, because it is over sooner so']);
  assert.deepEqual(await said({}), ['lease: job 418 runs on Anvil on 2 of its 4 cores, because the others are in use']);
});
test('a red job says that its computer was in order only when the queue has said so', async () => {
  const last = async (more: object) => (await types(WORDS, { says: [begun('418'), over('418', { exit: 1, ...more })] })).screen.shown.trimEnd().split('\n').filter((line) => line.startsWith('lease: ')).slice(1);
  assert.deepEqual(await last({ in_order: true }), ['lease: job 418 failed (exit 1). Anvil was in order, so look for the cause in the job']);
  assert.match((await last({}))[0] ?? '', /^lease: this red result comes from Anvil/);
  assert.equal((await last({}))[1], 'lease: job 418 failed (exit 1) on Anvil');
  assert.equal((await last({ in_order: true, still_seconds: 40 })).at(-1), 'lease: job 418 failed (exit 1) on Anvil', 'what stood still may be red for that');
  const rented = await last({ in_order: true, on: nameOf('Rented 1') });
  assert.match(rented[0] ?? '', /^lease: this red result comes from Rented 1.* A rented computer has none of your files, programs or networks\./);
  assert.equal(rented[1], 'lease: job 418 failed (exit 1) on Rented 1', 'it lacks what only your computers have');
});
test('a job that nobody can ever run says what it needs', async () => {
  const says = async (...reasons: Reason[]) => (await types(WORDS, { says: [over('418', { how: 'did-not-run', why: 'nowhere', on: null, exit: null, reasons })] })).screen.shown.trimEnd().split('\n').at(-1);
  assert.equal(await says({ on: ANVIL, why: 'system', has: 'linux' }, { on: KETTLE, why: 'system', has: 'linux' }), 'lease: job 418 can never run: it needs macOS, and no computer has it. Withdrawn');
  assert.equal(await says(reasonOf('lacks'), reasonOf('may-not-go', KETTLE)), 'lease: job 418 can never run: it needs pandoc 3.1 or newer, and no computer has it. Withdrawn');
  assert.equal(await says(reasonOf('lacks'), { on: ANVIL, why: 'system', has: 'linux' }), 'lease: job 418 can never run: Heron lacks pandoc 3.1 or newer (it has 2.9). Anvil runs Linux, and the job needs macOS. Withdrawn');
});
test('the queue of two computers says how many cores there are and how many the job needs', async () => {
  const { clock, heron } = await two({ script: { ...SCRIPT, steps: [{ rest: 90_000 }] }, anvil: { facts: { ...COMPUTES, cores: 3 } } });
  heron.types(typed('a1'));
  await passes(clock, 15_000);
  const next = heron.types(typed('a2'));
  await passes(clock, 15_000);
  const state = next.said.findLast((one) => one.what === 'waits');
  assert.ok(state?.what === 'waits');
  const full = state.reasons.find(({ why }) => why === 'cores');
  assert.ok(full?.why === 'cores' && full.free === 1 && full.needs === 2, JSON.stringify(full));
  assert.match(say({ say: 'waits-for', state, reason: full, now: clock.now() }), /^lease: job 2 waits/);
});
test('a command that comes back early says the same without what to do meanwhile', async () => {
  const { screen } = await types(['wait', '418', '--max', '1m'], { says: [waits('418', { system: 'linux', reasons: [FULL, reasonOf('short-disk')] })] });
  assert.match(screen.shown, /^lease: job 418 waits for free cores: it needs 4, and Anvil has 1\. Wait on with: lease wait 418$/m);
});
test('a job that waits for T3 hears on which computer it is slow, and until when at the latest', async () => {
  const late = (on: string | null, reason = 'Anvil') => say({ say: 'waits-for', state: waits('418', {}), now: onDay('16:50'), reason: { on: nameOf(reason), why: 'busy-beside', free: 0, needs: 2, uses: 3, of: 12, spare: 1, late: { on: on === null ? null : nameOf(on), until: onDay('17:20') } } });
  assert.equal(late('Anvil'), `lease: job 418 waits: T3 on Anvil answers late, so nothing new begins there until 17:20 at the latest. ${END}`);
  assert.equal(late('Mill'), `lease: job 418 waits: T3 on Mill answers late, so nothing new begins on Anvil until 17:20 at the latest. ${END}`);
  assert.equal(late(null), `lease: job 418 waits: T3 beside Anvil answers late, so nothing new begins there until 17:20 at the latest. ${END}`);
});
