// The worker that ships, against the invented receiver.
import assert from 'node:assert/strict';
import test from 'node:test';
import { liveAtWork, OF_AN_OLD_COPY, OF_THE_OTHER, type AtWork } from '../../../sim/at-work.ts';
import { emptyCopy, emptyShelf, lying } from '../../../sim/things/shelf.ts';
import type { Does } from '../../../sim/things/system.ts';
import { flat, type Trouble } from '../../../sim/world.ts';
import { given, JOB, madeUp, PLAIN, type Script } from '../../../sim/worlds/one-job.ts';
import { isCommandWord, isContainerNumber, isFolderName, isMark, isSum, isVariable, isVolumeName, type Mark } from '../../../src/shared/domain/texts.ts';
import { withVolumes } from '../../../src/shared/domain/volumes.ts';
import type { Job } from '../../../src/passage/offers.ts';
import { behind, clean, endedAt, named, noted, twiceAtWork, whole } from '../../driver/at-work.ts';

const DAY = 24 * 3_600_000;
const STAYS: Does = { stays: true };
const LASTS = { rest: 3_600_000 };

test('a job goes from the first word to its last file', async () => {
  const told = await twiceAtWork(() => ({}));
  whole(told, PLAIN, 'plain');
  assert.equal(told.run.progress?.ended?.exit, 3);
  assert.equal(told.took, endedAt(told), 'no alarm is left behind');
  assert.deepEqual([told.run.printed[0]?.from, new TextDecoder().decode(told.run.printed[0]?.bytes)], ['prepare', 'added 12 packages\n']);
  assert.deepEqual([...told.run.containers], ['c1'.repeat(32)]);
  const [prepares, runs] = told.given;
  assert.deepEqual(prepares?.what, { text: JOB.prepare?.text });
  assert.deepEqual(runs?.what, { words: ['env', 'A=b c', '/tmp/j-m4k2x8s1/brought/0/probe.sh', '--with=/tmp/j-m4k2x8s1/brought/0/probe.sh', '--say="it\'s"', ''] }, 'its words arrive as they were');
  assert.deepEqual([prepares?.folder, runs?.folder], ['/srv/jobs/copies/c07be1d4', '/srv/jobs/copies/c07be1d4']);
  assert.deepEqual(Object.keys(prepares?.variables ?? {}).sort(), ['CI', 'DOCKER_HOST', 'HOME', 'LANG', 'LEASE_BROUGHT', 'LEASE_RUN', 'PATH', 'TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE', 'TMPDIR', 'WORDS']);
  assert.deepEqual([runs?.variables.LEASE_CORES, runs?.variables.WORDS, runs?.variables.SECRET_OF_THE_PERSON], ['4', 'a = "b"\nc', undefined]);
  assert.equal(told.shelf.copies.get(JOB.copy as Mark)?.head, JOB.code?.head);
});

test('a command starts in the folder that it names, and the project is prepared in the root of its copy', async () => {
  const { given: starts } = await liveAtWork({ script: { ...PLAIN, job: { ...JOB, folder: given(isFolderName, 'web/app') } } });
  assert.deepEqual(starts.map(({ folder }) => folder), ['/srv/jobs/copies/c07be1d4', '/srv/jobs/copies/c07be1d4/web/app']);
});

test('a job in the folder of the person runs there, and lays and prepares nothing of a copy', async () => {
  const script: Script = { ...PLAIN, code: 0, made: PLAIN.made.slice(2), job: { ...JOB, copy: null, code: null, prepare: null, folder: '/srv/project' as never, command: [given(isCommandWord, 'make')] } };
  const told = await liveAtWork({ script, shared: true, waits: true });
  whole(told, script, 'own folder');
  assert.deepEqual(told.given.map(({ folder }) => folder), ['/srv/project']);
  assert.equal(told.given[0]?.variables.SECRET_OF_THE_PERSON, 'never seen');
  assert.equal(told.shelf.copies.size, 0);
  const far = { ...script, job: { ...script.job, variables: [given(isVariable, 'DOCKER_HOST=tcp://192.0.2.1:2375')], docker: true }, steps: script.steps.filter((one) => !('container' in one)) };
  const there = await liveAtWork({ script: far, shared: true });
  assert.deepEqual([there.run.progress?.ended?.exit, there.run.printed.filter(({ from }) => from === 'prepare').map(({ bytes }) => new TextDecoder().decode(bytes))], [far.exit, ['no-door\n']], 'it runs, and says that nobody saw what it made');
  assert.equal(there.given[0]?.variables.DOCKER_HOST, 'tcp://192.0.2.1:2375', 'it reaches the one that its settings name');
});

test('a copy that is prepared already is not prepared again, until something of it changes', async () => {
  const shelf = emptyShelf();
  const prepared = async (script: Script) => (await liveAtWork({ script, shelf })).given.filter(({ what }) => 'text' in what).length;
  assert.equal(await prepared(PLAIN), 1);
  assert.equal(await prepared(PLAIN), 0);
  assert.equal(await prepared({ ...PLAIN, job: { ...JOB, prepare: { ...JOB.prepare, text: given(isCommandWord, 'npm ci') } as typeof JOB.prepare } }), 1);
  shelf.copies.get(JOB.copy as Mark)?.files.set('node_modules/one.js', lying('stays'));
  shelf.copies.get(JOB.copy as Mark)?.files.set('dist/old.js', lying('goes'));
  assert.equal(await prepared(PLAIN), 1);
  const files = shelf.copies.get(JOB.copy as Mark)?.files;
  assert.deepEqual([files?.has('node_modules/one.js'), files?.has('dist/old.js')], [true, false]);
});

