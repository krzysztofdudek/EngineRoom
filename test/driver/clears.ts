// Clears what a test with a home of its own leaves on a Mac: its services, its programs and its folder. It begins when its input ends, and that comes
// also when somebody has cut the test. Its words are the home, and the names of services beside those of the workers.
import { readdir, readFile, rm } from 'node:fs/promises';
import { everybody, takesAway } from './system.ts';

const [, , home = '', ...labels] = process.argv;
if (!/^\/private\/tmp\/person-\w{6}$/.test(home)) throw new Error(`no home of a test: ${home}`);
for await (const _ of process.stdin) { /* Nobody says anything. */ }
for (let round = 0; round < 3; round += 1) {
  // Commands first, because one that lives starts a new receiver.
  for (const { number, command, said } of await everybody()) {
    if (number === process.pid || (!command.includes(`${home}/`) && !` ${said} `.includes(` HOME=${home} `))) continue;
    try { process.kill(number, 'SIGKILL'); } catch { /* It has ended by itself. */ }
  }
  await takesAway(`${home}/.oma/engine-room/data/doors`, labels);
}
for (const run of await readdir(`${home}/.oma/engine-room/cache/jobs/runs`).catch(() => [])) {
  const tmp = await readFile(`${home}/.oma/engine-room/cache/jobs/runs/${run}/tmp`, 'utf8').catch(() => '');
  if (/^(\/private)?\/tmp\/j-\w{6}$/.test(tmp)) await rm(tmp, { recursive: true, force: true });
}
await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
