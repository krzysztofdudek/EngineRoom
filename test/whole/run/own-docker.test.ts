// Docker in the person's own folder: a command there uses their containers and volumes as they do themselves, and only what it has made
// goes. With the programs of Docker, and a Docker that is thrown away.
import assert from 'node:assert/strict';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { dockerOn } from '../../../src/run/adapters/docker/linux.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { BARE, dockerAt, PROGRAMS, SMALL } from '../../driver/docker-cli.ts';
import { NO_DOCKER, onThis, throwaway } from '../../driver/docks.ts';
import { twoHomes } from '../../driver/homes.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { partKilled, until } from '../../driver/starts.ts';

const skip = NOT_REAL || NO_DOCKER;
const STAYS = [SMALL, 'sleep', '1100'];
const service = (volume: string, more: object = {}) => ({ image: SMALL, network_mode: 'none', stop_signal: 'SIGKILL', command: ['sleep', '1100'], volumes: [...PROGRAMS, `${volume}:/s`], ...more });

test('real own docker: whatever a command does with Docker, what was there before stays and what it has made goes', { skip }, async (t) => {
  const own = await throwaway(true);
  const at = await onThis(t, own, dockerOn);
  t.after(() => own.ends());
  const folder = at.folder('shop');
  await mkdir(folder, { recursive: true });
  const laysOut = (more: object = {}) => writeFile(join(folder, 'compose.yml'), JSON.stringify({ name: 'shop', services: { db: service('data', more), web: service('data'), bare: { ...service('data'), profiles: ['bare'], volumes: [...PROGRAMS, '/own'] } }, volumes: { data: {} } }));
  await laysOut();
  const person = dockerAt(own.socket, folder, own.folder);
  const numbers = async () => Object.fromEntries((await person.good('ps', '-a', '--no-trunc', '--format', '{{.Names}} {{.ID}} {{.State}}')).trim().split('\n').filter(Boolean).map((line) => { const [name = '', number, state] = line.split(' '); return [name, { number, state }]; }));
  const volumes = async () => (await person.good('volume', 'ls', '-q')).trim().split('\n').toSorted();
  let nth = 0;
  /** One command in the folder, from its door to its end. */
  async function command(does: (docker: ReturnType<typeof dockerAt>) => Promise<unknown>, ends: 'itself' | 'killed' = 'itself') {
    const run = `a${nth += 1}`;
    const job = await at.job(run, { folder });
    const { path } = await job.opens();
    await does(dockerAt(path, folder, job.at.tmp));
    if (ends === 'itself') assert.equal(await job.docker.clear(), 'cleared');
    else assert.equal(await (await at.job('other', { copy: 'c1' })).docker.ends({ run: given(isMark, run), noted: { ...job.at, began: 0 }, isTaken: false }), 'done');
    await job.drops();
  }

  await person.good('compose', 'up', '-d', 'db');
  await person.good('compose', 'exec', '-T', 'db', 'sh', '-c', 'echo early > /s/lines');
  await person.good('compose', '--profile', 'bare', 'up', '-d', 'bare');
  await person.good('run', '-d', '--name', 'old', '-v', 'kept:/s', ...BARE, ...STAYS);
  await person.good('create', '--name', 'rests', ...BARE, ...STAYS);
  const loose = (await person.good('volume', 'create')).trim();
  const [before, had] = [await numbers(), await volumes()];
  assert.equal(had.length, 4, 'two with a name, and two without, one of which nobody holds');
  const same = async (why: string, but: object = {}) => { assert.deepEqual([await numbers(), await volumes()], [{ ...before, ...but }, had], why); };

  await command(async ({ good }) => { await good('run', '-d', '--name', 'new', ...BARE, ...STAYS); await good('run', '-d', '-v', '/own', ...BARE, ...STAYS); });
  await same('one that goes on, and the volume without a name of another');
  await command(({ good }) => good('run', '-d', '-v', 'kept:/s', '-v', 'shop_data:/d', ...BARE, SMALL, 'sh', '-c', 'cp /d/lines /s; tail -f /dev/null'));
  await same('beside those that were there, with their volumes');
  await command(({ good }) => good('run', '-d', '-v', `${loose}:/s`, ...BARE, ...STAYS));
  await same('with a volume without a name that was there');
  await command(({ good }) => good('run', '--rm', ...BARE, SMALL, 'true'));
  await same('one that goes by itself');
  for (const ends of ['itself', 'killed'] as const) {
    await command(async ({ starts }) => { const typed = starts(['run', '--name', 'cut', ...BARE, SMALL, 'sh', '-c', 'trap "exit 0" TERM; echo runs; tail -f /dev/null & wait']); await typed.says; await typed.kill(); }, ends);
    await same(`the command was ended, and its worker ${ends === 'killed' ? 'too' : 'cleared up'}`);
  }
  await command(async ({ good }) => {
    assert.equal(await good('exec', 'old', 'echo', 'inside'), 'inside\n');
    assert.equal(await good('compose', 'exec', '-T', 'db', 'cat', '/s/lines'), 'early\n');
    assert.match(await good('compose', 'ps', '--format', '{{.Service}}'), /^db$/m);
  });
  await same('work in those that were there');
  await command(async ({ good }) => { await good('compose', 'up', '-d'); assert.equal((await numbers())['shop-web-1']?.state, 'running'); });
  await same('of its services the one that was not there goes');

  await Promise.all([
    command(async ({ good }) => { await good('run', '-d', '--name', 'made', ...BARE, ...STAYS); }),
    command(async ({ good }) => { await good('exec', 'old', 'true'); await good('restart', '-t', '0', 'old'); }),
  ]);
  await same('two commands at once');
  await command(({ good }) => good('start', 'rests'));
  const rests = { ...before.rests, state: 'running' };
  await same('one that rested goes on', { rests });

  // What takes the place of the person's own is as much theirs, with all that it held.
  const states = async () => Object.fromEntries(Object.entries(await numbers()).map(([name, { state }]) => [name, state]));
  const [all, last] = [await states(), async () => (await numbers())['shop-db-1']?.number];
  await person.good('compose', 'exec', '-T', 'bare', 'sh', '-c', 'echo orders > /own/lines');
  for (const [nth, ends] of (['itself', 'killed'] as const).entries()) {
    const was = await last();
    await command(async ({ good }) => { await good('rm', '-f', 'old'); await good('run', '-d', '--name', 'old', '-v', 'kept:/s', ...BARE, ...STAYS); }, ends);
    await laysOut({ environment: { A: `${nth}` } });
    await command(({ good }) => good('compose', '--profile', 'bare', 'up', '-d', '--force-recreate', 'bare', 'db', 'web'), ends);
    assert.deepEqual([await states(), await volumes()], [all, had], `${ends}, and web, which was not there, goes`);
    assert.notEqual(await last(), was);
    await command(({ good }) => good('exec', 'old', 'true'));
    assert.deepEqual(await states(), all, 'the next command takes none of them away either');
  }
  assert.equal(await person.good('compose', 'exec', '-T', 'bare', 'cat', '/own/lines'), 'orders\n', 'in a volume without a name');
  assert.equal(await person.good('compose', 'exec', '-T', 'db', 'cat', '/s/lines'), 'early\n');
});

