// One process that stays and runs test after test for test/warm/pool.mjs. It loads a file once. With a planted fault it loads the
// changed file, and what leads to it, once more, and everything else stays as it is.
import child from 'node:child_process';
import { subscribe } from 'node:diagnostics_channel';
import { readFileSync } from 'node:fs';
import { flushCompileCache, registerHooks, stripTypeScriptTypes, syncBuiltinESMExports } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { middle, round } from '../measure.mjs';
import { loads, noted, runsNow } from './reads.mjs';
import { gathers } from './tests.mjs';

const root = new URL('../../', import.meta.url).href;
const TESTS = new URL('tests.mjs', import.meta.url).href;
/** One test that works longer hangs: so much processor time, because the clock says nothing on a busy computer. The tests themselves hold no deadlines. */
const HANGS_MS = Number(process.env.TEST_HANGS_MS ?? 20_000);
/** What only waits for something real uses none, and is cut after so many times as long by the clock. */
const WAITS_TIMES = 6;
const LOOKS_MS = 50;
/** Tests whose name begins so are not run here. test/real.mjs has test/run.mjs run them. */
const LEAVES_OUT = process.env.TESTS_LEAVE_OUT;
/** What still runs after the last test gets this long to end. */
const LEFT_MS = 500;

/** Programs the tests start themselves. What those programs start in turn is not in it. */
let programs = 0;
const started = new Set();
subscribe('child_process', ({ process: one }) => { programs += 1; if (one.pid) { started.add(one); one.once('exit', () => started.delete(one)); } });
for (const name of ['spawnSync', 'execFileSync', 'execSync']) {
  const real = child[name];
  child[name] = (...all) => { programs += 1; return real(...all); };
}
syncBuiltinESMExports();

/** Who imports whom, by address and without the number of a fault. */
const importers = new Map();
const bare = (url) => url.replace(/\?.*$/, '');
let planted = null;
registerHooks({
  resolve(name, context, next) {
    if (name === 'node:test') return { url: TESTS, format: 'module', shortCircuit: true };
    const out = loads(() => next(name, context));
    if (!out.url.startsWith(root) || context.parentURL === undefined) return out;
    const url = bare(out.url);
    (importers.get(url) ?? importers.set(url, new Set()).get(url)).add(bare(context.parentURL));
    return planted?.above.has(url) ? { ...out, url: `${url}?planted=${planted.number}` } : out;
  },
  load(url, context, next) {
    if (!url.includes('?planted=') || url.includes('.json?')) return loads(() => next(url, context));
    return { format: 'module', shortCircuit: true, source: planted.at === bare(url) ? stripped(planted.text) : plain(bare(url)) };
  },
});
const stripped = (text) => stripTypeScriptTypes(text, { mode: 'strip' });
const sources = new Map();
function plain(url) {
  if (!sources.has(url)) { const text = readFileSync(fileURLToPath(url), 'utf8'); sources.set(url, url.endsWith('.ts') ? stripped(text) : text); }
  return sources.get(url);
}
/** The file itself and everything that leads to it. */
function above(url, out = new Set()) {
  if (out.has(url)) return out;
  out.add(url);
  for (const one of importers.get(url) ?? []) above(one, out);
  return out;
}

const files = new Map();
async function loaded(file) {
  const url = pathToFileURL(fileURLToPath(new URL(file, root))).href;
  const key = planted?.above.has(url) ? `${url}?planted=${planted.number}` : url;
  if (!files.has(key)) { const its = gathers(); files.set(key, its); try { await import(key); } catch (error) { files.delete(key); throw error; } }
  return files.get(key);
}

let now = null;
/** What came when no test was running: an earlier one has left it behind. */
let late = [];
const strays = (error) => { if (now) now.fails(error); else late.push(error); };
process.on('uncaughtException', strays);
process.on('unhandledRejection', strays);

/**
 * While a test runs, neither the parent's channel nor the looks below keep this process alive. So `beforeExit` comes when nothing at all is
 * on its way any more, however slow it is, and at once. `process.getActiveResourcesInfo()` cannot say that: it leaves out what the thread
 * pool of Node does, such as writing a small file, packing and sums.
 */
