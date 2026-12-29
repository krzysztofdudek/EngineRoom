// Plants one fault at a time in a copy of the program and says whether the tests caught it. The faults: planted-faults.mjs. Those
// against the law have a program of their own, .lawcheck/faults/plant.mjs.
//   node test/planted.mjs [<part of a path or of a fault>]
//   … --jobs <n>        in so many copies at once; half the cores when nothing is said, or half of LEASE_CORES
//   … --copies          each fault in a copy of the project with a process of its own, which takes far longer; the verdicts are the same
//   … --real            the faults of the real sides, against test/real.mjs on this computer. Otherwise they are left out, and
//                       those in what only the other system runs are left out always
//   … --real --services on a Mac also those that only short services of launchd can show
import './node.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { endsFor, endsWithMe } from './driver/system.ts';
import { lostIn } from './places.mjs';
import { FAULTS } from './planted-faults.mjs';
import { judges } from './warm/judges.mjs';

/** A fault can make the code run for ever, and a busy computer makes it slow. Nobody can tell the two apart, so what is cut after so long is not judged. */
const CUT_MS = 120_000;
/** Each test process of a copy may hold so much. A fault that takes more is not judged, and does not take the computer with it. */
const HOLDS_MB = 1_000;
const root = fileURLToPath(new URL('../', import.meta.url));
const given = process.argv.slice(2);
const at = given.indexOf('--jobs');
const jobs = Number(at < 0 ? 0 : given.splice(at, 2)[1]) || Math.max(1, Math.floor((Number(process.env.LEASE_CORES) || availableParallelism()) / 2));
const isReal = given.includes('--real');
if (isReal) given.splice(given.indexOf('--real'), 1);
const services = given.includes('--services') ? given.splice(given.indexOf('--services'), 1) : [];
const inOwnCopies = given.includes('--copies') && given.splice(given.indexOf('--copies'), 1).length > 0;
const meant = FAULTS.filter(({ at: path, what }) => `${path} ${what}`.includes(given[0] ?? ''));
/** What only the other system runs has no real side here. */
const OTHERS = process.platform === 'darwin' ? /\/linux\.\w+$/ : /\/macos\.\w+$/;
const HERE = process.platform === 'darwin' ? 'macos' : 'linux';
const elsewhere = meant.filter(({ at: path, real, on = HERE }) => real && (on !== HERE || OTHERS.test(path)));
/** What only a service of launchd can show. */
const unlaid = HERE === 'macos' && !services.length ? meant.filter(({ services: needs }) => needs) : [];
const faults = meant.filter((fault) => (fault.real ?? false) === isReal && !elsewhere.includes(fault) && !unlaid.includes(fault));

/** A test that was cut can leave a disk in memory on a Mac. */
function givesBack(place) {
  for (const [, disk, at] of spawnSync('/sbin/mount', { encoding: 'utf8' }).stdout.matchAll(/^(\/dev\/disk\d+) on (\/.*) \([^()]*\)$/gm)) {
    if (at.startsWith(`${realpathSync(place)}/`)) { spawnSync('/sbin/umount', ['-f', at]); spawnSync('/usr/bin/hdiutil', ['detach', '-force', disk]); }
  }
}
/** It can leave folders that are closed too, and they are opened first. */
function clear(place) { if (process.platform === 'darwin') givesBack(place); spawnSync('chmod', ['-R', 'u+rwX', place]); rmSync(place, { recursive: true, force: true }); }
const places = [];
const running = new Set();
const end = (child) => { running.delete(child); try { process.kill(-child.pid, 'SIGKILL'); } catch { /* it has ended */ } };
process.on('exit', () => { running.forEach(end); places.forEach(clear); });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));

/** A fault can take away what ends a receiver, in the program and in its tests. What ends it here has no fault, and does it also when this run is cut. */
const rest = [];
/** A folder with the program and its tests, and a temporary folder of its own beside it. */
async function copy() {
  // A socket's path holds 107 characters. In a job of the queue a longer name leaves no room for the door of a job in a home below it.
  const place = mkdtempSync(join(tmpdir(), 'p-'));
  places.push(place);
  if (isReal) rest.push(await endsWithMe(place));
  const folder = join(place, 'project');
  mkdirSync(join(place, 't'));
  for (const path of ['src', 'sim', 'test', 'install', 'rented', 'package.json', 'plugin', '.claude-plugin']) cpSync(join(root, path), join(folder, path), { recursive: true });
  return folder;
}