test('a job without a preparation keeps the folders that stay, and the copy is as well prepared after it as before', async () => {
  const shelf = emptyShelf();
  const prepared = async (more: Partial<Job> = {}) => (await liveAtWork({ script: { ...PLAIN, job: { ...JOB, ...more } }, shelf })).given.filter(({ what }) => 'text' in what).length;
  const files = () => shelf.copies.get(JOB.copy as Mark)?.files;
  assert.equal(await prepared({ prepare: null }), 0);
  files()?.set('node_modules/one.js', lying('stays')).set('dist/old.js', lying('goes'));
  assert.equal(await prepared({ prepare: null }), 0);
  assert.deepEqual([files()?.has('node_modules/one.js'), files()?.has('dist/old.js')], [true, false]);
  assert.equal(await prepared(), 1, 'a folder that stayed is no preparation');
  assert.deepEqual([await prepared({ prepare: null }), await prepared()], [0, 0]);
  assert.equal(files()?.has('node_modules/one.js'), true);
  assert.deepEqual([await prepared({ prepare: null, keep: [] }), await prepared()], [0, 1], 'what the preparation made went with its folder');
});

test('a job says which folders an earlier one has left, and with clean it begins without them and is prepared anew', async () => {
  const shelf = emptyShelf();
  const run = async (more: Partial<Job>) => { const told = await liveAtWork({ script: { ...PLAIN, job: { ...JOB, ...more } }, shelf }); return [noted(told), told.given.filter(({ what }) => 'text' in what).length]; };
  const files = () => shelf.copies.get(JOB.copy as Mark)?.files;
  assert.deepEqual(await run({ number: 397 }), [[], 1]);
  files()?.set('node_modules/one.js', lying('stays'));
  assert.deepEqual(await run({ number: 398 }), [[{ note: 'kept', of: 397, folders: ['node_modules'] }], 0]);
  assert.deepEqual(await run({ number: null }), [[{ note: 'kept', of: 398, folders: ['node_modules'] }], 0]);
  assert.deepEqual(await run({}), [[{ note: 'kept', of: null, folders: ['node_modules'] }], 0]);
  assert.deepEqual(await run({ number: 400, clean: true }), [[{ note: 'clean' }], 1]);
  assert.equal(files()?.has('node_modules/one.js'), false);
});

test('a job says nothing of folders in which only a preparation has made something', async () => {
  const shelf = emptyShelf();
  const again = given(isCommandWord, 'npm ci --offline');
  const run = async (number: number, text = JOB.prepare?.text) => noted(await liveAtWork({ script: { ...PLAIN, prepares: { ...PLAIN.prepares, makes: ['node_modules/one.js'] }, job: { ...JOB, number, prepare: { ...JOB.prepare, text } as Job['prepare'] } }, shelf }));
  const built = () => shelf.copies.get(JOB.copy as Mark)?.files.set('node_modules/.cache/x', lying('built'));
  assert.deepEqual([await run(397), await run(398), await run(399, again)], [[], [], []]);
  built();
  assert.deepEqual(await run(400, again), [{ note: 'kept', of: 399, folders: ['node_modules'] }]);
  assert.deepEqual(await run(401), [{ note: 'kept', of: 400, folders: ['node_modules'] }], 'the preparation ran anew and left it there');
});

test('a preparation that fails leaves the copy unprepared, and says with which exit', async () => {
  const shelf = emptyShelf();
  const fails: Script = { ...PLAIN, prepares: { prints: 'no such package\n', exit: 7, rest: 100 } };
  const told = await liveAtWork({ script: fails, shelf });
  assert.deepEqual([told.result, told.run.progress?.notReady], ['not-ready', { why: 'did-not-prepare', exit: 7 }]);
  assert.equal(new TextDecoder().decode(flat(told.run.printed).bytes), 'no such package\n');
  assert.equal(told.run.really.began, 0);
  clean(told, 'fails');
  assert.equal(shelf.copies.get(JOB.copy as Mark)?.note, null);
  assert.equal((await liveAtWork({ shelf })).given.length, 2);
});

test('all that a failed preparation printed arrives, however much it was', async () => {
  const fails: Script = { ...PLAIN, prepares: { prints: 'x'.repeat(200_000), exit: 7, rest: 0 } };
  const steps = (await liveAtWork({ script: fails })).steps.receivers[0] as number;
  // The preparation ends while no receiver is there.
  for (let at = 1; at <= steps; at += 1) {
    const told = await liveAtWork({ script: fails, trouble: { receivers: [at], away: 60_000 } });
    assert.deepEqual([told.result, flat(told.run.printed).bytes.length], ['not-ready', 200_000], `vanished at ${at}`);
  }
});

test('what a preparation has started ends before the command begins', async () => {
  const script: Script = { ...PLAIN, prepares: { ...PLAIN.prepares, leaves: 'left by the preparation' }, steps: [LASTS], made: [], withdrawnAt: 60_000 };
  const told = await liveAtWork({ script });
  assert.ok(told.system.ends.some(({ command }) => command === 'left by the preparation'));
  assert.deepEqual(named(told).filter((command) => command.includes('preparation')), [], 'it no longer ran when the job was withdrawn');
});

test('a program that was asked to end gets ten seconds to do it', async () => {
  const leaves = [9_000, 11_000].map((tidies) => ({ called: `tidies for ${tidies}`, does: { stays: true, tidies }, letsGo: true }));
  const { system } = await liveAtWork({ script: { ...PLAIN, leaves } });
  assert.deepEqual(system.ends.filter(({ command }) => command.startsWith('tidies')).map(({ exit }) => exit), [143, 137]);
});

test('a preparation that never ends is ended at the limit, and the next job prepares anew', async () => {
  const shelf = emptyShelf();
  const script: Script = { ...PLAIN, job: { ...JOB, seconds: 60 }, prepares: { prints: 'fetching\n', exit: 0, rest: Infinity } };
  await twiceAtWork(() => ({ script }));
  const told = await liveAtWork({ script, shelf });
  assert.deepEqual([told.result, told.run.progress?.ended?.exit, told.run.really.began], ['whole', 143, 0]);
  assert.match(named(told).join(), /npm ci/);
  assert.ok(endedAt(told) < 75_000, `it took ${endedAt(told)}`);
  clean(told, 'never ends');
  assert.equal((await liveAtWork({ shelf })).given.length, 2);
});

