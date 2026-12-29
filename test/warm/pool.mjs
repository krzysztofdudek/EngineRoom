// Gives the tests of many files to a few processes that stay, one test at a time. Whoever has no file left helps with the one that has
// the most to do, so all end at about the same moment.
import { fork } from 'node:child_process';

const PROCESS = new URL('process.mjs', import.meta.url);
/** Longer than any test may take there. After that the process answers nobody any more, so it runs in a circle. */
const SILENT_MS = 120_000;
/** Node would make its fastest code of nearly all of the program, in each process anew, and the tests are over before that pays. It throws young things away less often too. */
const THRIFTY = ['--efficiency-mode', '--max-semi-space-size=64'];

/** `asks` gives the answer, or what became of the process instead. */
export function worker({ cwd, env = {}, holds, silent = SILENT_MS }) {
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
      const timer = setTimeout(() => { gone = `it gave no answer for ${silent / 1000} s`; child.kill('SIGKILL'); }, silent);
      const answer = await new Promise((resolve) => { heard = resolve; child.send(what, (error) => { if (error) resolve({ gone: gone ?? error.message }); }); });
      clearTimeout(timer);
      return answer;
    },
    /** What it has printed since somebody asked last. */
    said() { const all = said; said = ''; return all; },
    kill() { child.kill('SIGKILL'); },
  };
}

/** `times`: what each test took last, by file and name order. With `firstRed` nothing begins any more once one is red. */
export async function runs({ files, jobs, cwd, env, times = {}, silent, most, clock, firstRed = false }) {
  const cost = (file) => (times[file] ?? [100]).reduce((sum, ms) => sum + ms, 0);
  const open = files.toSorted((a, b) => cost(b) - cost(a)).map((file) => ({ file, next: 0, count: Infinity, broken: false }));
  const left = ({ file, next }) => (times[file] ?? []).slice(next).reduce((sum, ms) => sum + ms, 0);
  const [told, broken, ended] = [[], [], []];
  const isOver = () => firstRed && (broken.length > 0 || told.some((one) => one.ok === false));
  await Promise.all(Array.from({ length: jobs }, async () => {
    let its = worker({ cwd, env, silent });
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
      ran.add(one.file);
      const answer = await its.asks({ do: 'run', file: one.file, nth, most, clock });
      if (answer.gone || answer.broken) {
        broken.push({ files: [one.file], why: answer.gone ?? answer.broken });
        one.broken = true;
        if (answer.gone) { its = worker({ cwd, env, silent }); ran = new Set(); }
        continue;
      }
      one.count = answer.count;
      if (answer.late?.length) broken.push({ files: [one.file], why: `something that a test left behind failed after it: ${answer.late.join('\n')}` });
      if (answer.name !== undefined) told.push({ ...answer, nth, said: its.said() });
      if (answer.isSpoiled) { await closes(); its = worker({ cwd, env, silent }); ran = new Set(); }
    }
    await closes();
  }));
  if (!isOver()) for (const { file } of open.filter((one) => !one.broken && one.next < one.count)) broken.push({ files: [file], why: 'nobody was left to run all of it' });
  return { told, broken, ended };
}
