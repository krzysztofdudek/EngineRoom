// What a job may ask its Docker for, and what becomes of its containers. The door in front of a real one: test/whole/run/door.test.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { askedFor, meantBy, narrowedTo, targetOf, type Meant } from '../../../src/run/domain/asked.ts';
import { besideCopy, DEVELOPS, fateOf, goesWithCopy, goWith, isOfJobs, LABELS, labelsOf, placesOf, saidOf, SHARED, type Box, type Fate, type Mine } from '../../../src/run/domain/boxes.ts';
import { buildIn, connectedBy, containerFor, execFor, imageFor, limitsFor, networkFor, sharedFor, volumeFor, type Asks, type Ground, type Place } from '../../../src/run/domain/granted.ts';
import { answerOf, chunkOf, headOf, passedOf, requestOf } from '../../../src/run/domain/talk.ts';
import { isMark, isVolumeName } from '../../../src/shared/domain/texts.ts';

const head = (first: string, ...lines: readonly string[]) => [first, ...lines].join('\r\n');
const NOT = 'not-understood';
const DATA = ['', 'volumes', 'data'].join('/');

test('a request is understood in one way or not at all', () => {
  const understood = requestOf(head('POST /v1.52/containers/create?name=web HTTP/1.1', 'Host: docker', 'Content-Type: application/json', 'Content-Length: 12'));
  assert.ok(understood !== NOT);
  assert.deepEqual([understood.method, understood.target, understood.length, understood.upgrade, understood.stays, understood.waits], ['POST', '/v1.52/containers/create?name=web', { bytes: 12 }, null, true, false]);
  const taken = requestOf(head('POST /exec/1/start HTTP/1.1', 'connection: keep-alive, Upgrade', 'upgrade: tcp', 'transfer-encoding: Chunked', 'expect: 100-Continue'));
  assert.ok(taken !== NOT);
  assert.deepEqual([taken.length, taken.upgrade, taken.waits], ['chunked', 'tcp', true]);
  const last = requestOf(head('GET / HTTP/1.1', 'Connection: Close', 'Upgrade: tcp'));
  assert.deepEqual(last !== NOT && [last.stays, last.upgrade, last.length], [false, null, { bytes: 0 }], 'an upgrade that the connection does not name is none');

  const good = 'POST /a HTTP/1.1';
  for (const some of [
    '', 'GET /a', 'GET /a HTTP/1.0', 'get /a HTTP/1.1', 'GET a HTTP/1.1', 'GET http://example.com/a HTTP/1.1', 'GET /a b HTTP/1.1', 'GET /\u00e9 HTTP/1.1', ' GET /a HTTP/1.1',
    head(good, 'Content-Length: 1', 'Content-Length: 1'), head(good, 'Content-Length: 1', 'Transfer-Encoding: chunked'), head(good, 'Content-Length: +1'), head(good, 'Content-Length: 1, 1'), head(good, 'Content-Length: '),
    head(good, 'Transfer-Encoding: gzip, chunked'), head(good, 'Transfer-Encoding: chunked', 'Transfer-Encoding: chunked'), head(good, 'Transfer-Encoding: identity'),
    head(good, 'Content-Length : 1'), head(good, ' folded'), head(good, 'no colon'), head(good, ': empty'), head(good, 'A: b\nContent-Length: 9'), head(good, 'A: b\0'), head(good, 'Host: a', 'Host: b'),
    head(good, 'Content-Type: application/x-www-form-urlencoded'), head(good, 'Content-Type: Multipart/form-data; boundary=x'), head(good, 'Content-Type: nothing'), head(good, 'Content-Type: a/b, application/x-www-form-urlencoded'),
  ]) assert.equal(requestOf(some), NOT, JSON.stringify(some));
});

test('an answer ends where its head says, or with its connection', () => {
  const lengthOf = (method: string, first: string, ...lines: readonly string[]) => { const answer = answerOf(head(first, ...lines), method); return answer === NOT ? NOT : answer.length; };
  assert.deepEqual(lengthOf('GET', 'HTTP/1.1 200 OK', 'Content-Length: 5'), { bytes: 5 });
  assert.equal(lengthOf('GET', 'HTTP/1.1 200 OK', 'Transfer-Encoding: chunked'), 'chunked');
  assert.equal(lengthOf('POST', 'HTTP/1.1 200 OK'), 'open');
  assert.deepEqual(['HEAD', 'GET', 'GET'].map((method, at) => lengthOf(method, `HTTP/1.1 ${[200, 204, 304][at]} OK`, 'Content-Length: 5')), Array(3).fill({ bytes: 0 }));
  for (const first of ['', 'HTTP/2 200', 'HTTP/1.1 999 x', 'HTTP/1.1 2000 OK']) assert.equal(lengthOf('GET', first), NOT);
  assert.deepEqual(['0', '1f', 'FF;a=b', '1 ', '', '-1', '0x1', 'g', '1'.repeat(13), '1\n'].map(chunkOf), [0, 31, 255, 1, NOT, NOT, NOT, NOT, NOT, NOT]);
});

