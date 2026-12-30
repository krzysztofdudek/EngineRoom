// The guard on an invented account: what it ends, how, and what it leaves alone.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedHeavy } from '../../../sim/ports/guard/heavy.ts';
import { clockOf } from '../../../sim/ports/shared/clock.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes } from '../../../sim/things/passing.ts';
import { guard, type How, type Kept, type Seen } from '../../../src/guard/offers.ts';
import { isMeant } from '../../../src/shared/domain/named.ts';

const FOLDER = '/home/alice/tidebook';
const CLAUDE = 10;
const one = (number: number, parent: number, words: string, more: Partial<Seen> = {}): Seen => ({ number, start: number * 100, parent, words: words.split(' '), folder: FOLDER, own: 0, gone: 0, job: false, ...more });
/** An agent with a shell in which something runs. The guard has looked before that began. */
async function beside(programs: readonly Seen[], { how = 'on', named = [], stays, full = false, first = false, agent = 'claude', breaks = 0, hears = true, above = [], its = {} }: { above?: readonly Seen[]; its?: Partial<Seen>; hears?: boolean; how?: How; named?: readonly string[]; stays?: (one: Seen) => boolean; full?: boolean; first?: boolean; agent?: string; breaks?: number } = {}) {
  const clock = inventedClock();
  const all = [...above, one(CLAUDE, above.at(-1)?.number ?? 1, agent, its), one(11, CLAUDE, '/bin/zsh -c text', { apart: true })];
  const { heavy, said, asked, forced } = inventedHeavy(all, stays, hears);
  if (first) all.push(...programs);
  const [asks, rows, faults]: [string[], Kept[], unknown[]] = [[], [], []];
  const it = guard({
    heavy, clock: clockOf(clock), kept: { form: 1, how, noted: [] }, async keeps(what) { if (full) return false; rows.push(what); return true; },
    async isNamed(_folder, words) { if (breaks-- > 0) throw new Error('broken'); asks.push(words.join(' ')); return named.some((its) => isMeant(its, words)); }, fault: (error) => faults.push(error), system: 'linux', says: ({ words }) => `ended: ${words.join(' ')}`,
  });
  await passes(clock, 100);
  if (!first) all.push(...programs);
  const uses = (number: number, seconds: number, field: 'own' | 'gone' = 'own') => { const at = all.findIndex((its) => its.number === number); if (at >= 0) all[at] = { ...all[at] as Seen, [field]: seconds * 1_000 }; };
  return { clock, all, it, said, asked, forced, asks, rows, faults, uses, left: () => all.map(({ number }) => number) };
}
const HEAVY = { own: 61_000 };

