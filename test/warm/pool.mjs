// Gives the tests of many files to a few processes that stay, one test at a time. Whoever has no file left helps with the one that has
// the most to do, so all end at about the same moment.
import { fork } from 'node:child_process';

const PROCESS = new URL('process.mjs', import.meta.url);
/** Longer than any test may take there. After that the process answers nobody any more, so it runs in a circle. */
const SILENT_MS = 120_000;
/** So often a process hears how slow this computer is just now. */
const TELLS_MS = 500;
/** Node would make its fastest code of nearly all of the program, in each process anew, and the tests are over before that pays. It throws young things away less often too. */
const THRIFTY = ['--efficiency-mode', '--max-semi-space-size=64'];

/** `asks` gives the answer, or what became of the process instead. `slow`: how much slower than a calm computer this one is now, and every limit by the clock is as much longer. */
export function worker({ cwd, env = {}, holds, silent = SILENT_MS, slow = () => 1 }) {
  const child = fork(PROCESS, { cwd, env: { ...process.env, ...env }, execArgv: [...THRIFTY, ...holds ? [`--max-old-space-size=${holds}`] : []], stdio: ['ignore', 'pipe', 'pipe', 'ipc'], serialization: 'json' });
  let [said, gone, heard] = ['', null, null];
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (part) => { said = (said + part).slice(-20_000); });
  const ready = new Promise((resolve) => { heard = resolve; });
  child.on('message', (what) => heard?.(what));
  child.once('close', (code, signal) => { gone ??= `its process ended with ${code ?? signal}\n${said}`; heard?.({ gone }); });
  child.once('error', (error) => { gone ??= error.message; heard?.({ gone }); });
  return {
    async asks(what) {
      const first = await ready;
      if (gone) return { gone };
      if (first?.gone) return first;
      let [left, before] = [silent, performance.now()];
      const tells = () => {
        const [now, times] = [performance.now(), slow()];
        left -= (now - before) / times;
        before = now;
        if (left <= 0) { gone = `it gave no answer for ${silent / 1000} s`; child.kill('SIGKILL'); } else if (times > 1 && child.connected) child.send({ slow: times }, () => {});
      };
      const timer = setInterval(tells, Math.min(TELLS_MS, silent));
      const answer = await new Promise((resolve) => { heard = resolve; child.send({ ...what, slow: slow() }, (error) => { if (error) resolve({ gone: gone ?? error.message }); }); });
      clearInterval(timer);
      return answer;
    },
    /** What it has printed since somebody asked last. */
    said() { const all = said; said = ''; return all; },
    kill() { child.kill('SIGKILL'); },
  };
}

/** By file, the numbers of the tests of which `is` says yes to their name and the reason to skip them. It runs none. */
export async function lists({ files, cwd, env, is }) {
  const its = worker({ cwd, env });
  const all = new Map();
  try {
    for (const file of files) {
      const { tests, gone, broken } = await its.asks({ do: 'list', file });
      if (!tests) throw new Error(`${file} does not say its tests: ${gone ?? broken}`);
      const those = new Set(tests.flatMap((one, nth) => is(one) ? [nth] : []));
      if (those.size) all.set(file, those);
    }
  } finally { its.kill(); }
  return all;
}
/** `warms`: the first process loads all files before the others begin, so that Node makes its code of them once and not in each. `times`: what each test took last, by file and name order. `chosen`: by file, the numbers of the only tests to run. With `firstRed` nothing begins any more once one is red. */
export async function runs({ files, jobs, cwd, env, times = {}, silent, slow, most, clock, chosen, firstRed = false, warms = false }) {
  const cost = (file) => (times[file] ?? [100]).reduce((sum, ms) => sum + ms, 0);
  const open = files.toSorted((a, b) => cost(b) - cost(a)).map((file) => ({ file, next: 0, count: chosen ? Math.max(...chosen.get(file)) + 1 : Infinity, broken: false }));
  const left = ({ file, next }) => (times[file] ?? []).slice(next).reduce((sum, ms) => sum + ms, 0);
  const [told, broken, ended] = [[], [], []];
  const isOver = () => firstRed && (broken.length > 0 || told.some((one) => one.ok === false));
  const begins = () => worker({ cwd, env, silent, slow });
  const first = warms && jobs > 1 ? begins() : null;
  await first?.asks({ do: 'warm', files });
  await Promise.all(Array.from({ length: jobs }, async (_, at) => {
    let its = (at === 0 && first) || begins();
    let ran = new Set();
    /** Its last deeds, and what it has used. */
    const closes = async () => {
      const last = await its.asks({ do: 'ends' });
      its.kill();
      if (last.gone) { broken.push({ files: [...ran], why: last.gone }); return; }
      for (const why of last.bad) broken.push({ files: [...ran], why });
      ended.push({ ...last, files: [...ran] });
    };
    let own = null;
    const pick = () => {
      if (own && own.next < own.count && !own.broken) return own;
      const waiting = open.filter((one) => !one.broken && one.next < one.count);
      return own = waiting.find((one) => one.next === 0) ?? waiting.toSorted((a, b) => left(b) - left(a))[0] ?? null;
    };
    for (let one = pick(); one && !isOver(); one = pick()) {
      const nth = one.next;
      one.next += 1;
      if (chosen && !chosen.get(one.file).has(nth)) continue;
      ran.add(one.file);
      const answer = await its.asks({ do: 'run', file: one.file, nth, most, clock });
      if (answer.gone || answer.broken) {
        broken.push({ files: [one.file], why: answer.gone ?? answer.broken });
        one.broken = true;
        if (answer.gone) { its = begins(); ran = new Set(); }
        continue;
      }
      if (!chosen) one.count = answer.count;
      if (answer.late?.length) broken.push({ files: [one.file], why: `something that a test left behind failed after it: ${answer.late.join('\n')}` });
      if (answer.name !== undefined) told.push({ ...answer, nth, said: its.said() });
      if (answer.isSpoiled) { await closes(); its = begins(); ran = new Set(); }
    }
    await closes();
  }));
  if (!isOver()) for (const { file } of open.filter((one) => !one.broken && one.next < one.count)) broken.push({ files: [file], why: 'nobody was left to run all of it' });
  return { told, broken, ended };
}