test('a job that prints nothing and is withdrawn ends, and says which programs still ran', async () => {
  const script: Script = { ...PLAIN, prepares: { prints: '', exit: 0, rest: 0 }, steps: [LASTS], made: [], withdrawnAt: 60_000, leaves: [{ called: 'node  server.js\n--port 1', does: STAYS }] };
  const told = await twiceAtWork(() => ({ script }));
  whole(told, script, 'withdrawn');
  assert.deepEqual([told.run.progress?.ended?.exit, told.run.progress?.ending], [143, true]);
  assert.deepEqual(named(told), ['env A=b c /tmp/j-m4k2x8s1/brought/0/probe.sh --with=/tmp/j-m4k2x8s1/brought/0/probe.sh --say="it\'s" ', 'node server.js --port 1']);
  assert.ok(endedAt(told) < 70_000, `it took ${endedAt(told)}`);
});

test('the worker says whether it has cut its command, also when nobody can see that, and whatever its exit', async () => {
  const script: Script = { ...PLAIN, prepares: { prints: '', exit: 0, rest: 0 }, steps: [LASTS], made: [], job: { ...JOB, seconds: 60 } };
  const cases: readonly (readonly [string, Parameters<typeof liveAtWork>[0], number])[] = [
    ['the system says nothing when it is asked first', { script, asked: { politely: 0 }, silent: [60_000, 72_000] }, 0],
    ['it runs in another account', { script, unseen: true }, 143],
  ];
  for (const [what, ask, exit] of cases) {
    const told = await liveAtWork(ask);
    assert.deepEqual([told.result, told.runs.length, told.run.progress?.ended?.exit, told.run.progress?.by, named(told)], ['whole', 1, exit, 'cut', []], what);
  }
  // Told to end after its command has ended by itself, it has cut nothing, also while it still ends what was left behind.
  let [own, both] = [0, 0];
  for (let rest = 55_000; rest <= 66_000; rest += 500) {
    const told = await liveAtWork({ script: { ...script, steps: [{ rest }], exit: 3, withdrawnAt: 60_000, leaves: [{ called: 'server', does: { ...STAYS, deaf: true }, letsGo: true }] } });
    if (told.run.progress?.ended?.exit !== 3) continue;
    own += 1;
    if (told.run.progress.ending) both += 1;
    assert.deepEqual([named(told), told.run.progress.by], [[], 'itself'], `it ended after ${rest}`);
  }
  assert.ok(own > 5 && both > 0, `${own} ended by themselves, and ${both} of them were told to end`);
});

test('a job is over only when the system holds nothing more for it, and does not wait for ever', async () => {
  const takes = async (keeps: number) => {
    const told = await liveAtWork({ script: PLAIN, keeps });
    whole(told, PLAIN, `held ${keeps} times`);
    return endedAt(told);
  };
  const [free, held, always] = [await takes(0), await takes(20), await takes(Infinity)];
  assert.ok(held >= free + 4_000, `${held - free} longer`);
  // Its programs are ended three times: after the preparation, after the command and at the end.
  assert.ok(always > held && always <= free + 3 * 25_000, `${always - free} longer`);
});

test('whatever a job leaves behind ends with it', async () => {
  const develops = given(isContainerNumber, 'd'.repeat(64));
  const leaves: Script['leaves'] = [
    { called: 'server', does: STAYS }, { called: 'deaf', does: { stays: true, deaf: true } }, { called: 'has let go', does: STAYS, letsGo: true },
    { called: 'service', does: { steps: [{ rests: 500 }, { starts: STAYS, called: 'child of a service', letsGo: true }], stays: true }, letsGo: true },
    { called: 'devcontainer', does: { steps: [{ makes: develops, develops: true }] } },
  ];
  const script: Script = { ...PLAIN, leaves };
  for (const shared of [false, true]) {
    const told = await twiceAtWork(() => ({ script, shared }));
    whole(told, script, `shared ${shared}`);
    assert.deepEqual([...told.system.containers], [[develops, { job: 'm4k2x8s1', develops: true, runs: false }]], 'a development container only stops');
    assert.deepEqual(named(told), [], 'they are told only when the job was told to end');
    // Ten seconds for the deaf one.
    assert.ok(endedAt(told) < 45_000, `it took ${endedAt(told)}`);
  }
});

test('a program that cannot be ended is named, and the job is over without it', async () => {
  const leaves: Script['leaves'] = [{ called: 'security -i', does: { stays: true, stuck: true }, letsGo: true }, { called: 'server', does: STAYS }];
  const told = await twiceAtWork(() => ({ script: { ...PLAIN, leaves } }));
  assert.deepEqual([told.result, told.run.progress?.ended?.exit, told.run.progress?.ending], ['whole', 3, false]);
  assert.deepEqual(named(told), ['security -i']);
  // Told to end, a worker names what it cuts, and so nothing once the command has ended by itself.
  const rest = 55_000;
  const late = await liveAtWork({ script: { ...PLAIN, prepares: { prints: '', exit: 0, rest: 0 }, steps: [{ rest }], made: [], leaves, withdrawnAt: 60_000 } });
  assert.deepEqual([late.run.progress?.ended?.exit, late.run.progress?.ending, named(late)], [3, true, []]);
});

test('a program that goes on printing does not hold up the end of its job', async () => {
  const chats: Does = { deaf: true, stays: true, steps: Array.from({ length: 400 }, () => [{ rests: 100 }, { prints: 'out', text: 'still here\n' }] as const).flat() };
  const script: Script = { ...PLAIN, leaves: [{ called: 'chats', does: chats }] };
  const told = await liveAtWork({ script });
  assert.equal(told.result, 'whole');
  clean(told, 'chats');
  assert.ok(endedAt(told) < 45_000, `it took ${endedAt(told)}`);
});

