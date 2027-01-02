// Runs the real sides of a job on this computer: Git, the programs and the worker that ships. It needs Linux or a Mac and works in the account
// of whoever types it, only in the temporary folder and with an invented repository. test/run.mjs leaves these tests out and says so,
// because they start hundreds of programs.
//   node test/real.mjs                 all of them, three at once for each core that LEASE_CORES gives, or on two cores,
//                                      and never more than twelve
//                                      but for each file that was green here while all that it reads stood as it does now
//   … --all                            these too
//   node test/real.mjs <test file>…    these alone
//   … --in-container                   only the tests that need a namespace of their own, in a container with everything for them, on a Linux with
//                                      Docker that gives this account none. test/container/ says how. These are the ones that a run names as not run
//   … --services                       on a Mac also those that lay short services with launchd, each named engine-room-trial
// It ends with 1 when something is wrong, and with 3 when all that ran is right but this system did not let every test run.
// Others may run beside it: a job of the person's own queue has written down which folder is its own. Any other folder that is not from here
// goes away by itself, and only one that stays was left.
import './node.mjs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, globSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { availableParallelism, homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inContainer } from './container/run.mjs';
import { greens, reachedBy } from './warm/green.mjs';
import { pace } from './warm/pace.mjs';
import { lists, runs } from './warm/pool.mjs';

/** So long a test may take on a calm computer, by the clock. On one that is slower just now it gets as much longer, as test/warm/pace.mjs measures. */
const TEST_HANGS_MS = 40_000;
/** These tests wait for programs most of the time, so more of them than there are cores go on at once. */
const FOR_A_CORE = 3;
/** LEASE_CORES can be twice what the job really gets. On one busy Mac 27 at once were done no sooner than 6, and each test took about three times as long. */
const AT_ONCE_MOST = 12;
/** Longer than any test lives. A worker makes its folder in `/tmp` whoever has started it, so nobody can see there whose a new one is, but for the jobs of the queue on this computer. */
const GOES_MS = 60_000;
const root = fileURLToPath(new URL('../', import.meta.url));
const services = process.argv.includes('--services');
/** So test/container/start.sh calls it. */
const apart = process.argv.includes('--in-this-container');
const given = process.argv.slice(2).filter((word) => !['--services', '--all', '--in-container', '--in-this-container'].includes(word));
let files = globSync('test/{contracts,whole}/{run,code,talk,words,shared,queue,install,guard}/*.test.ts', { cwd: root }).filter((file) => readFileSync(join(root, file), 'utf8').includes('NOT_REAL') && (!given.length || given.includes(file))).sort();
if (!files.length || given.some((file) => !files.includes(file))) { console.log('this run holds no such file'); process.exit(1); }
if (process.argv.includes('--in-container')) process.exit(await inContainer(given));

const began = performance.now();
/** Everything of these tests carries the name of its folder, wherever it stands. */
const temporary = () => [...new Set([realpathSync('/tmp'), realpathSync(tmpdir())])].flatMap((path) => readdirSync(path)).filter((name) => /^(j|jobs|person)-\w{6}$/.test(name));