let stands = null;
process.on('beforeExit', () => {
  // Without it this process would end here.
  setImmediate(() => {});
  stands?.();
});
/** `what` hears when nothing is on its way any more. With nothing given the parent's channel keeps this process alive again. */
function watches(what) { stands = what; if (what) process.channel?.unref(); else process.channel?.ref(); }
/** A test that was cut may still go on, and then nothing here is as it was. Whoever gave it has to begin a new process. */
let isSpoiled = false;
/** How much slower than a calm computer this one is. test/warm/pool.mjs says so again and again, where somebody measures it. */
let slow = 1;
setInterval(() => {
  if (!now) return;
  const [{ user, system }, at] = [process.cpuUsage(now.used), performance.now()];
  now.waited += (at - now.looked) / slow;
  now.looked = at;
  if ((user + system) / 1000 > now.most) now.hangs(`it did not end within ${now.most / 1000} s of processor time`);
  else if (now.waited > now.clock) now.hangs(`it did not end within ${((at - now.began) / 1000).toFixed(1)} s, and may take ${now.clock / 1000} s on a calm computer`);
}, LOOKS_MS).unref();

async function does(what, most = HANGS_MS, clock = most * WAITS_TIMES) {
  const last = [];
  let fails;
  const fault = new Promise((_, reject) => { fails = reject; });
  fault.catch(() => {});
  const fresh = () => ({ began: performance.now(), looked: performance.now(), waited: 0, used: process.cpuUsage() });
  now = { ...fresh(), most, clock, fails, hangs(how) { isSpoiled = true; fails(new Error(how)); } };
  watches(() => now.hangs('it waits for something that nobody will ever do'));
  const ended = async (run) => { try { await Promise.race([run(), fault]); } catch (error) { return error ?? new Error('it threw nothing'); } return null; };
  // A rejection that nobody handles is told only after everything that could still handle it.
  let error = await ended(async () => { await what({ after: (one) => { last.push(one); }, mock: { method(of, name, other) { const was = of[name]; of[name] = other; last.push(() => { of[name] = was; }); } } }); await new Promise((resolve) => { setImmediate(resolve); }); });
  for (const one of last) { now = { ...now, ...fresh() }; error = await ended(one) ?? error; }
  now = null;
  watches(null);
  return error;
}
/** What a test can change for whoever comes after it in this process, beside the modules of the program. */
const SHARED = Object.entries({ process, Date, Math, JSON, Promise, console, globalThis }).flatMap(([of, its]) => Object.getOwnPropertyNames(its).filter((name) => name !== 'chdir' && typeof Object.getOwnPropertyDescriptor(its, name)?.value === 'function').map((name) => ({ what: `${of}.${name}`, its, name, was: its[name] })));
const NAMES = new Set(Object.getOwnPropertyNames(globalThis));
const LISTENS = ['uncaughtException', 'unhandledRejection', 'exit', 'beforeExit', 'SIGINT', 'SIGTERM'];
/** `keeps`: the file has last deeds of its own, so what it holds for all its tests may stay until this process ends. */
const standing = (keeps) => ({ folder: process.cwd(), zone: process.env.TZ, variables: JSON.stringify(process.env), listeners: LISTENS.filter((one) => !(keeps && one === 'exit')).map((one) => process.listenerCount(one)).join() });
/** Puts it back too, so that one test is blamed and not all that follow. */
function leaves(before, keeps) {
  const out = SHARED.filter(({ its, name, was }) => its[name] !== was).map(({ what, its, name, was }) => { its[name] = was; return what; });
  for (const name of Object.getOwnPropertyNames(globalThis)) if (!NAMES.has(name)) { NAMES.add(name); out.push(`globalThis.${name}`); }
  const after = standing(keeps);
  if (after.folder !== before.folder) { process.chdir(before.folder); out.push('the folder of the process'); }
  if (after.variables !== before.variables) {
    const was = JSON.parse(before.variables);
    for (const name of Object.keys(process.env)) if (!(name in was)) delete process.env[name];
    Object.assign(process.env, was);
    out.push('the variables of the process');
  }
  if (after.listeners !== before.listeners) out.push('a listener of the process');
  return out;
}
const why = (error) => String(error?.stack ?? error?.message ?? error);