test('a worker says that its command is over right after the last output of it, whatever still prints and has to be ended', async () => {
  const chats: Does = { deaf: true, stays: true, steps: Array.from({ length: 400 }, () => [{ rests: 100 }, { prints: 'out', text: '.'.repeat(2_000) }] as const).flat() };
  const script: Script = { ...PLAIN, prepares: { prints: '', exit: 0, rest: 0 }, steps: [{ rest: 9_000 }, { print: 'out', text: 'x'.repeat(100_000) }], leaves: [{ called: 'chats', does: chats }] };
  /** When a report was heard, and how much output was kept then. */
  const heard = ({ journal }: Awaited<ReturnType<typeof liveAtWork>>, json: string) => {
    const at = journal.findIndex((line) => line.endsWith(` hears report ${json.length} 0`));
    return { at: Number(journal[at]?.split(' ')[0]), kept: Number(/ keeps (\d+) bytes/.exec(journal[at + 1] as string)?.[1]) };
  };
  const [OVER, ENDED] = ['{"what":"over","by":"itself"}', '{"what":"ended","exit":3,"files":2}'];
  const calm = await liveAtWork({ script });
  assert.ok(heard(calm, ENDED).at - heard(calm, OVER).at >= 9_000, 'it does not wait until all is tidied up');
  // Its command ends while no receiver is there, so the next one hears a lot at once.
  for (const at of [140, 305, 500, 715]) {
    const told = await liveAtWork({ script, trouble: { receivers: [at], away: 15_000 } });
    const all = Buffer.from(flat(told.run.printed).bytes);
    const { kept } = heard(told, OVER);
    assert.ok(kept >= all.lastIndexOf('x') + 1, `vanished at ${at}: only ${kept} bytes had come before it`);
    assert.ok(all.length - kept > 60_000, `vanished at ${at}: ${kept} of ${all.length} bytes had come before it, although the rest is not of the command`);
  }
});

test('what cannot be made ready is said with its reason', async () => {
  const table: readonly (readonly [Partial<Script>, Parameters<typeof liveAtWork>[0], object])[] = [
    [{ notReady: 'no-code' }, {}, { why: 'no-code' }], [{ notReady: 'no-room' }, {}, { why: 'no-room' }], [{ notReady: 'no-docker' }, {}, { why: 'no-docker' }],
    [{}, { docker: 'could not ask' }, { why: 'no-docker' }], [{}, { noRoom: (write) => write === 1 }, { why: 'no-room' }], [{}, { noRoom: (write) => write === 5 }, { why: 'no-room' }],
  ];
  for (const [some, ask, expected] of table) {
    const told = await liveAtWork({ script: { ...PLAIN, ...some }, ...ask });
    assert.deepEqual([told.result, told.run.progress?.notReady], ['not-ready', expected]);
    clean(told, JSON.stringify(expected));
  }
});

test('a copy with files of a container is laid once that container has given them back', async () => {
  const shelf = emptyShelf();
  await liveAtWork({ shelf });
  shelf.copies.get(JOB.copy as Mark)?.files.set('data/of-root', lying('x', { kind: 'of a container' }));
  const told = await liveAtWork({ shelf });
  whole(told, PLAIN, 'of a container');
  assert.equal(shelf.copies.get(JOB.copy as Mark)?.files.has('data/of-root'), false);
});

test('a project is prepared again after a command that was cut, and not after one that ended by itself', async () => {
  const scripts: readonly (readonly [Script, number])[] = [[{ ...PLAIN, steps: [LASTS], made: [], withdrawnAt: 60_000 }, 1], [{ ...PLAIN, exit: 1 }, 0], [{ ...PLAIN, exit: 137 }, 0]];
  for (const [script, again] of scripts) {
    const shelf = emptyShelf();
    const prepared = async (one: Script) => (await liveAtWork({ script: one, shelf })).given.filter(({ what }) => 'text' in what).length;
    assert.equal(await prepared(script), 1);
    assert.equal(await prepared(PLAIN), again, `exit ${script.exit}`);
    assert.equal(await prepared(PLAIN), 0);
  }
});

test('a job without a preparation starts without the folders that stay when the one before it left them half changed', async () => {
  const [fails, never] = [{ prints: '', exit: 7, rest: 100 }, { prints: '', exit: 0, rest: Infinity }];
  const without = { job: { ...JOB, prepare: null } };
  const other: Job = { ...JOB, prepare: { text: given(isCommandWord, 'npm ci --other'), again_for: [] } };
  const table: readonly (readonly [string, readonly Partial<Script>[], boolean])[] = [
    ['a command that ended by itself', [{ exit: 1 }], true],
    ['a command that was cut', [{ steps: [LASTS], made: [], withdrawnAt: 60_000 }], false],
    ['a preparation that failed', [{ job: other, prepares: fails }], false],
    ['a preparation that was cut', [{ job: other, prepares: never, withdrawnAt: 60_000 }], false],
    // Its next word is a report, or it asks for its place once more.
    ...[60_000, 62_500].map((withdrawnAt) => [`a job that was withdrawn at ${withdrawnAt} while it waited, after its preparation`, [{ job: other, waits: 1_000, withdrawnAt }], true] as const),
    ['a cut command, and a job that was prepared anew', [{ steps: [LASTS], made: [], withdrawnAt: 60_000 }, {}], true],
    ['a cut command, and a job that was withdrawn before its preparation', [{ steps: [LASTS], made: [], withdrawnAt: 60_000 }, { withdrawnAt: 0 }], false],
  ];
  for (const docker of [true, false]) for (const [what, before, stays] of table) {
    const shelf = emptyShelf();
    const job = (one: Partial<Script>) => liveAtWork({ script: { ...PLAIN, steps: PLAIN.steps.filter((step) => docker || !('container' in step)), ...one, job: { ...(one.job ?? JOB), docker } }, shelf });
    await job({});
    const files = () => shelf.copies.get(JOB.copy as Mark)?.files;
    files()?.set('node_modules/one.js', lying('may be half of it'));
    for (const one of before) await job(one);
    await job(without);
    assert.equal(files()?.has('node_modules/one.js'), stays, `${what}, ${docker ? 'with' : 'without'} Docker`);
  }
});

