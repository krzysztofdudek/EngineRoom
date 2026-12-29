// The Docker volumes that a project names, with the programs of Docker and a Docker of its own that is thrown away. What stands in
// them counts here, and not only that they are there.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { dockerOn } from '../../../src/run/adapters/docker/linux.ts';
import { isMark, isVolumeName } from '../../../src/shared/domain/texts.ts';
import { NO_DOCKER, onThis, throwaway } from '../../driver/docks.ts';
import { NOT_REAL } from '../../driver/real.ts';

const PROGRAMS = ['/usr', '/bin', '/lib', '/lib64'].filter((one) => existsSync(one)).map((one) => `${one}:${one}:ro`);
const LINES = 'sort /s/lines';
const adds = (line: string) => `echo ${line} >> /s/lines`;
const shares = (stay: boolean) => ({ volumes: ['store', 'before'].map((name) => given(isVolumeName, name)), stay });

test('real volumes: a store that jobs share keeps what they lay there, whoever makes it and however they end', { skip: NOT_REAL || NO_DOCKER }, async (t) => {
  const own = await throwaway(true);
  const at = await onThis(t, own, dockerOn);
  t.after(() => own.ends());
  /** Types `docker` at a socket, as a person or a job does. */
  const typesAt = (socket: string, cwd: string, home: string) => {
    const types = (words: readonly string[]) => new Promise<{ readonly code: number | null; readonly out: string; readonly bad: string }>((resolve) => {
      const child = spawn('docker', words, { cwd, env: { PATH: process.env.PATH, HOME: home, DOCKER_HOST: `unix://${socket}` }, stdio: ['ignore', 'pipe', 'pipe'] });
      let [out, bad] = ['', ''];
      child.stdout.on('data', (part: Buffer) => { out += part; });
      child.stderr.on('data', (part: Buffer) => { bad += part; });
      child.once('close', (code) => resolve({ code, out, bad }));
    });
    const good = async (...words: readonly string[]) => { const { code, out, bad } = await types(words); assert.equal(code, 0, `docker ${words.join(' ')}: ${bad}`); return out; };
    const sh = (line: string, ...mounts: readonly string[]) => good('run', '--rm', '--network', 'none', ...PROGRAMS.flatMap((one) => ['-v', one]), ...mounts, 'engine-room:small', 'sh', '-c', line);
    return { types, good, sh };
  };
  const job = async (run: string, copy: string, stay = true) => {
    const its = await at.job(run, { copy }, shares(stay));
    const { path } = await its.opens();
    return { ...its, ...typesAt(path, at.copy(copy), its.at.tmp) };
  };
  const person = typesAt(own.socket, own.folder, own.folder);

  await person.sh(adds('early'), '-v', 'before:/s');
  const first = await job('a1', 'c1');
  await first.sh(adds('one'), '-v', 'store:/s');
  await first.sh(adds('late'), '-v', 'before:/s');
  assert.equal(await first.docker.clear(), 'cleared');
  assert.equal(await person.sh(LINES, '-v', 'store:/s'), 'one\n', 'made by a job, and it stays');
  assert.equal(await person.sh(LINES, '-v', 'before:/s'), 'early\nlate\n', 'made by a person, and it stays');
  const says = async (name: string) => JSON.parse(await person.good('volume', 'inspect', '--format', '{{json .Labels}}', name));
  assert.deepEqual([await says('store'), await says('before') ?? {}], [{ 'engine-room.shared': 'true' }, {}], 'Docker writes nothing on one that is there');

  const [one, other] = [await job('b1', 'c1'), await job('b2', 'c2')];
  await Promise.all([one.sh(adds('two'), '--mount', 'type=volume,source=store,target=/s'), other.sh(adds('three'), '-v', 'store:/s')]);
  assert.equal((await one.good('volume', 'create', 'store')).trim(), 'store');
  await other.good('run', '-d', '--name', 'develops', '--label', `devcontainer.local_folder=${at.copy('c2')}`, '--network', 'none', '--stop-signal', 'SIGKILL', ...PROGRAMS.flatMap((path) => ['-v', path]), '--mount', 'type=volume,src=store,dst=/s', 'engine-room:small', 'sleep', '1100');
  const service = { image: 'engine-room:small', network_mode: 'none', stop_signal: 'SIGKILL', command: ['sleep', '1100'], volumes: [...PROGRAMS, 'packages:/s'] };
  await writeFile(join(at.copy('c1'), 'compose.yml'), JSON.stringify({ name: 'shop', services: { web: service }, volumes: { packages: { name: 'store' } } }));
  await one.good('compose', 'up', '-d');
  assert.equal(await one.good('compose', 'exec', '-T', 'web', 'sh', '-c', LINES), 'one\nthree\ntwo\n');
  await one.good('compose', 'down', '-v');
  const refused = await other.types(['volume', 'rm', 'store']);
  assert.deepEqual([refused.code, /engine-room: volume-stays store/.test(refused.bad)], [1, true], refused.bad);
  await other.good('volume', 'prune', '-a', '-f');
  assert.equal(await one.docker.clear(), 'cleared');
  // The worker of the other one was killed, and somebody else clears up behind it.
  await other.drops();
  assert.equal(await one.docker.ends({ run: given(isMark, 'b2'), noted: { ...other.at, began: 0 }, isTaken: false }), 'done');
  assert.equal(await one.docker.forget(at.copy('c2')), 'done');
  assert.deepEqual(await at.others.sees(), ['volume before', 'volume store']);
  assert.equal(await person.sh(LINES, '-v', 'store:/s'), 'one\nthree\ntwo\n');

  const apart = await job('d1', 'c4', false);
  await apart.sh(adds('its-own'), '-v', 'store:/s');
  await writeFile(join(at.copy('c4'), 'compose.yml'), JSON.stringify({ name: 'inn', services: { web: service }, volumes: { packages: { name: 'store' } } }));
  await apart.good('compose', 'up', '-d');
  assert.equal(await apart.good('compose', 'exec', '-T', 'web', 'sh', '-c', LINES), 'its-own\n');
  const again = await apart.types(['compose', 'up', '-d']);
  assert.deepEqual([again.code, /recreate/i.test(again.bad)], [0, false], again.bad);
  assert.equal(await apart.good('volume', 'ls', '-q', '--filter', 'name=^store$'), 'store\n');
  assert.equal(await apart.good('ps', '-q', '--filter', 'volume=store') === '', false);
  assert.match(await apart.good('inspect', 'inn-web-1'), /"Name": "store"/);
  assert.equal(await apart.docker.clear(), 'cleared');
  assert.deepEqual(await at.others.sees(), ['volume before', 'volume store']);
  assert.equal(await person.sh(LINES, '-v', 'store:/s'), 'one\nthree\ntwo\n', 'and nothing of it came into the shared one');
});