async function run({ file, nth, most, clock }) {
  runsNow(file);
  let its;
  try { its = await loaded(file); } catch (error) { return { broken: why(error) }; }
  const one = its.tests[nth];
  if (!its.tests.length) return { broken: 'it holds no test' };
  if (!one) return { count: its.tests.length };
  const out = { count: its.tests.length, name: one.name, file };
  if (LEAVES_OUT && one.name.startsWith(LEAVES_OUT)) return { ...out, name: undefined };
  if (one.skip) return { ...out, skipped: true, because: one.skip };
  const [began, from, before] = [performance.eventLoopUtilization(), performance.now(), programs];
  const keeps = its.after.length > 0;
  const was = standing(keeps);
  let error = await does(one.does, most ?? one.timeout, clock);
  const left = leaves(was, keeps);
  if (left.length) error ??= new Error(`it leaves this behind for the next test: ${left.join(', ')}`);
  return { ...out, ok: error === null, ms: performance.now() - from, stood: performance.eventLoopUtilization(began).idle, programs: programs - before, ...error && { why: why(error) }, late: late.splice(0).map(why), ...isSpoiled && { isSpoiled } };
}
/** Loads these files and lays down what Node has made of them, so that the processes after this one need not make it again. */
async function warm({ files: those }) {
  for (const file of those) { runsNow(file); try { await loaded(file); } catch { /* Whoever runs it hears why. */ } }
  flushCompileCache();
  return {};
}
async function list({ file }) {
  try { return { tests: (await loaded(file)).tests.map(({ name, skip }) => ({ name, skip })) }; } catch (error) { return { broken: why(error) }; }
}
let faults = 0;
/**
 * Plants a fault, runs these tests until one of them is red, and takes the fault out again. The changed file and all that leads to it are
 * loaded anew, so nothing that was loaded before can hide it. `calm` says whether the test that was red is green without the fault, here
 * and now: when it is not, this process has been spoiled, and its answer proves nothing.
 */
async function judge({ at, text, tests }) {
  for (const file of new Set(tests.map((one) => one.file))) { try { await loaded(file); } catch (error) { return { how: 'spoiled', why: why(error) }; } }
  const [url, before] = [new URL(at, root).href, new Set(files.keys())];
  if (!importers.has(url)) return { how: 'not reached' };
  const reached = above(url);
  let out = { how: 'not caught' };
  planted = { number: faults += 1, at: url, text, above: reached };
  for (const { file, nth, most, clock } of tests.filter((one) => reached.has(new URL(one.file, root).href))) {
    const did = await run({ file, nth, most, clock });
    if (did.broken) { out = { how: 'does not load', by: did.broken }; break; }
    if (did.ok === false) { out = { how: 'caught', by: did.name, file, nth, most, clock, why: did.why }; break; }
  }
  for (const [key, its] of files) if (!before.has(key)) { for (const one of its.after) await does(one); files.delete(key); }
  planted = null;
  late = [];
  if (out.how === 'caught' && !isSpoiled) out.calm = (await run(out)).ok === true;
  return { ...out, isSpoiled, holds: process.memoryUsage().rss / 1e6 };
}
async function ends() {
  flushCompileCache();
  // What a test has left running may still throw.
  await new Promise((resolve) => { watches(resolve); setTimeout(resolve, LEFT_MS).unref(); });
  watches(null);
  const bad = late.splice(0).map((error) => `something that a test left behind failed after it: ${why(error)}`);
  for (const its of files.values()) for (const one of its.after.splice(0)) { const error = await does(one); if (error) bad.push(why(error)); }
  // The end of this process does the same to their input, and whoever stays only for that is not left.
  for (const one of started) one.stdin?.destroy();
  if (started.size) await Promise.race([Promise.all([...started].map((one) => new Promise((resolve) => { one.once('exit', resolve); }))), new Promise((resolve) => { setTimeout(resolve, LEFT_MS); })]);
  const { user, system } = process.cpuUsage();
  const imports = {};
  const path = (url) => decodeURIComponent(url.slice(root.length));
  for (const [url, all] of importers) for (const by of all) if (by.startsWith(root)) (imports[path(by)] ??= []).push(path(url));
  return { bad, imports, reads: noted(), busy: (user + system) / 1000 - rounds.reduce((sum, one) => sum + one, 0), piece: middle(rounds.slice(1)), left: [...started].map(({ spawnargs }) => spawnargs.join(' ')) };
}

/** After so much work the small piece of test/measure.mjs is done once more: how fast this computer is changes with what else runs there. */
const MEASURES_MS = 1_000;
const rounds = [];
let measured = 0;
async function measures() {
  const { user, system } = process.cpuUsage();
  if (process.env.PLANTED || (rounds.length >= 4 && (user + system) / 1000 - measured < MEASURES_MS)) return;
  rounds.push(await round());
  const then = process.cpuUsage();
  measured = (then.user + then.system) / 1000;
}
for (let nth = 0; nth < 4; nth += 1) await measures();
const deeds = { run, list, warm, judge, ends };
process.on('message', async ({ do: what, slow: times, ...asked }) => { slow = times ?? 1; if (what === undefined) return; process.send(await deeds[what](asked)); if (what === 'run') await measures(); });
// Whoever gives the tests is gone, so nobody hears any more how they end.
process.once('disconnect', () => process.exit(1));
process.send('ready');