test('a copy counts as prepared with what it was prepared with last, also when there was no room to note it', async () => {
  const other: Job = { ...JOB, prepare: { text: given(isCommandWord, 'npm ci --other'), again_for: [] } };
  const prepared = ({ given: starts }: Awaited<ReturnType<typeof liveAtWork>>) => starts.filter(({ what }) => 'text' in what).length;
  let withoutNote = 0;
  for (let full = 1; full <= 20; full += 1) {
    const shelf = emptyShelf();
    await liveAtWork({ shelf });
    const told = await liveAtWork({ script: { ...PLAIN, job: other }, shelf, noRoom: (write) => write === full });
    if (!prepared(told)) continue;
    if (shelf.copies.get(JOB.copy as Mark)?.note === null) withoutNote += 1;
    assert.equal(prepared(await liveAtWork({ shelf })), 1, `no room for write ${full}`);
  }
  assert.ok(withoutNote > 0);
});

test('a command that leaves programs behind that nobody can end does not give its copy back', async () => {
  const shelf = emptyShelf();
  await liveAtWork({ script: { ...PLAIN, leaves: [{ called: 'stuck', does: { stays: true, stuck: true } }] }, shelf });
  assert.equal(shelf.copies.get(JOB.copy as Mark)?.laid, null);
});

test('a run whose name is taken already is lost, leaves everything of the other one alone, and is run again by another name', async () => {
  const shelf = emptyShelf();
  const THEIRS = {};
  shelf.runs.set(JOB.run, { tmp: '/tmp/j-theirs', by: THEIRS });
  shelf.tmps.set('/tmp/j-theirs', new Map([['of-theirs', lying('x')]]));
  const told = await liveAtWork({ shelf });
  whole({ ...told, shelf: emptyShelf() }, PLAIN, 'run again');
  assert.deepEqual([told.runs.length, [...shelf.runs], shelf.tmps.get('/tmp/j-theirs')?.size], [2, [[JOB.run, { tmp: '/tmp/j-theirs', by: THEIRS }]], 1]);
});

test('packages are fetched once for all jobs with the same lock file', async () => {
  const shelf = emptyShelf();
  const script: Script = { ...PLAIN, packages: 90_000, job: { ...JOB, packages: given(isSum, 'a5'.repeat(32)) } };
  const fetches = async () => { const told = await liveAtWork({ script, shelf }); whole(told, script, 'packages'); return told.journal.filter((line) => / hears fetch /.test(line)).length; };
  assert.deepEqual([await fetches(), await fetches()], [2, 1]);
  assert.ok(shelf.copies.get(JOB.copy as Mark)?.files.has('node_modules/fetched.js'));
});

test('what nobody needs any more goes with each job, every copy that has had its time', async () => {
  const shelf = emptyShelf();
  const [old, older] = [given(isMark, 'old'), given(isMark, 'older')];
  shelf.copies.set(old, emptyCopy(-DAY)).set(older, emptyCopy(-2 * DAY)).set(given(isMark, 'new'), emptyCopy(-DAY + 60_000));
  shelf.packages.set(given(isSum, '1'.repeat(64)), { files: new Map(), used: -8 * DAY }).set(given(isSum, '2'.repeat(64)), { files: new Map(), used: -6 * DAY });
  shelf.runs.set(given(isMark, 'lost'), { tmp: '/tmp/j-lost', by: null });
  shelf.tmps.set('/tmp/j-lost', new Map());
  await liveAtWork({ shelf });
  assert.deepEqual([...shelf.copies.keys()], ['new', JOB.copy]);
  assert.deepEqual([...shelf.packages.keys()], ['2'.repeat(64)]);
  assert.deepEqual([shelf.runs.size, shelf.tmps.size], [0, 0]);
  await liveAtWork({ shelf });
  assert.deepEqual([...shelf.copies.keys()], ['new', JOB.copy]);
});

test('more output than the memory may hold waits for the disk, and none of it is lost', async () => {
  const script: Script = { ...PLAIN, made: [], steps: Array.from({ length: 30 }, () => ({ print: 'out' as const, text: 'x'.repeat(10_000) })) };
  let longest = 0;
  // While the receiver is away too, nothing leaves the memory.
  for (const at of [26, 30, 35]) {
    let held = 0;
    whole(await liveAtWork({ script, trouble: { receivers: [at], away: 60_000 }, holds: 100_000, noRoom: (write) => { if (write < 7 || write > 22) return false; held += 1; return true; } }), script, `vanished at ${at}`);
    longest = Math.max(longest, held);
  }
  assert.equal(longest, 16, 'the disk was full for half a minute');
});

test('output is reported while the disk still takes it, because a job that never pauses gives the disk no end', async () => {
  const script: Script = { ...PLAIN, made: [], steps: Array.from({ length: 30 }, () => ({ print: 'out' as const, text: 'x'.repeat(10_000) })) };
  whole(await liveAtWork({ script, hangs: 'disk' }), script, 'the disk never says that it is done');
});

test('a hundred jobs made up from a seed are at work, each with trouble of its own', async () => {
  const results = new Map<string, number>();
  for (let seed = 1; seed <= 100; seed += 1) {
    const script = madeUp(seed);
    const trouble: Trouble = { receivers: [(seed * 7) % 38 + 1, (seed * 13) % 30 + 1], ...seed % 3 === 0 && { workers: [(seed * 11) % 70 + 1] } };
    const told = await liveAtWork({ seed, script, trouble, shared: seed % 2 === 0 });
    results.set(String(told.result), (results.get(String(told.result)) ?? 0) + 1);
    if (told.result === 'whole') assert.equal(Buffer.compare(flat(told.run.printed.filter(({ from }) => from !== 'programs')).bytes, flat(told.run.really.printed).bytes), 0, `seed ${seed}`);
    clean(told, `seed ${seed}`, 'workers' in trouble);
  }
  assert.ok((results.get('whole') ?? 0) > 70 && (results.get('not-ready') ?? 0) > 5, JSON.stringify([...results]));
});