test('a test run ends after a minute of processor time, as a tree, and says so', async () => {
  const its = await beside([one(12, 11, 'npm test'), one(13, 12, 'sh -c text'), one(14, 13, 'node --test'), one(15, 14, 'node a.test.ts')]);
  its.uses(14, 20, 'gone');
  its.uses(15, 39);
  await passes(its.clock, 20_000);
  assert.deepEqual([its.asked, its.said], [[], []], 'not a second too early');
  its.uses(12, 1);
  await passes(its.clock, 5_000);
  assert.deepEqual([its.asked, its.said, its.left()], [[12, 13, 14, 15], ['ended: npm test'], [CLAUDE, 11]]);
  assert.deepEqual(its.it.now().noted.map(({ words, seconds, ended, folder, system }) => ({ words, seconds, ended, folder, system })), [{ words: ['npm', 'test'], seconds: 60, ended: true, folder: FOLDER, system: 'linux' }]);
  await passes(its.clock, 60_000);
  assert.equal(its.rows.length, 1);
});
test('it leaves alone what is no run of an agent', async () => {
  for (const [what, programs] of Object.entries({
    'a person typed it': [one(20, 1, 'bash'), one(21, 20, 'npm test', HEAVY)],
    'it lost its parents': [one(21, 1, 'npm test', HEAVY)],
    'Git runs it': [one(12, 11, 'git commit'), one(13, 12, 'sh .git/hooks/pre-commit'), one(14, 13, 'npm test', HEAVY)],
    'it is a job': [one(12, 11, 'npm test', { ...HEAVY, job: true })],
    'the command of a job runs it': [one(12, 11, '/engine/node /engine/src/programs/command.ts cpu'), one(13, 12, 'npm test', HEAVY)],
    'another program has started it': [one(12, 11, 'node test/planted.mjs', HEAVY), one(13, 12, 'node --test', HEAVY)],
    'it watches': [one(12, 11, 'npm test'), one(13, 12, 'node vitest --watch', HEAVY)],
    'it is one test file': [one(12, 11, 'node --test a.test.ts', HEAVY), one(13, 12, 'node --test b c', HEAVY)],
    'it is no run': [one(12, 11, 'node server.ts', HEAVY)],
  })) {
    const its = await beside(programs);
    await passes(its.clock, 60_000);
    assert.deepEqual([its.asked, its.forced, its.said, its.rows], [[], [], [], []], what);
  }
});
test('what the settings of the project name is a run, and they are asked once and only when it is heavy', async () => {
  const its = await beside([one(12, 11, 'node test/run.mjs --all'), one(13, 11, 'node server.ts', HEAVY)], { named: ['node test/run.mjs --all'] });
  await passes(its.clock, 30_000);
  assert.deepEqual([its.asks, its.asked], [['/bin/zsh -c text', 'node server.ts'], []]);
  its.uses(12, 70);
  await passes(its.clock, 30_000);
  assert.deepEqual([its.asks, its.asked, its.it.now().noted[0]?.system], [['/bin/zsh -c text', 'node server.ts', 'node test/run.mjs --all'], [12], null]);
});
test('a job inside a run is not touched, and its time does not count', async () => {
  const its = await beside([one(12, 11, 'npm test', { own: 5_000 }), one(13, 12, '/bin/sh /home/alice/.local/bin/lease cpu'), one(14, 13, 'node --test', HEAVY)]);
  await passes(its.clock, 10_000);
  its.all.splice(its.all.findIndex(({ number }) => number === 13), 2);
  its.uses(12, 61, 'gone');
  await passes(its.clock, 10_000);
  assert.deepEqual(its.asked, []);
  its.uses(12, 60);
  await passes(its.clock, 5_000);
  assert.deepEqual(its.asked, [12]);
});
test('what has a session of its own counts for the run that started it, and goes on when that ends', async () => {
  const its = await beside([one(12, 11, 'npm test', { own: 4_000 }), one(13, 12, 'chrome --headless', { own: 20_000, apart: true }), one(14, 13, 'chrome --type=renderer', { own: 35_000 }), one(15, 12, 'node a.ts')], { stays: ({ number }) => number === 12 });
  await passes(its.clock, 20_000);
  assert.deepEqual(its.asked, [], '59 seconds are not too many');
  its.uses(14, 36);
  await passes(its.clock, 60_000);
  assert.deepEqual([its.asked, its.forced, its.left(), its.said], [[12, 15], [12], [CLAUDE, 11, 13, 14], ['ended: npm test']]);
});
test('what had a session of its own and has ended still counts for the run', async () => {
  const its = await beside([one(12, 11, 'npm test'), one(13, 12, 'chrome --headless', { own: 40_000, apart: true })]);
  await passes(its.clock, 10_000);
  its.all.splice(its.all.findIndex(({ number }) => number === 13), 1);
  its.uses(12, 40, 'gone');
  await passes(its.clock, 10_000);
  assert.deepEqual(its.asked, []);
  its.uses(12, 21);
  await passes(its.clock, 5_000);
  assert.deepEqual(its.asked, [12]);
});
test('a shell of the task starts a server beside a run: only the run ends', async () => {
  const its = await beside([one(12, 11, 'npm test'), one(13, 12, 'sh -c text'), one(14, 13, 'node vite dev', HEAVY), one(15, 13, 'node playwright test', { own: 50_000 })]);
  await passes(its.clock, 20_000);
  assert.deepEqual(its.asked, []);
  its.uses(15, 61);
  await passes(its.clock, 10_000);
  assert.deepEqual([its.asked, its.left()], [[15], [CLAUDE, 11, 12, 13, 14]]);
});
test('what a run has left behind counts for no later run, nor does a server that the agent started', async () => {
  const its = await beside([one(12, 11, 'npm test'), one(13, 12, 'node server.ts', { own: 30_000, apart: true }), one(20, 11, 'node server.ts', { ...HEAVY, apart: true })]);
  await passes(its.clock, 10_000);
  its.all.splice(its.all.findIndex(({ number }) => number === 12), 2, one(13, 1, 'node server.ts', { own: 90_000, apart: true }), one(32, 11, 'npm test', { own: 59_000 }));
  await passes(its.clock, 30_000);
  assert.deepEqual([its.asked, its.forced], [[], []]);
  its.uses(32, 60);
  await passes(its.clock, 5_000);
  assert.deepEqual([its.asked, its.left()], [[32], [CLAUDE, 11, 13, 20]]);
});
test('whoever stays is ended by force after five seconds, and what puts something back gets thirty', async () => {
  const its = await beside([one(12, 11, 'npm test', HEAVY), one(13, 12, 'node a.ts'), one(14, 12, 'node b.ts')], { stays: () => true });
  await passes(its.clock, 5_000);
  assert.deepEqual([its.asked, its.forced], [[12, 13, 14], []]);
  its.all.push(one(15, 13, 'git checkout -- a.ts'));
  await passes(its.clock, 6_000);
  assert.deepEqual(its.forced, [14], 'the others wait for what came after');
  await passes(its.clock, 30_000);
  assert.deepEqual([its.forced, its.left()], [[14, 12, 13, 15], [CLAUDE, 11]]);
});
test('what a run starts in a session of its own after it was asked makes it wait, and is not ended itself', async () => {
  const its = await beside([one(12, 11, 'npm test', HEAVY), one(13, 12, 'node a.ts'), one(14, 12, 'chrome --headless', { apart: true })], { stays: () => true });
  await passes(its.clock, 5_000);
  assert.deepEqual([its.asked, its.forced], [[12, 13], []]);
  its.all.push(one(15, 12, 'docker compose down', { apart: true }), one(16, 14, 'chrome --type=renderer'));
  await passes(its.clock, 20_000);
  assert.deepEqual(its.forced, [13], 'whoever waits for it gets longer');
  await passes(its.clock, 15_000);
  assert.deepEqual([its.forced, its.left()], [[13, 12], [CLAUDE, 11, 14, 15, 16]]);
  const browser = await beside([one(12, 11, 'npm test', HEAVY), one(14, 12, 'chrome --headless', { apart: true })], { stays: () => true });
  await passes(browser.clock, 5_000);
  browser.all.push(one(16, 14, 'chrome --type=renderer'));
  await passes(browser.clock, 6_000);
  assert.deepEqual(browser.forced, [12], 'what its browser starts puts nothing back');
});
test('a program that got the number of another one is not ended', async () => {
  const its = await beside([one(12, 11, 'npm test', HEAVY), one(13, 12, 'node a.ts')], { stays: ({ number }) => number === 13 });
  await passes(its.clock, 5_000);
  its.all.splice(its.all.findIndex(({ number }) => number === 13), 1, one(13, 1, 'node a.ts', { start: 9_999 }));
  await passes(its.clock, 60_000);
  assert.deepEqual([its.forced, its.left()], [[], [CLAUDE, 11, 13]]);
});
test('it only says what it would end', async () => {
  const its = await beside([one(12, 11, 'make test', HEAVY), one(13, 12, 'node --test', HEAVY)], { how: 'only-says' });
  await passes(its.clock, 60_000);
  assert.deepEqual([its.asked, its.said, its.it.now().noted.map(({ words, ended }) => [words.join(' '), ended])], [[], [], [['make test', false]]]);
});
test('what ran before it was switched on gets its whole minute, and off is off', async () => {
  const its = await beside([one(12, 11, 'npm test', { own: 500_000 })], { first: true });
  its.uses(12, 559);
  await passes(its.clock, 20_000);
  assert.deepEqual(its.asked, []);
  assert.equal(await its.it.turn(null), 'done');
  its.uses(12, 600);
  await passes(its.clock, 60_000);
  assert.deepEqual([its.asked, its.it.now().how], [[], null]);
  await its.it.turn('on');
  await passes(its.clock, 100);
  its.uses(12, 661);
  await passes(its.clock, 10_000);
  assert.deepEqual(its.asked, [12]);
});
test('it ends nothing that it cannot write down', async () => {
  const its = await beside([one(12, 11, 'npm test', HEAVY)], { full: true });
  await passes(its.clock, 30_000);
  assert.deepEqual([its.asked, its.said, await its.it.turn(null), its.it.now().how], [[], [], 'not kept', 'on']);
});

