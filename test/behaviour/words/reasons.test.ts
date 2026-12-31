// Why a job waits, computer by computer: what its command says of each code, and when.
import assert from 'node:assert/strict';
import test from 'node:test';
import { KNOWS_VOLUMES } from '../../../src/shared/domain/volumes.ts';
import { nameOf, onDay, types } from '../../../sim/things/typing.ts';
import { BARS, type Reason } from '../../../src/line/offers.ts';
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
    case 'gpu-busy': return { on, why };
    case 'only-own-jobs': return { on, why, free_mb: 22_000 };
    default: return { on, why };
  }
};
const saysAfter = async (rest: number, ...reasons: Reason[]) => {
  const { screen } = await types(WORDS, { says: [waits('418', { reasons }), { rest }, over('418')] });
  return /^lease: job 418 waits(?:: | for ).*$/m.exec(screen.shown)?.[0];
};
const SAID: Readonly<Record<Exclude<CouldNot, 'cores'>, string>> = {
  system: 'has macOS', out: 'is out of the queue since 09:12', silent: 'has been silent since 09:12', lacks: 'lacks pandoc 3.1 or newer (it has 2.9)',
  chip: 'has another processor', memory: 'has too little memory', gpu: 'has no graphics card for jobs', 'may-not-go': 'may not get this code',
  'no-jobs': 'runs no jobs', 'no-tools': 'lacks Apple\'s command line tools ("xcode-select --install" there brings them)',
  'lost-twice': 'has lost this job twice', 'not-prepared': 'could not prepare the copy', 'takes-no-others': 'runs only what was typed on it',
  'rented-in-vain': 'was the second rented computer that came for this job and could not run it',
  'over-the-limit': 'would cost more for this job than the limit for rented computers allows',
  docker: 'has no Docker that works', 'old-version': 'has an older Engine Room', 'on-battery': 'is on battery', hot: 'is too hot', 'short-disk': 'has too little free disk',
  'only-own-jobs': 'takes only its own jobs, because only 21 GB are free there',
  'just-back': 'was away and takes new jobs again two minutes after it came back', 'went-silent': 'went silent twice with this job, so another computer is first',
  'group-waits': 'waits for Anvil, which shares its processor and is silent', 'one-at-a-time': 'runs one job at a time', 'gpu-busy': 'has another job on its graphics card',
  'short-memory': 'has 3 GB of free memory and this job needs 6', 'enough-of-others': 'has enough jobs from elsewhere', 'enough-copies': 'has enough jobs of this project', 'copy-in-use': 'has too little free disk for a second copy of this folder, and another job has the first',
  'only-landings': 'takes only landings now', 'others-can': 'takes a job only when no other computer can', 'needs-quiet': 'cannot run this job beside what runs there',
  'kept-for-another': 'is kept for a job that waits longer', 'busy-beside': 'has 1 of the 3 free cores that this job needs, because work outside the queue uses 8 of its 10 and one more stays free for it', 'looks-for-program': 'still looks whether it has a program', 'looks-for-card': 'still looks whether it has a graphics card',
  'code-on-its-way': 'waits for the code, which is not in the queue yet', 'with-its-pair': 'did not run the other half of the pair', 'not-heard-yet': 'has not been heard yet',
};

