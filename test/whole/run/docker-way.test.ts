// From a typed command to a container and back, with every program that ships.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import test from 'node:test';
import { promisify } from 'node:util';
import { IN_RUN, type InRun } from '../../../src/shared/domain/run-folder.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { asks, boxOf, NO_DOCKER, throwaway } from '../../driver/docks.ts';
import { HELD_UP } from '../../driver/good.ts';
import { twoHomes } from '../../driver/homes.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { partHeld, partKilled, until } from '../../driver/starts.ts';
import { IS_MAC } from '../../driver/system.ts';

/** Has the Docker that the job was given start a container, says its number, and waits until it is over. */
const JOB = `import { request } from 'node:http';
const socketPath = process.env.DOCKER_HOST.slice('unix://'.length);
const ask = (path, json) => new Promise((done, fails) => {
  const asked = request({ socketPath, method: 'POST', path, headers: { 'Content-Type': 'application/json' } }, (answer) => { let text = ''; answer.on('data', (part) => { text += part; }).once('end', () => done(text && JSON.parse(text))); });
  asked.once('error', fails).end(JSON.stringify(json ?? {}));
});
const { Id } = await ask('/containers/create', JSON.parse(process.argv[2]));
await ask(\`/containers/\${Id}/start\`);
console.log(\`container \${Id}\`);
const { StatusCode, ...said } = await ask(\`/containers/\${Id}/wait\`);
if (StatusCode === undefined) console.log(JSON.stringify(said));
process.exit(StatusCode ?? 99);
`;
/** The containers that this Docker has ever made, as it says itself. An empty Docker alone shows nothing: the job may have worked in another one. */
async function madeIn(socket: string): Promise<readonly string[]> {
  const ask = asks(socket);
  // With the time by its own clock it tells what was, and waits for nothing more.
  const { SystemTime } = (await ask('GET', '/info')).json as { SystemTime: string };
  const { text } = await ask('GET', `/events?since=0&until=${Date.parse(SystemTime) / 1_000}&filters=${encodeURIComponent('{"type":["container"],"event":["create"]}')}`);
  return text.split('\n').filter(Boolean).map((line) => (JSON.parse(line) as { Actor: { ID: string } }).Actor.ID);
}
/** A worker gets no `DOCKER_HOST` from its receiver, and looks for Docker in its home. There a context names this one, or it would take the one of the computer. */
async function choosesDocker(home: string, socket: string): Promise<void> {
  const at = `${home}/.docker/contexts/meta/${createHash('sha256').update('own').digest('hex')}`;
  await mkdir(at, { recursive: true });
  await writeFile(`${at}/meta.json`, JSON.stringify({ Name: 'own', Metadata: {}, Endpoints: { docker: { Host: `unix://${socket}`, SkipTLSVerify: false } } }));
  await writeFile(`${home}/.docker/config.json`, JSON.stringify({ currentContext: 'own' }));
}
const numberIn = (out: string) => /^container ([0-9a-f]{64})$/m.exec(out)?.[1] ?? assert.fail(out);
const files = { 'job.mjs': JOB, 'lease.json': JSON.stringify({ form: 1, jobs: [{ command: 'node job.mjs *', programs: ['docker'] }] }) };

test('real way: a job that names Docker starts a container on the other computer, and nothing of it stays', { skip: NOT_REAL || NO_DOCKER }, async (t) => {
  const dock = await throwaway(false);
  t.after(() => dock.ends());
  const homes = await twoHomes(t, { files, heavyOn: ['Heron', 'Anvil'] });
  const [heron, anvil] = [await homes.computer('Heron', 0), await homes.computer('Anvil', cpus().length)];
  await choosesDocker(`${homes.root}/anvil`, dock.socket);
  await homes.queue();
  await heron.receiver();
  await anvil.receiver();
  const typed = heron.types('cpu', '--', 'node', 'job.mjs', JSON.stringify(boxOf(['sh', '-c', 'exit 7'])));
  assert.equal(await typed.ended, 7, `${typed.out()}${typed.err()}`);
  assert.match(typed.out(), /^container [0-9a-f]{64}\n$/);
  assert.ok((await madeIn(dock.socket)).includes(numberIn(typed.out())), 'the job worked in this Docker and in no other');
  assert.deepEqual((await asks(dock.socket)('GET', '/containers/json?all=1')).json, []);
});

