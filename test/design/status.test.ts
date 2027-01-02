// `lease status --all` as docs/design.md shows it, from the saved form of its part 15. The form holds neither a command nor a folder.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { LONE, nameOf, onDay, types } from '../../sim/things/typing.ts';
import { given } from '../../sim/worlds/one-job.ts';
import { isCommandWord, isWholePath, type Name } from '../../src/shared/domain/texts.ts';
import { COULD_NOT } from '../../src/telling/domain/codes.ts';

const saved = JSON.parse(readFileSync(new URL('../saved/telling/status/1.json', import.meta.url), 'utf8'));
/** The saved moments are those of Alice's wall, whatever the zone of this machine. */
const local = (text: string) => text.replace(/"2027-04-14T(\d\d):(\d\d:\d\d)Z"/g, (_, hour, rest) => `"${new Date(onDay(`${String(Number(hour) + 2).padStart(2, '0')}:${rest}`)).toISOString()}"`);

const SHOWN = `waiting: 2, and 1 of other computers
  1. job 481 of Anvil "Timetable import" brook/tidebook since 14:08, needs 4 free cores on Anvil, and 2 are free; no rented computer takes it, because its project says with "rent": false that this command cannot work there
  2. job 483 of Anvil "Harbour waves" brook/harbour since 14:09, needs 6 free cores on Anvil, and 2 are free; no rented computer takes it, because it needs more memory than one has
Anvil cpu (6 of 8 cores given): runs, 4 cores: job 478 of Heron "Tides page" brook/tidebook since 14:06
Anvil cpu (6 of 8 cores given): runs, 2 cores: job 469 of Anvil "Harbour waves" brook/harbour since 13:50
Heron cpu (3 of 6 cores given): runs, 3 cores: job 470 of Heron "Tides page" brook/tidebook since 14:01
Heron gpu: free
Gable cpu (2 of 4 cores given): runs, 2 cores: one job of another computer
Skiff cpu (2 of 4 cores given): runs, 2 cores: one job of another computer
rented: on \u00b7 today $4.65 of $6.00, this month $21.40 of $40.00
Rented 1 (brook/harbour): runs: job 472 of Anvil "Harbour waves" since 14:03
Rented 2 (brook/harbour): runs: job 473 of Anvil "Harbour waves" since 14:03
Rented 3 (brook/harbour): runs: job 475 of Anvil "Harbour waves" since 14:04
unusual: the money for rented computers ends for today at about 14:58
`;
test('design: part 14, several computers', async () => {
  const reasons = (needs_cores: number) => [{ on: 'Anvil', why: 'cores', program: null, needs_cores, free_cores: 2 }, { on: 'Heron', why: 'system', program: null, needs_cores: null, free_cores: null }];
  const form = { ...saved, waiting: saved.waiting.map((one: object, at: number) => ({ ...one, reasons: reasons(at === 0 ? 4 : 6) })) };
  const { exit, screen } = await types(['status', '--all'], { form: local(JSON.stringify(form)), time: '14:10' });
  assert.equal(exit, 0);
  assert.equal(screen.err, '');
  assert.equal(screen.out, SHOWN);
});
test('design: part 14, a computer on which the brake for memory holds says so in one line, also a laptop alone, and the load is only for programs', async () => {
  const brake = { trial: true, since: saved.at, load: 40.7, processors: 10, cores: null };
  const shows = async (its: object) => (await types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [], waiting_hidden: 0, groups: [{ ...saved.groups[0], runs: [], brake: its }], rented: null, unusual: [] }), time: '14:10' })).screen.out;
  assert.equal(await shows(brake), 'waiting: nothing\nAnvil cpu: free\n');
  const memory_brake = { trial: true, since: saved.at, free_mb: 4_710 };
  const both = async (free_mb: number, its: object = {}, more: object = {}) => (await types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [], waiting_hidden: 0, groups: [{ ...saved.groups[0], runs: [], ...its, memory_brake: { ...memory_brake, free_mb } }], rented: null, unusual: [] }), time: '14:10', ...more })).screen.out;
  const short = 'Anvil: only 4 GB are free of its memory. The brake for memory is on trial, so jobs still start there\n';
  assert.equal(await both(4_710), `waiting: nothing\nAnvil cpu: free\n${short}`);
  assert.equal(await both(4_710, { brake }, { mine: LONE }), short);
  const acting = { ...saved, waiting: [], waiting_hidden: 0, groups: [{ ...saved.groups[0], runs: [], memory_brake: { trial: false, since: new Date(onDay('14:03')).toISOString(), free_mb: 4_710 } }], rented: null, unusual: [] };
  assert.equal((await types(['status', '--all'], { form: JSON.stringify(acting), time: '14:10' })).screen.out, 'waiting: nothing\nAnvil cpu: free\nAnvil: only 4 GB of its memory are free. The brake for memory has let no new job start there since 14:03\n');
  assert.equal(await both(900, {}, { mine: LONE }), 'Anvil: less than 1 GB is free of its memory. The brake for memory is on trial, so jobs still start there\n');
});
test('design: part 14, a computer on which a job was ended as a last resort says so in one line, also a laptop alone', async () => {
  const last_resort = { at: new Date(onDay('14:05')).toISOString(), memory_free_mb: 2_210, disk_free_mb: 11_400, held_mb: 53_700 };
  const shows = async (its: object, more: object = {}) => (await types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [], waiting_hidden: 0, groups: [{ ...saved.groups[0], runs: [], last_resort: its }], rented: null, unusual: [] }), time: '14:10', ...more })).screen.out;
  const line = (free: string) => `Anvil: a job was ended at 14:05 as a last resort, because ${free} of memory and 11 GB of the disk were free. It held 52 GB of memory\n`;
  assert.equal(await shows(last_resort), `waiting: nothing\nAnvil cpu: free\n${line('only 2 GB')}`);
  assert.equal(await shows({ ...last_resort, memory_free_mb: 900 }, { mine: LONE }), line('less than 1 GB'));
});
test('design: part 14, why no other rented computer comes is said once, in the words of lease rent, and no program hears of it', async () => {
  const no_more = { why_not: 'starts-of-the-day', aside: 0, next_cost: 0.63, must_go: null, goes_on_at: new Date(onDay('16:40')).toISOString(), stopped: null, stopped_at: null };
  const shows = async (its: object, ...flags: string[]) => (await types(['status', ...flags.length ? flags : ['--all']], { form: JSON.stringify({ ...saved, rented: { ...saved.rented, runs: [], ...its }, unusual: [] }), time: '14:10' })).screen.out;
  const line = async (its: object) => (await shows(its)).split('\n').filter((one) => one.includes('rented: '));
  const front = 'rented: on \u00b7 today $4.65 of $6.00, this month $21.40 of $40.00';
  assert.deepEqual(await line({ no_more }), [`${front} \u00b7 the renting service starts no more computers today without more money, and the next try is at 16:40`]);
  assert.deepEqual(await line({ computers: 3, no_more: { ...no_more, why_not: 'most-at-once', must_go: 1 } }), [`${front} \u00b7 no more are rented at once, so nothing more is rented until one of the three has ended`]);
  assert.deepEqual([await line({ no_more: { ...no_more, why_not: 'stopped', stopped: 'refuses-key' } }), await line({})], [[front], [front]], 'that renting has stopped is told as something unusual');
  assert.equal('no_more' in (JSON.parse(await shows({ no_more }, '--json')) as { rented: object }).rented, false);
});
test('design: part 1, a laptop alone', async () => {
  const run = saved.groups[0].runs[0];
  const at = (time: string) => new Date(onDay(time)).toISOString();
  const nameless = { title: null, project: null };
  const form = { ...saved, groups: [{ ...saved.groups[0], runs: [{ ...run, ...nameless, number: 1, since: at('16:20:12') }] }], waiting: [{ ...saved.waiting[0], ...nameless, number: 2, since: at('16:20:14') }] };
  const own = (number: string, state: 'runs' | 'waits', whole: string | null) => ({ number: nameOf(number), state, whole: whole === null ? null : given(isCommandWord, whole), folder: given(isWholePath, '/Users/bob/kiln-log'), run: null, session: null, title: null as Name | null });
  const typed = (some: object, typedHere = [own('1', 'runs', 'npm test'), own('2', 'waits', 'npm run firing')]) => types(['status', '--all'], { form: JSON.stringify(some), time: '16:21', mine: LONE, typedHere }).then(({ screen }) => screen.out);
  assert.equal(await typed(form), 'job 1  npm test        runs for 48 s\njob 2  npm run firing  waits for 46 s, until job 1 ends\n');
  assert.match(await typed(form, [own('1', 'runs', null)]), /^job 1 {2}\/Users\/bob\/kiln-log {2}runs for 48 s\n/, 'a command with a password in it is not shown');
  const named = (some: ReturnType<typeof own>) => ({ ...some, title: nameOf('Kiln log') });
  assert.equal(await typed(form, [named(own('1', 'runs', 'npm test')), own('2', 'waits', 'npm run firing')]), 'job 1  "Kiln log" npm test  runs for 48 s\njob 2  npm run firing       waits for 46 s, until job 1 ends\n');
  assert.match(await typed(form, [named(own('1', 'runs', null))]), /^job 1 {2}"Kiln log" \/Users\/bob\/kiln-log {2}runs for 48 s\n/);
  assert.equal(await typed({ ...form, groups: [], waiting: [] }, []), 'nothing runs, and nothing waits\n');
});