/** So much later than the job without it had its result. */
const later = async (ask: Parameters<typeof liveAtWork>[0]) => { const told = await liveAtWork(ask); return { told, by: endedAt(told) - endedAt(await liveAtWork({ shared: ask.shared ?? false })) }; };

test('no answer of the system is no sign that the programs of a job are gone', async () => {
  const script: Script = { ...PLAIN, leaves: [{ called: 'server', does: STAYS, letsGo: true }] };
  // The command ends while the system says nothing, and it says something again before anybody gives up.
  const { told, by } = await later({ script, shared: true, silent: [15_000, 30_000] });
  whole(told, script, 'silent for a while');
  assert.deepEqual(told.system.ends.filter(({ command }) => command === 'server').map(({ exit }) => exit), [143]);
  assert.ok(by > 5_000 && by < 15_000, `it took ${by} longer`);
});

test('a worker goes on without what cannot be ended after 25 seconds, and leaves it to the receiver', async () => {
  const table: readonly (readonly [string, Parameters<typeof liveAtWork>[0]])[] = [
    ['a program that nothing ends', { script: { ...PLAIN, leaves: [{ called: 'stuck', does: { stays: true, stuck: true }, letsGo: true }] } }],
    ['a system that says nothing for an hour', { script: { ...PLAIN, leaves: [{ called: 'server', does: STAYS, letsGo: true }] }, silent: [15_000, 3_600_000] }],
  ];
  for (const [what, ask] of table) {
    // The receiver waits for the programs and has them ended itself. Here only the moment counts at which the worker has said its last word.
    const said = async (one: typeof ask) => Number((await liveAtWork({ ...one, shared: true })).journal.find((line) => / keeps .*, whole$/.test(line))?.split(' ')[0]);
    const by = await said(ask) - await said({ script: PLAIN });
    assert.ok(by >= 25_000 && by < 26_000, `${what}: ${by} longer`);
  }
});

test('ten seconds after the first question all are forced, also what starts itself anew each time it is asked', async () => {
  const script: Script = { ...PLAIN, leaves: [{ called: 'again', does: { stays: true, again: true, tidies: 100 }, letsGo: true }] };
  const { told, by } = await later({ script, shared: true });
  whole(told, script, 'again');
  assert.ok(by >= 9_500 && by < 12_000, `it took ${by} longer`);
  assert.equal(told.system.ends.at(-1)?.exit, 137);
});

test('a withdrawn job says how its command ended, and 143 when none had begun', async () => {
  const politely = async (withdrawnAt: number) => (await liveAtWork({ script: { ...PLAIN, steps: [LASTS], made: [], withdrawnAt }, asked: { politely: 0 } })).run;
  const [prepares, runs] = [await politely(3_000), await politely(30_000)];
  assert.deepEqual([prepares.really.began, prepares.progress?.ended?.exit, runs.really.began, runs.progress?.ended?.exit], [0, 143, 1, 0]);
});

test('a preparation that was broken off counts as none, also for the project as it was before', async () => {
  const shelf = emptyShelf();
  const prepared = async (more: Partial<Script> = {}) => (await liveAtWork({ script: { ...PLAIN, ...more }, shelf })).given.filter(({ what }) => 'text' in what).length;
  assert.deepEqual([await prepared(), await prepared()], [1, 0]);
  assert.equal(await prepared({ job: { ...JOB, prepare: { ...JOB.prepare, text: given(isCommandWord, 'npm ci --other') } as typeof JOB.prepare }, withdrawnAt: 3_000 }), 1);
  assert.equal(await prepared(), 1, 'the other one had begun to change what this one had made');
});

test('a job is withdrawn while a large repository is unpacked', async () => {
  const script: Script = { ...PLAIN, withdrawnAt: 60_000 };
  const told = await twiceAtWork(() => ({ script, unpacks: 600_000 }));
  assert.deepEqual([told.result, told.run.progress?.ended?.exit, told.run.really.began], ['whole', 143, 0]);
  assert.ok(endedAt(told) < 70_000, `it took ${endedAt(told)}`);
  clean(told, 'unpacks');
  whole(await liveAtWork({ unpacks: 60_000 }), PLAIN, 'and without that it only takes longer');
});

test('others that tidy leave a job alone that runs for hours', async () => {
  const script: Script = { ...PLAIN, job: { ...JOB, seconds: 4 * 3_600 }, steps: [{ rest: 3 * 3_600_000 }] };
  // Its receiver is away for hours too, and then nobody listens to the worker.
  for (const trouble of [{}, { receivers: [38], away: 2 * 3_600_000 }]) whole(await liveAtWork({ script, trouble, tidied: 1_800_000 }), script, JSON.stringify(trouble));
});

test('a worker clears what a dead one has left, although nobody else asks for it, and leaves alone what one has that lives', async () => {
  const shelf = emptyShelf();
  const [dead, lives] = [given(isMark, 'd3d3d3d3'), given(isMark, 'a7a7a7a7')];
  shelf.runs.set(dead, { tmp: '/tmp/j-dead', by: null }).set(lives, { tmp: '/tmp/j-lives', by: {} });
  const { result } = await liveAtWork({ shelf });
  assert.deepEqual([result, [...shelf.runs.keys()]], ['whole', [lives]]);
});

test('a job whose copy another worker has takes one beside it at once, and prepares that one by itself', async () => {
  const { told, by } = await later({ taken: 3_600_000 });
  const beside = `${JOB.copy}2` as Mark;
  assert.deepEqual([told.result, by], ['whole', 0], 'it waits for nobody');
  assert.deepEqual([[...told.shelf.copies.keys()], typeof told.shelf.copies.get(beside)?.note], [[beside], 'string']);
  assert.equal(told.system.containers.get(OF_THE_OTHER)?.runs, true, 'the other one goes on');
  const next = await liveAtWork({ shelf: told.shelf });
  assert.deepEqual([next.result, [...next.shelf.copies.keys()].sort()], ['whole', [JOB.copy, beside]], 'the next one has the first copy again');
});