/** It writes down that it has begun, and is over once somebody writes into the way beside the homes. */
const WAITS = `import { appendFileSync, readFileSync } from 'node:fs'; appendFileSync(\`\${process.env.HOME}/../began\`, 'once\\n');\n${JOB.replace('const { StatusCode', "readFileSync(`${process.env.HOME}/../go`); console.log('goes on');\nconst { StatusCode")}`;
test('real way: while the receiver is killed, and while a new version takes its place, a job with Docker runs once and keeps its own exit', { skip: NOT_REAL || NO_DOCKER }, async (t) => {
  const dock = await throwaway(false);
  t.after(() => dock.ends());
  const homes = await twoHomes(t, { may: HELD_UP, files: { ...files, 'job.mjs': WAITS }, heavyOn: ['Heron', 'Anvil'] });
  const { root } = homes;
  await promisify(execFile)('mkfifo', [`${root}/go`]);
  const [heron, anvil] = [await homes.computer('Heron', 0), await homes.computer('Anvil', cpus().length)];
  await choosesDocker(`${root}/anvil`, dock.socket);
  await homes.queue();
  await heron.receiver();
  let receiver = await anvil.receiver();
  const jobs = `${root}/anvil/.oma/engine-room/cache/jobs/runs`;
  for (const [nth, how] of (['kill', 'goes'] as const).entries()) {
    const typed = heron.types('cpu', '--', 'node', 'job.mjs', JSON.stringify(boxOf(['sh', '-c', `exit ${7 + nth}`])));
    await typed.says('\n');
    const [run = ''] = (await readdir(jobs)).filter(isMark);
    const lies = (await readdir(`${jobs}/${run}`)).toSorted();
    assert.deepEqual(lies, ['asks-docker', 'door', 'files', 'git', 'output', 'tmp'].filter((name) => name !== 'files' || lies.includes(name)), 'each of them is known, and stands there once');
    assert.ok(lies.every((name) => IN_RUN.includes(name as InRun)));
    assert.deepEqual([(await lstat(`${jobs}/${run}/door`)).isSocket(), (await lstat(`${jobs}/${run}/asks-docker`)).isFile()], [true, true]);
    await receiver[how]();
    receiver = await anvil.receiver();
    await writeFile(`${root}/go`, 'on');
    assert.equal(await typed.ended, 7 + nth, `${how}: ${typed.out()}${typed.err()}`);
    assert.match(typed.out(), /^container [0-9a-f]{64}\ngoes on\n$/);
    assert.ok((await madeIn(dock.socket)).includes(numberIn(typed.out())), 'the job worked in this Docker and in no other');
    assert.equal(await readFile(`${root}/began`, 'utf8'), 'once\n'.repeat(nth + 1), how);
    assert.deepEqual((await asks(dock.socket)('GET', '/containers/json?all=1')).json, []);
  }
});

/** The throwaway one cannot hold a container still, so here it is the Docker of this computer. The test touches one container there, by its number. */
const HERE = '/var/run/docker.sock';
test('real way: a worker that is ended from outside leaves no container, also not one that somebody holds still', { skip: NOT_REAL || (IS_MAC && 'a Mac has no Docker for jobs') || (!existsSync(HERE) && 'no Docker here') }, async (t) => {
  const ask = asks(HERE);
  const homes = await twoHomes(t, { files, heavyOn: ['Heron', 'Anvil'], own: { DOCKER_HOST: `unix://${HERE}` } });
  const [heron, anvil] = [await homes.computer('Heron', 0), await homes.computer('Anvil', cpus().length)];
  await homes.queue();
  await heron.receiver();
  await anvil.receiver();
  const typed = heron.types('cpu', '--', 'node', 'job.mjs', JSON.stringify(boxOf(['sleep', '1100'])));
  await typed.says('\n');
  const first = numberIn(typed.out());
  t.after(async () => { if ((await ask('DELETE', `/containers/${first}?force=1`)).status !== 404) console.log(`ends what is left: container ${first}`); });
  assert.equal((await ask('POST', `/containers/${first}/pause`)).status, 204);
  const jobs = `${homes.root}/anvil/.oma/engine-room/cache/jobs/runs`;
  const [run = ''] = (await readdir(jobs)).filter(isMark);
  const tmp = await readFile(`${jobs}/${run}/tmp`, 'utf8');
  // Held still it cannot end anything itself, and nobody waits for it, because the job is withdrawn. No next job comes to clear up.
  const doors = `${homes.root}/anvil/.oma/engine-room/data/doors`;
  await partHeld(doors);
  assert.equal(await heron.types('cancel', '1').ended, 0);
  await partKilled(doors);
  // The folder of the run goes last, so before that the receiver still clears up.
  await until(async () => !existsSync(`${jobs}/${run}`));
  assert.deepEqual([(await ask('GET', `/containers/${first}/json`)).status, existsSync(tmp)], [404, false]);
});