test('each code has its words: at once when only somebody can change it, else after a minute', async () => {
  for (const why of COULD_NOT) {
    if (why === 'cores') continue;
    const line = `lease: job 418 waits: no computer can run it now: Heron ${SAID[why]}${why === 'silent' ? '. This job starts by itself when Heron is back, also after days, and lease cancel 418 withdraws it' : ''}`;
    const passes = BARS.busy.some((one) => one === why);
    assert.equal(await saysAfter(1_000, reasonOf(why)), passes ? undefined : line, why);
    assert.equal(await saysAfter(61_000, reasonOf(why)), line, why);
  }
});
test('the job that wants nothing beside it is named, with its project as far as it may be known, and since when it runs', async () => {
  const says = async (why: 'needs-quiet' | 'kept-for-another', number: string | null, project: string | null, since: number | null, on: string | null = 'Heron') =>
    (await saysAfter(61_000, { on: HERON, why, alone: { on: on === null ? null : nameOf(on), number: number === null ? null : nameOf(number), project: project === null ? null : nameOf(project), since } }))?.split('run it now: Heron ')[1];
  assert.equal(await says('needs-quiet', '412', 'brook/tidebook', onDay('09:12')), 'runs job 412 of brook/tidebook alone since 09:12');
  assert.equal(await says('needs-quiet', '412', null, onDay('09:12')), 'runs job 412 alone since 09:12');
  assert.equal(await says('needs-quiet', null, null, onDay('09:12')), 'runs a job of another computer alone since 09:12');
  assert.equal(await says('kept-for-another', '412', 'brook/tidebook', null), 'is kept for job 412 of brook/tidebook, which wants nothing beside it');
  assert.equal(await says('needs-quiet', '412', 'brook/tidebook', onDay('09:12'), 'Anvil'), 'shares its processor with Anvil, which runs job 412 of brook/tidebook alone since 09:12');
  assert.equal(await says('needs-quiet', null, null, onDay('09:12'), null), 'shares its processor with another computer, which runs a job of another computer alone since 09:12');
  assert.equal(await says('kept-for-another', '412', 'brook/tidebook', null, 'Anvil'), 'shares its processor with Anvil, which is kept for job 412 of brook/tidebook, which wants nothing beside it');
});
test('how much there is, how much the job needs, and only what is known', async () => {
  const says = async (reason: Reason) => (await saysAfter(61_000, reason))?.split('run it now: Heron ')[1];
  const cores = (free: number, needs: number, uses: number, spare: number) => says({ on: HERON, why: 'busy-beside', free, needs, uses, of: 10, spare });
  assert.equal(await cores(0, 2, 10, 0), 'has none of the 2 free cores that this job needs, because work outside the queue uses 10 of its 10');
  assert.equal(await cores(0, 1, 9, 1), 'has no free core, because work outside the queue uses 9 of its 10 and one more stays free for it');
  assert.equal(await cores(1, 2, 7, 2), 'has 1 of the 2 free cores that this job needs, because work outside the queue uses 7 of its 10 and 2 more stay free for it');
  const memory = (free_mb: number | null, needs_mb: number | null, kept_mb: number | null = null) => says({ on: HERON, why: 'short-memory', free_mb, needs_mb, kept_mb });
  assert.equal(await memory(0, null, 27_648), "has too little free memory, because 27 GB are kept for the person's own work there", 'nobody has measured the job');
  assert.equal(await memory(3_100, 6_100, 600), "has 3 GB of free memory and this job needs 6, because some of it is kept for the person's own work there");
  assert.equal(await memory(6_100, 6_200), 'has 5 GB of free memory and this job needs 7', 'two numbers that are never the same');
  assert.equal(await says({ on: HERON, why: 'lacks', program: nameOf('/Applications/Tide Table.app'), least: null, has: null }), 'lacks /Applications/Tide Table.app');
  assert.equal(await says({ on: HERON, why: 'lacks', program: KNOWS_VOLUMES, least: null, has: null }), 'has an older Engine Room, which knows no "volumes"');
  assert.equal(await says({ on: HERON, why: 'group-waits', head: null }), 'shares its processor with a silent computer', 'an older queue, or a computer that this reader may not see');
  const disk = (free_mb: number) => says({ on: HERON, why: 'only-own-jobs', free_mb });
  assert.equal(await disk(2_047), 'takes only its own jobs, because only 1 GB is free there');
  assert.equal(await disk(1_000), 'takes only its own jobs, because less than 1 GB is free there');
  assert.equal(await memory(1_000, 1_024), 'has less than 1 GB of free memory and this job needs 1');
  for (const [free, needs] of [[null, 6_000], [6_000, null], [6_000, 6_000], [null, null]] as const) assert.equal(await memory(free, needs), 'has too little free memory');
});
test('a run on fewer cores says its limit only when that is longer', async () => {
  const fewer = { cores: 2, usual_cores: 4, minutes: 30, usual_minutes: 30 };
  const { screen } = await types(WORDS, { says: [begun('418', { fewer }), begun('418', { fewer }), over('418')] });
  assert.deepEqual(screen.shown.split('\n').filter((line) => line.includes('instead of')), ['lease: job 418 runs on 2 cores instead of 4, because the others are in use'], 'once for each run');
});
test('a job says of a full computer how many cores it needs, and never how many are free', async () => {
  const { clock, heron } = await two({ script: { ...SCRIPT, steps: [{ rest: 90_000 }] }, anvil: { facts: { ...COMPUTES, cores: 3 } } });
  heron.types(typed('a1'));
  await passes(clock, 15_000);
  const next = heron.types(typed('a2'));
  await passes(clock, 15_000);
  const state = next.said.findLast((one) => one.what === 'waits');
  assert.ok(state?.what === 'waits');
  const full = state.reasons.find(({ why }) => why === 'cores');
  assert.ok(full?.why === 'cores' && full.free === 1 && full.needs === 2, JSON.stringify(full));
  assert.match(say({ say: 'waits-for', number: state.number, system: state.system, reasons: state.reasons, renting: state.renting, never_rented: state.never_rented, now: clock.now() }), /^lease: job 2 waits for 2 free cores on Anvil\. There: job 1 of \S+ on 2 cores, /);
});
test('beside a computer without free cores the others say what is in their way, and one that was never meant is left out', async () => {
  const front = 'lease: job 418 waits for 4 free cores on Anvil. There: job 415 on 6 cores, for 60 s.';
  const end = 'When a place comes free is not known. This command ends with the result';
  assert.equal(await saysAfter(61_000, FULL, reasonOf('short-disk'), reasonOf('no-jobs', KETTLE)), `${front} Heron has too little free disk. ${end}`);
  for (const why of ['system', 'may-not-go', 'no-jobs'] as const) assert.equal(await saysAfter(61_000, FULL, reasonOf(why)), `${front} ${end}`, why);
});
test('a job that the tuning keeps waiting says what its computer is held to, and speaks of no free cores there', async () => {
  const [jobs, cores] = [{ ...FULL, tuned: { jobs: 1, cores: null } }, { ...FULL, on: HERON, holds: [], tuned: { jobs: null, cores: 4 } }] as const;
  const end = 'When a place comes free is not known. This command ends with the result';
  const there = 'job 415 on 6 cores, for 60 s.';
  assert.equal(await saysAfter(61_000, jobs), `lease: job 418 waits for a place: Anvil is held to 1 job at once by the tuning. There: ${there} ${end}`);
  assert.equal(await saysAfter(61_000, jobs, cores), `lease: job 418 waits for a place: Anvil is held to 1 job at once by the tuning, and Heron is held to 4 cores for jobs by the tuning. On Anvil: ${there} ${end}`);
  assert.equal(await saysAfter(61_000, FULL, cores), `lease: job 418 waits for 4 free cores on Anvil. On Anvil: ${there} Heron is held to 4 cores for jobs by the tuning. ${end}`);
  assert.equal(await saysAfter(61_000, { ...jobs, tuned: { jobs: 1, cores: 4 } }), `lease: job 418 waits for a place: Anvil is held to 1 job at once and to 4 cores for jobs by the tuning. There: ${there} ${end}`);
  const { screen } = await types(['wait', '418', '--max', '1m'], { says: [waits('418', { reasons: [jobs] })] });
  assert.match(screen.shown, /^lease: job 418 is number 1 in the queue, takes the first free computer \(Anvil is held to 1 job at once by the tuning\)\. Wait on with/m);
});
test('a job that the last computer leaves to another one says for which one it waits, and why', async () => {
  assert.equal(await saysAfter(61_000, reasonOf('others-can', KETTLE), reasonOf('only-own-jobs')),
    'lease: job 418 waits for another computer, because Kettle takes a job only when no other computer can: Heron takes only its own jobs, because only 21 GB are free there');
});
test('a command that comes back early says what is in the way too', async () => {
  const { screen } = await types(['wait', '418', '--max', '1m'], { says: [waits('418', { system: 'linux', reasons: [FULL, reasonOf('short-disk')] })] });
  assert.match(screen.shown, /^lease: job 418 is number 1 in the queue, needs 4 free cores on Anvil \(Heron has too little free disk\)\. Wait on with/m);
  const alone = await types(['wait', '418', '--max', '1m'], { says: [waits('418', { lone: true, after: nameOf('415'), reasons: [FULL] })] });
  assert.match(alone.screen.shown, /^lease: job 418 is number 1 in the queue, after job 415\. Wait on with/m, 'a laptop alone says it with the job before it');
});

test('a laptop that wakes for a moment all night long is said once', async () => {
  const [silent, back] = [reasonOf('silent'), reasonOf('just-back')];
  const { screen } = await types(WORDS, { says: [...[silent, back, silent, back, silent].flatMap((one) => [waits('418', { reasons: [one] }), { rest: 90_000 }]), over('418')] });
  assert.deepEqual(screen.shown.match(/no computer can run it now/g)?.length, 1);
});