test('what holds for one connection is not passed on', () => {
  const headers = [['host', 'a'], ['connection', 'x'], ['te', 'x'], ['transfer-encoding', 'chunked'], ['content-length', '1'], ['upgrade', 'tcp'], ['expect', 'x'], ['x-registry-auth', 'abc']] as const;
  assert.equal(headOf('GET / HTTP/1.1', passedOf(headers)), 'GET / HTTP/1.1\r\nx-registry-auth: abc\r\n\r\n');
});

const meant = (method: string, target: string): Meant => { const one = meantBy(method, target); if (typeof one === 'string') assert.fail(`${method} ${target}: ${one}`); return one; };

test('a job may ask for what stands on the list, and for nothing else', () => {
  const table: readonly (readonly [string, object])[] = [
    ['GET /_ping', { what: 'plain' }], ['HEAD /_ping', { what: 'plain' }], ['GET /v1.52/version', { what: 'plain' }], ['GET /events', { what: 'news' }], ['GET /services/a', { what: 'none' }], ['GET /plugins/a/b/json', { what: 'none' }],
    ['GET /containers/json?all=1', { what: 'lists', kind: 'containers' }], ['POST /v1.24/containers/create', { what: 'makes', kind: 'containers', name: '' }],
    ['GET /containers/web/logs', { what: 'one', kind: 'containers', name: 'web', does: 'looks' }], ['POST /containers/web/start', { what: 'one', kind: 'containers', name: 'web', does: 'uses' }],
    ['POST /containers/web/kill', { what: 'one', kind: 'containers', name: 'web', does: 'ends' }], ['DELETE /containers/web?force=1', { what: 'one', kind: 'containers', name: 'web', does: 'ends' }],
    ['POST /containers/web/exec', { what: 'makes', kind: 'execs', name: 'web' }], ['POST /exec/12/start', { what: 'exec', name: '12' }], ['POST /containers/web/update', { what: 'updates', name: 'web' }],
    ['POST /networks/net/connect', { what: 'connects', name: 'net' }], [`DELETE ${DATA}`, { what: 'one', kind: 'volumes', name: 'data', does: 'ends' }], ['POST /containers/prune', { what: 'narrowed' }],
    ['GET /images/example.com/a/b:1/json', { what: 'plain' }], ['POST /images/a%2Fb/tag', { what: 'plain' }], ['POST /images/prune', { what: 'nothing' }], ['POST /build/prune', { what: 'nothing' }], ['POST /build?t=a', { what: 'builds' }], ['POST /commit?container=web', { what: 'commits' }],
  ];
  for (const [said, asked] of table) { const [method = '', target = ''] = said.split(' '); assert.deepEqual(meant(method, target).asked, asked, said); }

  const never = ['DELETE /images/a', 'GET /swarm', 'POST /swarm/init', 'GET /services', 'GET /containers/web/attach/ws', 'GET /secrets', 'GET /plugins', 'POST /plugins/pull', 'GET /system/df', 'GET /containers/web/checkpoints', 'POST /containers/web/start?checkpoint=a', 'POST /containers/web/start?checkpoint-dir=/', `PUT ${DATA}`, 'POST /_ping', 'GET /', 'GET /v1.52', 'GET /v1.52/v1.52/version', 'GET /containers', 'GET /containers/web', 'GET /containers/web/json/more', 'POST /debug/pprof'];
  for (const said of never) { const [method = '', target = ''] = said.split(' '); assert.ok(['not-offered', NOT].includes(meantBy(method, target) as string), said); }
  const odd = ['GET //containers/json', 'GET /containers//json', 'GET /containers/./json', 'GET /containers/../version', 'GET /containers/%2e%2e/version', 'GET /containers/web%2Fjson/', 'GET /containers/%zz/json', 'GET /images/a/../../version', 'GET /images/a%2F..%2F..%2Fcontainers/json'];
  for (const said of odd) { const [method = '', target = ''] = said.split(' '); assert.equal(meantBy(method, target), NOT, said); }
  for (const name of ['-a', '.a', 'a b', 'a%0d%0a', 'a%3Fb', 'a%23', '%00', 'a%2Fb']) assert.equal(meantBy('POST', `/containers/${name}/stop`), 'not-offered', name);
});

test('only these questions may make another connection out of theirs', () => {
  const over = ['POST /containers/a/attach', 'POST /exec/a/start', 'POST /session', 'POST /grpc'];
  for (const said of over) { const [method = '', target = ''] = said.split(' '); assert.equal(meant(method, target).over, true, said); }
  for (const said of ['GET /containers/a/logs', 'POST /build', 'POST /containers/a/start', 'GET /events', 'POST /images/load']) { const [method = '', target = ''] = said.split(' '); assert.equal(meant(method, target).over, false, said); }
});

test('Docker gets the question that was judged, with the number in place of the name', () => {
  assert.equal(targetOf(meant('GET', '/v1.52/containers/web/logs?stdout=1&tail=a%20b'), 'abc'), '/v1.52/containers/abc/logs?stdout=1&tail=a+b');
  assert.equal(targetOf(meant('GET', '/images/example.com%2Fa:1@b/json')), '/images/example.com/a:1@b/json');
  assert.equal(targetOf(meant('GET', '/containers/json?a=1;b=2&a=3')), '/containers/json?a=1%3Bb%3D2&a=3');
});

