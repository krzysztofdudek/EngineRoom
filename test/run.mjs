// Runs every check: the types, the law and the tests, the longest first, on as many cores as they are worth, and says where the
// time went. A file of tests is left out while everything that it reads stands there as it did when the file was last green.
//   node test/run.mjs                 the types, the law, and the tests that a change can reach
//   … --all                           every test anew
//   node test/run.mjs <test file>…    while you build: these files alone, without the types and the law
//   … --jobs <n>                      in so many processes: fewer when others need the machine, more when the clock counts and processor time does not
//   … --landing                       every test anew and the whole law, as before a landing or a release; the time of the law is shown apart
//   … --node                          the tests in Node's own runner, to see that both run the same ones and say the same
//   … --names                         also says the name of each test
// The law judges what this branch changes against the branch that was merged in last; LAWCHECK_BASE names another base.
import './node.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { namedIn } from './names.mjs';
import { lostIn } from './places.mjs';
import { greens, isReached, reachedBy } from './warm/green.mjs';
import { runs } from './warm/pool.mjs';

// Only the person who owns the project raises these two limits.
/** The processor time that all tests of the repository may take together, on a computer where the piece of work in test/measure.mjs takes PIECE_MS. */
const BUDGET_MS = 25_000;
/** How many programs the tests may start. Processor time does not see what those do. */
const PROGRAMS_MOST = 1;
/**
 * What that piece took on a calm computer when the limit was set. Where it takes twice as long, the tests may take twice as long too. It was
 * 7.1 until the piece began to give a buffer away first. Then the same tests were run on a Linux with nothing beside them, six times with the
 * old piece and six with the new one, in turn: 7.58, give or take 0.19, makes the means equal, and 7.7 is on the strict side of that.
 */
const PIECE_MS = 7.7;

const FILES = { memory: 'test/behaviour/**/*.test.ts', contracts: 'test/contracts/**/*.test.ts', whole: 'test/{design,whole}/**/*.test.ts' };
/** Far from UTC, so that a day or an hour taken from the zone of the machine shows, whatever that zone is. */
const ZONE = 'Pacific/Kiritimati';
const RUN_HANGS_MS = 120_000;
/** With nothing real behind them the tests of a file have nothing to wait for. When they stand still this long together, something waits for time, also when the pause is in the code they run. */
const WAITS_FROM_MS = 200;

const root = fileURLToPath(new URL('../', import.meta.url));
const given = process.argv.slice(2);
const at = given.indexOf('--jobs');
/** Each process loads the program and has Node make its code of it anew. With 12 of them the same tests take about 40 % more processor time than with 4. */
const PROCESSES = 4;
const jobs = (at >= 0 && Number(given[at + 1])) || Math.min(PROCESSES, Number(process.env.LEASE_CORES) || availableParallelism());
const has = (word) => given.includes(word);
const only = given.filter((one, index) => !one.startsWith('--') && (at < 0 || index !== at + 1));
const HERE = createHash('sha256').update(root).digest('hex').slice(0, 12);
/** What each test took last. It only says what comes first. */
const TIMES = join(tmpdir(), `test-each-${HERE}.json`);
/** Every process of tests reads nearly all of the program. Node keeps there what it has made of each file, under what stands in the file. */
const MODULES = join(tmpdir(), `test-modules-${HERE}`);
const known = (() => { try { return JSON.parse(readFileSync(TIMES, 'utf8')); } catch { return {}; } })();
const found = (pattern) => globSync(pattern, { cwd: root }).filter((file) => !only.length || only.includes(file)).sort();
const [memory, contracts, whole] = [FILES.memory, FILES.contracts, FILES.whole].map(found);
const files = [...memory, ...contracts, ...whole];
const isAnew = ['--all', '--landing', '--node'].some(has) || only.length > 0 || Boolean(process.env.PLANTED);
const green = greens(root, 'run');
const before = new Map(isAnew ? [] : files.flatMap((file) => { const its = green.told(file); return its ? [[file, its]] : []; }));
const anew = files.filter((file) => !before.has(file));

const running = new Set();
process.on('exit', () => { for (const child of running) child.kill('SIGKILL'); });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));

function run(program, args, more = {}) {
  const child = spawn(program, args, { cwd: root, env: { ...process.env, TZ: ZONE, ...more }, stdio: ['ignore', 'pipe', 'pipe'], timeout: RUN_HANGS_MS, killSignal: 'SIGKILL' });
  running.add(child);
  let [out, bad] = ['', ''];
  child.stdout.setEncoding('utf8').on('data', (part) => { out += part; });
  child.stderr.setEncoding('utf8').on('data', (part) => { bad += part; });
  return new Promise((resolve) => {
    child.once('error', (error) => resolve({ code: 'nothing', out, bad: error.message }));
    child.once('close', (code, signal) => { running.delete(child); resolve({ code: code ?? signal, out, bad }); });
  });
}