/** Compose with networks of its own, in a Docker with all rights: without them a container gets no network. */
test('real own docker: of two commands of one compose project at once each takes away what it has made, and every network stays', { skip }, async (t) => {
  const own = await throwaway(false);
  const at = await onThis(t, own, dockerOn);
  t.after(() => own.ends());
  const folder = at.folder('shop');
  await mkdir(folder, { recursive: true });
  const box = { image: SMALL, stop_signal: 'SIGKILL', volumes: PROGRAMS };
  await writeFile(join(folder, 'compose.yml'), JSON.stringify({ name: 'shop', services: { db: { ...box, command: ['sleep', '1100'] }, tests: { ...box, depends_on: ['db'] }, alone: { ...box, command: ['sleep', '1100'] } } }));
  const person = dockerAt(own.socket, folder, own.folder);
  const sees = async () => [await person.good('ps', '-a', '--format', '{{.Label "com.docker.compose.service"}}'), await person.good('network', 'ls', '--filter', 'label=com.docker.compose.project', '--format', '{{.Name}}')].map((all) => all.trim().split('\n').filter(Boolean).toSorted());
  const begins = async (run: string) => {
    const job = await at.job(run, { folder });
    const { path } = await job.opens();
    return { docker: dockerAt(path, folder, job.at.tmp), ends: async () => { assert.equal(await job.docker.clear(), 'cleared'); await job.drops(); } };
  };
  const [first, second] = [await begins('a1'), await begins('b2')];
  await first.docker.good('compose', 'run', '--rm', 'tests', 'true');
  const typed = second.docker.starts(['compose', 'run', '--rm', '-T', 'tests', 'sh', '-c', 'echo runs; exec tail -f /dev/null']);
  await typed.says;
  await first.ends();
  assert.deepEqual(await sees(), [['tests'], ['shop_default']], 'the database was made by the first one');
  await typed.kill();
  await second.ends();
  assert.deepEqual(await sees(), [[], ['shop_default']]);

  const [third, fourth] = [await begins('c3'), await begins('d4')];
  await third.docker.good('compose', 'create', 'db');
  await fourth.docker.good('compose', 'create', 'alone');
  await third.ends();
  await fourth.docker.good('compose', 'start', 'alone');
  await fourth.ends();
  assert.deepEqual(await sees(), [[], ['shop_default']]);

  await person.good('compose', 'up', '-d', 'db');
  const makesNet = ['network', 'create', '--label', 'com.docker.compose.project=empty', 'theirs'];
  await person.good(...makesNet);
  const anew = await begins('e5');
  await anew.docker.good('network', 'rm', 'theirs');
  await anew.docker.good(...makesNet);
  await anew.docker.good('compose', 'down', '-t', '0');
  await anew.docker.good('compose', 'up', '-d', 'db', 'alone');
  await anew.ends();
  assert.deepEqual(await sees(), [['db'], ['shop_default', 'theirs']], 'what the person had stays, although all of it was made anew');
});

