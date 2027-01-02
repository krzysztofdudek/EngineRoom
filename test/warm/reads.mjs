// Notes what the modules of this project read of it while tests run: files, folders, and the whole of it when one starts a program that may
// be of this project. test/warm/green.mjs asks for that before it leaves a file of tests out.
import child from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { basename, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALL = '.';
/** What Git knows of this project stands in no file that could be compared, so whoever asks it is never left out. */
export const HISTORY = '.git';
/** None of these runs anything of this project, and of its files they read what they are told to. Whatever else is started may. */
const STRANGERS = new Set(['chmod', 'docker', 'git', 'mkfifo', 'ps', 'sleep', 'ssh', 'tar', 'true']);
/** A shell that only looks whether a program is there. */
const LOOKS = /^command -v [\w-]+$/;
const root = fileURLToPath(new URL('../../', import.meta.url));
const OURS = new RegExp(`file://${root.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&')}((?:src|sim|test|install|plugin)/[^?:)\\s]+)`, 'g');
const HERE = 'test/warm/';

/** By the module that asked, because it may keep the answer for whoever comes next. */
const reads = new Map();
const add = (by, what) => { (reads.get(by) ?? reads.set(by, new Set()).get(by)).add(what); };
/** The file whose test runs now, or that is being loaded. */
let current = ALL;
export const runsNow = (file) => { current = file; };
function calls() {
  const { stackTraceLimit } = Error;
  Error.stackTraceLimit = 40;
  const { stack } = new Error();
  Error.stackTraceLimit = stackTraceLimit;
  return stack;
}
/** What a program has read nobody sees. It counts for the test that runs, and for each part of the tests that may keep for others what came of it. */
function starts(what = ALL) {
  add(current, what);
  for (const [, path] of calls().matchAll(OURS)) if (path.startsWith('test/') && !path.startsWith(HERE)) add(path, what);
}
let loading = 0;
/** What Node itself reads while it looks for a module or brings it is no reading of a test. Without this each of those reads would pay for a stack. */
export function loads(does) { loading += 1; try { return does(); } finally { loading -= 1; } }
function notes(what) {
  const stack = calls();
  // Without a module of ours in the stack nobody knows whose it was, so it counts for all.
  const [asked] = [...stack.matchAll(OURS)].filter(([, path]) => !path.startsWith(HERE));
  // Node reads a module that somebody imports, and test/warm/process.mjs notes that. The code of a module stands under the same names, further in.
  const loads = stack.indexOf('node:internal/modules/');
  if (loads >= 0 && loads < (asked?.index ?? Infinity)) return;
  const by = asked?.[1] ?? ALL;
  add(by, what);
}
function path(given) {
  if (loading) return;
  if (typeof given !== 'string' && !(given instanceof URL)) return;
  let text;
  try { text = given instanceof URL || given.startsWith('file:') ? fileURLToPath(given) : given; } catch { return; }
  // What a pattern names begins in the folder before its first sign.
  const whole = resolve(text.replace(/[*?{[].*$/s, ''));
  if (whole !== root.slice(0, -1) && !whole.startsWith(root)) return;
  const inside = relative(root, whole) || ALL;
  const [first] = inside.split(sep);
  if (first !== 'node_modules') notes(first === HISTORY ? HISTORY : inside);
}
/** `promisify` and others find what they need beside the function. */
const as = (real, does) => Object.assign(does, Object.fromEntries(Reflect.ownKeys(real).filter((name) => typeof name === 'symbol').map((name) => [name, real[name]])));
for (const of of [fs, fs.promises]) for (const [name, real] of Object.entries(of)) {
  if (typeof real !== 'function' || /^([A-Z_]|close|fstat|fsync|ftruncate|futimes|fchmod|fchown|fdatasync|read$|readSync|readv|write$|writeSync|writev)/.test(name)) continue;
  of[name] = as(real, function noted(...all) { for (const one of [].concat(all[0])) path(one); return real.apply(this, all); });
}
for (const name of ['spawn', 'spawnSync', 'execFile', 'execFileSync', 'fork', 'exec', 'execSync']) {
  const real = child[name];
  child[name] = as(real, function noted(program, words, ...rest) {
    const all = [program, ...Array.isArray(words) ? words : []].map(String);
    // `nice -n 19 git …` runs git.
    const [first, ...given] = basename(all[0]) === 'nice' ? all.slice(3) : all;
    const [cwd = '.'] = [words, ...rest].flatMap((one) => one && !Array.isArray(one) && one.cwd ? [one.cwd instanceof URL ? fileURLToPath(one.cwd) : one.cwd] : []);
    const inside = `${resolve(String(cwd), given.includes('-C') ? given[given.indexOf('-C') + 1] : '.')}/`.startsWith(root);
    if (basename(first) === 'git' && inside) starts(HISTORY);
    if (STRANGERS.has(basename(first))) { for (const one of given) if (one.includes(root.slice(0, -1))) path(one.slice(one.indexOf(root.slice(0, -1)))); }
    else if (!LOOKS.test(given[1])) starts();
    return real.call(this, program, words, ...rest);
  });
}
syncBuiltinESMExports();
export const noted = () => Object.fromEntries([...reads].map(([by, its]) => [by, [...its]]));
