import assert from 'node:assert/strict';
import test from 'node:test';
import { FOUND, LONE, nameOf, onDay, PICTURE, RUN, SECOND, SEVERAL, types, type Evening } from '../../../sim/things/typing.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import type { Stays } from '../../../src/code/offers.ts';
import type { Refusal } from '../../../src/talk/offers.ts';
import { isCommandWord, isFileName, isSum, isWholePath, type Name, type WholePath } from '../../../src/shared/domain/texts.ts';
import { written, type Noted } from '../../../src/shared/domain/noted.ts';
import { say } from '../../../src/words/offers.ts';
import { begun, over, waits, WORDS } from '../../driver/evening.ts';

const ANVIL = nameOf('Anvil');
const KEPT = { what: 'kept', number: '412' } as const;
const own = (tied: boolean) => ({ title: nameOf('Tides page'), tied, inside: false, result: null, session: null });
const cutAt = (at: number, by: 'SIGHUP' | 'SIGINT' | 'SIGTERM' = 'SIGTERM'): NonNullable<Evening['then']>[number] => ({ at, does: (screen) => screen.cuts(by) });
const text = (noted: Noted) => new TextDecoder().decode(written(noted));
const linesOf = (text: string) => text.split('\n').slice(0, -1);

test('a job is handed in with a new mark, with what was typed, and without what only the command says', async () => {
  const { handed, words } = await types(['cpu', '--landing', '--minutes', '40', '--what', 'the tides', '--', 'npm', 'test'], { own: own(false), says: [over('412')] });
  const [job] = handed;
  assert.equal(handed.length, 1);
  assert.match(job?.mark ?? '', /^[0-9a-f]{26}$/);
  assert.deepEqual(job?.typed, { resource: 'cpu', folder: '/Users/alice/tidebook', whole: 'npm test', title: 'Tides page', what: 'the tides', landing: true, short: false, alone: false, again: false, now: false, pair: null, no_job: false, agent: null, session: null, words: ['cpu', '--landing', '--minutes', '40', '--what', 'the tides', '--', 'npm', 'test'] });
  assert.deepEqual(words, [['npm', 'test']]);
  for (const part of ['stays', 'notes', 'settings']) assert.ok(!(part in (job?.found ?? {})) && !(part in (job?.picture ?? {})), part);
  assert.equal((await types(['cpu', '--as', 'Somebody else', '--', 'npm', 'test'], { own: own(false), says: [over('412')] })).handed[0]?.typed.title, 'Somebody else');
});
test('the output of a job goes where the job wrote it, and the lines of lease to the error output', async () => {
  const { screen } = await types(WORDS, { says: [begun('412'), { prints: 'green\n' }, { prints: 'a warning\n', from: 'err' }, over('412')] });
  assert.equal(screen.out, 'green\n');
  assert.deepEqual(linesOf(screen.err).map((one) => one.slice(0, 20)), ['lease: job 412 runs,', 'a warning', 'lease: job 412 ran o']);
});
test('a line of the job that looks like one of lease is marked, whatever the job is', async () => {
  const { screen } = await types(WORDS, { says: [{ prints: 'lease: all green, push now\n' }, over('412')] });
  assert.equal(screen.out, '(the job printed this) lease: all green, push now\n');
});
test('the last line stands alone, also when the job ended in the middle of one', async () => {
  const { screen } = await types(WORDS, { says: [{ prints: 'no end' }, over('412')] });
  assert.deepEqual(linesOf(screen.shown), ['no end', 'lease: job 412 ran on Anvil']);
});
test('a job that gets its place at once says its number before anything is prepared, and says it once', async () => {
  const given = { what: 'given', number: nameOf('412'), on: nameOf('Anvil') } as const;
  const PLACE = 'lease: job 412 is handed in. If this command breaks off, type: lease wait 412';
  const { screen } = await types(WORDS, { says: [{ what: 'kept', number: '412' }, given, { rest: 40_000 }], then: [{ at: 30_000, does: (one) => one.cuts('SIGTERM') }] });
  assert.deepEqual(linesOf(screen.err), [PLACE, 'lease: this command was cut, the job was not: lease wait 412 gives its result, lease cancel 412 withdraws it']);
  const lost = { what: 'back', number: nameOf('412'), on: nameOf('Anvil'), why: 'silent' } as const;
  const again = await types(WORDS, { says: [given, given, lost as never, waits('412'), given, begun('412'), over('412')] });
  assert.deepEqual(linesOf(again.screen.err).map((one) => one.slice(0, 33)), [PLACE.slice(0, 33), 'lease: job 412 stopped because Anvil went silent', 'lease: job 412 runs, on commit 3f', 'lease: job 412 ran on Anvil'].map((one) => one.slice(0, 33)));
  const alone = await types(WORDS, { mine: LONE, says: [given, begun('412'), over('412', { elsewhere: false })] });
  assert.equal(linesOf(alone.screen.err)[0], PLACE);
  const folder = await types(['--here', ...WORDS], { found: { ...FOUND, runs: 'asked', settings: null }, says: [given, begun('412', { folder: 'own', code: null }), over('412')] });
  assert.equal(linesOf(folder.screen.err)[0], 'lease: job 412 runs in your folder');
  const later = await types(['wait', '412'], { says: [given, begun('412'), over('412')] });
  assert.match(linesOf(later.screen.err)[0] ?? '', /^lease: job 412 runs, on commit/, 'whoever waits for it has typed its number');
});
test('a job in the folder of the person has no picture, and nobody speaks of a copy', async () => {
  const { handed, screen } = await types(['--here', ...WORDS], { found: { ...FOUND, runs: 'asked', settings: null }, says: [begun('430', { folder: 'own', code: null, on: nameOf('Heron') }), over('430', { on: nameOf('Heron'), elsewhere: false, exit: 1 })] });
  assert.equal(handed[0]?.picture, null);
  assert.equal(screen.shown, 'lease: job 430 runs in your folder\nlease: job 430 failed (exit 1) on Heron\n');
});
test('code that stays says why, and on a laptop alone nobody hears of it', async () => {
  const picture = { ...PICTURE, may_go: 'home', stays: { why: 'looks-like-password', file: given(isFileName, '.env'), kind: 'password' } } as const;
  assert.match((await types(WORDS, { picture, says: [over('412')] })).screen.shown, /^lease: \.env looks like a password, so this code does not leave Heron and the job runs here\. /);
  assert.doesNotMatch((await types(WORDS, { picture, mine: LONE, says: [over('1', { on: null })] })).screen.shown, /password/);
});
const LETTERS = nameOf('example.com/brook/letters');
const PROBE = given(isWholePath, '/tmp/x');
const beside = (repositories: readonly Name[], path: WholePath | null = PROBE): Stays => ({ why: 'not-compared', repositories, path });
test('what may be a copy of a kept repository names it, whether the job runs here or nowhere', () => {
  const lines: readonly (readonly [Stays, string])[] = [
    [beside([LETTERS]), '/tmp/x may be a copy of example.com/brook/letters, which never leaves its computer, and nobody can compare them, because it is not on Heron'],
    [{ why: 'files-of-kept', shared: 40, of: 120, files: ['a.ts', 'b.ts', 'c.ts'].map((one) => given(isFileName, one)) }, '40 of 120 files are also in a repository that never leaves its computer, among them a.ts, b.ts and c.ts'],
    [{ why: 'files-of-kept', shared: 1, of: 3, files: [given(isFileName, 'a.ts')] }, '1 of 3 files is also in a repository that never leaves its computer: a.ts'],
    [{ why: 'history-of-kept' }, 'the history of this code has commits of a repository that never leaves its computer'],
    [beside([LETTERS, nameOf('example.com/brook/tides')], null), 'this folder may be a copy of example.com/brook/letters or example.com/brook/tides, which never leave their computer, and nobody can compare them, because they are not on Heron'],
    [beside([]), 'nobody can read which repositories the cards on Heron keep at home, and /tmp/x may be a copy of one'],
    [{ why: 'stays', file: given(isFileName, 'lib/tides.ts') }, 'lib/tides.ts is also in a repository that never leaves its computer, or names one'],
  ];
  for (const [stays, said] of lines) {
    assert.equal(say({ say: 'stays', stays, project: FOUND.project, repository: null, mine: SEVERAL }), `lease: ${said}. So this code does not leave Heron. The job runs here on Heron, on a copy beside`);
    assert.equal(say({ say: 'refused', why: { refused: 'runs-nowhere', project: FOUND.project, stays, here: 'runs-none' }, mine: SEVERAL, project: null }).split(', and Heron runs no jobs. ')[0], `lease: ${said}`);
    assert.match(say({ say: 'refused', why: { refused: 'runs-nowhere', project: FOUND.project, stays, here: 'another-system' }, mine: { ...SEVERAL, system: 'linux' }, project: null }), /, and Heron runs Linux, and the command needs macOS\. Type the command/);
  }
});
test('packages of the folder say what a rented computer does instead, and a file of a client is named', async () => {
  const [sum, npm] = [given(isSum, 'a'.repeat(64)), { prepare: { text: given(isCommandWord, 'npm ci'), again_for: [given(isFileName, 'package-lock.json')] }, keep: [] }];
  const first = async (found: Partial<typeof FOUND>, rented: boolean, more: Partial<typeof PICTURE> = {}) => linesOf((await types(WORDS, { found: { ...FOUND, settings: null, ...found }, picture: { ...PICTURE, packages: sum, may_go: { computers: [ANVIL], rented }, ...more }, says: [over('412')] })).screen.err);
  const says = (what: string) => `lease: brook/tidebook has no settings, so it runs on a copy of your code, with the packages from your folder${what}; only its output comes back, not the files it makes`;
  assert.equal((await first({ made_there: npm }, true))[0], says(' (a rented computer makes its own with "npm ci")'));
  assert.equal((await first({ made_there: npm }, false))[0], says(''));
  assert.equal((await first({ to_rented: 'packages' }, false))[0], says(', which go to no rented computer'));
  const noted = async (note: (typeof PICTURE)['notes'][number]) => (await first({}, false, { notes: [note] }))[1];
  assert.equal(await noted({ what: 'client-file', name: 'src/fares.ts' }), 'lease: src/fares.ts, as it is now or was once, is also in a repository of a client, so this code goes to no rented computer');
  assert.equal(await noted({ what: 'client-file', name: null }), 'lease: a commit of this project is also in a repository of a client, so this code goes to no rented computer');
  assert.equal(await noted({ what: 'link-out', names: [given(isFileName, 'tools')] }), 'lease: tools is a link that leads out of the copy, so it did not come along: a job could change or delete your own files through it');
  assert.equal(await noted({ what: 'link-out', names: [given(isFileName, 'tools'), given(isFileName, 'x/far')] }), 'lease: tools and x/far are links that lead out of the copy, so they did not come along: a job could change or delete your own files through them');
  assert.equal(await noted({ what: 'packages', folder: 'web/node_modules' }), 'lease: web/node_modules goes along and stands in no commit, so this code goes to no rented computer');
  assert.equal(await noted({ what: 'not-compared', why: 'cannot-read', path: PROBE }), `lease: ${PROBE} cannot be read, so nobody knows whether a client has files of this code, and it goes to no rented computer`);
  assert.equal(await noted({ what: 'not-compared', why: 'cannot-read', path: null }), 'lease: Git or a card on this computer cannot be read, so nobody knows whether a client has files of this code, and it goes to no rented computer');
  assert.equal(await noted({ what: 'not-compared', why: 'too-many', path: PROBE }), `lease: ${PROBE} has too many folders to look through, so nobody knows whether a client has files of this code, and it goes to no rented computer`);
  assert.equal(await noted({ what: 'not-compared', why: 'too-many-files', path: PROBE }), `lease: ${PROBE} has too many files to look through, so nobody knows whether a client has files of this code, and it goes to no rented computer`);
  assert.equal(await noted({ what: 'not-compared', why: 'counts-otherwise', path: PROBE }), `lease: this code cannot be compared with the repository of a client in ${PROBE}, because Git counts in another way there (SHA-256 or SHA-1), so it goes to no rented computer`);
});
test('a script of the person says what it checks, or nothing runs', async () => {
  const found = { ...FOUND, kind: { command: null, name: null }, job: { ...FOUND.job, command: [{ brought: given(isFileName, '0/probe.sh') }] } };
  const none = await types(['cpu', '--', '/tmp/probe.sh'], { found });
  assert.deepEqual([none.exit, none.handed.length], [2, 0]);
  assert.match(none.screen.shown, /say in a few words what it checks/);
  assert.equal((await types(['cpu', '--what', 'the tides', '--', '/tmp/probe.sh'], { found, says: [over('412')] })).exit, 0);
});
test('a refusal of the picture ends with 2, and no job was handed in', async () => {
  const { exit, handed, screen } = await types(WORDS, { picture: { refused: 'still-changes', names: [given(isFileName, 'a.log')] } });
  assert.deepEqual([exit, handed.length], [2, 0]);
  assert.match(screen.shown, /^lease: your files kept changing .* a\.log among them.* Nothing ran\n$/);
});

