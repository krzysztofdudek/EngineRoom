// Runs the real sides of a job on this computer: Git, the programs and the worker that ships. It needs Linux or a Mac and works in the account
// of whoever types it, only in the temporary folder and with an invented repository. test/run.mjs leaves these tests out and says so,
// because they start hundreds of programs.
//   node test/real.mjs                 all of them, three at once for each core that LEASE_CORES gives, or on two cores
//                                      but for each file that was green here while all that it reads stood as it does now
//   … --all                            these too
//   node test/real.mjs <test file>…    these alone
//   … --services                       on a Mac also those that lay short services with launchd, each named engine-room-trial
// Others may run beside it: a job of the person's own queue has written down which folder is its own. Any other folder that is not from here
// goes away by itself, and only one that stays was left.
import './node.mjs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { globSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { availableParallelism, homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { greens, reachedBy } from './warm/green.mjs';
import { runs } from './warm/pool.mjs';

const TEST_HANGS_MS = 40_000;
/** These tests wait for programs most of the time, so more of them than there are cores go on at once. */
const FOR_A_CORE = 3;
/** Longer than any test lives. A worker makes its folder in `/tmp` whoever has started it, so nobody can see there whose a new one is, but for the jobs of the queue on this computer. */
const GOES_MS = 60_000;
const root = fileURLToPath(new URL('../', import.meta.url));
const services = process.argv.includes('--services');
const given = process.argv.slice(2).filter((word) => !['--services', '--all'].includes(word));
const files = globSync('test/{contracts,whole}/{run,code,talk,words,shared,queue,install,guard}/*.test.ts', { cwd: root }).filter((file) => readFileSync(join(root, file), 'utf8').includes('NOT_REAL') && (!given.length || given.includes(file))).sort();
if (!files.length || given.some((file) => !files.includes(file))) { console.log('this run holds no such file'); process.exit(1); }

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
const env = { ENGINE_ROOM_RUN: 'real', ENGINE_ROOM_SERVICES: services ? 'yes' : 'no', TESTS_LEAVE_OUT: 'simulated ', NODE_COMPILE_CACHE: MODULES };
const green = greens(root, services ? 'services' : 'real');
const asBefore = new Map(given.length || process.argv.includes('--all') || process.env.PLANTED ? [] : files.flatMap((file) => { const its = green.told(file); return its ? [[file, its]] : []; }));
const anew = files.filter((file) => !asBefore.has(file));
const atOnce = Math.min(FOR_A_CORE * cores, anew.reduce((all, file) => all + (known[file]?.filter((ms) => ms > 0).length ?? Infinity), 0));
const { told, broken, ended } = await runs({ files: anew, jobs: atOnce, cwd: root, env, times: known, clock: TEST_HANGS_MS, firstRed: Boolean(process.env.PLANTED) });
const times = {};
for (const { file, nth, ms } of told) (times[file] ??= [])[nth] = Math.ceil(ms ?? 0);
try { writeFileSync(TIMES, JSON.stringify({ ...known, ...Object.fromEntries(Object.entries(times).map(([file, its]) => [file, Array.from(its, (ms) => ms ?? 0)])) })); } catch (error) { console.log(`the times are not kept for the next run: ${error.message}`); }
const reached = reachedBy(ended);
if (!process.env.PLANTED) for (const file of anew) {
  const its = told.filter((one) => one.file === file);
  const isGood = its.every((one) => one.ok || one.skipped) && !broken.some((one) => one.files.includes(file)) && !ended.some((one) => one.left.length && one.files.includes(file));
  if (isGood) green.keep(file, reached(file), its.map(({ said, why, late, ...one }) => one));
}
told.push(...[...asBefore.values()].flat());
let red = false;
let sum = 0;
let notRun = 0;
const real = new Set();
const took = [];
for (const file of files) {
  const its = told.filter((one) => one.file === file);
  const [tests, failed, others] = [its.filter((one) => !one.skipped && one.name.startsWith('real ')), its.filter((one) => one.ok === false), its.filter((one) => one.skipped && one.name.startsWith('real '))];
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
  if (!lost && !isCut && !tests.length && !others.length) { console.log(`FAULT ${file} ran no real test`); red = true; }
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
console.log(`Real: ${[...real].sort().join(', ')}.`);
console.log(`${sum} tests on this computer, ${notRun ? `${notRun} not run here, ` : ''}${((performance.now() - began) / 1000).toFixed(2)} s, ${atOnce} at once`);
if (asBefore.size) console.log(`${asBefore.size} of ${files.length} files are as green as before: nothing that they read has changed, and --all runs them too`);
const seconds = (ms) => `${(ms / 1000).toFixed(2)} s`;
console.log(`time: ${files.map((file) => ({ file, ms: took.reduce((all, one) => all + (one.file === file ? one.ms : 0), 0) })).toSorted((a, b) => b.ms - a.ms).map(({ file, ms }) => `${file} ${seconds(ms)}`).join(', ')}`);
console.log(`longest: ${took.toSorted((a, b) => b.ms - a.ms).slice(0, 25).map(({ name, ms }) => `${seconds(ms)} ${name}`).join(' · ')}`);
if (!sum) console.log('FAULT not one real test was run');
process.exitCode = !sum || red || left.length || stay.length ? 1 : 0;