test('a question about all of a kind is kept to what carries the label of the job', () => {
  const kept = (filters: string) => { const out = narrowedTo(new URLSearchParams([['since', '1'], ['filters', filters]]), 'run=1'); return out === NOT ? out : [out.get('since'), JSON.parse(out.get('filters') ?? '')]; };
  assert.deepEqual(kept('{}'), ['1', { label: ['run=1'] }]);
  assert.deepEqual(kept(''), ['1', { label: ['run=1'] }]);
  assert.deepEqual(kept('{"label":["a"],"until":["1h"]}'), ['1', { label: ['a', 'run=1'], until: ['1h'] }]);
  assert.deepEqual(kept('{"label":{"a":true,"b":false},"type":{"container":true}}'), ['1', { label: ['a', 'run=1'], type: ['container'] }], 'the older way to write them');
  for (const some of ['x', '[]', '1', '{"label":1}', '{"label":[1]}', 'null']) assert.equal(kept(some), NOT, some);
  assert.equal(narrowedTo(new URLSearchParams([['filters', '{}'], ['filters', '{}']]), 'run=1'), NOT, 'Docker would read one of the two');
});

const [COPY, TMP, HOME] = ['/srv/jobs/copies/c1', '/tmp/j-1', '/srv/jobs'];
const DOOR = `${HOME}/runs/a1/docker`;
const GROUND: Ground = { rootless: false, cores: null, open: [COPY, TMP], closed: ['/run/docker.sock', '/var/lib/docker', '/proc', '/etc/shadow', ...['runs', 'copies', 'stores'].map((name) => `${HOME}/${name}`)], sockets: ['/run/docker.sock', '/var/run/docker.sock'], door: DOOR };
const LINKS: Readonly<Record<string, string>> = { '/tmp/j-1/out': '/', '/tmp/j-1/in': COPY, '/tmp/j-1/sock': '/run/docker.sock', '/var/run': '/run' };
const place = async (path: string): Promise<Place> => {
  const link = Object.keys(LINKS).find((one) => path === one || path.startsWith(`${one}/`));
  const real = link ? `${LINKS[link]}${path.slice(link.length)}`.replace('//', '/') : path;
  return { real, may: /^\/(srv|tmp)\b/.test(real) ? 'write' : /^\/(usr|etc)\b/.test(real) ? 'read' : 'nothing' };
};
const asks: Asks = { place, isIts: async (_, name) => name === 'mine', volume: async (name) => name === 'mine' || name === 'new' ? { name } : `volume-of-another ${name}` };
const LABEL = { [LABELS.run]: 'a1' };
/** The settings of the computer that Docker gets for these, or why it gets none. */
async function hostFor(host: object, ground = GROUND) { const out = await containerFor({ Image: 'a', HostConfig: host }, LABEL, ground, asks); return typeof out === 'string' ? out : out.body.HostConfig; }

test('no container gets more cores than its job, in either way of saying it, and one that wants fewer gets those', async () => {
  const held = { ...GROUND, cores: 1.5 };
  const table: readonly (readonly [object, object])[] = [
    [{}, { NanoCpus: 1.5e9 }], [{ NanoCpus: 0, CpuQuota: 0 }, { NanoCpus: 1.5e9 }], [{ nanocpus: 4e9 }, { NanoCpus: 1.5e9 }], [{ NanoCpus: 5e8 }, { NanoCpus: 5e8 }],
    [{ CpuQuota: 400_000 }, { CpuQuota: 150_000 }], [{ CpuQuota: 20_000, CpuPeriod: 50_000 }, { CpuQuota: 20_000 }], [{ CpuQuota: 90_000, CpuPeriod: 50_000 }, { CpuQuota: 75_000 }], [{ CpuPeriod: 50_000 }, { CpuQuota: 75_000 }],
  ];
  const cores = (some: unknown) => { const { NanoCpus, CpuQuota } = some as { NanoCpus?: number; CpuQuota?: number }; return { ...NanoCpus && { NanoCpus }, ...CpuQuota && { CpuQuota } }; };
  for (const [wants, gets] of table) {
    assert.deepEqual(cores(await hostFor(wants, held)), gets, JSON.stringify(wants));
    assert.deepEqual(await hostFor({ Memory: 1 }), { Memory: 1 });
  }
  const later = (wants: object) => { const out = limitsFor(wants, held); return typeof out === 'string' ? out : out.body; };
  assert.deepEqual([later({ Memory: 1 }), later({ NanoCpus: 9e9 }), later({ CpuQuota: -1 })], [{ Memory: 1 }, { NanoCpus: 1.5e9 }, { CpuQuota: 150_000 }]);
});