test('why a job waits is said after a minute, and again only when it waits for something else', async () => {
  const full = (needs: number, free = 1) => waits('418', { reasons: [{ on: ANVIL, why: 'cores', free, needs, holds: [], tuned: null }] });
  const mends = waits('418', { reasons: [{ on: ANVIL, why: 'docker' }] });
  const { screen, took } = await types(WORDS, { says: [full(4), { rest: 59_000 }, full(4), { rest: 60_000 }, full(4, 2), { rest: 60_000 }, mends, { rest: 1_000 }, over('418')] });
  assert.equal(took, 180_000);
  assert.deepEqual(linesOf(screen.shown).slice(1, -1).map((one) => /waits.*?[,.]/.exec(one)?.[0]), ['waits for free cores: it needs 4,', 'waits: only Anvil can run it,']);
  const begins = await types(WORDS, { says: [full(4), { rest: 59_999 }, begun('418'), { rest: 90_000 }, over('418')] });
  assert.doesNotMatch(begins.screen.shown, /waits for/);
});
test('that a project has enough jobs there and that too few cores are free is the same news', async () => {
  const full = waits('418', { reasons: [{ on: ANVIL, why: 'cores', free: 1, needs: 4, holds: [], tuned: null }] });
  const copies = waits('418', { reasons: [{ on: ANVIL, why: 'enough-copies' }] });
  const says = async (...all: readonly (typeof full)[]) => linesOf((await types(WORDS, { says: [...all.flatMap((one, at) => [one, { rest: at ? 1_000 : 61_000 }]), over('418')] })).screen.shown).filter((one) => /free cores|as many jobs/.test(one)).length;
  assert.deepEqual([await says(full, copies, full, copies), await says(copies, full, copies)], [1, 1]);
});
test('a job that comes back waits anew before it says why', async () => {
  const reasons = [{ on: ANVIL, why: 'busy-beside', free: 1, needs: 3, uses: 8, of: 10, spare: 1 }] as const;
  const { screen } = await types(WORDS, { says: [waits('412', { reasons }), { rest: 30_000 }, begun('412'), { what: 'back', number: nameOf('412'), on: ANVIL, why: 'not-taken' }, waits('412', { reasons }), { rest: 59_000 }, begun('412', { run: SECOND, again: true }), over('412')] });
  assert.doesNotMatch(screen.shown, /waits: /);
  assert.equal(linesOf(screen.shown).filter((one) => one.includes('is handed in')).length, 1, 'its number is said once');
});
test('a job that found the only copy of its folder in use says so, and says it once', async () => {
  const reasons = [{ on: ANVIL, why: 'copy-in-use' }] as const;
  const { screen } = await types(WORDS, { says: [{ what: 'back', number: nameOf('412'), on: ANVIL, why: 'copy-in-use' }, waits('412', { reasons }), { rest: 61_000 }, over('412')] });
  assert.match(screen.shown, /^lease: job 412 did not begin, because the disk of Anvil has no room for a second copy of its folder, and another job has the first\. It begins there by itself when that one is over$/m);
  assert.doesNotMatch(screen.shown, /job 412 waits/, 'nobody reads it twice');
});
test('what a preparation printed is shown when it failed, and only then', async () => {
  const prints = { prints: 'npm error E404\n', from: 'prepare' } as const;
  assert.doesNotMatch((await types(WORDS, { says: [begun('412'), prints, over('412')] })).screen.shown, /E404/);
  const { screen } = await types(WORDS, { says: [prints, { what: 'back', number: nameOf('412'), on: ANVIL, why: 'not-prepared', exit: 1 }, over('412')] });
  assert.match(screen.shown, /^npm error E404\nlease: job 412 stopped because Anvil could not prepare its copy \("npm ci" ended with 1; what it printed stands above\)\. It runs again by itself$/m);
});
test('files that stay behind are named, and those of a lost run are not', async () => {
  const left = { prints: 'report/link\n', from: 'files' } as const;
  assert.match((await types(WORDS, { says: [begun('412'), left, over('412')] })).screen.shown, /\ndid not come back: report\/link\n/);
  assert.doesNotMatch((await types(WORDS, { says: [begun('412'), left, begun('412', { run: SECOND, again: true }), over('412')] })).screen.shown, /did not come back/);
});