const HIDDEN = { hidden: true };
/** As on a Mac, where the shells of the system show their environment to nobody. */
const HIDES = [one(12, 11, 'bash test.sh', { ...HEAVY, ...HIDDEN }), one(13, 12, 'cc a.c', HIDDEN)];
const under = (words: string, more: Partial<Seen> = {}) => [one(12, 11, words, { ...HEAVY, ...more })];
const inRun = (words: string, more: Partial<Seen> = {}) => [one(12, 11, 'npm test', HEAVY), one(13, 12, words, more)];
/** A program that the settings name, with what it starts. */
const inHarness = (words: string, more: Partial<Seen> = {}) => [one(12, 11, 'node tools/shots --into out', { own: 4_000 }), one(13, 12, 'chrome --headless', HEAVY), one(14, 12, words, more)];
test('in doubt it ends nothing', async () => {
  type Row = readonly [string, 'ends' | 'leaves', readonly Seen[], Parameters<typeof beside>[1]?];
  const rows: readonly Row[] = [
    ['an agent by its own name', 'ends', under('npm test'), { agent: '/usr/bin/codex' }],
    ['an agent as the entry of its package', 'ends', under('npm test'), { agent: 'node /lib/node_modules/@anthropic-ai/claude-code/cli.js' }],
    ['a folder named like an agent', 'leaves', under('npm test'), { agent: 'node /home/alice/claude-code/build.js' }],
    ['a name that only begins like one', 'leaves', under('npm test'), { agent: 'codexgen' }],
    ['a server below', 'leaves', inRun('node server.js serve')],
    ['a watcher below', 'leaves', inRun('tool -w')],
    ['--continuous below', 'leaves', inRun('tool --continuous')],
    ['--mcp below', 'leaves', inRun('tool --mcp')],
    ['the run itself serves', 'leaves', under('pytest --serve')],
    ['the run itself has a ui', 'leaves', under('vitest run --ui')],
    ['continuous build of Gradle', 'leaves', under('./gradlew -t test')],
    ['a start above', 'leaves', [one(12, 11, 'npm start'), one(13, 12, 'npm test', HEAVY)]],
    ['-t of another tool', 'ends', under('pytest -t tides')],
    ['an option that is off', 'ends', under('jest --watchAll=false')],
    ['a wildcard names a task that stays', 'leaves', under('npm run dev'), { named: ['npm run *'] }],
    ['a wildcard names a task that watches', 'leaves', under('npm run lint -- --watch'), { named: ['npm run *'] }],
    ['a wildcard names a task', 'ends', under('npm run lint'), { named: ['npm run *'] }],
    ['a daemon below, however heavy', 'leaves', [one(12, 11, 'npm test'), one(13, 12, 'java org.gradle.launcher.daemon.bootstrap.GradleDaemon', HEAVY)]],
    ['a daemon below what has a session of its own', 'leaves', [one(12, 11, 'npm test'), one(13, 12, 'node server.ts', { apart: true }), one(14, 13, 'java org.gradle.launcher.daemon.bootstrap.GradleDaemon', HEAVY)]],
    ['an agent with a session of its own below', 'leaves', [one(12, 11, 'npm test'), one(13, 12, 'codex exec text', { ...HEAVY, apart: true }), one(14, 13, 'node a.ts', HEAVY)]],
    ['a job below what has a session of its own', 'leaves', [one(12, 11, 'npm test'), one(13, 12, 'node server.ts', { apart: true }), one(14, 13, '/engine/node /engine/src/programs/command.ts cpu'), one(15, 14, 'node a.ts', HEAVY)]],
    ['a session of its own behind a shell', 'leaves', [one(12, 11, 'bash all.sh'), one(13, 12, 'npm test', { ...HEAVY, apart: true })]],
    ['a harness starts a server', 'ends', inHarness('python3 tools/serve.py 8080')],
    ['a harness starts a server that names no such word', 'ends', inHarness('python3 -m http.server 8080')],
    ['a harness starts a server in a session of its own', 'ends', inHarness('python3 tools/serve.py 8080', { apart: true })],
    ['a harness starts a server by a shell', 'ends', [...inHarness('sh -c text'), one(15, 14, 'node vite dev')]],
    ['a run starts a server by itself', 'ends', inRun('node vite dev').with(0, one(12, 11, 'node playwright test', HEAVY))],
    ['npm runs a harness that starts a server', 'ends', [one(12, 11, 'npm test', HEAVY), one(13, 12, 'sh -c text'), one(14, 13, 'node shots.mjs'), one(15, 14, 'node vite dev')]],
    ['a task becomes a watcher', 'leaves', [one(12, 11, 'npm run test', HEAVY), one(13, 12, 'sh -c text'), one(14, 13, 'node vitest --watch', HEAVY)]],
    ['a task becomes a server by another task', 'leaves', [one(12, 11, 'make test', HEAVY), one(13, 12, 'npm run test'), one(14, 13, 'bash test.sh'), one(15, 14, 'npm run dev', HEAVY)]],
    ['tasks run side by side and watch', 'leaves', [one(12, 11, 'turbo run test', HEAVY), one(13, 12, 'npm run test'), one(14, 13, 'node concurrently a b'), one(15, 14, 'node vitest --watch', HEAVY)]],
    ['Node runs a task that becomes a watcher', 'leaves', [one(12, 11, 'node --run test', HEAVY), one(13, 12, 'sh -c text'), one(14, 13, 'node vitest --watch', HEAVY)]],
    ['Node with options runs a task that becomes a watcher', 'leaves', [one(12, 11, 'npm test', HEAVY), one(13, 12, 'node --env-file .env --run=unit'), one(14, 13, 'node vitest --watch', HEAVY)]],
    ['Node runs a task that becomes a harness', 'ends', [one(12, 11, 'node --run test', HEAVY), one(13, 12, 'node shots.mjs --run test'), one(14, 13, 'node vite dev')]],
    ['wireit becomes a watcher', 'leaves', [one(12, 11, 'npm test', HEAVY), one(13, 12, 'node /tidebook/node_modules/wireit/bin/wireit.js'), one(14, 13, 'node vitest --watch', HEAVY)]],
    ['lerna becomes a watcher', 'leaves', [one(12, 11, 'npm test', HEAVY), one(13, 12, 'node /tidebook/node_modules/lerna/dist/cli.js run test'), one(14, 13, 'npm run test'), one(15, 14, 'node vitest --watch', HEAVY)]],
    ['only the agent shows its environment', 'ends', HIDES],
    ['only the agent shows it, and a shell is between', 'ends', [one(12, 11, 'bash all.sh', HIDDEN), one(13, 12, 'bash test.sh', { ...HEAVY, ...HIDDEN })]],
    ['nothing shows it', 'leaves', HIDES, { its: HIDDEN }],
    ['only one above the agent shows it', 'ends', HIDES, { its: HIDDEN, above: [one(8, 1, 'node server.js'), one(9, 8, 'zsh -l', HIDDEN)] }],
    ['the agent is in a job and shows it', 'leaves', HIDES, { its: { job: true } }],
    ['the agent hides that it is in a job', 'leaves', HIDES, { its: HIDDEN, above: [one(8, 1, 'node a.ts', { job: true }), one(9, 8, 'zsh -l', HIDDEN)] }],
    ['a worker stands above the agent, and shows no job of its own', 'leaves', HIDES, { its: HIDDEN, above: [one(8, 1, '/engine/node /engine/src/programs/worker.ts'), one(9, 8, 'zsh -l', HIDDEN)] }],
    ['one above shows it', 'ends', under('make test', HIDDEN)],
    ['one below shows it', 'ends', [one(12, 11, 'make test', { ...HEAVY, ...HIDDEN }), one(13, 12, 'node a.ts')]],
    ['only a job below shows it', 'leaves', [one(12, 11, 'make test', { ...HEAVY, ...HIDDEN }), one(13, 12, 'node a.ts', { job: true })]],
    ['a job of the queue below, and only the agent shows its environment', 'ends', [one(12, 11, 'make test', { ...HEAVY, ...HIDDEN }), one(13, 12, '/engine/node /engine/src/programs/command.ts cpu'), one(14, 13, 'node a.ts', { job: true })]],
  ];
  for (const [what, then, programs, options] of rows) {
    const its = await beside(programs, { named: ['node tools/shots *'], ...options });
    // The shell of the agent is hidden too where the run is, or it would be the one that shows.
    if (programs.some(({ hidden }) => hidden) && what !== 'one above shows it') its.all[its.all.findIndex(({ number }) => number === 11)] = one(11, CLAUDE, '/bin/zsh -c text', { apart: true, ...HIDDEN });
    await passes(its.clock, 30_000);
    assert.equal(its.asked.length ? 'ends' : 'leaves', then, what);
    assert.ok(!its.asked.includes(13) || then === 'ends', what);
  }
});
test('by force it ends only what still runs the same words, and nothing once it is off', async () => {
  const its = await beside([one(12, 11, 'npm test', HEAVY), one(13, 12, 'node a.ts')], { stays: () => true });
  await passes(its.clock, 5_000);
  assert.deepEqual(its.asked, [12, 13]);
  its.all[its.all.findIndex(({ number }) => number === 13)] = one(13, 12, 'node other.ts');
  await passes(its.clock, 60_000);
  assert.deepEqual([its.asked, its.forced], [[12, 13], [12]]);
  const off = await beside([one(12, 11, 'npm test', HEAVY)], { stays: () => true });
  await passes(off.clock, 5_000);
  await off.it.turn(null);
  await passes(off.clock, 60_000);
  assert.deepEqual([off.asked, off.forced], [[12], []]);
});
test('a fault of its own is told once, and it goes on with the next look', async () => {
  const its = await beside([one(12, 11, 'npm test', { own: 500_000 })], { breaks: 2, first: true });
  its.uses(12, 561);
  await passes(its.clock, 6_000);
  assert.deepEqual([its.faults.length, its.asked], [1, []]);
  await passes(its.clock, 20_000);
  assert.deepEqual([its.faults.length, its.asked], [1, [12]]);
});