test('through its Docker a job reaches no more of the disk than by itself', async () => {
  const table: readonly (readonly [string, string])[] = [
    ['/', 'whole-disk'], ['//', 'whole-disk'], ['/.', 'whole-disk'], ['/tmp/..', 'whole-disk'], ['/srv', 'whole-disk'], [HOME, 'whole-disk'], [`${HOME}/copies`, 'whole-disk'], [`${HOME}/copies/c2`, 'whole-disk'], [`${HOME}/runs/b2/docker`, 'whole-disk'],
    ['/run', 'whole-disk'], ['/var', 'whole-disk'], ['/var/lib/docker/volumes/theirs', 'whole-disk'], ['/etc', 'whole-disk'], ['/proc', 'whole-disk'], ['/proc/1/root', 'whole-disk'], ['/root', 'whole-disk'], ['/usr', 'whole-disk'],
    ['/tmp/j-1/out', 'whole-disk'], ['/tmp/j-1/out/etc/shadow', 'whole-disk'], [`${COPY}2`, 'whole-disk'],
    [COPY, COPY], [`${COPY}/`, COPY], [`${COPY}/a/../b`, `${COPY}/b`], [TMP, TMP], ['/tmp/j-1/in/a', '/tmp/j-1/in/a'], ['/tmp/another', '/tmp/another'], ['/srv/person', '/srv/person'],
    ['/var/run/docker.sock', DOOR], ['/run/docker.sock', DOOR], ['/tmp/j-1/sock', DOOR], ['/var/run/../run/docker.sock', DOOR], [DOOR, DOOR],
  ];
  for (const [path, got] of table) {
    assert.deepEqual(await hostFor({ Binds: [`${path}:/x`] }), got === 'whole-disk' ? got : { Binds: [`${got}:/x`] }, path);
    assert.deepEqual(await hostFor({ Mounts: [{ Type: 'bind', Source: path, Target: '/x' }] }), got === 'whole-disk' ? got : { Mounts: [{ Type: 'bind', Source: got, Target: '/x' }] }, path);
    const volume = { Type: 'volume', Source: 'new', Target: '/x', VolumeOptions: { DriverConfig: { Name: 'local', Options: { type: 'none', o: 'bind', device: path } } } };
    const held = await hostFor({ Mounts: [volume] });
    assert.deepEqual(held, got === 'whole-disk' ? got : { Mounts: [{ ...volume, VolumeOptions: { DriverConfig: { Name: 'local', Options: { type: 'none', o: 'bind', device: got } } } }] }, `a volume of ${path}`);
  }
  assert.deepEqual(await hostFor({ Binds: ['/usr:/usr:ro', '/etc/localtime:/x:z,ro'] }), { Binds: ['/usr:/usr:ro', '/etc/localtime:/x:z,ro'] }, 'what it may read it may also show to a container');
  assert.equal(await hostFor({ Binds: ['/root:/x:ro'] }), 'whole-disk');
  assert.deepEqual(await hostFor({ Binds: ['/usr:/usr'] }, { ...GROUND, rootless: true }), { Binds: ['/usr:/usr'] }, 'such a Docker may do nothing there either');
  assert.equal(await hostFor({ Binds: ['/:/x'] }, { ...GROUND, rootless: true }), 'whole-disk');
});

test('a volume is one of the job, and stands for no disk', async () => {
  const table: readonly (readonly [object, string | object])[] = [
    [{ Binds: ['mine:/x', '/anonymous'] }, { Binds: ['mine:/x', '/anonymous'] }], [{ Binds: ['theirs:/x'] }, 'volume-of-another theirs'], [{ Binds: ['~/a:/x'] }, NOT], [{ Binds: [['mine', '/x', 'ro', 'z'].join(':')] }, NOT], [{ Binds: [1] }, NOT], [{ Binds: 'a:/b' }, NOT],
    [{ Mounts: [{ Type: 'volume', Source: 'theirs' }] }, 'volume-of-another theirs'], [{ Mounts: [{ type: 'bind', source: '/' }] }, 'whole-disk'], [{ Mounts: [{ Type: 'volume', type: 'bind', Source: '/' }] }, NOT], [{ Mounts: [{ Type: 'cluster', Source: 'a' }] }, 'not-offered'], [{ Mounts: [{ Type: 'npipe' }] }, 'not-offered'],
    [{ Mounts: [{ Type: 'tmpfs', Target: '/x' }] }, { Mounts: [{ Type: 'tmpfs', Target: '/x' }] }], [{ VolumeDriver: 'other' }, 'not-offered'], [{ VolumesFrom: ['mine:ro'] }, { VolumesFrom: ['mine:ro'] }], [{ VolumesFrom: ['theirs'] }, 'not-its-own'],
  ];
  for (const [host, got] of table) assert.deepEqual(await hostFor(host), got, JSON.stringify(host));

  const volume = async (DriverOpts: object, more: object = {}) => { const out = await volumeFor({ Name: 'new', DriverOpts, ...more }, LABEL, GROUND, { place }); return typeof out === 'string' ? out : out.body.DriverOpts; };
  for (const [options, got] of [
    [{}, {}], [{ type: 'tmpfs', device: 'tmpfs', o: 'size=1m' }, 'same'], [{ type: 'nfs', device: ':/a', o: 'addr=192.0.2.7' }, 'same'],
    [{ type: 'ext4', device: '/dev/sda1' }, 'whole-disk'], [{ type: 'overlay', device: 'overlay', o: 'lowerdir=/' }, 'whole-disk'], [{ type: 'none', device: '/', o: 'rbind' }, 'whole-disk'], [{ type: 'nfs', device: '/etc' }, 'whole-disk'], [{ type: 'tmpfs', device: '/dev/sda1' }, 'whole-disk'], [{ device: '/tmp/j-1' }, 'whole-disk'], [{ Device: '/' }, 'not-offered'], [{ device: 1 }, NOT],
  ] as const) assert.deepEqual(await volume(options), got === 'same' ? options : got, JSON.stringify(options));
  assert.equal(await volume({}, { Driver: 'other' }), 'not-offered');
  assert.equal(await volume({}, { driveropts: { type: 'none', o: 'bind', device: '/' } }), NOT, 'the same field a second time');
  assert.equal(await volume({}, { ClusterVolumeSpec: {} }), 'not-offered');
});