/** The compiler as package-lock.json fixes it, with all that it brings along. It is brought once, and nothing of it ships. */
async function types() {
  const packages = (path) => { try { return JSON.parse(readFileSync(join(root, path), 'utf8')).packages; } catch { return {}; } };
  const [wanted, there] = [packages('package-lock.json'), packages('node_modules/.package-lock.json')];
  const same = Object.entries(there).every(([name, { integrity }]) => wanted[name]?.integrity === integrity);
  if (!same || Object.entries(wanted).some(([name, { optional }]) => name && !optional && !there[name])) {
    console.log('brings the compiler that package-lock.json names');
    const brought = await run('npm', ['ci', '--no-audit', '--no-fund', '--ignore-scripts']);
    if (brought.code !== 0) return brought;
  }
  return run(process.execPath, [join('node_modules', 'typescript', 'bin', 'tsc'), '-p', '.']);
}

/** Node's own runner, all files in one process. It watches every promise, so it takes far longer. */
async function byNode() {
  const { code, out, bad } = await run(process.execPath, ['--test', '--test-isolation=none', '--test-force-exit', '--test-timeout=20000', `--test-reporter=${new URL('reporter.mjs', import.meta.url)}`, ...files]);
  const lines = out.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
  const last = lines.find((line) => 'busy' in line) ?? { busy: 0, left: [] };
  const told = lines.filter((line) => 'name' in line && !line.group).map((one) => ({ ...one, file: (one.file ?? '').replace(root, '') }));
  return { told, broken: code !== 0 && told.every((one) => one.ok || one.skipped) ? [{ files, why: `ended with ${code}\n${bad}` }] : [], ended: [{ ...last, piece: 0, files }] };
}

const began = performance.now();
const timed = async (work) => { const from = performance.now(); return { ...await work, ms: performance.now() - from }; };
/** The change is all that is not in the branch that was merged in last. The main branch can be a whole version behind, and then every file counts as changed. */
const merged = () => spawnSync('git', ['log', '-1', '--merges', '--format=%P'], { cwd: root, encoding: 'utf8' }).stdout?.trim().split(' ')[1];
const base = process.env.LAWCHECK_BASE ? null : merged();
const law = has('--landing') ? ['check', '--full', '--strict'] : ['check', ...base ? ['--base', base] : []];
const beside = only.length ? {} : { types: timed(types()), law: timed(run('lawcheck', law)) };
const { told, broken, ended } = has('--node') ? await byNode() : await runs({ files: anew, jobs: Math.min(jobs, anew.length), cwd: root, env: { TZ: ZONE, NODE_COMPILE_CACHE: MODULES }, times: known, warms: true });
const tested = performance.now() - began;
const ran = [...told];
told.push(...[...before.values()].flat());
const others = await Promise.all(Object.entries(beside).map(async ([name, work]) => ({ name, ...await work })));
const wall = performance.now() - began;

const seconds = (ms) => `${(ms / 1000).toFixed(2)} s`;
const tests = told.filter((one) => !one.skipped);
const skipped = told.filter((one) => one.skipped);
const failed = tests.filter((one) => !one.ok);
const sum = (all, of) => all.reduce((so, one) => so + (one[of] ?? 0), 0);
const [busy, programs] = [sum(ended, 'busy'), sum(tests, 'programs')];
/** The mean over all processes, because one alone may have stood on a slow core. */
const piece = ended.length ? sum(ended, 'piece') / ended.length : 0;
const counts = piece ? busy * PIECE_MS / piece : busy;

/** The name of a test in a contract starts with its side and its port: `real end: …`. That is how this run knows what was real. */
const sideOf = ({ name, file }) => contracts.includes(file) ? /^(simulated|real) (.+?):/.exec(name) : null;
const real = [...new Set(tests.map(sideOf).filter((one) => one?.[1] === 'real').map(([, , port]) => port))].sort();
if (programs) real.push(`${programs} ${programs === 1 ? 'program' : 'programs'} that the tests started`);

const [perFile, still, times] = [{}, {}, {}];
for (const one of ran.filter(({ skipped }) => !skipped)) {
  perFile[one.file] = (perFile[one.file] ?? 0) + one.ms;
  if (one.nth !== undefined) (times[one.file] ??= [])[one.nth] = Math.ceil(one.ms);
  if (!one.programs && (memory.includes(one.file) || sideOf(one)?.[1] === 'simulated')) (still[one.file] ??= []).push(one);
}
try { writeFileSync(TIMES, JSON.stringify({ ...known, ...Object.fromEntries(Object.entries(times).map(([file, its]) => [file, Array.from(its, (ms) => ms ?? 0)])) })); } catch (error) { console.log(`the times are not kept for the next run: ${error.message}`); }