test('a job for which no copy is free gives its place back at once, and touches nothing of the others', async () => {
  const told = await liveAtWork({ taken: 3_600_000, allTaken: true });
  assert.deepEqual([told.result, told.run.progress?.notReady], ['not-ready', { why: 'no-room', taken: true }]);
  assert.ok(endedAt(told) < 10_000, `it took ${endedAt(told)}`);
  assert.deepEqual([[...told.shelf.copies.keys()], told.system.containers.get(OF_THE_OTHER)?.runs], [[], true]);
  const [short, first] = [await liveAtWork({ taken: 3_600_000, free: 29 * 1024 ** 3 }), await liveAtWork({ free: 29 * 1024 ** 3 })];
  assert.deepEqual([short.run.progress?.notReady, short.shelf.copies.size, first.result], [{ why: 'no-room', taken: true }, 0, 'whole'], 'with little free nobody begins a second one');
});

test('a copy is given back only when Docker says that nothing of the job writes into it any more', async () => {
  for (const [docker, isBack] of [['yes', true], [{ silentFrom: 15_000 }, false]] as const) {
    const { shelf } = await liveAtWork({ docker });
    const mine = shelf.copies.get(JOB.copy as Mark);
    assert.deepEqual([mine?.laid !== null, mine?.open !== null], [isBack, !isBack], JSON.stringify(docker));
  }
});

const box = (digit: string) => given(isContainerNumber, digit.repeat(64));

test('a withdrawn job takes its containers with it, and its development container waits stopped', async () => {
  const leaves: Script['leaves'] = [{ called: 'devcontainer', does: { steps: [{ makes: box('d'), develops: true }] } }, { called: 'late', does: { steps: [{ rests: 45_000 }, { makes: box('b') }], stays: true } }];
  const script: Script = { ...PLAIN, steps: [{ container: box('a') }, LASTS], leaves, made: [], withdrawnAt: 60_000 };
  for (const shared of [false, true]) {
    const told = await twiceAtWork(() => ({ script, shared }));
    whole(told, script, `shared ${shared}`);
    assert.deepEqual([told.run.progress?.ended?.exit, [...told.run.containers].sort()], [143, ['a', 'b', 'd'].map(box)]);
    assert.deepEqual([...told.system.containers.keys()], [box('d')]);
    assert.ok(endedAt(told) < 70_000, `it took ${endedAt(told)}`);
  }
});

test('a container that a job hides from its door goes with the job, and that of a stranger stays', async () => {
  const past = (digit: string, folder: string) => ({ makes: box(digit), past: { folder } });
  const script: Script = { ...PLAIN, leaves: [{ called: 'hides', does: { steps: [past('a', `/srv/jobs/copies/${JOB.copy}`), past('b', `/tmp/j-${JOB.run}`), past('c', '/srv/person')] } }] };
  const told = await twiceAtWork(() => ({ script }));
  assert.equal(told.result, 'whole');
  assert.deepEqual([...told.system.containers.keys()], [box('c')]);
  assert.deepEqual([...told.run.containers], ['c1'.repeat(32)], 'nobody has told the receiver of them');
  assert.notEqual(told.shelf.copies.get(JOB.copy as Mark)?.laid, null, 'nothing writes into the copy any more');
});

test('a Docker that stops answering at any moment ends no job without its result, and no copy is given back beside it', async () => {
  const ends = new Set<string>();
  for (let from = 0; from <= 24_000; from += 500) {
    const told = await liveAtWork({ docker: { silentFrom: from } });
    ends.add(`${told.result} ${told.run.progress?.notReady?.why ?? told.run.progress?.ended?.exit}`);
    const mine = told.shelf.copies.get(JOB.copy as Mark);
    if (told.result === 'whole' && mine?.open === null) assert.deepEqual([...told.system.containers], [], `given back, silent from ${from}`);
    assert.equal(told.left, false, `silent from ${from}`);
    const waits = [...told.shelf.runs.values()].map(({ door }) => door?.at);
    assert.deepEqual(waits, waits.length ? [`/srv/jobs/copies/${JOB.copy}`] : [], `silent from ${from}`);
    if (told.system.containers.size > 0) assert.equal(waits.length, 1, `whoever clears next asks again, silent from ${from}`);
    assert.deepEqual([...told.shelf.tmps.keys()], [], `silent from ${from}`);
  }
  assert.deepEqual([...ends].sort(), ['not-ready no-docker', 'whole 3']);
});

test('a job that names Docker begins nothing before its door carries a word, and gives its place back when that does not come in time', async () => {
  // The door hangs long before the preparation is over, and Docker falls silent in between.
  const slow: Script = { ...PLAIN, prepares: { ...PLAIN.prepares, rest: 20_000 } };
  const from = 12_000;
  const table = [['a moment', slow, 16_000, 'whole', 3, 1], ['a minute', slow, 60_000, 'not-ready', 'no-docker', 0], ['a minute, and nobody has named it', { ...slow, job: { ...JOB, docker: false } }, 60_000, 'whole', 3, 1]] as const;
  for (const [what, script, lasts, ...expected] of table) {
    const told = await liveAtWork({ script, docker: { silentFrom: from, silentUntil: from + lasts } });
    const { progress, really } = told.run;
    assert.deepEqual([told.result, progress?.notReady?.why ?? progress?.ended?.exit, really.began], expected, `silent for ${what}`);
  }
  // Docker answers, and nobody listens at the door: the preparation needs it as much as the command.
  const shut = await liveAtWork({ docker: { shutUntil: Infinity } });
  assert.deepEqual([shut.result, shut.run.progress?.notReady, shut.given.length], ['not-ready', { why: 'no-docker' }, 0]);
  assert.ok(endedAt(shut) < 15_000, `it took ${endedAt(shut)}`);
  const late = await liveAtWork({ docker: { shutUntil: 7_000 } });
  whole(late, PLAIN, 'a door that is late');
});