test('a volume that jobs share says so and nothing of a job, and stands for no folder of the computer', async () => {
  const shared = async (wants: object) => { const out = await sharedFor({ Name: 'store', ...wants }, GROUND, { place }); return typeof out === 'string' ? out : out.body; };
  assert.deepEqual(await shared({ Labels: { a: 'b', [LABELS.run]: 'a1', [DEVELOPS]: COPY } }), { Name: 'store', Labels: { a: 'b', [SHARED]: 'true' }, DriverOpts: {} });
  const own = await volumeFor({ Name: 'new', Labels: { a: 'b', [SHARED]: 'true' } }, LABEL, GROUND, { place });
  assert.deepEqual(typeof own === 'string' ? own : own.body.Labels, { a: 'b', ...LABEL }, 'and no other can say it');
  assert.deepEqual(await shared({}), { Name: 'store', Labels: { [SHARED]: 'true' }, DriverOpts: {} });
  const folder = { type: 'none', o: 'bind', device: `${COPY}/a` };
  assert.equal(typeof await volumeFor({ Name: 'new', DriverOpts: folder }, LABEL, GROUND, { place }), 'object');
  assert.deepEqual([await shared({ DriverOpts: folder }), await shared({ DriverOpts: { ...folder, device: '/' } }), await shared({ Driver: 'other' }), await shared({ Labels: 1 })], ['not-offered', 'whole-disk', 'not-offered', NOT]);
  const network = { type: 'cifs', device: '//192.0.2.7/a', o: 'guest' };
  assert.deepEqual(await shared({ DriverOpts: network }), { Name: 'store', Labels: { [SHARED]: 'true' }, DriverOpts: network });
});

test('a question by the name of a volume goes out with the name that Docker knows', () => {
  const asked = (filters: string, field: 'name' | 'volume' = 'name') => askedFor(new URLSearchParams([['a', '1'], ['filters', filters]]), field, (name) => name === 'store' ? `own-${name}` : name).toString();
  const like = (filters: string) => new URLSearchParams([['a', '1'], ['filters', filters]]).toString();
  for (const [said, goes, field] of [
    ['{"name":["store","^store$","other","/store"]}', '{"name":["own-store","^own-store$","other","/store"]}'], ['{"name":{"store":true},"label":["store"]}', '{"name":{"own-store":true},"label":["store"]}'],
    ['{"volume":["store"]}', '{"volume":["own-store"]}', 'volume'], ['{"volume":["store"]}', '{"volume":["store"]}'], ['{"name":"store"}', '{"name":"store"}'], ['x', 'x'], ['[]', '[]'],
  ] as const) assert.equal(asked(said, field), like(goes), said);
});

test('a container gets no rights over the computer, unless its Docker has none itself', async () => {
  const always = [{ PidMode: 'host' }, { UTSMode: 'host' }, { UsernsMode: 'host' }, { CgroupParent: '/a' }, { pidmode: 'host' }];
  for (const host of always) for (const rootless of [true, false]) assert.equal(await hostFor(host, { ...GROUND, rootless }), 'whole-computer', JSON.stringify(host));
  const only = [
    { Privileged: true }, { privileged: true }, { IpcMode: 'host' }, { CapAdd: ['ALL'] }, { CapAdd: ['cap_sys_admin'] }, { CapAdd: ['SYS_MODULE'] }, { CapAdd: ['DAC_READ_SEARCH'] }, { CapAdd: ['NET_ADMIN'], NetworkMode: 'host' }, { DeviceCgroupRules: ['b 8:* rwm'] },
    { SecurityOpt: ['systempaths=unconfined'] }, { MaskedPaths: [] }, { ReadonlyPaths: [] }, { Devices: [{ PathOnHost: '/dev/sda' }] }, { Devices: [{ pathonhost: '/dev/sda' }] }, { Devices: [{ PathOnHost: '/dev/dri/../sda' }] }, { Devices: [{}] },
  ];
  for (const host of only) assert.deepEqual([await hostFor(host), typeof await hostFor(host, { ...GROUND, rootless: true })], ['whole-computer', 'object'], JSON.stringify(host));
  for (const host of [{ Privileged: false }, { CapAdd: ['NET_ADMIN', 'CAP_SYS_PTRACE'] }, { NetworkMode: 'host' }, { IpcMode: 'private' }, { SecurityOpt: ['seccomp=unconfined'] }, { Devices: [{ PathOnHost: '/dev/fuse' }] }, { MaskedPaths: null }, { PidMode: 'container:mine' }]) assert.deepEqual(await hostFor(host), host, JSON.stringify(host));
  for (const host of [{ Privileged: 'yes' }, { Privileged: true, privileged: false }, { 'Privileged': false, 'PRIVILEGED': true }, { CapAdd: 'ALL' }, { PidMode: ['host'] }, { Devices: {} }]) assert.equal(await hostFor(host), NOT, JSON.stringify(host));
  assert.equal(execFor({ Cmd: ['a'], PRIVILEGED: true }, false), 'whole-computer');
  assert.deepEqual([execFor({ Privileged: true }, true), execFor({ Cmd: ['a'] }, false), execFor([], false)], [{ body: { Privileged: true } }, { body: { Cmd: ['a'] } }, NOT]);
  assert.deepEqual([limitsFor({ Memory: 1 }, GROUND), limitsFor({ devices: [{ PathOnHost: '/dev/sda' }] }, GROUND)], [{ body: { Memory: 1 } }, 'whole-computer']);
});