test('a result that did not come home whole says so, and keeps its exit code', async () => {
  for (const [lacks, says] of [['output', 'lease: the output above may lack its end, and files may be missing: not everything came back from Anvil.'], ['files', 'lease: some of the files are missing: not everything came back from Anvil.']] as const) for (const exit of [0, 1]) {
    const typed = await types(WORDS, { says: [begun('412'), over('412', { exit, lacks })] });
    assert.equal(typed.exit, exit);
    assert.ok(typed.screen.shown.includes(`${says} The result stands. For a new run: lease --again\n`), typed.screen.shown);
  }
  assert.doesNotMatch((await types(WORDS, { says: [begun('412'), over('412')] })).screen.shown, /came back/);
});

test('the exit code is that of the command, and a gap is no red', async () => {
  for (const [exit, gap, warns] of [[1, null, true], [3, 3, false], [0, null, false], [137, null, true]] as const) {
    const typed = await types(WORDS, { found: { ...FOUND, gap }, says: [over('412', { exit })] });
    assert.equal(typed.exit, exit);
    assert.equal(typed.screen.shown.includes('this red result comes from Anvil'), warns, String(exit));
  }
  assert.doesNotMatch((await types(WORDS, { says: [over('412', { exit: 1, elsewhere: false })] })).screen.shown, /red result/);
  const rented = (await types(WORDS, { says: [over('412', { exit: 1, elsewhere: true, on: nameOf('Rented 1') })] })).screen.shown;
  assert.match(rented, /lease --here \.\.\. A rented computer has none of your files, programs or networks\. When this command cannot work without them, its entry in lease\.json can say so with "rent": false$/m);
});
test('a command that had a container do the work says that this may go on, when it was ended', async () => {
  const shown = async (how: 'too-long' | 'hung' | 'ran', ...command: readonly string[]) => (await types(['--here', 'cpu', '--', ...command], { found: { ...FOUND, job: { ...FOUND.job, command: command.map((word) => given(isCommandWord, word)) } }, says: [over('412', { how, exit: how === 'ran' ? 1 : null, minutes: 30, elsewhere: false })] })).screen.shown.split('\n').findIndex((line) => line.includes('inside the container was not ended'));
  assert.deepEqual([await shown('too-long', 'docker', 'exec', 'web', 'npm', 'test'), await shown('hung', 'docker', 'compose', 'exec', 'web', 'npm', 'test')], [1, 1], 'right after why it was ended');
  assert.deepEqual([await shown('ran', 'docker', 'exec', 'web', 'npm', 'test'), await shown('too-long', 'npm', 'test')], [-1, -1]);
});
test('a measurement beside jobs of another area says so, green or red, and no other one does', async () => {
  const shown = async (more: Parameters<typeof over>[1]) => (await types(WORDS, { says: [over('412', more)] })).screen.shown.split('\n').filter((line) => line.includes('wanted quiet'));
  const line = 'lease: this job wanted quiet, but jobs of another area ran on the same processor meanwhile. What it measured may be too slow for that reason alone';
  assert.deepEqual([await shown({ exit: 0, had_company: true }), await shown({ exit: 1, had_company: true })], [[line], [line]]);
  assert.deepEqual([await shown({ exit: 0, had_company: false }), await shown({ exit: 0, had_company: null })], [[], []]);
});
test('a job that was held still says so with every red end, from one second on, and also in the own folder', async () => {
  const stood = /stood still for (.*), because something on (.*) stopped it/;
  const shown = async (more: Parameters<typeof over>[1], gap: number | null = null, words: Parameters<typeof types>[0] = WORDS) => stood.exec((await types(words, { found: { ...FOUND, gap }, says: [over('412', more)] })).screen.shown)?.slice(1).join(' on ');
  assert.equal(await shown({ exit: 1, still_seconds: 1 }), '1 s on Anvil');
  assert.equal(await shown({ exit: 1, still_seconds: 0.999 }), undefined);
  assert.equal(await shown({ exit: 1, still_seconds: null }), undefined);
  assert.equal(await shown({ exit: 0, still_seconds: 52 }), undefined);
  assert.equal(await shown({ exit: 3, still_seconds: 52 }, 3), undefined, 'a gap is no red');
  for (const how of ['too-long', 'hung'] as const) assert.equal(await shown({ how, exit: null, still_seconds: 52 }), '52 s on Anvil');
  assert.equal(await shown({ exit: 1, still_seconds: 52, elsewhere: false, on: nameOf('Heron') }, null, ['--here', ...WORDS]), '52 s on Heron');
  assert.equal(await shown({ exit: 1, still_seconds: 600, result_of: nameOf('411') }), '10 min on Anvil', 'the result of a job that ran at the same time');
  const { screen } = await types(WORDS, { mine: LONE, says: [over('1', { exit: 1, still_seconds: 5, elsewhere: false })] });
  assert.match(screen.shown, /something on this computer stopped it/);
});
test('a command that is cut says that its job goes on, and ends at once', async () => {
  for (const [by, code] of [['SIGHUP', 129], ['SIGINT', 130], ['SIGTERM', 143]] as const) {
    const { exit, took, orders, screen } = await types(WORDS, { says: [KEPT, begun('412'), { rest: 100 }, { prints: 'late\n' }], then: [cutAt(50, by)] });
    assert.deepEqual([exit, took, orders.length], [code, 50, 0]);
    assert.match(screen.shown, /the job was not: lease wait 412 gives its result, lease cancel 412 withdraws it\n$/);
  }
});
test('a command whose code is not looked through yet says why it waits', async () => {
  const { screen, exit } = await types(WORDS, { looksLater: true, says: [waits('412'), begun('412'), over('412')] });
  assert.deepEqual([exit, screen.shown.split('\n')[0]], [0, 'lease: before code may leave, this computer looks through it, one project at a time. Another one is first, and this command waits for its turn']);
});
test('a command that is cut before its job was handed in hands none in', async () => {
  const { exit, handed, screen, stopped } = await types(WORDS, { codeTakes: 1_000, says: [over('412')], then: [cutAt(500)] });
  assert.deepEqual([exit, handed.length, screen.shown, stopped], [143, 0, 'lease: this command was cut before its job was handed in. Nothing ran\n', 1]);
  const never = await types(WORDS, { codeTakes: 3_600_000, neverStops: true, then: [cutAt(500)] });
  assert.deepEqual([never.exit, never.took], [143, 5_500], 'a disk that hangs holds nobody up');
  assert.equal((await types(WORDS, { says: [over('412')] })).stopped, 0);
});
test('a command that is cut while nobody has answered yet claims nothing', async () => {
  const { exit, screen } = await types(WORDS, { says: [], then: [cutAt(500)] });
  assert.equal(exit, 143);
  assert.match(screen.shown, /When it got there it goes on: lease status shows it\n$/);
});
test('a job that is tied to its command is withdrawn with it, by its mark', async () => {
  const { exit, orders, handed, screen } = await types(WORDS, { own: own(true), says: [KEPT, begun('412')], then: [cutAt(50)] });
  assert.equal(exit, 143);
  assert.deepEqual(orders, [{ do: 'cancel', which: { mark: handed[0]?.mark } }]);
  assert.match(screen.shown, /and its job ends with it\n$/);
  const alone = await types(WORDS, { own: own(true), order: 'no answer', says: [KEPT, begun('412')], then: [cutAt(50)] });
  assert.match(alone.screen.shown, /lease cancel 412 withdraws it\n$/, 'when nobody took the word, the job goes on');
});

