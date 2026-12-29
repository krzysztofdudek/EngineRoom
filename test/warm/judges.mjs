// Plants faults in processes that stay, one after another in each. Only a red test catches a fault: when a process dies, falls silent or
// is spoiled, a new one takes its place and the fault is not judged here.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lostIn } from '../places.mjs';
import { runs, worker } from './pool.mjs';

const SILENT_MS = 60_000;
/** A fault can make a test go on for ever. It gets so much processor time, or fifty times what it takes without the fault, and by the clock so long, or twenty times. */
const [ENDLESS_MS, WAITS_MS] = [500, 2_000];
/** Each fault leaves the modules that it was loaded with, and nobody can take them out again. */
const FULL_MB = 700;

/** Gives the answer to each fault, or says why none can be judged. */
export async function judges({ root, faults, jobs, holds, env }) {
  const files = [...new Set(faults.flatMap(({ tests }) => tests))].filter((file) => existsSync(join(root, file)));
  const calm = await runs({ files, jobs, cwd: root, env });
  const red = [...calm.told.filter((one) => one.ok === false).map(({ name, file, why }) => `FAILED ${name}\n  ${file}\n  ${why}`), ...calm.broken.map(({ files: those, why }) => `FAILED to run ${those.join(', ')}: ${why}`)];
  if (red.length) return `red on the program as it is, so no planted fault can prove anything\n${red.join('\n')}`;
  /** The shortest first, because the first red one is enough. */
  const tests = calm.told.filter((one) => !one.skipped).toSorted((a, b) => a.ms - b.ms);
  const answers = new Map();
  const waiting = faults.toSorted((a, b) => a.tests[0] < b.tests[0] ? -1 : 1);
  await Promise.all(Array.from({ length: Math.min(jobs, waiting.length) }, async () => {
    let its = null;
    for (let fault = waiting.shift(); fault; fault = waiting.shift()) {
      const lost = lostIn(root, fault);
      if (lost) { answers.set(fault, { how: 'plants nothing' }); continue; }
      const text = readFileSync(join(root, fault.at), 'utf8').replace(fault.swap[0], () => fault.swap[1]);
      const from = performance.now();
      its ??= worker({ cwd: root, env, holds, silent: SILENT_MS });
      const answer = await its.asks({ do: 'judge', at: fault.at, text, tests: tests.filter(({ file }) => fault.tests.includes(file)).map(({ file, nth, ms }) => ({ file, nth, most: Math.max(ENDLESS_MS, ms * 50), clock: Math.max(WAITS_MS, ms * 20) })) });
      if (answer.isSpoiled) {
        // A test that never ended may still go on there, so another process says whether it is green without the fault.
        its.kill();
        its = worker({ cwd: root, env, holds, silent: SILENT_MS });
        if (answer.how === 'caught') answer.calm = (await its.asks({ do: 'run', file: answer.file, nth: answer.nth, most: answer.most, clock: answer.clock })).ok === true;
      }
      const isSpoiled = answer.gone !== undefined || answer.how === 'spoiled' || answer.calm === false;
      answers.set(fault, isSpoiled ? { how: answer.gone ? `its process went: ${answer.gone.split('\n')[0]}` : 'its process was spoiled' } : { ...answer, ms: performance.now() - from });
      if (isSpoiled || answer.holds > FULL_MB) { its.kill(); its = null; }
    }
    its?.kill();
  }));
  return answers;
}