test('a container joins nobody but those of its job, and carries the label of the job', async () => {
  for (const host of [{ NetworkMode: 'container:theirs' }, { PidMode: 'container:theirs' }, { IpcMode: 'container:theirs' }, { NetworkMode: 'their-net' }, { Links: ['theirs:db'] }, { NetworkMode: 'container:' }]) assert.equal(await hostFor(host), 'not-its-own', JSON.stringify(host));
  for (const host of [{ NetworkMode: 'container:mine' }, { NetworkMode: 'mine' }, { NetworkMode: 'none' }, { Links: ['mine:db'] }]) assert.deepEqual(await hostFor(host), host);
  const silent: Asks = { place, isIts: async () => 'could not ask', volume: async () => 'could not ask' };
  for (const host of [{ Binds: ['a:/x'] }, { Mounts: [{ Type: 'volume', Source: 'a' }] }, { NetworkMode: 'a' }, { VolumesFrom: ['a'] }]) assert.equal(await containerFor({ HostConfig: host }, LABEL, GROUND, silent), 'could not ask', JSON.stringify(host));
  const make = (wants: unknown) => containerFor(wants, LABEL, GROUND, asks);
  const ends = (EndpointsConfig: unknown) => make({ Image: 'a', NetworkingConfig: { EndpointsConfig } });
  assert.deepEqual([await ends({ 'their-net': {} }), await ends({ mine: { NetworkID: 'theirs' } }), await ends([])], ['not-its-own', 'not-its-own', NOT]);
  assert.deepEqual(await ends({ mine: { Aliases: ['db'] } }), { body: { Image: 'a', Labels: { [DEVELOPS]: '', ...LABEL }, HostConfig: {}, NetworkingConfig: { EndpointsConfig: { mine: { Aliases: ['db'] } } } } });
  assert.deepEqual(await make({ Image: 'a', labels: { a: 'b', [LABELS.run]: 'theirs', [DEVELOPS]: COPY } }), { body: { Image: 'a', Labels: { a: 'b', [DEVELOPS]: COPY, ...LABEL }, HostConfig: {} } });
  for (const wants of [null, [], 'a', { HostConfig: {}, hostconfig: { Privileged: true } }, { Privileged: true }, { binds: ['/:/x'] }, { Labels: [] }, { 'HostCon\u{17f}ig': 1, HostConfig: [] }, { 'Host\u{212a}': 1, HostConfig: 'a' }]) assert.equal(await make(wants), NOT, JSON.stringify(wants));
  assert.equal(await make({ 'Ho\u{17f}tConfig': { Privileged: true } }), 'whole-computer', 'Docker takes this letter for an s');

  assert.deepEqual(networkFor({ Name: 'a', Driver: 'bridge' }, LABEL), { body: { Name: 'a', Driver: 'bridge', Labels: LABEL } });
  assert.deepEqual(['macvlan', 'host', 'overlay'].map((Driver) => networkFor({ Name: 'a', Driver }, LABEL)), Array(3).fill('not-offered'));
  assert.equal(networkFor({ Name: 'a', ConfigFrom: { Network: 'theirs' } }, LABEL), 'not-offered');
  assert.deepEqual([connectedBy({ container: 'a' }), connectedBy({}), connectedBy({ Container: 'a', container: 'b' })], [{ body: { Container: 'a' }, container: 'a' }, NOT, NOT]);
  const build = (question: string) => buildIn(new URLSearchParams(question));
  assert.deepEqual([build('t=a'), build('networkmode=container:b'), build('networkmode=host&networkmode=container:b'), build('cgroupparent=/a')], [{ container: null, network: '' }, { container: 'b', network: '' }, NOT, 'whole-computer']);
});