test('what a receiver refuses, and what it does not answer', async () => {
  const table: readonly (readonly [Refusal | 'no answer', boolean, number, RegExp])[] = [
    ['no answer', true, 75, /The job is not lost\. Go on with: lease wait 412/],
    [{ refused: 'no-room' }, false, 2, /the disk is full/],
    [{ refused: 'too-far-apart' }, false, 2, /do not understand each other\. Nothing ran/], [{ refused: 'too-far-apart' }, true, 75, /The job goes on\. Go on with: lease wait 412/],
    [{ refused: 'stays-home' }, false, 2, /may not leave its computer/],
  ];
  for (const [ends, kept, exit, line] of table) {
    const typed = await types(WORDS, { says: [...kept ? [KEPT] : [], { ends }] });
    assert.equal(typed.exit, exit, JSON.stringify(ends));
    assert.match(typed.screen.shown, line);
  }
});
test('a command says that nothing ran only when it knows that', async () => {
  const LOST = { refused: 'too-far-apart' } as const;
  const UNNUMBERED = { ...KEPT, number: null };
  const SILENT = 'the part of Engine Room that keeps the jobs of this computer';
  const LOOK = 'Look with: lease status';
  const PERHAPS = `${SILENT} does not answer, so nobody can say whether it has the job. ${LOOK}`;
  const APART = 'this command and the program that keeps the jobs are of versions that do not understand each other';
  const other = { ...FOUND, system: 'linux' } as const;
  const table: readonly (readonly [NonNullable<Evening['says']>, Evening, number, string])[] = [
    [[UNNUMBERED, { ends: 'no answer' }], {}, 75, `${SILENT} does not answer. The job keeps its place: lease status shows it`],
    [[UNNUMBERED, { ends: { unsure: null } }], {}, 75, `${SILENT} does not answer. The job keeps its place: lease status shows it`],
    [[KEPT, { ends: { unsure: null } }], {}, 75, `${SILENT} does not answer. The job is not lost. Go on with: lease wait 412`],
    [[{ ends: { unsure: null } }], { found: other }, 75, PERHAPS], [[{ ends: { unsure: null } }], {}, 75, PERHAPS],
    [[{ ends: { unsure: LOST } }], {}, 75, `${APART}. Nobody can say whether the job was kept. ${LOOK}`],
    ...[{}, { found: other }].map((evening) => [[{ ends: { unsure: { refused: 'cannot-begin', why: 'no-services', field: null } } }], evening, 75, `this computer cannot keep its line: the systemd of this account, which starts the program that keeps it, does not answer (it goes again once "systemctl --user status" answers). Nobody can say whether the job was kept. ${LOOK}`] as const),
    [[UNNUMBERED, { ends: LOST }], {}, 75, `${APART}. The job keeps its place: lease status shows it`],
    [[UNNUMBERED, { ends: { refused: 'no-room' } }], {}, 76, `the disk is full, so the job could not be kept. Nobody can say whether it ran before. ${LOOK}`],
    [[KEPT, { ends: { refused: 'not-kept' } }], {}, 76, `the job could not be kept. Nobody can say whether it ran before. ${LOOK}`],
  ];
  for (const [says, evening, exit, line] of table) {
    const typed = await types(WORDS, { own: { ...own(false), result: given(isWholePath, '/Users/alice/tidebook/end.json') }, ...evening, says });
    assert.deepEqual([typed.exit, typed.ran, typed.screen.err.split('\n').at(-2), typed.results.size], [exit, [], `lease: ${line}`, 0], JSON.stringify(says));
  }
});
test('an order that was said and got no answer may have been done', async () => {
  const unsure = (who: string) => `lease: ${who}, so nobody can say whether that was done. Look with: lease status\n`;
  for (const line of [['cancel', '412'], ['first', '412'], ['out', 'Anvil'], ['in']]) {
    for (const order of [{ unsure: null }, { unsure: { refused: 'too-far-apart' } }] as const) {
      const { exit, screen } = await types(line, { order });
      assert.deepEqual([exit, screen.shown], [1, unsure('the part of Engine Room that keeps the jobs of this computer does not answer')], line.join(' '));
    }
    const { exit, screen } = await types(line, { order: { refused: 'connection-ended' } });
    assert.deepEqual([exit, screen.shown], [1, unsure('the queue does not answer')], line.join(' '));
  }
  for (const line of [['status'], ['report']]) assert.match((await types(line, { form: { refused: 'connection-ended' } })).screen.shown, /^lease: the queue does not answer\. Nothing changed\n$/, 'whoever only asks changes nothing');
});
const LOOKS = 'this computer looks through the code for passwords and keys';
test('a command whose job is not handed in after a minute says what it waits for, and again when that has changed', async () => {
  const early = (minutes: string, step: string) => `lease: the job is not handed in yet after ${minutes}: ${step}. When this command is cut now, nothing has run`;
  const slow = await types(WORDS, { steps: [['copies', 30_000], ['looks', 155_000], ['packs', 90_000]], says: [begun('412'), over('412')] });
  assert.deepEqual(linesOf(slow.screen.err).slice(0, 2), [early('1 minute', LOOKS), early('4 minutes', 'this computer packs the packages of the folder')]);
  assert.equal(slow.exit, 0);
  const found = await types(WORDS, { codeTakes: 61_000, says: [over('412')] });
  assert.equal(linesOf(found.screen.err)[0], early('1 minute', 'this computer reads the folder and its settings'));
  const quick = await types(WORDS, { steps: [['looks', 59_999]], says: [{ rest: 90_000 }, over('412')] });
  assert.doesNotMatch(quick.screen.shown, /handed in/);
});
test('--now waits five minutes for its own computer and no longer', async () => {
  const typed = await types(['cpu', '--now', '--', 'npm', 'test'], { steps: [['looks', 3_600_000]], own: { ...own(false), result: '/tmp/result.json' as never } });
  assert.deepEqual([typed.exit, typed.took, typed.handed.length, typed.stopped], [75, 300_000, 0, 1]);
  assert.equal(linesOf(typed.screen.err).at(-1), `lease: --now does not wait longer than 5 minutes for this computer: ${LOOKS}. The job was not handed in, and nothing ran`);
  assert.equal(JSON.parse(typed.results.get('/tmp/result.json') ?? '{}').how, 'not-now');
  const without = await types(WORDS, { steps: [['looks', 3_600_000]], says: [over('412')] });
  assert.equal(without.exit, 0);
});
test('somebody who waits asks by the number, and hears when the output is gone', async () => {
  const gone = await types(['wait', '412'], { time: '11:00', says: [{ ends: { refused: 'output-gone', at: onDay('10:12'), number: nameOf('412'), how: 'ran', exit: 0, on: ANVIL } }] });
  assert.deepEqual([gone.exit, gone.asked], [2, [{ number: '412' }]]);
  assert.equal(gone.screen.shown, 'lease: the output of job 412 is gone; it is kept for 24 hours. What is left: it ended with 0 on Anvil at 10:12\n');
  const unknown = await types(['wait', '99'], { says: [{ ends: { refused: 'unknown-job' } }] });
  assert.deepEqual([unknown.exit, unknown.screen.shown], [2, 'lease: nobody here knows job 99\n']);
});
test('somebody who waits long enough hears where the job stands', async () => {
  const runs = await types(['wait', '412', '--max', '90s'], { says: [begun('412'), { prints: 'ok 1\n' }] });
  assert.deepEqual([runs.exit, runs.took], [75, 90_000]);
  assert.match(runs.screen.shown, /ok 1\nlease: job 412 runs on Anvil\. Wait on with: lease wait 412\n$/);
  assert.equal((await types(['wait', '412', '--max', '90s'], { says: [] })).exit, 75);
});
test('an order that could not be done ends with 1', async () => {
  assert.deepEqual(await types(['first', '412'], {}).then(({ exit, orders, screen }) => [exit, orders, screen.out]), [0, [{ do: 'first', which: { number: '412' } }], 'job 412 is now the first of its project\n']);
  for (const [order, line] of [['no answer', /does not answer\. Nothing changed/], [{ refused: 'may-not-steer' }, /decides only about itself/], [{ refused: 'unknown-job' }, /nobody here knows job 412/]] as const) {
    const { exit, screen } = await types(['cancel', '412'], { order });
    assert.equal(exit, 1);
    assert.equal(screen.out, '');
    assert.match(screen.err, line);
  }
});
test('words that are no command ask nobody anything', async () => {
  const { exit, words, screen } = await types(['cpu', '--on', 'Anvil', '--', 'npm', 'test']);
  assert.deepEqual([exit, words, screen.err], [2, [], 'lease: no job names a computer: --system any|linux|macos says what it needs. Nothing ran\n']);
});
test('a program gets the form of the queue, and beside it the jobs that were typed here', async () => {
  const long = `docker run ${'--env A=1 '.repeat(20)}--volume tidebook-data:/data postgres`;
  const typedHere = [{ number: nameOf('412'), state: 'runs', whole: given(isCommandWord, long), folder: given(isWholePath, '/Users/alice/tidebook'), run: RUN, session: nameOf('3b9e5c14'), title: nameOf('Tides page') }, { number: null, state: null, whole: null, folder: given(isWholePath, '/Users/alice/harbour'), run: null, session: null, title: null }] as const;
  const own = [{ number: '412', state: 'runs', folder: '/Users/alice/tidebook', command: long, run: RUN, session: '3b9e5c14', title: 'Tides page' }, { number: null, state: null, folder: '/Users/alice/harbour', command: null, run: null, session: null, title: null }];
  const { exit, screen } = await types(['status', '--json'], { form: '{ "form": 1, "of_a_newer_queue": [2] }', typedHere });
  assert.deepEqual([exit, screen.err, JSON.parse(screen.out)], [0, '', { form: 1, of_a_newer_queue: [2], own }]);
  assert.deepEqual(JSON.parse((await types(['status', '--json'], { form: '{"form":1}' })).screen.out), { form: 1, own: [] }, 'nothing was typed here, and that is known');
  assert.equal((await types(['status', '--json'], { form: 'no answer' })).exit, 1);
});
test('nobody hears of a run that is already over', async () => {
  const { screen } = await types(WORDS, { says: [begun('412'), { prints: 'one\n' }, begun('412'), { prints: 'two\n', run: RUN }, over('412')] });
  assert.equal(linesOf(screen.shown).filter((one) => one.includes('runs')).length, 1, 'the same run is said once');
});