/** The folders of jobs that the person's own queue runs here now. One that ends meanwhile takes its folder with it. */
function ofJobs() {
  return new Set(globSync(join(homedir(), '.oma/engine-room/cache/jobs/runs/*/tmp')).flatMap((path) => { try { return [basename(readFileSync(path, 'utf8'))]; } catch { return []; } }));
}
const before = new Set(temporary());
/** Receivers stand in a group of their own, so the end of a test does not end them. The program of one lies in the folder of this run. */
const receivers = () => spawnSync('/bin/ps', ['-A', '-ww', '-o', 'pid=,command='], { encoding: 'utf8', maxBuffer: 100_000_000 }).stdout.split('\n').filter((line) => line.includes(` ${root}src/programs/receiver.ts`) || line.includes(` ${root}test/driver/receiver-apart.ts`)).map((line) => line.trim());
const ran = new Set(receivers());
const HERE = createHash('sha256').update(root).digest('hex').slice(0, 12);
/** What each test took last. It only says what comes first. */
const TIMES = join(tmpdir(), `test-real-${HERE}.json`);
/** Every program of these tests reads the same files. Node keeps there what it has made of each. */
const MODULES = join(tmpdir(), `test-modules-${HERE}`);
const known = (() => { try { return JSON.parse(readFileSync(TIMES, 'utf8')); } catch { return {}; } })();
/** Outside the queue others need the computer too. */
const cores = Number(process.env.LEASE_CORES) || Math.min(availableParallelism(), 2);
/** The same as test/driver/ does for a Docker of its own and for a small disk. A Mac has another way to a small disk, and no such Docker. */
const tried = process.platform === 'linux' ? spawnSync('unshare', ['-rm', 'sh', '-c', 'mount -t tmpfs none /tmp'], { encoding: 'utf8' }) : { status: 0 };
const noNamespace = tried.status === 0 ? '' : `this system gives this account no namespace of its own, and a Docker of its own or a small disk needs one (${(tried.error?.message ?? tried.stderr).trim().split('\n')[0]})`;
/** Docker asks AppArmor for its own profile before it starts a container, and a system that shows the profiles to nobody but its administrator ends it there. */
const [guards, profiles] = ['/sys/module/apparmor/parameters/enabled', '/sys/kernel/security/apparmor/profiles'];
const hidden = noNamespace || !existsSync(guards) || !readFileSync(guards, 'utf8').startsWith('Y') || !existsSync('/sys/kernel/security/apparmor') ? { status: 0 } : spawnSync('unshare', ['-rm', 'cat', profiles], { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
const APART = 'needs a namespace of its own';
const noContainer = hidden.status === 0 ? '' : `a Docker of its own can start no container here, because this system does not show it the profiles of AppArmor (${(hidden.error?.message ?? hidden.stderr).trim().split('\n')[0]})`;
const env = { ENGINE_ROOM_NO_CONTAINER: noContainer, ENGINE_ROOM_NO_NAMESPACE: noNamespace, ENGINE_ROOM_RUN: 'real', ENGINE_ROOM_SERVICES: services ? 'yes' : 'no', TESTS_LEAVE_OUT: 'simulated ', NODE_COMPILE_CACHE: MODULES };
/** By file, the numbers of the tests that a computer without a namespace leaves out. None of their code runs for that. */
const chosen = apart ? await lists({ files, cwd: root, env: { ...env, ENGINE_ROOM_NO_CONTAINER: APART, ENGINE_ROOM_NO_NAMESPACE: APART }, is: ({ skip }) => skip === APART }) : undefined;
if (chosen) files = files.filter((file) => chosen.has(file));
const green = greens(root, services ? 'services' : 'real');
const asBefore = new Map(apart || given.length || process.argv.includes('--all') || process.env.PLANTED ? [] : files.flatMap((file) => { const its = green.told(file); return its ? [[file, its]] : []; }));
const anew = files.filter((file) => !asBefore.has(file));
const atOnce = Math.min(AT_ONCE_MOST, FOR_A_CORE * cores, anew.reduce((all, file) => all + (known[file]?.filter((ms) => ms > 0).length ?? Infinity), 0));
const measured = await pace();
let slowest = 1;
const slow = () => { const now = measured.now(); slowest = Math.max(slowest, now); return now; };
const { told, broken, ended } = await runs({ files: anew, jobs: atOnce, cwd: root, env, chosen, times: known, clock: TEST_HANGS_MS, slow, firstRed: Boolean(process.env.PLANTED) });
await measured.ends();
const times = {};
for (const { file, nth, ms } of told) (times[file] ??= [])[nth] = Math.ceil(ms ?? 0);
try { writeFileSync(TIMES, JSON.stringify({ ...known, ...Object.fromEntries(Object.entries(times).map(([file, its]) => [file, Array.from(its, (ms) => ms ?? 0)])) })); } catch (error) { console.log(`the times are not kept for the next run: ${error.message}`); }
const reached = reachedBy(ended);
/** Not run because of this system alone, so on another day or another computer it does run. */
const isRefused = ({ skipped, because }) => Boolean(skipped && because && [noNamespace, noContainer].includes(because));
if (!process.env.PLANTED && !apart) for (const file of anew) {
  const its = told.filter((one) => one.file === file);
  const isGood = its.every((one) => (one.ok || one.skipped) && !isRefused(one)) && !broken.some((one) => one.files.includes(file)) && !ended.some((one) => one.left.length && one.files.includes(file));
  if (isGood) green.keep(file, reached(file), its.map(({ said, why, late, ...one }) => one));
}
told.push(...[...asBefore.values()].flat());
let red = false;
let sum = 0;
let notRun = 0;
const refused = told.filter(isRefused);
const real = new Set();
const took = [];
for (const file of files) {
  const its = told.filter((one) => one.file === file);
  const [tests, failed, others] = [its.filter((one) => !one.skipped && one.name.startsWith('real ')), its.filter((one) => one.ok === false), its.filter((one) => one.skipped && one.name.startsWith('real ') && !isRefused(one))];
  sum += tests.length;
  if (!asBefore.has(file)) took.push(...tests);
  const silent = others.filter(({ because }) => typeof because !== 'string');
  for (const { name } of silent) console.log(`FAULT nobody says why this was not run: ${name}\n  ${file}`);
  if (others.length) console.log(`NOT RUN HERE ${tests.length ? `${others.length} of ${tests.length + others.length} in ` : ''}${file}: ${[...new Set(others.map(({ because }) => because))].join('; ')}`);
  notRun += others.length;
  for (const { name } of tests) real.add(/^real (.+?):/.exec(name)?.[1]);
  for (const { name, why } of failed) console.log(`FAILED ${name}\n  ${file}\n  ${why ?? ''}`);
  for (const { name, said } of its) if (said?.trim()) console.log(`${name} said:\n  ${said.trim().replaceAll('\n', '\n  ')}`);
  const lost = broken.some(({ files: those }) => those.includes(file));
  const isCut = Boolean(process.env.PLANTED) && told.some((one) => one.ok === false);
  if (!lost && !isCut && !tests.length && !others.length && !its.some(isRefused)) { console.log(`FAULT ${file} ran no real test`); red = true; }
  red ||= failed.length > 0 || silent.length > 0;
}
for (const { files: those, why } of broken) { console.log(`FAILED to run ${those.join(', ')}: ${why}`); red = true; }
for (const { left: programs, files: those } of ended) for (const one of programs) { console.log(`FAULT a program was left running by one of ${those.join(', ')}: ${one}`); red = true; }
/** Copies that hold a planted fault run beside each other, and one would see the folders of the next. */
let left = process.env.PLANTED ? [] : temporary().filter((name) => !before.has(name));
for (const until = performance.now() + GOES_MS; left.length && performance.now() < until;) {
  await new Promise((resolve) => { setTimeout(resolve, 250); });
  const [now, others] = [new Set(temporary()), ofJobs()];
  left = left.filter((name) => now.has(name) && !others.has(name));
}
if (left.length) console.log(`FAULT folders were left: ${left.join(', ')}`);
const stay = receivers().filter((one) => !ran.has(one));
for (const one of stay) console.log(`FAULT a receiver was left running: ${one}`);
const laid = () => spawnSync('/bin/launchctl', ['print', `gui/${process.getuid()}`], { encoding: 'utf8' }).stdout.match(/engine-room-trial\S+/g) ?? [];
if (services && process.platform === 'darwin') for (const label of new Set(laid())) {
  console.log(`FAULT a service was left: ${label}`);
  red = true;
  spawnSync('/bin/launchctl', ['bootout', `gui/${process.getuid()}/${label}`]);
}
for (const [why, its] of Map.groupBy(refused, ({ because }) => because)) {
  console.log(`NOT RUN HERE ${its.length} tests, because ${why}:`);
  for (const [file, all] of Map.groupBy(its, (one) => one.file)) console.log(`  ${file}\n${all.map(({ name }) => `    ${name}`).join('\n')}`);
}
console.log(`Real: ${[...real].sort().join(', ')}.`);
console.log(`${sum} tests on this computer, ${notRun + refused.length ? `${notRun + refused.length} not run here, ` : ''}${((performance.now() - began) / 1000).toFixed(2)} s, ${atOnce} at once, on a computer that was up to ${slowest.toFixed(1)} times slower than a calm one`);
if (asBefore.size) console.log(`${asBefore.size} of ${files.length} files are as green as before: nothing that they read has changed, and --all runs them too`);
const seconds = (ms) => `${(ms / 1000).toFixed(2)} s`;
console.log(`time: ${files.map((file) => ({ file, ms: took.reduce((all, one) => all + (one.file === file ? one.ms : 0), 0) })).toSorted((a, b) => b.ms - a.ms).map(({ file, ms }) => `${file} ${seconds(ms)}`).join(', ')}`);
console.log(`longest: ${took.toSorted((a, b) => b.ms - a.ms).slice(0, 25).map(({ name, ms }) => `${seconds(ms)} ${name}`).join(' · ')}`);
if (!sum) console.log('FAULT not one real test was run');
const isRed = !sum || red || left.length > 0 || stay.length > 0;
if (refused.length) console.log(`${isRed ? 'NOT ALL' : 'NOT GREEN, though all that ran is right'}: ${refused.length} tests have not run, and they have to run on a computer that lets them${apart ? '' : ', or here with --in-container where this account may use Docker'}`);
process.exitCode = isRed ? 1 : refused.length ? 3 : 0;