const RUNS = `${HOME}/runs`;
const box = (more: Partial<Box> = {}): Box => ({ number: 'n1', labels: {}, folders: [], volumes: [], networks: [], made: 0, runs: true, ...more });
const MINE: Mine = { run: given(isMark, 'a1'), runs: RUNS, copy: COPY, folder: null, tmp: TMP, began: 5_000, made: new Set(), there: new Set(['a1', 'b2']) };
const of = (run: string, copy: string | null = null, more: Readonly<Record<string, string>> = {}) => ({ [LABELS.run]: run, [LABELS.runs]: RUNS, [LABELS.copy]: copy ?? '', ...more });
const develops = (at: string) => ({ [DEVELOPS]: at });
const compose = (more: Readonly<Record<string, string>> = {}) => ({ 'com.docker.compose.project': 'shop', 'com.docker.compose.service': 'db', 'com.docker.compose.container-number': '1', 'com.docker.compose.oneoff': 'False', ...more });

test('at the end of a job its containers go, its development container stops, and in doubt all others stay', () => {
  const PERSON: Mine = { ...MINE, copy: null, folder: '/srv/person/web' };
  const table: readonly (readonly [string, Partial<Box>, Fate, Mine?])[] = [
    ['a stranger', {}, 'stays'], ['made through the door', {}, 'goes', { ...MINE, made: new Set(['n1']) }], ['by its label', { labels: of('a1', 'c1') }, 'goes'],
    ['left by an earlier job of the copy', { labels: of('c3', 'c1') }, 'goes'], ['the same, while the folder of that run is still there', { labels: of('b2', 'c1') }, 'goes'], ['left by a job of another copy, whose run is gone', { labels: of('c3', 'c2') }, 'stays'], ['of a copy with that name in another account', { labels: { ...of('c3', 'c1'), [LABELS.runs]: '/srv/person/runs' } }, 'stays'],
    ['of another run without a copy', { labels: of('b2') }, 'stays'], ['of one that is gone', { labels: of('c3') }, 'goes'], ['of one that is gone, when nobody could look', { labels: of('c3') }, 'stays', { ...MINE, there: null }], ['of one that is gone, in another account', { labels: { ...of('c3'), [LABELS.runs]: '/srv/person/runs' } }, 'stays'],
    ['with the labels emptied, as from an image', { labels: { ...of('', ''), [LABELS.runs]: '', [DEVELOPS]: '' } }, 'stays'], ['of a run of the same name in another account', { labels: { [LABELS.run]: 'a1', [LABELS.runs]: '/srv/person/runs' } }, 'stays'],
    ['made past the door, with the copy', { made: 5_000, folders: ['/usr', `${COPY}/a`] }, 'goes'], ['with the temporary folder', { made: 6_000, folders: [TMP] }, 'goes'], ['with a folder that only begins so', { made: 6_000, folders: [`${COPY}2`] }, 'stays'],
    ['with the copy, but from before', { made: 4_999, folders: [COPY] }, 'stays'], ['with all copies', { made: 6_000, folders: [`${HOME}/copies`] }, 'stays'],
    ['with any folder, when nobody can say which is the temporary one', { made: 6_000, folders: ['/srv/person/web'] }, 'stays', { ...MINE, tmp: '' }],
    ['develops the copy', { labels: of('a1', 'c1', develops(COPY)) }, 'stops'], ['develops the copy since an earlier job', { labels: of('c3', 'c1', develops(`${COPY}/web`)) }, 'stops'], ['develops the copy, whoever has made it', { labels: develops(COPY) }, 'stops'],
    ['develops another copy, in which a job works', { labels: of('b2', 'c2', develops(`${HOME}/copies/c2`)) }, 'stays'], ['the same, since a job that is over', { labels: of('c3', 'c2', develops(`${HOME}/copies/c2`)) }, 'stays'],
    ['develops what a person works on, since a job there', { labels: of('c3', null, develops('/srv/person/web')) }, 'stays'], ['the same, in a job there', { labels: of('c3', null, develops('/srv/person/web')) }, 'stays', PERSON],
    ['says that it develops something else', { labels: of('a1', 'c1', develops('/srv/person')) }, 'goes'], ['develops its temporary folder', { labels: of('a1', 'c1', develops(TMP)) }, 'goes'],
    ['develops the project of the person', { labels: develops('/srv/person') }, 'stays', PERSON], ['the same, made by the job', { labels: of('a1', null, develops('/srv/person/web')) }, 'stays', PERSON], ['develops another project, made by the job', { labels: of('a1', null, develops('/srv/person/other')) }, 'stays', PERSON], ['develops nothing, as from an image', { labels: of('a1', null, develops('')) }, 'goes', PERSON],
    ['holds the folder of the person', { made: 6_000, folders: ['/srv/person/web'] }, 'stays', PERSON], ['made by a job there', { labels: of('a1') }, 'goes', PERSON],
    ['made for a whole project, by a job there', { labels: of('a1', null, compose()) }, 'goes', PERSON], ['the same, by another one that is at work', { labels: of('b2', null, compose()) }, 'stays', PERSON], ['the same, by one that is gone', { labels: of('c3', null, compose()) }, 'goes', PERSON],
  ];
  for (const [what, some, fate, mine = MINE] of table) assert.equal(fateOf(box(some), mine), fate, what);
  assert.deepEqual([labelsOf(MINE), labelsOf(PERSON)], [of('a1', 'c1'), of('a1')]);
});