test('a status names the reason that has no code in the first number of its form, and passes over one that nobody knows', async () => {
  const says = async (never_rented: string) => (await types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [{ ...saved.waiting[0], not_rented: null, never_rented }] }), time: '14:10' })).screen.out;
  assert.match(await says('card-says-no'), /; no rented computer takes it, because the card of its area does not allow it\n/);
  for (const [code, why] of [['brings-packages', 'it runs with the packages from its folder, and those go to no rented computer'], ['client-file', 'a client has a file of it too'], ['not-compared', 'nobody could look whether a client has files of it']] as const)
    assert.ok((await says(code)).includes(`; no rented computer takes it, because ${why}\n`), code);
  assert.doesNotMatch(await says('full-moon'), /no rented computer|full-moon/);
});

type Row = { readonly on: string; readonly why: string; readonly program: string | null; readonly needs_cores?: number | null; readonly free_cores?: number | null; readonly tuned?: { readonly jobs: number | null; readonly cores: number | null }; readonly kept_mb?: number; readonly alone?: { readonly on: string | null; readonly number: number | null; readonly project: string | null; readonly since: string | null } };
const row = (on: string, why: string, program: string | null = null): Row => ({ on, why, program });
const showsOf = async (reasons: readonly Row[], more: object = {}) => {
  const { screen } = await types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [{ ...saved.waiting[0], not_rented: null, reasons }] }), time: '14:10', ...more });
  return screen.out;
};
const waitsIn = async (...reasons: Row[]) => /waits for a computer with Linux(.*)/.exec(await showsOf(reasons))?.[1];
test('design: part 3, memory that is kept for a program of the person', async () => {
  const shows = (on: string | null, ...kept: string[]) => types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [{ ...saved.waiting[0], not_rented: null, why: 'no-free-memory', on, reasons: kept.map((its) => ({ ...row(its, 'short-memory'), kept_mb: 27_648 })) }] }), time: '14:10', keptFor: [{ program: nameOf('image-model'), with: [], memory_mb: 27_648 }] }).then(({ screen }) => screen.out);
  const one = await shows('Heron', 'Heron');
  assert.match(one, /^kept for your own work: 27 GB for image-model\nwaiting: /);
  assert.match(one, /, waits for memory on Heron, which is kept for the person's own work there\n/);
  assert.match(await shows(null, 'Heron', 'Anvil'), /, waits for free memory \(Heron has too little free memory, because some is kept for the person's own work there, and Anvil has too little/);
});
test('design: part 3, a job for the graphics card that waits for memory', async () => {
  const memory = { needs_mb: 12_288, free_mb: 10_500, spare_mb: 8_192, guess: true };
  const shows = (on: string | null, ...those: object[]) => types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [{ ...saved.waiting[0], gpu: true, not_rented: null, why: 'no-free-memory', on, reasons: those }] }), time: '14:10' }).then(({ screen }) => screen.out);
  assert.match(await shows('Heron', { ...row('Heron', 'short-memory'), memory }), /, waits for 12 GB of free memory on Heron \(a guess\) and 8 more that stay free, and 10 GB are free\n/);
  assert.match(await shows(null, { ...row('Heron', 'short-memory'), memory: { ...memory, guess: false } }, row('Anvil', 'short-memory')), /, waits for free memory \(Heron has 10 GB of free memory, and this job for the graphics card needs 12 and 8 more that stay free\)\n/);
});
test('design: part 14, a job that waits for the brake for memory', async () => {
  const brake = { since: new Date(onDay('14:03')).toISOString(), free_mb: 4_710 };
  const shows = (on: string | null, ...those: object[]) => types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [{ ...saved.waiting[0], not_rented: null, why: 'no-free-memory', on, reasons: those }] }), time: '14:10' }).then(({ screen }) => screen.out);
  assert.match(await shows('Heron', { ...row('Heron', 'short-memory'), brake }), /, waits until the brake for memory lets jobs start on Heron again\n/);
  assert.match(await shows(null, { ...row('Heron', 'short-memory'), brake }, row('Anvil', 'short-memory')), /, waits for free memory \(Heron has 4 GB of free memory, and the brake for memory has let no new job start there since 14:03\)\n/);
});
test('design: part 3, the words by which a program of the person is known stand behind its name', async () => {
  const { screen } = await types(['status', '--all'], { form: JSON.stringify({ ...saved, groups: [], waiting: [] }), keptFor: [{ program: nameOf('python3.12'), with: ['main.py', '3941', 'two words'].map(nameOf), memory_mb: 30_720 }] });
  assert.match(screen.out, /^kept for your own work: 30 GB for python3\.12 with main\.py 3941 'two words'\n/);
});
test('design: part 9, a job that waits because another one wants quiet names that one', async () => {
  const quiet = (number: number | null, project: string | null, since: string | null, on: string | null = 'Anvil') => ({ ...row('Anvil', since ? 'needs-quiet' : 'kept-for-another'), alone: { on, number, project, since } });
  const at = new Date(onDay('14:03')).toISOString();
  assert.equal(await waitsIn(quiet(412, 'brook/tidebook', at)), ' (Anvil runs job 412 of brook/tidebook alone since 14:03)');
  assert.equal(await waitsIn(quiet(412, 'brook/tidebook', at, 'Skiff')), ' (Anvil shares its processor with Skiff, which runs job 412 of brook/tidebook alone since 14:03)');
  assert.equal(await waitsIn(quiet(null, null, at)), ' (Anvil runs a job of another computer alone since 14:03)');
  assert.equal(await waitsIn(quiet(412, 'brook/tidebook', null)), ' (Anvil is kept for job 412 of brook/tidebook, which wants nothing beside it)');
  const { screen } = await types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [{ ...saved.waiting[0], not_rented: null, system: 'any', reasons: [quiet(412, 'brook/tidebook', at)] }] }), time: '14:10' });
  assert.match(screen.out, /, waits for a place \(Anvil runs job 412 /, 'cores are free there');
});
test('the status says it for each job that waits', async () => {
  assert.equal(await waitsIn(row('Anvil', 'cores'), row('Heron', 'system')), '', 'an older queue tells no numbers');
  assert.equal(await waitsIn(row('Anvil', 'cores'), row('Heron', 'short-disk'), row('Kettle', 'no-jobs')), ' (Heron has too little free disk)');
  assert.equal(await waitsIn(row('Anvil', 'busy-beside'), row('Heron', 'lacks', 'pandoc')), ' (Anvil has too few free cores beside work outside the queue, and Heron lacks pandoc)');
  assert.equal(await waitsIn(row('Heron', 'cores'), row('Anvil', 'no-tools')), ' (Anvil lacks Apple\'s command line tools)', 'and the command says what brings them');
  assert.equal(await waitsIn(row('Heron', 'system')), ' (Heron has another system than the job needs)', 'when nothing else is there, all of it');
  for (const why of COULD_NOT) assert.doesNotMatch(await waitsIn(row('Heron', why)) ?? 'nothing', /undefined|nothing/, why);
});
test('the status says how many cores a job needs and how many are free, of the computer where the fewest are missing', async () => {
  const full = (on: string, needs_cores: number, free_cores: number): Row => ({ ...row(on, 'cores'), needs_cores, free_cores });
  const says = async (reasons: readonly Row[], more: object = {}) => {
    const { screen } = await types(['status', '--all'], { form: local(JSON.stringify({ ...saved, waiting: [{ ...saved.waiting[0], not_rented: null, ...more, reasons }] })), time: '14:10' });
    return /since 14:08, (.*)/.exec(screen.out)?.[1];
  };
  assert.equal(await says([full('Anvil', 6, 5), row('Heron', 'others-can')]), 'needs 6 free cores on Anvil, and 5 are free (Heron takes a job only when no other computer can)');
  assert.equal(await says([full('Anvil', 6, 1), full('Heron', 2, 1), full('Gable', 4, 0)], { system: 'any' }), 'needs 2 free cores on Heron, and 1 is free');
  assert.equal(await says([full('Anvil', 1, 0)], { why: 'one-computer-only', on: 'Anvil' }), 'needs 1 free core on Anvil, and none is free');
  assert.equal(await says([row('Anvil', 'only-own-jobs'), row('Kettle', 'others-can')], { why: 'nobody-takes-work', system: 'any' }), 'waits for another computer (Anvil takes only its own jobs, and Kettle takes a job only when no other computer can)');
  const held = (on: string, jobs: number | null, cores: number | null = null) => ({ ...full(on, 2, 0), tuned: { jobs, cores } });
  assert.equal(await says([held('Anvil', 1)], { why: 'no-free-cores', system: 'any' }), 'waits for a place (Anvil is held to 1 job at once by computers.json)');
  assert.equal(await says([held('Anvil', null, 4), full('Heron', 6, 5)], { system: 'any' }), 'needs 6 free cores on Heron, and 5 are free (Anvil is held to 4 cores for jobs by computers.json)');
  assert.equal(await says([held('Anvil', 3)], { why: 'one-computer-only', on: 'Anvil', system: 'any' }), 'waits for Anvil (Anvil is held to 3 jobs at once by computers.json)');
  assert.equal(await says([full('Anvil', 6, 5)], { why: 'after-other-work', system: 'any' }), 'waits for the jobs before it', 'free cores would not help it');
});
test('a job that waits for memory alone says so, and not which system it needs', async () => {
  const waits = async (on: string | null, system = 'macos') => {
    const form = { ...saved, waiting: [{ ...saved.waiting[0], not_rented: null, why: 'no-free-memory', on, system, reasons: [{ ...row('Heron', 'short-memory'), free_mb: 3_000, needs_mb: 6_000 }, row('Anvil', 'system')] }] };
    return /, (waits for .*)/.exec((await types(['status', '--all'], { form: JSON.stringify(form), time: '14:20' })).screen.out)?.[1];
  };
  assert.deepEqual([await waits('Heron'), await waits(null), await waits('Heron', 'any')], ['waits for free memory on Heron', 'waits for free memory', 'waits for free memory on Heron']);
});
test('on a laptop alone the status says what is in the way beside another job', async () => {
  const alone = (why: string) => showsOf([row('Anvil', why)], { mine: LONE });
  assert.match(await alone('short-disk'), /waits for [^,:]+: this computer has too little free disk\n/);
  assert.match(await alone('one-at-a-time'), /waits for [^,:]+, until job/);
});
test('design: part 14, a job that was typed here stands there with its folder and its command', async () => {
  const typedHere = [{ number: nameOf('478'), state: 'runs', whole: given(isCommandWord, 'npm run e2e'), folder: given(isWholePath, '/Users/alice/tidebook') }, { number: nameOf('470'), state: 'waits', whole: null, folder: given(isWholePath, '/Users/alice/tidebook') }];
  const out = await showsOf(saved.waiting[0].reasons, { typedHere });
  assert.match(out, /job 478 of Heron "Tides page" \/Users\/alice\/tidebook "npm run e2e" since/);
  assert.match(out, /job 470 of Heron "Tides page" \/Users\/alice\/tidebook since/);
  assert.match(out, /job 469 of Anvil "Harbour waves" brook\/harbour since/);
});
test('design: part 14, the title of a job of which the queue heard only numbers is shown where it was typed', async () => {
  const counted = { ...saved, waiting: [], groups: saved.groups.map((one: { runs: object[] }) => ({ ...one, runs: one.runs.map((run) => ({ ...run, project: null, title: null })) })) };
  const shows = async (title: string | null) => (await types(['status', '--all'], { form: local(JSON.stringify(counted)), time: '14:10', typedHere: [{ number: nameOf('478'), state: 'runs', whole: given(isCommandWord, 'npm run e2e'), folder: given(isWholePath, '/Users/alice/tidebook'), run: null, session: null, title: title === null ? null : nameOf(title) }] })).screen.out;
  assert.match(await shows('Tides page'), /job 478 of Heron "Tides page" \/Users\/alice\/tidebook "npm run e2e" since/);
  assert.match(await shows('Tides page'), /job 470 of Heron since/, 'nothing is said of one that was typed elsewhere');
  assert.match(await shows(null), /job 478 of Heron \/Users\/alice\/tidebook "npm run e2e" since/, 'an older receiver does not send it');
});
test('the graphics card has lines of its own beside those of the cores', async () => {
  const heron = saved.groups[1];
  const [one, run] = [heron.computers[0], heron.runs[0]];
  const cards = async (some: object, computer: object = {}, more: object = {}) => {
    const { screen } = await types(['status', '--all'], { form: local(JSON.stringify({ ...saved, waiting: [], groups: [{ ...heron, given: 0, runs: [], ...some, computers: [{ ...one, ...computer }] }], ...more })), time: '14:10' });
    return screen.out.split('\n').filter((line) => /^(Heron|Desk) /.test(line));
  };
  const on = { ...run, gpu: true, cores: 0 };
  const hidden = { jobs: 1, cores: 0, computers: 0, gpu_jobs: 1 };
  assert.deepEqual(await cards({}), ['Heron cpu: free', 'Heron gpu: free']);
  assert.deepEqual(await cards({ given: 3, runs: [run, on] }, { gpu: 'works' }), ['Heron cpu (3 of 6 cores given): runs, 3 cores: job 470 of Heron "Tides page" brook/tidebook since 14:01', 'Heron gpu: runs: job 470 of Heron "Tides page" brook/tidebook since 14:01']);
  assert.deepEqual(await cards({ runs: [{ ...on, state: 'starts' }] }, { gpu: 'works' }), ['Heron cpu: free', 'Heron gpu: starts: job 470 of Heron "Tides page" brook/tidebook since 14:01']);
  assert.deepEqual(await cards({ hidden }, { gpu: 'works' }), ['Heron cpu: free', 'Heron gpu: runs: one job of another computer']);
  assert.deepEqual(await cards({ name: 'Desk', hidden: { ...hidden, computers: 1 } }), ['Desk cpu: free', 'Desk gpu: runs: one job of another computer', 'Heron gpu: free'], 'on a computer that is not shown');
  const both = async (some: object) => {
    const { screen } = await types(['status', '--all'], { form: local(JSON.stringify({ ...saved, waiting: [], groups: [{ ...heron, name: 'Desk', given: 0, runs: [], ...some, computers: ['Heron', 'Mill'].map((name) => ({ ...one, name, gpu: 'works' })) }] })), time: '14:10' });
    return screen.out.split('\n').filter((line) => / gpu: /.test(line));
  };
  assert.deepEqual([await both({ runs: [on] }), await both({ hidden })], [['Heron gpu: runs: job 470 of Heron "Tides page" brook/tidebook since 14:01'], ['Desk gpu: runs: one job of another computer']], 'two with one processor have one card');
  for (const closed of [{ held: [{ by: 'person', why: null, until: null }] }, { limits: ['hot'] }]) assert.equal((await cards(closed)).length, 1, 'it takes no job, so it is not free');
  assert.equal((await cards({ limits: ['one-at-a-time'] })).length, 2);
  assert.equal((await cards({}, { state: 'silent', since: saved.at })).length, 1);
  for (const gpu of [null, undefined]) assert.deepEqual(await cards({}, { gpu }), ['Heron cpu: free'], 'an older queue does not say it');
});
test('a run in a group names its computer when the group is called after another one', async () => {
  const heron = saved.groups[1];
  const group = { ...heron, runs: [heron.runs[0], { ...heron.runs[0], number: 474, on: 'Mill', cores: 2, state: 'starts' }], computers: [heron.computers[0], { ...heron.computers[0], name: 'Mill', gpu: null }] };
  const { screen } = await types(['status', '--all'], { form: local(JSON.stringify({ ...saved, waiting: [], groups: [group] })), time: '14:10' });
  assert.deepEqual(screen.out.split('\n').filter((line) => /^Heron cpu/.test(line)).map((line) => line.split(' since')[0]), [
    'Heron cpu (3 of 6 cores given): runs, 3 cores: job 470 of Heron "Tides page" brook/tidebook', 'Heron cpu (3 of 6 cores given): starts on Mill, 2 cores: job 474 of Heron "Tides page" brook/tidebook',
  ]);
});
test('a run on a computer that the reader may not see gives no name of it, also when an older queue tells that', async () => {
  const heron = saved.groups[1];
  for (const on of [null, 'Mill']) {
    const its = { ...heron.runs[0], on };
    const group = { ...heron, runs: [its, { ...its, number: 474, gpu: true }], hidden: { ...heron.hidden, computers: 1 } };
    const { screen } = await types(['status', '--all'], { form: local(JSON.stringify({ ...saved, waiting: [], groups: [group] })), time: '14:10' });
    assert.deepEqual(screen.out.split('\n').filter((line) => /^\S+ (cpu|gpu): runs|^Heron cpu/.test(line)).map((line) => line.split(' since')[0]), [
      'Heron cpu (3 of 6 cores given): runs, 3 cores: job 470 of Heron "Tides page" brook/tidebook', 'Heron gpu: runs: job 474 of Heron "Tides page" brook/tidebook',
    ]);
  }
});
test('when only a part of a group is out, the status says which computer', async () => {
  const heron = saved.groups[1];
  const its = { ...heron.computers[0], gpu: 'free' };
  const desk = async (...on: readonly (readonly string[] | null | undefined)[]) => {
    const held = on.map((one) => ({ by: 'person', why: null, until: null, on: one }));
    const { screen } = await types(['status', '--all'], { form: local(JSON.stringify({ ...saved, waiting: [], groups: [{ ...heron, name: 'Desk', given: 0, runs: [], held, computers: [its, { ...its, name: 'Mill' }] }] })), time: '14:10' });
    return screen.out.split('\n').filter((line) => /^(Heron|Mill|Desk) /.test(line));
  };
  assert.deepEqual(await desk(['Heron']), ['Desk cpu: Heron out of the queue', 'Mill gpu: free']);
  assert.deepEqual(await desk(['Heron'], ['Mill']), ['Desk cpu: Heron out of the queue and Mill out of the queue']);
  assert.deepEqual(await desk([]), ['Desk cpu: a computer of another area out of the queue', 'Heron gpu: free', 'Mill gpu: free']);
  assert.deepEqual(await desk(null), ['Desk cpu: out of the queue']);
  assert.deepEqual(await desk(undefined), ['Desk cpu: out of the queue'], 'an older queue does not say it');
});
test('a job that waits for the graphics card does not wait for cores', async () => {
  const { screen } = await types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [{ ...saved.waiting[0], not_rented: null, system: 'any', gpu: true, reasons: [row('Heron', 'gpu-busy')] }] }), time: '14:10' });
  assert.match(screen.out, /, waits for a free graphics card \(Heron has another job on its graphics card\)/);
});
test('a wrong value of the tuning says what holds instead', async () => {
  const { screen } = await types(['status', '--all'], { time: '14:10', form: JSON.stringify({ ...saved, wrong_tuning: [{ path: ['agedMinutes'], why: 'wrong-value', holds: 30 }, { path: ['computers', 'Anvil', 'coers'], why: 'unknown-field', holds: null }] }) });
  assert.match(screen.out, /^tuning: "agedMinutes" has a wrong value, so 30 holds as before$/m);
  assert.match(screen.out, /^tuning: "computers\.Anvil\.coers" is no field that Engine Room knows, so the default holds$/m);
});
test('what only the queue can tell of the file of the computers is said in the status', async () => {
  const file = (why: string) => ({ path: ['computers.json'], why, holds: null });
  const wrong_tuning = [{ path: ['computers', 'anvil'], why: 'unknown-name', holds: null, line: 5 }, { path: ['computers', 'Rented', 'rented', 'day'], why: 'more-than-set', holds: 1, line: 9 }, { path: ['computers', 'Rented', 'rented', 'month'], why: 'less-than-set', holds: 40, set: 60, line: 10 }, file('not-there'), file('not-written')];
  const { screen } = await types(['status', '--all'], { time: '14:10', form: JSON.stringify({ ...saved, wrong_tuning }) });
  assert.deepEqual(screen.out.split('\n').filter((line) => line.includes('computers.json') && !line.includes('held to')), [
    'computers.json line 5: "computers.anvil" names a computer that the queue does not know. Look whether the name is right',
    'computers.json line 9: "computers.Rented.rented.day" says more than was set last without this file, so 1 holds until somebody writes another number there or sets it with lease rent',
    'computers.json line 10: "computers.Rented.rented.month" says less than the 60 that was set last without this file, so 40 holds until somebody writes another number there or sets it with lease rent',
    'computers.json is not there, so what it said before holds until somebody writes it again', 'nobody can write computers.json into its folder, so what was said before it holds',
  ]);
});