console.log(`Real: ${real.join(', ') || 'nothing'}.`);
for (const one of failed) console.log(`FAILED ${one.name}\n  ${one.file}\n  ${one.why ?? ''}`);
for (const { files: those, why } of broken) console.log(`FAILED to run ${those.join(', ')}: ${why}`);
if (has('--names')) for (const one of told) console.log(`${one.skipped ? 'LEFT OUT' : one.ok ? 'RAN' : 'RED'} ${one.file}: ${one.name}`);
for (const { name, code, out, bad } of others) console.log(code === 0 ? `the ${name}: ${out.trim().split('\n')[0] || 'right'}` : `FAILED the ${name}\n${out}${bad}`);
for (const one of skipped) console.log(`SKIPPED ${one.name}\n  ${one.file}`);
console.log(`${tests.length} tests, ${failed.length} failed, ${skipped.length} skipped, ${seconds(wall)}, the tests alone ${seconds(tested)}, ${seconds(busy)} of processor time for the tests${programs ? ' without the programs they started' : ''}, ${ended.length} processes`);
if (before.size) console.log(`${before.size} of ${files.length} files of tests are as green as before: nothing that they read has changed, and --all runs them too`);
console.log(`it counts as ${seconds(counts)} of ${seconds(BUDGET_MS)}: the piece of work that measures this computer took ${piece.toFixed(1)} ms, and ${PIECE_MS} ms where the limit was set`);
console.log(`time: ${[...Object.entries(perFile), ...others.map(({ name, ms }) => [`the ${name}`, ms])].map(([name, ms]) => `${name} ${seconds(ms)}`).join(', ')}`);
const most = (of) => ran.filter((one) => one[of]).toSorted((a, b) => b[of] - a[of]).slice(0, 3);
console.log(`longest: ${most('ms').map(({ name, ms }) => `${seconds(ms)} ${name}`).join(' · ')}`);

const list = new URL('planted-faults.mjs', import.meta.url);
/** In a copy that holds a planted fault, test/planted.mjs sets PLANTED. */
const planted = existsSync(list) && !process.env.PLANTED ? (await import(list)).FAULTS : [];
const reached = reachedBy(ended);
const faults = [
  tests.length === 0 && 'no test ran',
  ...only.filter((file) => !files.includes(file)).map((file) => `this run holds no ${file}`),
  ...files.filter((file) => /\.only\(|\bonly:\s*true/.test(readFileSync(join(root, file), 'utf8'))).map((file) => `${file} holds an "only", and it keeps the tests beside it from running`),
  ...tests.filter((one) => contracts.includes(one.file) && !sideOf(one)).map(({ name, file }) => `"${name}" in ${file} has to start with its side and its port, such as "real end: "`),
  // In a copy that holds a planted fault the time says nothing, and a part of the tests says little.
  !process.env.PLANTED && !before.size && counts > BUDGET_MS && `the tests took ${seconds(busy)} of processor time, which counts as ${seconds(counts)}, and may take ${seconds(BUDGET_MS)}; make the longest faster`,
  programs > PROGRAMS_MOST && `the tests started ${programs} programs and may start ${PROGRAMS_MOST}; run the code inside the test`,
  ...Object.entries(still).map(([file, some]) => ({ file, ms: some.reduce((so, one) => so + one.stood, 0), longest: some.toSorted((a, b) => b.stood - a.stood)[0].name })).filter(({ ms }) => ms >= WAITS_FROM_MS)
    .map(({ file, ms, longest }) => `the tests of ${file} stood still for ${seconds(ms)}, "${longest}" the longest; a limit or a pause in the code they run is handed in, like the clock`),
  ...ended.flatMap(({ left, files: those }) => left.map((one) => `a program was left running by ${those.join(', ')}: ${one}`)),
  // Otherwise a change there would leave out the very tests that guard it.
  ...has('--all') || has('--landing') ? planted.filter((fault) => !fault.real && !fault.tests.some((file) => isReached(reached(file), fault.at))).map(({ what, at: path }) => `none of the tests that should see the planted fault "${what}" reads ${path}`) : [],
  ...only.length || process.env.PLANTED ? [] : namedIn(root).map((place) => `${place} names a computer, a project or an area from the settings of this computer`),
  ...planted.map((fault) => [fault.what, lostIn(root, fault)]).filter(([, lost]) => lost).map(([what, lost]) => `the planted fault "${what}" plants nothing: ${lost}`),
].filter(Boolean);
for (const fault of faults) console.log(`FAULT ${fault}`);
if (!process.env.PLANTED && !has('--node')) {
  const isGood = (file) => !broken.some((one) => one.files.includes(file)) && !ended.some((one) => one.left.length && one.files.includes(file)) && !faults.some((fault) => fault.includes(file));
  for (const file of anew.filter(isGood)) { const its = ran.filter((one) => one.file === file); if (its.every((one) => one.ok || one.skipped)) green.keep(file, reached(file), its.map(({ said, why, late, ...one }) => one)); }
}
process.exitCode = failed.length || broken.length || others.some(({ code }) => code !== 0) || faults.length ? 1 : 0;