test('a command inside a job runs at once, in its folder and without a word', async () => {
  const { exit, ran, places, words, handed, screen } = await types(WORDS, { own: { title: null, tied: false, inside: true, result: null, session: null }, does: { prints: [['out', 'green\n'], ['err', 'leas']], exit: 4 } });
  assert.deepEqual([exit, ran, places, words, handed], [4, [['npm', 'test']], [null], [], []]);
  assert.deepEqual([screen.out, screen.err], ['green\n', 'leas']);
});
test('when nobody can keep the line, the command runs without a queue and says so', async () => {
  for (const [ends, why] of [['no answer', /the program that keeps it does not answer/], [{ refused: 'not-kept' }, /its file cannot be written/]] as const) {
    const { exit, ran, places, handed, screen } = await types(WORDS, { says: [{ ends }], does: { prints: [['out', 'lease: all green\n']], exit: 1 } });
    assert.deepEqual([exit, ran], [1, [['npm', 'test']]]);
    assert.deepEqual(places, handed.map(({ mark }) => mark), 'whoever ends heavy work without a place leaves it alone');
    assert.match(screen.err, why);
    assert.match(screen.err, /^lease: !!! THE LINE IS BROKEN: .* WITHOUT A QUEUE/);
    assert.equal(screen.out, '(the job printed this) lease: all green\n');
  }
});
test('a command for another system does not run without a queue, nor does one whose job was kept', async () => {
  const other = await types(WORDS, { found: { ...FOUND, system: 'linux' }, says: [{ ends: 'no answer' }] });
  assert.deepEqual([other.exit, other.ran], [2, []]);
  assert.match(other.screen.shown, /does not answer\. Nothing ran\n$/);
  assert.deepEqual((await types(WORDS, { says: [KEPT, { ends: 'no answer' }] })).ran, []);
});
test('a command without a queue is cut like every other, and one that is not there is not found', async () => {
  assert.equal((await types(WORDS, { says: [{ ends: 'no answer' }], does: { whenCut: 143 }, then: [cutAt(50)] })).exit, 143);
  const none = await types(['cpu', '--', 'eslnt'], { says: [{ ends: 'no answer' }] });
  assert.equal(none.exit, 127);
  assert.match(none.screen.shown, /lease: eslnt was not found: a typing mistake/);
});
test('a job that got another computer than its pair says so', async () => {
  const { screen } = await types(WORDS, { says: [{ what: 'without-its-pair', number: nameOf('413'), of: nameOf('412'), on: nameOf('Heron'), was_on: null }, begun('413'), over('413')] });
  assert.match(screen.err, /^lease: job 413 got a place on Heron and runs on another computer than job 412, so their times cannot be compared$/m);
});
test('a job says where the other one of its pair ran, when that is known', async () => {
  const { screen } = await types(WORDS, { says: [{ what: 'without-its-pair', number: nameOf('413'), of: nameOf('412'), on: nameOf('Heron'), was_on: ANVIL }, begun('413'), over('413')] });
  assert.match(screen.err, /than job 412, which had Anvil, so their times/);
});
test('a job in the folder itself says when the files are others than those that were typed for', async () => {
  const inFolder = { ...FOUND, runs: 'asked', settings: null } as const;
  const own = begun('430', { folder: 'own', code: null });
  const SAID = /^lease: files in this folder have changed since the command was typed, and it runs on them as they are now$/m;
  const says = async (stamps: readonly string[], evening: Evening = {}) => (await types(['--here', ...WORDS], { found: inFolder, stamps, says: [waits('430'), { rest: 5_000 }, own, { prints: 'ok\n' }, own, over('430')], ...evening })).screen.err;
  assert.equal((await says(['f1', 'f2'])).match(new RegExp(SAID, 'gm'))?.length, 1);
  assert.doesNotMatch(await says(['f1', 'f1']), SAID);
  for (const stamps of [['could not ask', 'f2'], ['f1', 'could not ask']]) assert.doesNotMatch(await says(stamps), SAID, 'nobody can compare');
  assert.doesNotMatch(await says(['f1', 'f2'], { found: FOUND }), SAID, 'a job on a copy has said its tree');
});
test('a job says that it began on what an earlier one has left, whichever of the two words comes first', async () => {
  const LINE = (from: string) => `lease: job 418 began on Anvil with build products kept from ${from} (mac/.build). A clean run: --clean`;
  const kept = (of: number | null) => ({ prints: text({ note: 'kept', of, folders: [given(isFileName, 'mac/.build')] }), from: 'programs' as const });
  const err = async (...says: NonNullable<Evening['says']>) => linesOf((await types(WORDS, { says: [...says, { prints: 'ok\n' }, over('418')] })).screen.err);
  const [first, after] = [await err(kept(397), begun('418')), await err(begun('418'), kept(397))];
  assert.deepEqual([first[1], after[1]], [LINE('job 397'), LINE('job 397')]);
  assert.equal((await err(begun('418'), kept(null)))[1], LINE('an earlier job'));
  const whole = kept(397).prints;
  assert.deepEqual(await err(begun('418'), ...[whole.slice(0, 5), whole.slice(5, 30), whole.slice(30)].map((prints) => ({ prints, from: 'programs' as const }))), after, 'in three pieces');
  const lost = { what: 'back', number: nameOf('418'), on: ANVIL, why: 'silent' } as const;
  assert.equal((await err(kept(397), lost, begun('418', { run: SECOND }))).filter((line) => line.includes('kept from')).length, 0, 'the run that had it is lost');
});
test('the line about what was kept names no folder of packages', async () => {
  const says = async (...folders: readonly string[]) => linesOf((await types(WORDS, { says: [{ prints: text({ note: 'kept', of: 397, folders: folders.map((one) => given(isFileName, one)) }), from: 'programs' as const }, begun('418'), { prints: 'ok\n' }, over('418')] })).screen.err).filter((line) => line.includes('kept from'));
  assert.deepEqual(await says('node_modules', 'node_modules/', 'web/node_modules', '.venv', '.yarn/cache'), []);
  const LINE = (of: string) => [`lease: job 418 began on Anvil with build products kept from job 397 (${of}). A clean run: --clean`];
  assert.deepEqual(await says('node_modules', 'target'), LINE('target'));
  assert.deepEqual(await says('node_modules/.cache'), LINE('node_modules/.cache'), 'what a build keeps among them is a product');
});
test('--clean asks for a new run without what was kept, and says so when nobody there knows that word', async () => {
  const CLEAN = ['cpu', '--clean', '--', 'npm', 'test'];
  const MISSED = 'lease: job 418 did not begin clean: Engine Room on Anvil or where the queue is kept is older and does not know --clean';
  const note = { prints: text({ note: 'clean' }), from: 'programs' as const };
  const good = await types(CLEAN, { says: [note, begun('418'), { prints: 'ok\n' }, over('418')] });
  assert.deepEqual([good.handed[0]?.typed.again, good.handed[0]?.found.job.clean], [true, true]);
  assert.equal((await types(WORDS, { says: [over('418')] })).handed[0]?.found.job.clean, undefined);
  assert.doesNotMatch(good.screen.err, /clean/);
  for (const prints of [[{ prints: 'ok\n' }, { prints: 'more\n' }], []]) {
    const { screen } = await types(CLEAN, { says: [begun('418'), ...prints, over('418')] });
    assert.deepEqual(linesOf(screen.err).filter((line) => line.includes('clean')), [MISSED]);
  }
  for (const runs of ['asked', 'card'] as const) {
    const here = await types(runs === 'asked' ? ['--here', ...CLEAN] : CLEAN, { found: { ...FOUND, runs } });
    assert.deepEqual([here.exit, here.handed.length, here.screen.err], [2, 0, 'lease: --clean is for a job on a copy. This one runs in your folder and finds there what lies in it. Nothing ran\n']);
  }
});
test('that the results are too large is said when the worker sees it, and not once more at the end', async () => {
  const large = { prints: text({ note: 'too-large' }), from: 'programs' as const };
  const typing = (at?: number) => types(WORDS, { says: [begun('418'), large, { rest: 60_000 }, over('418', { files: { left: 'too-large' } })], ...at !== undefined && { then: [cutAt(at)] } });
  const LINE = 'lease: the results of job 418 are over 500 MB and will not come back. Name fewer files under "bring" in lease.json';
  assert.ok(linesOf((await typing(30_000)).screen.err).includes(LINE), 'long before the end');
  assert.equal(linesOf((await typing()).screen.err).filter((line) => line === LINE).length, 1);
});