test('design: a computer whose disk is getting full takes only its own jobs, and says how much is free', async () => {
  const [group] = saved.groups;
  const shows = async (some: object, computers: readonly object[]) => {
    const { screen } = await types(['status', '--all'], { form: JSON.stringify({ ...saved, waiting: [], groups: [{ ...group, name: 'Heron', given: 0, runs: [], only_own_jobs: true, hidden: { jobs: 0, cores: 0, computers: 0 }, ...some, computers }] }), time: '14:10' });
    return screen.out.split('\n').find((line) => line.startsWith('Heron cpu'));
  };
  const [heron, mill] = [{ ...group.computers[0], name: 'Heron', state: 'free', disk_free_mb: 22_000 }, { ...group.computers[0], name: 'Mill', state: 'free', disk_free_mb: 90_000 }];
  assert.equal(await shows({}, [heron]), 'Heron cpu: takes only its own jobs: 21 GB are free');
  assert.equal(await shows({}, [mill, heron]), 'Heron cpu: takes only its own jobs: 21 GB are free', 'they share the disk too, so the least counts');
  assert.equal(await shows({ hidden: { jobs: 0, cores: 0, computers: 1 } }, [mill]), 'Heron cpu: takes only its own jobs', 'the disk may be that of a computer that is not shown');
  for (const only_own_jobs of [false, null, undefined]) assert.equal(await shows({ only_own_jobs }, [heron]), 'Heron cpu: free', 'an older queue does not say it');
  assert.equal(await waitsIn(row('Anvil', 'cores'), row('Heron', 'only-own-jobs')), ' (Heron takes only its own jobs)');
  assert.equal(await waitsIn(row('Anvil', 'cores'), row('Heron', 'full-moon')), ' (Heron does not take it now)');
});
test('design: part 14, jobs that wait for a system of which none is on stand in one line, in both forms, and a program reads the same', async () => {
  const its = (count: number, on: readonly string[], needs = 'linux') => ({ needs, has: needs === 'linux' ? 'macos' : 'linux', count, since: saved.at, on });
  const shows = async (other_system: readonly object[], ...flags: string[]) => (await types(['status', ...flags], { form: JSON.stringify({ ...saved, other_system }), time: '14:10' })).screen.out.split('\n').filter((line) => line.includes('no such computer'));
  for (const flags of [[], ['--all']]) {
    assert.deepEqual(await shows([its(3, ['Heron'])], ...flags), ['3 jobs wait for Linux, and no such computer is on. Heron is free and runs macOS']);
    assert.deepEqual(await shows([its(1, ['Anvil', 'Gable'], 'macos')], ...flags), ['1 job waits for macOS, and no such computer is on. Anvil and Gable are free and run Linux']);
    assert.deepEqual(await shows([], ...flags), []);
  }
  const { screen } = await types(['status', '--json'], { form: JSON.stringify({ ...saved, other_system: [its(3, ['Heron'])] }), time: '14:10' });
  assert.deepEqual(JSON.parse(screen.out).other_system, [its(3, ['Heron'])]);
});