test('networks and volumes go by their label, and a name alone proves nothing', () => {
  const [mine, copys] = [of('a1', 'c1'), of('c3', 'c1')];
  const anonymous = { 'com.docker.volume.anonymous': '' };
  const all = [{ name: 'mine', labels: mine }, { name: 'of-the-copy', labels: copys }, { name: 'named', labels: {} }, { name: 'no-name', labels: anonymous }, { name: 'theirs-without-name', labels: anonymous }, { name: 'theirs', labels: of('b2', 'c2') }, { name: 'left', labels: of('c3', null, anonymous) }, { name: 'of-the-person', labels: of('c3') }, { name: 'left-alone', labels: of('c3', null, anonymous) }, { name: 'held', labels: mine }];
  const [stay, gone] = [[box({ volumes: ['held'], networks: ['mine'] })], [box({ labels: of('c3'), volumes: ['left', 'theirs', 'named', 'of-the-person'] }), box({ labels: of('d4'), volumes: ['left-alone'] })]];
  const made: Mine = { ...MINE, made: new Set(['named', 'no-name']) };
  assert.deepEqual(goWith('volumes', all, stay, gone, made), ['mine', 'of-the-copy', 'no-name', 'left']);
  assert.deepEqual(goWith('networks', all, stay, [], made), ['of-the-copy', 'named', 'no-name', 'held'], 'a network goes by its number, and nobody gets that again');
  assert.deepEqual(besideCopy('volumes', all, stay, MINE), ['mine', 'of-the-copy']);
  const marked = [{ name: 'store', labels: { ...mine, [SHARED]: 'true' } }, { name: 'no-name', labels: { ...mine, ...anonymous, [SHARED]: 'true' } }];
  assert.deepEqual([goWith('volumes', marked, [], [], MINE), besideCopy('volumes', marked, [], MINE), goWith('networks', marked, [], [], MINE)], [['no-name'], ['no-name'], ['store', 'no-name']], 'what says that it is shared stays, and nobody could find one without a name again');
  const shares = ['mine', 'of-the-copy', 'left'].map((name) => given(isVolumeName, name));
  assert.deepEqual([goWith('volumes', all, stay, gone, { ...made, shares }), goWith('volumes', all, stay, gone, { ...made, shares, isNameOnly: true })], [['no-name'], []], 'one that jobs share stays, whatever an older door wrote on it');
  assert.deepEqual(goWith('volumes', [{ name: 'data', labels: of('a1') }, { name: 'none', labels: of('a1', null, anonymous) }], [], [], { ...MINE, copy: null }), ['none'], 'one with a name in the folder of a person is theirs');
  assert.deepEqual(goWith('networks', [{ name: 'net', labels: of('a1') }, { name: 'left', labels: of('c3') }], [], [], { ...MINE, copy: null }), [], 'and so is every network there, also one that an earlier version has written on');
  assert.ok(goWith('networks', all, stay, [], { ...made, shares }).includes('of-the-copy'));
  assert.deepEqual([mine, copys, develops(COPY), of('b2', 'c2'), of('c3'), {}].map((labels) => goesWithCopy(box({ labels }), MINE)), [true, true, true, false, false, false]);
});

test('a container has its place by its names, and for compose by its service', () => {
  const place = JSON.stringify(['shop', 'db', '1']);
  assert.deepEqual([placesOf({ called: ['/web', '/other'], labels: {} }), placesOf({ labels: compose() }), placesOf({ called: ['a'], labels: compose({ 'com.docker.compose.oneoff': 'True' }) })], [['web', 'other'], [place], ['a']]);
  assert.deepEqual([isOfJobs({ labels: of('a1') }), isOfJobs({ labels: {} }), isOfJobs({ labels: { [LABELS.run]: '' } })], [true, false, false]);
});

test('the labels of a container count when the door has written them for it, and not when they came with its image', () => {
  const own = of('a1', 'c1', { ...develops(`${COPY}/web`), a: 'b', [LABELS.image]: 'sha256:1' });
  assert.deepEqual(saidOf(own, 'sha256:1'), own);
  assert.deepEqual(saidOf(own, 'sha256:2'), { a: 'b' });
  assert.deepEqual(saidOf({ ...own, ...develops('/srv/person') }, 'sha256:2'), { a: 'b', ...develops('/srv/person') }, 'whoever started it has said that');
  assert.deepEqual(saidOf({ ...of('a1', null, develops('/srv/person')), [LABELS.image]: '' }, 'sha256:2'), develops('/srv/person'), 'of a job there');
  assert.deepEqual(saidOf(develops(COPY), 'sha256:2'), develops(COPY), 'no door has written that');
});

test('an image takes along nothing by which a container counts as that of a job', () => {
  const none = { [LABELS.run]: '', [LABELS.runs]: '', [LABELS.copy]: '', [LABELS.image]: '', [DEVELOPS]: '' };
  assert.deepEqual([imageFor(undefined), imageFor({ labels: { a: 'b', [LABELS.run]: 'a1' }, Cmd: ['a'] }), imageFor([]), imageFor({ Labels: 1 })], [{ body: { Labels: none } }, { body: { Labels: { a: 'b', ...none }, Cmd: ['a'] } }, NOT, NOT]);
});