/** As Node 24 starts each file of `node --test`, read from /proc; the long list of ciphers is cut. */
const CHILD_OF_NODE_TEST = [
  '/opt/node/bin/node', '--test-coverage-functions=0', '--test-concurrency=0', '--inspect-publish-uid=stderr,http', '--inspect-port=127.0.0.1:9229', '--stack-trace-limit=10', '--report-signal=SIGUSR2', '--test-coverage-lines=0',
  '--secure-heap-min=2', '--test-isolation=process', '--heap-prof-interval=524288', '--cpu-prof-interval=1000', '--v8-pool-size=4', '--trace-event-file-pattern=node_trace.${rotation}.log', '--test-coverage-branches=0', '--watch-kill-signal=SIGTERM',
  '--tls-cipher-list=TLS_AES_256_GCM_SHA384:!aNULL', '--experimental-addon-modules', '--use-largepages=off', '--max-http-header-size=16384', '--test-timeout=0', '--node-snapshot', '--secure-heap=0', '--network-family-autoselection-attempt-timeout=250',
  '--heapsnapshot-near-heap-limit=0', '/home/alice/tidebook/a.test.mjs', '',
];
test('the options that Node hands to each file of tests do not make its run a watcher', async () => {
  const run = (words: string) => [one(12, 11, 'timeout 600 node --test'), one(13, 12, words), one(14, 13, '', { ...HEAVY, words: CHILD_OF_NODE_TEST })];
  for (const [words, asked] of [['node --test', [13, 14]], ['node --test --watch-preserve-output', [13, 14]], ['node --test --watch', []], ['node --test --watch-path=src', []]] as const) {
    const its = await beside(run(words));
    await passes(its.clock, 30_000);
    assert.deepEqual(its.asked, asked, words);
  }
});