test('real own docker: a job on a copy that has not named Docker uses what was there before it, also what nobody has labelled, and only what it has made goes', { skip }, async (t) => {
  const own = await throwaway(false);
  const at = await onThis(t, own, dockerOn);
  t.after(() => own.ends());
  const copy = at.copy('c1');
  await mkdir(copy, { recursive: true });
  const box = { image: SMALL, stop_signal: 'SIGKILL', command: ['sleep', '1100'] };
  await writeFile(join(copy, 'compose.yml'), JSON.stringify({ name: 'shop', services: { store: { ...box, volumes: [...PROGRAMS, 'data:/s'] } }, volumes: { data: {} } }));
  const person = dockerAt(own.socket, copy, own.folder);
  const lines = async (...words: readonly string[]) => (await person.good(...words)).trim().split('\n').filter(Boolean).toSorted();
  const sees = async () => ({ containers: await lines('ps', '-a', '--format', '{{.Names}} {{.State}}'), networks: await lines('network', 'ls', '--filter', 'type=custom', '--format', '{{.Name}}'), volumes: await lines('volume', 'ls', '-q') });
  let nth = 0;
  async function job(ends: 'itself' | 'killed', does: (good: ReturnType<typeof dockerAt>['good']) => Promise<unknown>) {
    const run = `a${nth += 1}`;
    const one = await at.job(run, { copy: 'c1' });
    const { path } = await one.opens(false);
    await does(dockerAt(path, copy, one.at.tmp).good);
    if (ends === 'itself') assert.equal(await one.docker.clear(), 'cleared');
    else assert.equal(await (await at.job('b2', { copy: 'c2' })).docker.ends({ run: given(isMark, run), noted: { ...one.at, began: 0 }, isTaken: false }), 'done');
    await one.drops();
  }

  const alone = BARE.slice(2);
  await person.good('network', 'create', 'net');
  await person.good('run', '-d', '--name', 'store', '--network', 'net', '-v', 'kept:/s', ...alone, SMALL, 'sh', '-c', 'echo early > /s/lines; tail -f /dev/null');
  // An earlier version left this one.
  await person.good('run', '-d', '--name', 'db', ...alone, ...STAYS);
  const before = await sees();
  const more = (volumes: readonly string[]) => ({ ...before, volumes: [...before.volumes, ...volumes].toSorted() });

  for (const ends of ['itself', 'killed'] as const) {
    await job(ends, async (good) => { assert.equal(await good('run', '--rm', '-v', 'kept:/s', ...BARE, SMALL, 'cat', '/s/lines'), 'early\n'); });
    assert.deepEqual(await sees(), before, `${ends}: a volume that was there`);
    await job(ends, (good) => good('run', '-d', '--name', 'joins', '--network', 'net', ...alone, ...STAYS));
    assert.deepEqual(await sees(), before, `${ends}: a network that was there`);
    await job(ends, async (good) => { assert.equal(await good('exec', 'store', 'cat', '/s/lines'), 'early\n'); });
    assert.deepEqual(await sees(), before, `${ends}: a container that was there`);
    await job(ends, (good) => good('run', '-d', '--name', 'may-all', '--privileged', ...BARE, ...STAYS));
    assert.deepEqual(await sees(), before, `${ends}: one with all rights`);
    await job(ends, async (good) => { await good('rm', '-f', 'db'); await good('run', '-d', '--name', 'db', ...alone, ...STAYS); });
    assert.deepEqual(await sees(), before, `${ends}: the name of one that was there`);
  }
  for (const [at, ends] of (['itself', 'killed', 'itself'] as const).entries()) {
    await job(ends, async (good) => {
      await good('compose', 'up', '-d');
      assert.equal(await good('compose', 'exec', '-T', 'store', 'sh', '-c', 'echo more >> /s/lines; grep -c more /s/lines'), `${at + 1}\n`);
    });
    assert.deepEqual(await sees(), more(['shop_data']), 'its network and its container go, and its volume waits for the next one');
  }
});

