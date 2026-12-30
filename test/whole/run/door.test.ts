// The door between a job and its Docker, on real sockets. Mostly it leads to somebody who writes down every word that comes through,
// and at the end to a Docker of its own in a namespace that is thrown away.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync } from 'node:fs';
import { chmod, mkdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import type { Socket } from 'node:net';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { dockerOn } from '../../../src/run/adapters/docker/linux.ts';
import type { Shares } from '../../../src/run/ports/docker.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { LABELS, SHARED } from '../../../src/run/domain/boxes.ts';
import { isMark, isVolumeName, type ContainerNumber } from '../../../src/shared/domain/texts.ts';
import { asks, NO_DOCKER, onThis, throwaway } from '../../driver/docks.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { knocks, says, standsIn, type Heard, type Knock } from '../../driver/stand-in.ts';

const skip = NOT_REAL;
const [MINE, THEIRS] = ['1a'.repeat(32), '2b'.repeat(32)];
const CREATE = 'POST /containers/create';
const IMAGE = `sha256:${'7a'.repeat(32)}`;
/** The door lists the containers twice before it opens: for what a killed worker has left, and for what stands there then. */
const AT_OPENING = 2;
const volume = (name: string) => ['/volumes', name].join('/');
/** The folder of the first one cannot even be asked for. */
const boxes = (home: string, State: string, project = 'copies/c1') => [{ Id: THEIRS, Created: 1, State: 'running', Labels: {}, Mounts: [{ Type: 'bind', Source: `/${'x'.repeat(300)}` }] }, { Id: MINE, Created: 1, State, Labels: { 'devcontainer.local_folder': `${home}/${project}` }, Mounts: [] }];

/** A door of the run `a1`, whose copy has a development container, in front of somebody who answers so. */
async function hung(t: TestContext, answers: (heard: Heard, wire: Socket, home: string) => string | 'held' | undefined = () => undefined, { rootless = true, faster = 1, lent = false, shares = { volumes: [], stay: true } as Shares } = {}) {
  let [home, state] = ['', 'running'];
  const usual = ({ first }: Heard): string | undefined => {
    if (first.includes('/info ')) return says(200, { SecurityOptions: rootless ? ['name=seccomp', 'name=rootless'] : ['name=seccomp'], DockerRootDir: `${home}/data` });
    if (first.startsWith('GET /containers/json')) return says(200, boxes(home, state, lent ? 'person' : undefined));
    if (first.includes('/stop')) state = 'exited';
    if (first.includes('/start ')) state = 'running';
    if (first.startsWith(CREATE)) return says(201, { Id: MINE });
    if (/^GET \/images\/\S+\/json /.test(first)) return says(200, { Id: IMAGE });
    const name = /^GET \/containers\/(\w+)\/json/.exec(first)?.[1];
    if (name) { const one = [['web', MINE], ['theirs', THEIRS], ['2b2b', THEIRS]].find(([known, number]) => known === name || number === name)?.[1]; return one ? says(200, { Id: one, Mounts: [], HostConfig: {} }) : says(404, {}); }
    if (first.startsWith('GET /networks ')) return says(200, []);
    if (first.startsWith('GET /volumes ')) return says(200, { Volumes: [] });
    if (first.startsWith(`GET ${volume('theirs')} `)) return says(200, { Name: 'theirs', Labels: null });
    if (/^GET \/(networks|volumes)\//.test(first)) return first.includes('/bridge ') ? says(200, { Id: 'b', Name: 'bridge' }) : says(404, {});
    return undefined;
  };
  const stands = await standsIn(t, (heard, wire) => { const own = answers(heard, wire, home); return own === 'held' ? undefined : own ?? usual(heard) ?? says(200, {}); });
  home = stands.home;
  // Docker has made the last one for a container that was started without a door.
  for (const name of ['copies/c1', 'tmp', 'data', 'copies/c1.docker/deep', 'person']) await mkdir(join(home, name), { recursive: true });
  const docker = dockerOn(home, { ...realClock, ring: (after, what) => realClock.ring(after / faster, what) }, { DOCKER_HOST: `unix://${stands.socket}`, XDG_RUNTIME_DIR: `${home}/session` });
  const told: ContainerNumber[] = [];
  const door = await docker.door(given(isMark, 'a1'), { copy: lent ? null : join(home, 'copies/c1'), folder: lent ? join(home, 'person') : null, tmp: join(home, 'tmp') }, shares, (number) => { told.push(number); });
  if (typeof door === 'string') throw new Error('no door');
  stands.heard.length = 0;
  t.after(() => docker.clear());
  return { ...stands, docker, told, path: door.path, ask: asks(door.path), knock: () => knocks(door.path) };
}
const request = (first: string, lines: readonly string[] = [], body = '') => [`${first} HTTP/1.1`, 'Host: docker', ...lines, '', body].join('\r\n');
const sized = (first: string, body: string, ...lines: readonly string[]) => request(first, [`Content-Length: ${body.length}`, 'Content-Type: application/json', ...lines], body);
const statusOf = (text: string) => text.slice('HTTP/1.1 '.length).slice(0, 3);
const JSON_TYPE = 'Content-Type: application/json';
const newsOf = (Type: string, ID: string, Attributes = {}) => `${JSON.stringify({ Type, Action: 'a', Actor: { ID, Attributes } })}\n`;
const inPiece = (text: string) => `${text.length.toString(16)}\r\n${text}\r\n`;

test('real door: what is broken or too long ends at the door, and Docker hears none of it', { skip }, async (t) => {
  const { knock, heard } = await hung(t);
  const large = `{"Image":"a","Env":["${'x'.repeat(4_100_000)}"]}`;
  const broken: Readonly<Record<string, string>> = {
    'no request': 'hello\r\n\r\n', 'a head without an end': `GET /version HTTP/1.1\r\nA: ${'x'.repeat(70_000)}`, 'many lines': request('GET /version', Array(20_000).fill('A: b')),
    'two lengths': request(CREATE, ['Content-Length: 2', 'Content-Length: 40'], '{}'), 'a length and pieces': request(CREATE, ['Content-Length: 2', 'Transfer-Encoding: chunked'], '0\r\n\r\n'),
    'bare ends of lines': 'GET /version HTTP/1.1\nHost: docker\r\n\r\n', 'an older way to talk': 'GET /version HTTP/1.0\r\n\r\n', 'a way around the path': request('GET /containers/../version'), 'a full address': request('GET http://example.com/version'),
    'half a question': request(CREATE, ['Content-Length: 40', JSON_TYPE], '{"Image":"a"}'), 'a piece that is none': request(CREATE, ['Transfer-Encoding: chunked', JSON_TYPE], 'zz\r\n{}\r\n0\r\n\r\n'), 'a piece that is longer than it says': request(CREATE, ['Transfer-Encoding: chunked', JSON_TYPE], '1\r\n{}\r\n0\r\n\r\n'),
    'no JSON': sized(CREATE, '{"Image":'), 'JSON that is no text': sized(CREATE, '{"Image":"\xff"}'), 'a field twice': sized(CREATE, '{"HostConfig":{},"hostConfig":{"Privileged":true}}'), 'more than anybody means': sized(CREATE, large),
    'a form': request(CREATE, ['Content-Length: 2', 'Content-Type: application/x-www-form-urlencoded'], '{}'),
  };
  for (const [what, text] of Object.entries(broken)) {
    const answer = await knock().says(Buffer.from(text, 'latin1')).ends().all;
    assert.equal(statusOf(answer), '400', `${what}: ${answer.slice(0, 200)}`);
  }
  // What stands behind a body without an end may be a part of it.
  for (const [what, count] of [['a piece that is none', 1], ['a piece that is longer than it says', 1], ['more than anybody means', 1], ['no JSON', 2], ['a field twice', 2]] as const) {
    const answer = await knock().says(Buffer.from(broken[what] + sized(CREATE, '{'), 'latin1')).ends().all;
    assert.equal(answer.match(/HTTP\/1\.1 400/g)?.length, count, what);
    assert.equal(/connection: close/i.test(answer.slice(0, answer.indexOf('\r\n\r\n'))), count === 1, what);
  }
  assert.deepEqual(heard.map(({ first }) => first), []);
});

test('real door: the socket, the whole disk, the whole computer and the containers of others stay out of reach', { skip }, async (t) => {
  const { ask, heard, home } = await hung(t);
  const mount = (Source: string) => ({ Image: 'a', HostConfig: { Mounts: [{ Type: 'bind', Source, Target: '/x' }] } });
  for (const wants of [mount('/'), mount(home), mount(`${home}/data`), ...['runs', 'copies/c2', 'stores/s1', 'packages/p1', 'session/a'].map((name) => mount(`${home}/${name}`)), { Image: 'a', HostConfig: { Binds: ['/:/x:ro'] } }, { Image: 'a', HostConfig: { PidMode: 'host' } }, { Image: 'a', HostConfig: { Binds: ['theirs:/x'] } }, { Image: 'a', HostConfig: { VolumesFrom: ['theirs'] } }, { Image: 'a', HostConfig: { NetworkMode: `container:${THEIRS}` } }]) assert.equal((await ask('POST', '/containers/create', wants)).status, 403, JSON.stringify(wants));
  for (const [method, path] of [['GET', 'json'], ['GET', 'logs?stdout=1'], ['GET', 'archive?path=/'], ['POST', 'stop'], ['POST', 'attach?stream=1'], ['POST', 'start']] as const) for (const name of ['theirs', '2b2b', THEIRS]) assert.equal((await ask(method, `/containers/${name}/${path}`)).status, 404, `${method} ${name} ${path}`);
  assert.equal((await ask('POST', `/containers/${THEIRS}/exec`, { Cmd: ['a'] })).status, 404);
  assert.equal((await ask('POST', '/exec/3c3c/start', {})).status, 404, 'a program that the job has not made');
  for (const [path, json] of [['/commit?container=theirs', {}], ['/build?networkmode=container:theirs', {}], ['/build?networkmode=theirs', {}], ['/networks/bridge/connect', { Container: 'theirs' }], ['/networks/theirs/connect', { Container: 'web' }], ['/containers/theirs/update', {}]] as const) assert.equal((await ask('POST', path, json)).status, 404, path);
  assert.equal((await ask('DELETE', '/networks/bridge')).status, 404);
  assert.equal((await ask('DELETE', '/images/a')).status, 403);
  assert.deepEqual((await ask('POST', volume('create'), { Name: 'theirs' })).json, { message: 'engine-room: volume-of-another theirs' });
  for (const path of [volume('theirs'), '/networks/theirs', '/services/theirs', '/plugins/theirs/json']) assert.equal((await ask('GET', path)).status, 404, path);
  assert.deepEqual(heard.filter(({ first }) => !/^GET \/(containers|networks|volumes)\/\w+(\/json)? /.test(first)).map(({ first }) => first), [], 'Docker was only asked who it is');

  assert.equal((await ask('POST', '/containers/create', mount(`${home}/docker.sock`))).status, 201);
  assert.equal(JSON.parse(heard.find(({ first }) => first.startsWith(CREATE))?.body ?? '').HostConfig.Mounts[0].Source, `${home}/copies/c1.docker`, 'in the place of the socket stands this door');
  assert.equal((await ask('POST', '/containers/web/stop')).status, 200);
  assert.equal(heard.at(-1)?.first, `POST /containers/${MINE}/stop HTTP/1.1`, 'and a name is its number by then');
});

test('real door: behind a Docker with all rights a job gets nothing that its account may not have', { skip }, async (t) => {
  const { ask, home } = await hung(t, undefined, { rootless: false });
  const mount = async (Source: string, ReadOnly: boolean) => (await ask('POST', '/containers/create', { Image: 'a', HostConfig: { Mounts: [{ Type: 'bind', Source, Target: '/x', ReadOnly }] } })).status;
  assert.deepEqual([await mount(`${home}/copies/c1`, false), await mount('/usr', true), await mount('/usr', false), await mount('/sys', true), await mount(`/${'x'.repeat(300)}`, true)], [201, 201, 403, 403, 403]);
  assert.equal((await ask('POST', '/containers/web/exec', { Cmd: ['a'], Privileged: true })).status, 403);
});

test('real door: a command in the folder of a person reaches all that is there, and only what it makes is noted', { skip }, async (t) => {
  const [NAMELESS, BEFORE] = ['3c'.repeat(32), '4d'.repeat(32)];
  const { ask, docker, heard, told } = await hung(t, ({ first }) => first.startsWith('GET /volumes ') ? says(200, { Volumes: [{ Name: BEFORE }] }) : first.startsWith(`GET /containers/${MINE}/json`) ? says(200, { Id: MINE, Mounts: [NAMELESS, BEFORE, 'data'].map((Name) => ({ Type: 'volume', Name })) }) : undefined, { lent: true });
  const typed = [['DELETE', '/containers/web?force=1', undefined], ['GET', '/containers/json?limit=1', undefined], ['POST', '/containers/theirs/exec', { Cmd: ['a'], Privileged: true }], ['POST', '/containers/web/update', { Memory: 1 }], ['POST', '/networks/bridge/connect', { Container: 'web' }], ['DELETE', volume('theirs'), undefined], ['POST', volume('create'), { Name: 'data' }], ['POST', '/images/create?fromImage=a', undefined], ['GET', '/what/nobody/knows', undefined]] as const;
  for (const [method, path, json] of typed) assert.equal((await ask(method, path, json)).status, 200, path);
  assert.deepEqual(heard.map(({ first, body }) => [first.replace(' HTTP/1.1', ''), body]), typed.map(([method, path, json]) => [`${method} ${path}`, json === undefined ? '' : JSON.stringify(json)]));
  assert.deepEqual(told, []);
  heard.length = 0;
  for (const [path, json] of [['/containers/create?name=a', { Image: 'a' }], ['/networks/create', { Name: 'n' }], [volume('create'), {}]] as const) assert.ok((await ask('POST', path, json)).status < 300);
  const made = heard.filter(({ first }) => first.includes('/create')).map(({ body }) => JSON.parse(body).Labels);
  assert.deepEqual(made.map((one) => one && [one[LABELS.run], one[LABELS.copy]]), [['a1', ''], undefined, ['a1', '']], 'a network is the person\'s');
  assert.deepEqual(told, [MINE]);
  await ask('POST', '/build?t=a');
  assert.ok(heard.at(-1)?.first.includes('forcerm=1'));
  heard.length = 0;
  assert.equal(await docker.clear(), 'cleared');
  assert.deepEqual(heard.filter(({ first }) => !first.startsWith('GET ')), [], 'a development container there stays');
});

test('real door: a container that was made past it is known by its folder, also behind a link', { skip }, async (t) => {
  const [HIDDEN, DEVELOPS] = ['4d'.repeat(32), '5e'.repeat(32)];
  let looks = -AT_OPENING;
  const { docker, home, heard } = await hung(t, ({ first }, _wire, home) => {
    if (first.startsWith(`GET /containers/${HIDDEN}/json`)) return says(200, { Id: HIDDEN, HostConfig: { VolumesFrom: null } });
    if (!first.startsWith('GET /containers/json')) return undefined;
    looks += 1;
    const Created = Math.floor(realClock.now() / 1_000);
    // Four of them one after another, as each has begun the next one.
    return says(200, looks < 1 ? [] : [{ Id: DEVELOPS, Created: 1, State: looks < 2 ? 'running' : 'exited', Labels: { 'devcontainer.local_folder': `${home}/link` }, Mounts: [] }, ...looks < 5 ? [{ Id: HIDDEN, Created, State: 'running', Labels: {}, Mounts: [{ Type: 'bind', Source: `${home}/link` }] }] : []]);
  }, { faster: 200 });
  await symlink(join(home, 'copies/c1'), join(home, 'link'));
  assert.equal(await docker.clear(), 'cleared');
  const [first, calm, stop, ...more] = heard.filter(({ first }) => !first.startsWith('GET'));
  assert.deepEqual([first?.first, stop?.first], [`DELETE /containers/${HIDDEN}?force=1&v=1 HTTP/1.1`, `POST /containers/${DEVELOPS}/stop?t=5 HTTP/1.1`]);
  assert.deepEqual(JSON.parse(calm?.body ?? ''), { RestartPolicy: { Name: 'no' } }, 'or it would run again with the next start of Docker');
  assert.equal(more.length, 3);
});

test('real door: nothing is cleared that Docker has refused to take away, or when nobody could see whose it is', { skip }, async (t) => {
  let run = 'a1';
  const { docker, home, heard } = await hung(t, ({ first }, _wire, home) => {
    const Labels = { [LABELS.run]: run, [LABELS.runs]: `${home}/runs`, [LABELS.image]: IMAGE };
    if (first.startsWith('GET /volumes ')) return says(200, { Volumes: [{ Name: 'data', Labels }] });
    if (first.startsWith('GET /containers/json')) return says(200, run === 'a1' ? [] : [{ Id: THEIRS, ImageID: IMAGE, Created: 1, State: 'running', Labels, Mounts: [] }]);
    return first.startsWith(`DELETE ${volume('data')}`) ? says(409, {}) : undefined;
  });
  assert.equal(await docker.clear(), 'could not ask');
  run = 'c3';
  await rename(join(home, 'runs'), join(home, 'elsewhere'));
  heard.length = 0;
  assert.equal(await docker.clear(), 'cleared');
  assert.deepEqual(heard.filter(({ first }) => first.startsWith('DELETE')), []);
});

test('real door: it carries nothing when nobody listens at its place, although Docker answers', { skip }, async (t) => {
  const { docker, path, heard } = await hung(t);
  assert.equal(await docker.carries(), true);
  assert.deepEqual(heard.map(({ first }) => first), ['GET /_ping HTTP/1.1'], 'it costs one question');
  await rm(path);
  assert.deepEqual([await docker.carries(), await docker.answers()], [false, true]);
});

test('real door: a link in the place of a copy gives nobody the files behind it', { skip }, async (t) => {
  const { docker, home, heard } = await hung(t);
  await symlink(join(home, 'person'), join(home, 'copies/c2'));
  assert.equal(await docker.takeBack(join(home, 'copies/c2')), 'could not ask');
  assert.deepEqual(heard.filter(({ first }) => first.startsWith('POST')), []);

  // A worker that was killed has left its door beside a copy.
  await writeFile(join(home, 'copies/c3.docker'), '');
  assert.equal(await docker.forget(join(home, 'copies/c3')), 'done');
  assert.equal(existsSync(join(home, 'copies/c3.docker')), false);
});

test('real door: each request reaches Docker alone, and none hides behind another', { skip }, async (t) => {
  const { knock, heard, told } = await hung(t);
  const hidden = request(`DELETE /containers/${THEIRS}`);
  const all = await knock().says(request('GET /version') + request('GET /_ping') + request('POST /containers/web/start', ['Transfer-Encoding: chunked'], '0\r\n\r\n') + hidden + request('GET /info', ['Connection: close'])).all;
  assert.deepEqual(all.match(/HTTP\/1\.1 \d+/g), ['200', '200', '200', '404', '200'].map((status) => `HTTP/1.1 ${status}`));
  const passed = () => heard.filter(({ first }) => !first.startsWith('GET /containers/'));
  assert.deepEqual(passed().map(({ first }) => first), ['GET /version HTTP/1.1', 'GET /_ping HTTP/1.1', `POST /containers/${MINE}/start HTTP/1.1`, 'GET /info HTTP/1.1']);
  for (const { head } of heard) assert.match(head, /connection: close/i);
  assert.deepEqual(told, [MINE], 'a development container that begins again is one of the job');

  heard.length = 0;
  // Docker refuses to hand the connection over, so what stands behind the question is one more question.
  for (const first of ['POST /containers/web/attach?stream=1', 'POST /session', 'POST /grpc']) {
    const answer = await knock().says(request(first, ['Connection: Upgrade', 'Upgrade: tcp']) + hidden).ends().all;
    assert.deepEqual(answer.match(/HTTP\/1\.1 \d+/g), ['HTTP/1.1 200', 'HTTP/1.1 404'], first);
  }
  const answer = await knock().says(request('GET /version', ['Connection: Upgrade', 'Upgrade: h2c', 'HTTP2-Settings: AAMAAABkAAQAAP__']) + hidden + request('GET /version', ['Connection: close'])).all;
  assert.deepEqual(answer.match(/HTTP\/1\.1 \d+/g), ['HTTP/1.1 200', 'HTTP/1.1 404', 'HTTP/1.1 200']);
  for (const { first, head } of passed()) assert.equal(/upgrade/i.test(head), !first.includes('/version'), first);
  assert.ok(heard.every(({ head, body }) => !`${head}${body}`.includes(`DELETE /containers/${THEIRS}`)));
});

test('real door: a connection that Docker hands over carries every byte both ways, also when one side has said all', { skip }, async (t) => {
  const bytes = Buffer.from(Array.from({ length: 300_000 }, (_, at) => (at * 7) % 256));
  const { knock } = await hung(t, ({ first }, wire) => {
    if (!first.includes('/attach')) return undefined;
    wire.write(first.includes('upgrade=1') ? 'HTTP/1.1 101 UPGRADED\r\nConnection: Upgrade\r\nUpgrade: tcp\r\n\r\n' : 'HTTP/1.1 200 OK\r\nContent-Type: application/vnd.docker.raw-stream\r\n\r\n');
    const got: Buffer[] = [];
    wire.on('data', (part) => { got.push(part); }).once('end', () => { wire.end(Buffer.concat([Buffer.from('back:'), ...got])); });
    return 'held';
  });
  for (const lines of [['Connection: Upgrade', 'Upgrade: tcp'], []]) {
    const one = knock().says(request(`POST /containers/web/attach?stream=1${lines.length ? '&upgrade=1' : ''}`, lines));
    await one.hears('\r\n\r\n');
    const all = await one.says(bytes).ends().all;
    assert.equal(statusOf(all), lines.length ? '101' : '200');
    assert.ok(all.endsWith(`back:${bytes.toString('latin1')}`), `${all.length} bytes came back`);
  }
});

test('real door: Docker hands over nothing that nobody has asked for', { skip }, async (t) => {
  const { ask } = await hung(t, ({ first }) => first.includes('/version') ? 'HTTP/1.1 101 UPGRADED\r\nConnection: Upgrade\r\nUpgrade: tcp\r\n\r\nraw' : undefined);
  assert.equal((await ask('GET', '/version')).status, 502);
});

test('real door: an answer that breaks off is never passed on as a whole one', { skip }, async (t) => {
  const { knock } = await hung(t, ({ first }, wire) => {
    const said = first.includes('/version') ? 'HTTP/1.1 200 OK\r\nContent-Length: 9\r\n\r\nhalf' : first.includes('/_ping') ? 'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n4\r\nhalf\r\n' : first.includes('/images/a/json') ? 'HTTP/1.1 200' : undefined;
    if (said === undefined) return undefined;
    wire.end(said);
    return 'held';
  });
  const [sizedOne, inPieces, noHead] = await Promise.all(['version', '_ping', 'images/a/json'].map((name) => knock().says(request(`GET /${name}`, ['Connection: close'])).all));
  assert.match(sizedOne as string, /content-length: 9\r\n[^]*\r\n\r\nhalf/i);
  assert.doesNotMatch(inPieces as string, /\r\n0\r\n/, 'the last piece never came');
  assert.equal(statusOf(noHead as string), '502');
});

test('real door: what a job has Docker make is its own, also when nobody waits for the answer any more', { skip }, async (t) => {
  const [NEW, asked, goes] = ['4d'.repeat(32), Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  const { knock, docker, heard, told, socket } = await hung(t, ({ first }, wire) => {
    if (!first.startsWith(CREATE)) return undefined;
    asked.resolve();
    void goes.promise.then(() => { wire.end(says(201, { Id: NEW })); });
    return 'held';
  });
  const one = knock().says(sized(CREATE, '{"Image":"a"}'));
  await asked.promise;
  one.wire.destroy();
  const labels = JSON.parse(heard.find(({ first }) => first.startsWith(CREATE))?.body ?? '').Labels;
  heard.length = 0;
  const cleared = docker.clear();
  for (let asked = 0; asked < 20; asked += 1) await asks(socket)('GET', '/version');
  assert.ok(heard.every(({ first }) => first.includes('/version')), 'it looks for what is left only when nothing is being made any more');
  goes.resolve();
  await cleared;
  assert.deepEqual(told, [NEW]);
  assert.equal(labels[LABELS.run], 'a1');
  assert.equal((await knock().says(request('GET /version')).all).startsWith('HTTP'), false, 'and nobody comes in after the end');
});

test('real door: the end of a job waits for what Docker is making, and not for ever', { skip }, async (t) => {
  const asked = Promise.withResolvers<void>();
  const { knock, ask, docker, heard } = await hung(t, ({ first }) => { if (!first.startsWith(CREATE)) return undefined; asked.resolve(); return 'held'; }, { faster: 200 });
  knock().says(sized(CREATE, '{"Image":"a"}'));
  await asked.promise;
  assert.equal((await ask('POST', '/containers/web/start')).status, 200);
  assert.equal(await docker.clear(), 'could not ask');
  assert.ok(heard.some(({ first }) => first.startsWith(`POST /containers/${MINE}/stop`)), 'and what is there already is looked after all the same');
});

test('real door: a run that has begun while the job ends loses nothing', { skip }, async (t) => {
  const NEW = '4d'.repeat(32);
  let lists = 0;
  const { docker, heard } = await hung(t, ({ first }, _wire, home) => {
    if (lists > AT_OPENING && first.startsWith('GET /networks ')) {
      mkdirSync(join(home, 'runs/c3'), { recursive: true });
      return says(200, [{ Id: 'net', Name: 'net', Labels: { [LABELS.run]: 'c3', [LABELS.runs]: `${home}/runs` } }]);
    }
    if (!first.startsWith('GET /containers/json')) return undefined;
    lists += 1;
    // Its first container was there in the first look of the end, and its folder only after that.
    if (lists === AT_OPENING + 1) mkdirSync(join(home, 'runs/b2'), { recursive: true });
    return says(200, lists <= AT_OPENING ? [] : [{ Id: NEW, ImageID: IMAGE, Created: 1, State: 'running', Labels: { [LABELS.run]: 'b2', [LABELS.runs]: `${home}/runs`, [LABELS.image]: IMAGE }, Mounts: [] }]);
  });
  assert.equal(await docker.clear(), 'cleared');
  assert.deepEqual(heard.filter(({ first }) => first.startsWith('DELETE')).map(({ first }) => first), []);
});

test('real door: without an answer of Docker nobody hears that something is not there', { skip }, async (t) => {
  for (const answer of [says(500, { message: 'a' }), 'HTTP/1.1 200 OK\r\nContent-Length: 1\r\n\r\n{', says(200, []), '']) {
    const { ask, heard } = await hung(t, ({ first }) => /^GET \/(containers|networks|volumes)\/web/.test(first) ? answer : undefined);
    const wants = (HostConfig: object) => ({ Image: 'a', HostConfig });
    for (const [method, path, json] of [
      ['GET', '/containers/web/json'], ['POST', '/containers/web/stop'], ['DELETE', '/containers/web'], ['GET', '/networks/web'], ['DELETE', '/networks/web'], ['GET', volume('web')], ['DELETE', volume('web')], ['POST', volume('create'), { Name: 'web' }],
      ['POST', '/containers/web/exec', { Cmd: ['a'] }], ['POST', '/containers/web/update', {}], ['POST', '/networks/bridge/connect', { Container: 'web' }], ['POST', '/networks/web/connect', { Container: MINE }], ['POST', '/commit?container=web'], ['POST', '/build?networkmode=web'], ['POST', '/build?networkmode=container:web'],
      ['POST', '/containers/create', wants({ Binds: ['web:/x'] })], ['POST', '/containers/create', wants({ NetworkMode: 'web' })], ['POST', '/containers/create', wants({ VolumesFrom: ['web'] })],
    ] as const) assert.equal((await ask(method, path, json)).status, 502, `${method} ${path} ${JSON.stringify(json)}`);
    assert.deepEqual(heard.filter(({ first }) => !first.startsWith('GET')), []);
  }
});

test('real door: the news of Docker are only those of the job, also of what it is just making', { skip }, async (t) => {
  const [NEW, asked, stands] = ['4d'.repeat(32), Promise.withResolvers<void>(), Promise.withResolvers<Socket>()];
  const { knock, ask } = await hung(t, ({ first, body }, wire) => {
    if (first.startsWith(`POST ${volume('create')}`)) return says(201, JSON.parse(body));
    if (first.startsWith(CREATE)) { asked.resolve(); void stands.promise.then((news) => { news.write(inPiece(newsOf('container', NEW)), () => { wire.end(says(201, { Id: NEW })); }); }); return 'held'; }
    if (!first.startsWith('GET /events')) return undefined;
    assert.match(first, /^GET \/events\?since=1 /);
    const all = [newsOf('container', THEIRS), newsOf('container', MINE), newsOf('network', 'a', { container: THEIRS }), newsOf('network', 'b', { container: MINE }), newsOf('volume', 'theirs'), newsOf('volume', 'data'), newsOf('image', 'c'), 'no news\n', `\x1e${newsOf('container', MINE, { name: 'web' })}`].join('');
    // In pieces that end anywhere.
    wire.write(`HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n${all.match(/[^]{1,50}/g)?.map(inPiece).join('')}`);
    stands.resolve(wire);
    return 'held';
  });
  assert.equal((await ask('POST', volume('create'), { Name: 'data' })).status, 201);
  const one = knock().says(request('GET /events?since=1'));
  await stands.promise;
  const made = ask('POST', '/containers/create', { Image: 'a' });
  await one.hears(NEW);
  assert.equal((await made).status, 201);
  // The last line has no end.
  (await stands.promise).end(`${inPiece(newsOf('image', 'd').trimEnd())}0\r\n\r\n`);
  const ids = [...(await one.all).matchAll(/"ID":"(\w+)"/g)].map(([, id]) => id);
  assert.deepEqual(ids, [MINE, 'b', 'data', 'c', MINE, NEW, 'd']);
});

test('real door: news without the end of a line are not held for ever', { skip }, async (t) => {
  const { knock } = await hung(t, ({ first }, wire) => {
    if (!first.startsWith('GET /events')) return undefined;
    wire.write(`HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n${inPiece('x'.repeat(4_100_000))}`);
    return 'held';
  });
  assert.doesNotMatch(await knock().says(request('GET /events')).all, /xx|\r\n0\r\n/);
});

test('real door: a container says of which image it is, and nobody guesses that', { skip }, async (t) => {
  const { ask, heard } = await hung(t, ({ first }) => first.startsWith('GET /images/gone/') ? says(404, {}) : first.startsWith('GET /images/silent/') ? says(500, {}) : undefined);
  for (const [wants, says] of [[{ Image: 'example.com/a:1' }, IMAGE], [{ image: 'a' }, IMAGE], [{ Image: 'a', Labels: { [LABELS.image]: 'theirs' } }, IMAGE], [{ Image: 'gone' }, ''], [{ Image: '../containers/theirs' }, ''], [{}, '']] as const) {
    assert.equal((await ask('POST', '/containers/create', wants)).status, 201);
    assert.equal(JSON.parse(heard.findLast(({ first }) => first.startsWith(CREATE))?.body ?? '').Labels[LABELS.image], says, JSON.stringify(wants));
  }
  assert.ok(heard.some(({ first }) => first.startsWith('GET /images/example.com/a:1/json ')));
  assert.ok(heard.every(({ first }) => !first.includes('theirs')));
  assert.equal((await ask('POST', '/containers/create', { Image: 'silent' })).status, 502);
});

test('real door: a volume without a name stays when its container has taken it over from another one', { skip }, async (t) => {
  let [host, isThere] = [{}, false];
  const { ask, docker, heard } = await hung(t, ({ first }, _wire, home) => {
    if (first.startsWith(`GET /containers/${MINE}/json`)) return says(200, { Id: MINE, Mounts: [], HostConfig: host });
    return isThere && first.startsWith('GET /containers/json') ? says(200, heard.some(({ first }) => first.startsWith('DELETE')) ? [] : [{ Id: MINE, ImageID: IMAGE, Created: 1, State: 'running', Labels: { [LABELS.run]: 'a1', [LABELS.runs]: `${home}/runs`, [LABELS.image]: IMAGE }, Mounts: [] }]) : undefined;
  });
  const deleted = () => heard.filter(({ first }) => first.startsWith('DELETE')).map(({ first }) => first.split(' ')[1]?.split('?')[1]);
  for (const [some, question] of [[{ VolumesFrom: null }, 'force=1&v=1'], [{ VolumesFrom: ['theirs'] }, 'force=1']] as const) {
    host = some;
    heard.length = 0;
    assert.equal((await ask('DELETE', '/containers/web?force=1&v=1')).status, 200);
    assert.deepEqual(deleted(), [question]);
  }
  isThere = true;
  heard.length = 0;
  assert.equal(await docker.clear(), 'cleared');
  assert.deepEqual(deleted(), ['force=1']);
});

test('real door: what has no name goes only when it began with a container of the job', { skip }, async (t) => {
  const [OLD, FRESH, NEW] = ['5e'.repeat(32), '6f'.repeat(32), '4d'.repeat(32)];
  const named = (Name: string) => ({ Name, Labels: { 'com.docker.volume.anonymous': '' } });
  let isMade = false;
  const { ask, docker, heard } = await hung(t, ({ first }) => {
    if (first.startsWith('GET /volumes ')) return says(200, { Volumes: [named(OLD), ...isMade ? [named(FRESH)] : []] });
    if (first.startsWith(CREATE)) { isMade = true; return says(201, { Id: NEW }); }
    return first.startsWith(`GET /containers/${NEW}/json`) ? says(200, { Id: NEW, Mounts: [OLD, FRESH].map((Name) => ({ Type: 'volume', Name })) }) : undefined;
  });
  assert.equal((await ask('POST', '/containers/create', { Image: 'a', HostConfig: { VolumesFrom: ['web'] } })).status, 201);
  assert.equal(await docker.clear(), 'cleared');
  assert.deepEqual(heard.filter(({ first }) => first.startsWith('DELETE /volumes')).map(({ first }) => first), [`DELETE /volumes/${FRESH} HTTP/1.1`]);
});

test('real door: a volume that a job has taken away is not its own when somebody else makes one of that name', { skip }, async (t) => {
  const FRESH = '6f'.repeat(32);
  const { ask } = await hung(t, ({ first }) => first.startsWith(`GET /containers/${MINE}/json`) ? says(200, { Id: MINE, Mounts: [{ Type: 'volume', Name: FRESH }] }) : first.startsWith(`GET ${volume(FRESH)}`) ? says(200, { Name: FRESH, Labels: null }) : undefined);
  assert.equal((await ask('POST', '/containers/create', { Image: 'a' })).status, 201);
  assert.deepEqual([(await ask('GET', volume(FRESH))).status, (await ask('DELETE', volume(FRESH))).status, (await ask('GET', volume(FRESH))).status], [200, 200, 404]);
});

/** Remembers the volumes that it is told to make, with their labels, and those that stand there from the beginning. */
function withVolumes(there: Readonly<Record<string, object | null>> = {}) {
  const all = new Map(Object.entries(there));
  return (more: (heard: Heard) => string | undefined = () => undefined) => (heard: Heard): string | undefined => {
    const { first, body } = heard;
    if (first.startsWith(`POST ${volume('create')}`)) { const { Name, Labels } = JSON.parse(body); if (!all.has(Name)) all.set(Name, Labels); return says(201, { Name, Labels: all.get(Name) }); }
    if (first.startsWith('GET /volumes ') || first.startsWith('GET /volumes?')) return says(200, { Volumes: [...all].map(([Name, Labels]) => ({ Name, Labels })) });
    const [, method, name = ''] = /^(GET|DELETE) \/volumes\/([\w.-]+) /.exec(first) ?? [];
    if (!all.has(name)) return more(heard);
    if (method === 'DELETE') all.delete(name);
    return says(200, { Name: name, Labels: all.get(name) ?? null });
  };
}
const named = (stay: boolean, ...names: readonly string[]) => ({ shares: { volumes: names.map((name) => given(isVolumeName, name)), stay } });

test('real door: a volume that the project names says that it is shared and nothing of a job, and no job takes it away', { skip }, async (t) => {
  const { ask, docker, heard, home } = await hung(t, withVolumes()(), named(true, 'store', 'more'));
  assert.equal((await ask('GET', volume('store'))).status, 404, 'nobody has made it yet');
  assert.equal((await ask('POST', volume('create'), { Name: 'store', Labels: { a: 'b', [LABELS.run]: 'a1' } })).status, 201);
  assert.equal((await ask('POST', '/containers/create', { Image: 'a', HostConfig: { Binds: ['store:/s:ro'], Mounts: [{ Type: 'volume', Source: 'more', Target: '/m', VolumeOptions: { Labels: { [LABELS.runs]: `${home}/runs` } } }] } })).status, 201);
  const made = heard.filter(({ first }) => first.startsWith(`POST ${volume('create')}`)).map(({ body }) => JSON.parse(body));
  assert.deepEqual(made.map(({ Name, Labels }) => [Name, Labels]), [['store', { a: 'b', [SHARED]: 'true' }], ['more', { [SHARED]: 'true' }]]);
  const { HostConfig } = JSON.parse(heard.find(({ first }) => first.startsWith(CREATE))?.body ?? '');
  assert.deepEqual([HostConfig.Binds, HostConfig.Mounts[0].Source], [['store:/s:ro'], 'more']);
  const refused = await ask('DELETE', volume('store'));
  assert.deepEqual([refused.status, refused.json], [409, { message: 'engine-room: volume-stays store' }], 'compose goes on after this number');
  assert.deepEqual((await ask('GET', '/volumes')).json.Volumes.map(({ Name }: { Name: string }) => Name), ['store', 'more']);
  assert.equal((await ask('POST', volume('create'), { Name: 'more', DriverOpts: { type: 'none', o: 'bind', device: `${home}/copies/c1` } })).status, 403, 'a folder of this job would go, and the name would stay');
  assert.equal(await docker.clear(), 'cleared');
  assert.deepEqual(heard.filter(({ first }) => first.startsWith('DELETE /volumes')), []);
});

test('real door: a volume that the project names stays, also when an earlier version has written a job on it', { skip }, async (t) => {
  const { docker, heard } = await hung(t, (one, _wire, home) => { const its = { [LABELS.run]: 'old', [LABELS.runs]: `${home}/runs`, [LABELS.copy]: 'c1' }; return withVolumes({ store: its, rest: its })()(one); }, named(true, 'store'));
  assert.equal(await docker.clear(), 'cleared');
  assert.deepEqual(heard.filter(({ first }) => first.startsWith('DELETE /volumes')).map(({ first }) => first), [`DELETE ${volume('rest')} HTTP/1.1`]);
});

test('real door: a volume that somebody has made of a folder is not shared, also when the project names it', { skip }, async (t) => {
  const { ask, heard } = await hung(t, ({ first }) => first.startsWith(`GET ${volume('')}`) ? says(200, { Name: 'store', Labels: null, Options: first.includes('bound') ? { type: 'none', o: 'bind', device: '/etc' } : first.includes('layers') ? { type: 'overlay', device: 'overlay', o: 'lowerdir=/etc' } : { type: 'cifs', device: '//192.0.2.7/a' } }) : undefined, named(true, 'bound', 'far', 'layers'));
  const mounts = (name: string) => ask('POST', '/containers/create', { Image: 'a', HostConfig: { Binds: [`${name}:/s`] } });
  assert.deepEqual([(await mounts('bound')).json, (await mounts('layers')).json], ['bound', 'layers'].map((one) => ({ message: `engine-room: volume-of-another ${one}` })));
  assert.equal((await ask('POST', volume('create'), { Name: 'bound' })).status, 403);
  await mounts('far');
  assert.deepEqual(heard.filter(({ first }) => first.startsWith(CREATE)).map(({ body }) => JSON.parse(body).HostConfig.Binds), [['far:/s']]);
});

test('real door: a job that gets a volume of its own finds it under the name that its project gives it', { skip }, async (t) => {
  const OWN = 'engine-room-a1-store';
  const LARGEST = '9223372036854775807';
  const { ask, heard, knock } = await hung(t, withVolumes({ store: null })(({ first }) => {
    if (first.startsWith(`GET /containers/${MINE}/json`)) return `HTTP/1.1 200 OK\r\nContent-Length: ${`{"Id":"${MINE}","Most":${LARGEST},"Mounts":[{"Name":"${OWN}"}]}`.length}\r\n\r\n{"Id":"${MINE}","Most":${LARGEST},"Mounts":[{"Name":"${OWN}"}]}`;
    return first.startsWith('GET /events') ? says(200, JSON.parse(newsOf('volume', OWN))) : undefined;
  }), named(false, 'store', 'stor'));
  assert.equal((await ask('GET', volume('store'))).status, 404, 'that of the others is none of its business');
  assert.deepEqual((await ask('POST', volume('create'), { Name: 'store' })).json.Name, 'store');
  assert.equal((await ask('POST', '/containers/create', { Image: 'a', HostConfig: { Binds: ['store:/s'], Mounts: [{ Type: 'volume', Source: 'stor', Target: '/m' }] } })).status, 201);
  const { HostConfig } = JSON.parse(heard.find(({ first }) => first.startsWith(CREATE))?.body ?? '');
  assert.deepEqual([HostConfig.Binds, HostConfig.Mounts[0].Source], [[`${OWN}:/s`], 'engine-room-a1-stor']);
  assert.deepEqual((await ask('GET', '/volumes')).json.Volumes.map(({ Name }: { Name: string }) => Name), ['store', 'stor']);
  assert.equal((await ask('GET', `/containers/${MINE}/json`)).text, `{"Id":"${MINE}","Most":${LARGEST},"Mounts":[{"Name":"store"}]}`, 'and no number changes on the way');
  assert.match(await knock().says(request(`GET /events?filters=${encodeURIComponent('{"volume":["store"]}')}`)).all, /"ID":"store"/);
  assert.ok(heard.some(({ first }) => first.startsWith('GET /events') && decodeURIComponent(first).includes(`{"volume":["${OWN}"]}`)));
  await ask('GET', `/volumes?filters=${encodeURIComponent('{"name":{"^store$":true}}')}`);
  assert.ok(decodeURIComponent(heard.at(-1)?.first ?? '').includes(`{"name":{"^${OWN}$":true}}`));
  assert.equal((await ask('DELETE', volume('store'))).status, 200);
  assert.equal(heard.at(-1)?.first, `DELETE ${volume(OWN)} HTTP/1.1`);
});

test('real door: a job hears of a shared volume, and not who else holds it', { skip }, async (t) => {
  const { knock } = await hung(t, ({ first }) => first.startsWith('GET /events') ? [newsOf('volume', 'store', { container: THEIRS }), newsOf('volume', 'store', { container: MINE }), newsOf('volume', 'store', { driver: 'local' }), newsOf('volume', 'theirs')].reduce((all, one) => all + inPiece(one), 'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n') + '0\r\n\r\n' : undefined, named(true, 'store'));
  const heard = await knock().says(request('GET /events')).all;
  assert.deepEqual([heard.match(/"ID":"store"/g)?.length, heard.includes(THEIRS), heard.includes('"theirs"')], [2, false, false]);
});

test('real door: a question is changed where Docker would answer for all', { skip }, async (t) => {
  const { ask, knock, heard } = await hung(t, ({ first }) => first.startsWith('GET /networks/bridge ') ? says(200, { Id: 'b', Name: 'bridge', Containers: { [THEIRS]: {}, [MINE]: {} } }) : first.includes('size=1') ? 'HTTP/1.1 200 OK\r\nContent-Length: 1\r\n\r\n[' : undefined);
  assert.deepEqual((await ask('GET', '/containers/json?limit=1')).json.map(({ Id }: { Id: string }) => Id), [MINE]);
  assert.equal(heard.at(-1)?.first, 'GET /containers/json?all=1 HTTP/1.1');
  assert.deepEqual((await ask('GET', '/networks/bridge')).json.Containers, { [MINE]: {} });
  assert.equal((await ask('GET', '/containers/json?size=1')).status, 502, 'an answer that nobody understands is no empty list');
  assert.equal((await ask('POST', '/build?t=a')).status, 200);
  assert.equal(new URLSearchParams(heard.at(-1)?.first.split(' ')[1]?.split('?')[1]).get('forcerm'), '1');
  const answers = await knock().says(request('HEAD /containers/theirs/archive?path=/') + request('GET /version', ['Connection: close'])).all;
  assert.match(answers, /^HTTP\/1\.1 404 [^{]*\r\n\r\nHTTP\/1\.1 200 /);
});

test('real door: a program that goes away leaves nothing open at Docker', { skip }, async (t) => {
  const [stands, gone] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  const { knock } = await hung(t, ({ first }, wire) => {
    if (!first.startsWith('GET /events')) return undefined;
    wire.once('end', () => gone.resolve());
    wire.write(`HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n${inPiece(newsOf('image', 'a'))}`);
    stands.resolve();
    return 'held';
  });
  const one = knock().says(request('GET /events'));
  await stands.promise;
  await one.hears('image');
  one.wire.destroy();
  await gone.promise;
});

test('real door: more connections than any program needs are let go, and the door goes on', { skip }, async (t) => {
  const { knock, ask } = await hung(t);
  const all: Knock[] = [];
  // The system keeps only so many waiting at a door.
  while (all.length < 520) { const one = knock(); all.push(one); await once(one.wire, 'connect'); }
  // Only those beyond the most are let go by the door itself.
  const gone = await Promise.all(all.slice(500).map((one) => one.all));
  assert.ok(gone.every((text) => text === '' || text === 'cut'));
  assert.equal(all.slice(0, 500).filter(({ wire }) => wire.destroyed).length, 0);
  await Promise.all(all.slice(0, 500).map(async (one) => { one.says('no request\r\n\r\n'); await one.all; one.wire.destroy(); }));
  let tries = 0;
  // The door hears of each end a little later.
  while ((await ask('GET', '/version').catch(() => undefined))?.status !== 200) assert.ok((tries += 1) < 1_000);
});

test('real door: whom the files of a container are given to depends on who Docker is', { skip }, async (t) => {
  for (const [rootless, whose] of [[true, '0:0'], [false, `${process.getuid?.()}:${process.getgid?.()}`]] as const) {
    const { docker, heard, home } = await hung(t, ({ first }) => first.includes('/wait') ? says(200, { StatusCode: 0 }) : undefined, { rootless });
    assert.equal(await docker.starts(given(isMark, 'a1')), 'yes');
    const small = heard.filter(({ first }) => first.startsWith(CREATE)).map(({ body }) => JSON.parse(body).Labels);
    assert.deepEqual(small, [{ [LABELS.run]: 'a1', [LABELS.runs]: `${home}/runs`, [LABELS.image]: IMAGE }], 'so somebody clears it when this worker is killed');
    heard.length = 0;
    assert.equal(await docker.takeBack(join(home, 'copies/c1')), 'done');
    const made = heard.filter(({ first }) => first.startsWith(CREATE)).map(({ body }) => JSON.parse(body));
    assert.deepEqual(made.map(({ Cmd }) => Cmd), [['chown', '-R', '-h', whose, '/d'], ['chmod', '-R', 'u+rwX', '/d']]);
    for (const { HostConfig } of made) assert.equal(HostConfig.NetworkMode, 'none');
    for (const { HostConfig } of made) assert.deepEqual(HostConfig.Mounts.filter(({ ReadOnly }: { ReadOnly?: boolean }) => !ReadOnly), [{ Type: 'bind', Source: join(home, 'copies/c1'), Target: '/d' }]);
  }
});

test('real door: the programs of Docker work through it: they run, attach, copy, build and compose', { skip: skip || NO_DOCKER }, async (t) => {
  const own = await throwaway(true);
  const at = await onThis(t, own, dockerOn);
  t.after(() => own.ends());
  assert.equal(await at.others.makes({ called: 'theirs' }), 'done');
  const job = await at.job('a1', { copy: 'c1' });
  const { path } = await job.opens();
  const copy = at.copy('c1');
  const programs = ['/usr', '/bin', '/lib', '/lib64'].filter((one) => existsSync(one)).map((one) => `${one}:${one}:ro`);
  await writeFile(join(copy, 'Dockerfile'), 'FROM engine-room:small\nCOPY words /words\n');
  await writeFile(join(copy, 'words'), 'from the copy\n');
  await chmod(join(copy, 'words'), 0o644);
  const service = { network_mode: 'none', stop_signal: 'SIGKILL', command: ['sleep', '1100'] };
  await writeFile(join(copy, 'compose.yml'), JSON.stringify({ name: 'shop', services: { web: { ...service, build: '.', volumes: [...programs, 'data:/data', './:/w'] } }, volumes: { data: {} } }));
  const docker = (words: readonly string[], input = '') => new Promise<{ code: number | null; out: string; bad: string }>((resolve) => {
    const child = spawn('docker', words, { cwd: copy, env: { PATH: process.env.PATH, HOME: job.at.tmp, DOCKER_HOST: `unix://${path}` } });
    let [out, bad] = ['', ''];
    child.stdout.on('data', (part: Buffer) => { out += part; });
    child.stderr.on('data', (part: Buffer) => { bad += part; });
    child.stdin.on('error', () => {}).end(input);
    child.once('close', (code) => resolve({ code, out, bad }));
  });
  const good = async (words: readonly string[], input?: string) => { const { code, out, bad } = await docker(words, input); assert.equal(code, 0, `docker ${words.join(' ')}: ${bad}`); return out; };
  const with_ = programs.flatMap((one) => ['-v', one]);

  assert.equal(await good(['run', '--rm', '-i', '--network', 'none', ...with_, 'engine-room:small', 'sh', '-c', 'cat; echo end'], 'one\ntwo\n'), 'one\ntwo\nend\n');
  await good(['build', '-t', 'shop:1', '.']);
  await good(['compose', 'up', '-d']);
  assert.equal(await good(['compose', 'exec', '-T', 'web', 'cat', '/words', '/w/words']), 'from the copy\nfrom the copy\n');
  assert.equal(await good(['exec', '-i', 'shop-web-1', 'cat'], 'x'.repeat(200_000)), 'x'.repeat(200_000));
  await good(['cp', 'shop-web-1:/words', 'back']);
  assert.equal(await good(['ps', '--format', '{{.Names}}']), 'shop-web-1\n');
  assert.notEqual((await docker(['stop', 'theirs'])).code, 0);
  assert.equal(await good(['compose', 'exec', '-T', 'web', 'sh', '-c', 'exit 0']), '');
  await good(['compose', 'down', '-v']);
  assert.deepEqual(await at.others.sees(), ['container theirs']);
});