test('what could not be said into the output is told to its session, once and within a minute', async () => {
  const its = await beside([one(12, 11, 'npm test', { ...HEAVY, sessions: ['s1'] }), one(13, 11, 'sh -c text', { sessions: ['s2'] }), one(14, 13, 'make test', { ...HEAVY, hidden: true })], { hears: false });
  await passes(its.clock, 5_000);
  const told = (session: string) => its.it.unsaid(session).map(({ words }) => words.join(' '));
  assert.deepEqual([told('s3'), told('s1'), told('s1')], [[], ['npm test'], []]);
  await passes(its.clock, 50_000);
  assert.deepEqual(told('s2'), ['make test'], 'the shell around it has shown the session');
  its.all.push(one(15, 11, 'npm test', { ...HEAVY, sessions: ['s1'] }));
  await passes(its.clock, 70_000);
  assert.deepEqual([told('s1'), its.it.now().noted.length], [[], 3], 'too late for the command that has failed now');
});
test('what an agent ran that another agent has started is told to that one alone', async () => {
  const both = { sessions: ['outer', 'inner'] };
  const its = await beside([
    one(12, 11, 'zsh -c text', { sessions: ['outer'] }), one(13, 12, 'codex exec text', { sessions: ['outer'] }), one(14, 13, 'zsh -c text', both), one(15, 14, 'npm test', { ...HEAVY, ...both }),
    one(22, 11, 'claude -p text', { hidden: true, sessions: [] }), one(23, 22, 'make test', { ...HEAVY, sessions: ['s2'] }),
    one(32, 11, 'zsh -c text', { sessions: ['outer'] }), one(33, 32, 'opencode run text', { hidden: true, sessions: [] }), one(34, 33, 'pytest', { ...HEAVY, sessions: ['outer'] }),
  ], { hears: false });
  await passes(its.clock, 5_000);
  const told = (session: string) => its.it.unsaid(session).map(({ words }) => words.join(' '));
  assert.equal(its.it.now().noted.length, 3);
  assert.deepEqual([told('outer'), told('inner'), told('s2')], [[], ['npm test'], ['make test']], 'an agent that names no session is no reason to tell the one above it');
});
test('nothing is told twice, nor by a guard that ends nothing any more', async () => {
  const heard = await beside([one(12, 11, 'npm test', { ...HEAVY, sessions: ['s1'] })]);
  await passes(heard.clock, 5_000);
  assert.deepEqual([heard.said.length, heard.it.unsaid('s1')], [1, []], 'it stands in the output');
  for (const how of [null, 'only-says'] as const) {
    const its = await beside([one(12, 11, 'npm test', { ...HEAVY, sessions: ['s1'] })], { hears: false });
    await passes(its.clock, 5_000);
    await its.it.turn(how);
    assert.deepEqual([its.asked, its.it.unsaid('s1')], [[12], []]);
  }
});