test('the containers of a copy go with it at the end of any job, and an old copy waits a week for a Docker that is silent', async () => {
  const old = given(isMark, '0ld00000');
  const after = async (docker: 'yes' | 'could not ask', days: number, wants = false) => {
    const shelf = emptyShelf();
    shelf.copies.set(old, { ...emptyCopy(-days * DAY), containers: true });
    const { shelf: { copies }, system } = await liveAtWork({ shelf, docker, script: { ...PLAIN, steps: [], job: { ...JOB, docker: wants } } });
    return [copies.has(old), system.containers.has(OF_AN_OLD_COPY)];
  };
  assert.deepEqual(await after('yes', 2), [false, false], 'also of a job that wants no Docker');
  assert.deepEqual(await after('yes', 2, true), [false, false]);
  assert.deepEqual(await after('could not ask', 7), [true, true]);
  assert.deepEqual(await after('could not ask', 9), [false, true]);
  const { shelf } = await liveAtWork({});
  assert.equal(shelf.copies.get(JOB.copy as Mark)?.containers, true, 'whoever tidies later knows of the containers of this job');
  for (const docker of ['yes', 'no', 'could not ask'] as const) assert.equal((await liveAtWork({ docker, script: { ...PLAIN, steps: [], job: { ...JOB, docker: false } } })).shelf.copies.get(JOB.copy as Mark)?.containers, docker === 'yes', docker);
});

test('a job on a copy that does not name Docker leaves no container either, and where there is none it runs as if nobody had looked', async () => {
  const unnamed: Script = { ...PLAIN, job: { ...JOB, docker: false } };
  const bare: Script = { ...unnamed, steps: unnamed.steps.filter((step) => !('container' in step)) };
  const doorOf = (told: AtWork) => told.given.map(({ variables }) => variables.DOCKER_HOST);
  const DOOR_HERE = `unix:///srv/jobs/copies/${JOB.copy}.docker`;
  for (const shared of [false, true]) {
    const [ran, cut] = [{ ...unnamed, exit: 0 }, { ...unnamed, steps: [...unnamed.steps.slice(0, 1), LASTS], made: [], withdrawnAt: 60_000 }];
    for (const script of [ran, cut]) {
      const told = await twiceAtWork(() => ({ script, shared }));
      whole(told, script, `shared ${shared}`);
      assert.deepEqual([doorOf(told), [...told.run.containers], [...told.system.containers.keys()]], [[DOOR_HERE, DOOR_HERE], ['c1'.repeat(32)], []]);
    }
  }
  const took: number[] = [];
  for (const docker of ['no', 'could not ask'] as const) {
    const told = await liveAtWork({ script: bare, docker });
    whole(told, bare, docker);
    assert.deepEqual([doorOf(told), told.shelf.copies.get(JOB.copy as Mark)?.open], [[undefined, undefined], null], `${docker}: and its copy is given back`);
    took.push(told.took);
  }
  assert.equal(took[0], took[1]);
  const far: Script = { ...bare, job: { ...bare.job, variables: [given(isVariable, 'DOCKER_HOST=tcp://192.0.2.1:2375')] } };
  const there = await liveAtWork({ script: far });
  whole(there, far, 'its settings name another one, and nothing is said of a door');
  assert.deepEqual(doorOf(there), Array(2).fill('tcp://192.0.2.1:2375'));
});

test("nothing of a client's job stays: no history, no packages, no copy, and no container that waits for the next one", async () => {
  const shelf = emptyShelf();
  const leaves: Script['leaves'] = [{ called: 'devcontainer', does: { steps: [{ makes: given(isContainerNumber, 'd3'.repeat(32)), develops: true }] } }];
  for (const packages of [null, given(isSum, 'a5'.repeat(32))]) {
    const script: Script = { ...PLAIN, packages: packages ? 100 : 0, leaves, job: { ...JOB, packages, leaves_nothing: true } };
    const told = await liveAtWork({ shelf, script });
    whole(told, script, `${packages}`);
    assert.deepEqual(told.given.map(({ folder }) => folder), Array(2).fill(`/srv/jobs/runs/${JOB.run}/own/copies/${JOB.run}`));
    assert.deepEqual([shelf.stores.size, shelf.copies.size, shelf.packages.size, shelf.runs.size, told.system.containers.size], [0, 0, 0, 0, 0]);
  }
});

test('the door of a job knows the volumes that its project names, and of a job that leaves nothing they are its own', async () => {
  for (const [leaves_nothing, stands] of [[false, ['volume store']], [true, [`volume store of ${JOB.run}`]]] as const) {
    const job: Job = { ...JOB, variables: withVolumes(JOB.variables, [given(isVolumeName, 'store')]), leaves_nothing };
    const { system: { dock } } = await liveAtWork({ script: { ...PLAIN, job } });
    assert.equal(await dock.hands(JOB.run).adds('volumes', 'store'), 'done');
    assert.deepEqual((await dock.hands(null).sees()).filter((one) => one.startsWith('volume')), stands);
  }
});

test('only the command of a job that measures time is started as one, and never its preparation', async () => {
  for (const job of [JOB, { ...JOB, measures: true }]) {
    const { given: started } = await liveAtWork({ script: { ...PLAIN, job } });
    assert.deepEqual(started.map(({ what, measures }) => ['text' in what, measures]), [[true, false], [false, 'measures' in job]]);
  }
});

test('files that cannot go out are named, and too many of them stay where they are', async () => {
  const [first] = PLAIN.made;
  assert.ok(first);
  const shut: Script = { ...PLAIN, made: [first, { ...first, name: 'report/closed', shut: true, meant: false }, { ...first, name: 'report/two\nlines', meant: false }] };
  const told = await liveAtWork({ script: shut });
  whole(told, shut, 'closed');
  assert.deepEqual(behind(told).toSorted(), ['report/closed', 'report/two lines']);
  assert.deepEqual(named(told), []);
  const large = await liveAtWork({ script: { ...PLAIN, made: [{ ...first, length: 3_000_000_000 }] } });
  assert.deepEqual([large.result, large.run.progress?.ended, large.run.files.size], ['whole', { exit: 3, files: 'too-large' }, 0]);
  assert.deepEqual(noted(large), [{ note: 'too-large' }]);
});