test('real own docker: a command typed with --here, whatever its settings say, leaves none of its containers, also when it or its worker is ended', { skip }, async (t) => {
  const own = await throwaway(false);
  t.after(() => own.ends());
  const person = dockerAt(own.socket, own.folder, own.folder);
  const homes = await twoHomes(t, { files: { 'a.txt': 'high' }, heavyOn: ['Anvil'], own: { DOCKER_HOST: `unix://${own.socket}` } });
  const anvil = await homes.computer('Anvil', cpus().length);
  await homes.queue();
  await anvil.receiver();
  await person.good('run', '-d', '--name', 'old', ...BARE, ...STAYS);
  const names = async () => (await person.good('ps', '-a', '--format', '{{.Names}}')).trim().split('\n').toSorted();
  const here = (...words: readonly string[]) => anvil.types('--here', 'cpu', '--', 'docker', ...words);

  const made = here('run', '-d', '--name', 'new', ...BARE, ...STAYS);
  assert.equal(await made.ended, 0, made.err());
  assert.match(made.out(), /^[0-9a-f]{64}\n$/);
  assert.deepEqual(await names(), ['old']);
  const inside = here('exec', 'old', 'sh', '-c', 'exit 3');
  assert.equal(await inside.ended, 3, inside.err());
  assert.deepEqual(await names(), ['old']);

  const doors = `${homes.root}/anvil/.oma/engine-room/data/doors`;
  for (const [number, ends] of [['3', async () => { assert.equal(await anvil.types('cancel', '3').ended, 0); }], ['4', () => partKilled(doors)]] as const) {
    const cut = here('run', '--name', 'cut', ...BARE, SMALL, 'sh', '-c', 'trap "exit 0" TERM; echo runs; tail -f /dev/null & wait');
    await cut.says('runs\n');
    assert.deepEqual(await names(), ['cut', 'old'], number);
    await ends();
    await cut.ended;
    await until(async () => (await readdir(`${homes.root}/anvil/.oma/engine-room/cache/jobs/runs`)).filter(isMark).length === 0);
    assert.deepEqual(await names(), ['old'], number);
  }
});

test('real own docker: a job on a copy whose settings do not name Docker leaves none of its containers, also when it or its worker is ended', { skip }, async (t) => {
  const own = await throwaway(false);
  t.after(() => own.ends());
  const person = dockerAt(own.socket, own.folder, own.folder);
  // A worker for a copy gets no such variable from its receiver, so the settings say which Docker this is.
  const files = { 'lease.json': JSON.stringify({ form: 1, jobs: [{ command: 'sh *', env: { DOCKER_HOST: `unix://${own.socket}` } }] }), 'made.sh': `docker run -d --name new ${[...BARE, ...STAYS].join(' ')}\n`, 'cut.sh': `docker run --name cut ${[...BARE, SMALL].join(' ')} sh -c 'trap "exit 0" TERM; echo runs; tail -f /dev/null & wait'\n` };
  const homes = await twoHomes(t, { files, heavyOn: ['Heron', 'Anvil'], own: { DOCKER_HOST: `unix://${own.socket}` } });
  const anvil = await homes.computer('Anvil', cpus().length);
  await homes.queue();
  await anvil.receiver();
  await person.good('run', '-d', '--name', 'old', ...BARE, ...STAYS);
  const names = async () => (await person.good('ps', '-a', '--format', '{{.Names}}')).trim().split('\n').toSorted();
  const runs = (script: string) => anvil.types('cpu', '--system', 'any', '--', 'sh', script);

  const made = runs('made.sh');
  assert.equal(await made.ended, 0, made.err());
  assert.match(made.out(), /^[0-9a-f]{64}\n$/);
  assert.deepEqual(await names(), ['old']);

  for (const [number, ends] of [['2', async () => {}], ['3', () => partKilled(`${homes.root}/anvil/.oma/engine-room/data/doors`)]] as const) {
    const cut = runs('cut.sh');
    await cut.says('runs\n');
    assert.deepEqual(await names(), ['cut', 'old'], number);
    await ends();
    // Nobody wants it any more, so it is not given out again.
    assert.equal(await anvil.types('cancel', number).ended, 0);
    await cut.ended;
    await until(async () => (await readdir(`${homes.root}/anvil/.oma/engine-room/cache/jobs/runs`)).filter(isMark).length === 0);
    assert.deepEqual(await names(), ['old'], number);
  }
});