function run(folder, tests) {
  const words = isReal ? ['test/real.mjs', ...services, ...tests] : ['test/run.mjs', '--jobs', '2', ...tests];
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, words, { cwd: folder, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PLANTED: 'yes', NODE_OPTIONS: `--max-old-space-size=${HOLDS_MB}`, TMPDIR: join(folder, '..', 't') } });
    running.add(child);
    let [out, cut] = ['', false];
    const timer = setTimeout(() => { cut = true; end(child); }, CUT_MS);
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (part) => { out += part; });
    child.once('error', reject);
    child.once('close', (code) => { clearTimeout(timer); end(child); resolve({ code, out, cut }); });
  }).then(async (its) => {
    if (isReal) while (await endsFor(join(folder, '..')));
    return its;
  });
}

const answers = new Map();
/** Each in a copy of the project, with a process of its own. */
async function inCopies(faults, jobs) {
  if (!faults.length) return;
  const all = [...new Set(faults.flatMap(({ tests }) => tests))];
  const first = await copy();
  const calm = await run(first, all);
  if (calm.cut) { console.log(`nothing was judged: the tests did not end within ${CUT_MS / 1000} s on the program as it is`); process.exit(1); }
  if (calm.code !== 0) { console.log(`red on the program as it is, so no planted fault can prove anything\n${calm.out}`); process.exit(1); }
  const waiting = [...faults];
  await Promise.all(Array.from({ length: Math.min(jobs, faults.length) }, async (_, index) => {
    const folder = index ? await copy() : first;
    for (let fault = waiting.shift(); fault; fault = waiting.shift()) {
      const lost = lostIn(folder, fault);
      if (lost) { answers.set(fault, { how: 'MISSED', by: `plants nothing: ${lost}` }); continue; }
      const path = join(folder, fault.at);
      const before = readFileSync(path, 'utf8');
      writeFileSync(path, before.replace(fault.swap[0], () => fault.swap[1]));
      const { code, out, cut } = await run(folder, fault.tests);
      writeFileSync(path, before);
      // A fault that does not even load says nothing about the tests.
      const broken = /SyntaxError|ERR_MODULE_NOT_FOUND|ERR_INVALID_TYPESCRIPT/.test(out);
      const full = /heap out of memory/.test(out);
      answers.set(fault, { how: broken ? 'MISSED' : cut || full ? 'not judged' : code === 0 ? 'MISSED' : 'caught', by: broken ? 'does not load' : full ? `held more than ${HOLDS_MB} MB` : cut ? `cut after ${CUT_MS / 1000} s` : /^FAILED (.*)$/m.exec(out)?.[1] ?? /^FAULT (.*)$/m.exec(out)?.[1] ?? 'no test' });
    }
  }));
}

if (!faults.length) { console.log('no fault is planted there'); process.exit(1); }
const began = performance.now();
if (isReal || inOwnCopies) await inCopies(faults, jobs);
else {
  const warm = await judges({ root, faults, jobs: at < 0 ? Number(process.env.LEASE_CORES) || availableParallelism() : jobs, holds: HOLDS_MB, env: { PLANTED: 'yes', TZ: 'Pacific/Kiritimati' } });
  if (typeof warm === 'string') { console.log(warm); process.exit(1); }
  for (const [fault, answer] of warm) if (answer.how === 'caught') answers.set(fault, answer);
  const others = faults.filter((fault) => !answers.has(fault));
  console.log(`${faults.length - others.length} caught in ${((performance.now() - began) / 1000).toFixed(1)} s; ${others.length} are judged again, each in a copy of the project`);
  for (const fault of others) console.log(`  ${warm.get(fault)?.how}: ${fault.what}`);
  console.log(`the slowest: ${[...warm].filter(([, { ms }]) => ms).toSorted(([, a], [, b]) => b.ms - a.ms).slice(0, 3).map(([{ what }, { ms, by }]) => `${(ms / 1000).toFixed(1)} s ${what} (${by})`).join(' · ')}`);
  await inCopies(others, jobs);
}

for (const fault of faults) console.log(`${answers.get(fault).how} ${fault.what}  (${answers.get(fault).by})`);
const many = (how) => faults.filter((fault) => answers.get(fault).how === how).length;
console.log(`${many('caught')} of ${faults.length} planted faults caught in ${((performance.now() - began) / 1000).toFixed(1)} s${many('not judged') ? `, and ${many('not judged')} not judged` : ''}`);
if (!isReal && meant.length > faults.length) console.log(`${meant.length - faults.length} faults of the real sides are left out: node test/planted.mjs --real`);
if (isReal && elsewhere.length) console.log(`${elsewhere.length} faults are left out, because only another system runs what they change`);
places.splice(0).forEach(clear);
for (const ends of rest) await ends();
process.exitCode = many('caught') === faults.length ? 0 : 1;
