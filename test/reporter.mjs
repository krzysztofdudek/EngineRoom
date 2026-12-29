// Tells test/run.mjs, one JSON line at a time, how each test ended and what its process did meanwhile.
import child from 'node:child_process';
import { subscribe } from 'node:diagnostics_channel';
import { syncBuiltinESMExports } from 'node:module';

/** Programs the tests start themselves. What those programs start in turn is not in it. */
const moments = [];
const started = [];
subscribe('child_process', ({ process: one }) => { moments.push(performance.now()); started.push(one); });
for (const name of ['spawnSync', 'execFileSync', 'execSync']) {
  const real = child[name];
  child[name] = (...all) => { moments.push(performance.now()); return real(...all); };
}
syncBuiltinESMExports();

/** A program that was told to end gets this long to do it before it counts as left. */
const ENDS_MS = 500;
async function left() {
  const alive = () => started.filter((one) => one.pid && one.exitCode === null && one.signalCode === null);
  // The end of this process does the same to their input, and whoever stays only for that is not left.
  for (const one of alive()) one.stdin?.destroy();
  if (alive().length) await Promise.race([Promise.all(alive().map((one) => new Promise((resolve) => { one.once('exit', resolve); }))), new Promise((resolve) => { setTimeout(resolve, ENDS_MS); })]);
  return alive().map(({ spawnargs }) => spawnargs.join(' '));
}

const line = (what) => `${JSON.stringify(what)}\n`;

export default async function* (events) {
  const during = new Map();
  let began;
  let measured = { piece: 0, all: 0 };
  for await (const { type, data } of events) {
    const top = data.nesting === 0;
    if (type === 'test:diagnostic' && data.message.startsWith('measured ')) measured = JSON.parse(data.message.slice('measured '.length));
    if (top && type === 'test:dequeue') began = performance.eventLoopUtilization();
    // How long the process had nothing to do meanwhile; a busy machine does not stretch it. The news of a test comes a moment after it, so its programs are counted by the clock.
    if (top && type === 'test:complete') during.set(`${data.file} ${data.name}`, { stood: performance.eventLoopUtilization(began).idle, programs: moments.filter((one) => one > performance.now() - data.details.duration_ms - 20).length });
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    const { error, duration_ms: ms, type: kind } = data.details;
    // A group only repeats what the tests in it say.
    yield line({ ok: type === 'test:pass', group: kind === 'suite' || error?.failureType === 'subtestsFailed', top, skipped: data.skip !== undefined || data.todo !== undefined, ...typeof data.skip === 'string' && { because: data.skip }, name: data.name, file: data.file, ms, ...top && during.get(`${data.file} ${data.name}`), why: error?.cause?.stack ?? error?.message });
  }
  const { user, system } = process.cpuUsage();
  yield line({ busy: (user + system) / 1000 - measured.all, piece: measured.piece, programs: moments.length, left: await left() });
}
