import assert from 'node:assert/strict';
import test from 'node:test';
import { given, JOB } from '../../../sim/worlds/one-job.ts';
import type { Job } from '../../../src/passage/offers.ts';
import { isCommandWord, isFileName, isVariable, isVolumeName, isWholePath } from '../../../src/shared/domain/texts.ts';
import { withVolumes } from '../../../src/shared/domain/volumes.ts';
import { markOf } from '../../../src/run/adapters/programs/linux.ts';
import { handsOn } from '../../../src/run/domain/elsewhere.ts';
import { mayHold } from '../../../src/run/domain/files.ts';
import { mayStillRun } from '../../../src/run/domain/group.ts';
import { doorIn, doorNote } from '../../../src/run/domain/left.ts';
import { outputOf } from '../../../src/run/domain/owed.ts';
import { preparedWith, type Prepare } from '../../../src/run/domain/prepared.ts';
import { after, firstOf, STEPS, type Came, type Following } from '../../../src/run/domain/steps.ts';
import { variablesOf, wordsOf } from '../../../src/run/domain/variables.ts';

const bytes = (text: string) => new TextEncoder().encode(text);
const text = (some: Uint8Array) => new TextDecoder().decode(some);
const name = (one: string) => given(isFileName, one);
const word = (one: string) => given(isCommandWord, one);

test('a job gets the variables that it needs, and none of the person', () => {
  const own = { PATH: '/usr/bin', LANG: 'C', LC_ALL: 'C', LC_TYPO_: 'x', TZ: 'UTC', USER: 'jobs', TOKEN: 'secret', HOME: '/elsewhere', TMPDIR: '/tmp/x', LEASE_CORES: '96', LEASE_BROUGHT: '/old', LEASE_RUN: 'old', NODE_OPTIONS: '--inspect', DOCKER_HOST: 'unix:///real' };
  const at = { own, home: '/srv/jobs', tmp: '/tmp/j-1' };
  const job: Pick<Job, 'run' | 'copy' | 'code' | 'variables'> = { run: JOB.run, copy: JOB.copy, code: JOB.code && { ...JOB.code, brought: null }, variables: ['CI=1', 'CACHE=$HOME/cache', 'OUT=$TMPDIR/a=b $TMPDIR', 'EMPTY=', 'PATH=$HOME/bin:/bin'].map((one) => given(isVariable, one)) };
  const always = { LANG: 'C', LC_ALL: 'C', TZ: 'UTC', USER: 'jobs', HOME: '/srv/jobs', TMPDIR: '/tmp/j-1', CI: '1', CACHE: '/srv/jobs/cache', OUT: '/tmp/j-1/a=b /tmp/j-1', EMPTY: '', PATH: '/srv/jobs/bin:/bin', DOCKER_HOST: 'unix:///real', LEASE_RUN: JOB.run };
  assert.deepEqual(variablesOf(job, at, null), always, 'a preparation knows no number of processes');
  assert.deepEqual(variablesOf(job, at, 4), { ...always, LEASE_CORES: '4' });
  assert.deepEqual(variablesOf({ ...job, code: JOB.code }, at, 4), { ...always, LEASE_CORES: '4', LEASE_BROUGHT: '/tmp/j-1/brought' });
  assert.deepEqual(variablesOf(job, at, 4, '/runs/1/docker'), { ...always, LEASE_CORES: '4', DOCKER_HOST: 'unix:///runs/1/docker', TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE: '/var/run/docker.sock' });
  const { TOKEN, NODE_OPTIONS, LEASE_CORES, LEASE_BROUGHT, LEASE_RUN } = variablesOf({ ...job, copy: null, code: null }, at, 2);
  assert.deepEqual([TOKEN, NODE_OPTIONS, LEASE_CORES, LEASE_BROUGHT, LEASE_RUN], ['secret', '--inspect', '2', undefined, JOB.run], 'in the folder of the person it runs as the person');
  assert.equal(variablesOf({ ...job, variables: [given(isVariable, 'HOME=/x'), given(isVariable, 'LEASE_CORES=96')] }, at, 2).LEASE_CORES, '2');
  assert.deepEqual(variablesOf({ ...job, variables: withVolumes(job.variables, [given(isVolumeName, 'store')]) }, at, null), always, 'the names of its volumes are for its door');
  assert.equal(variablesOf({ ...job, variables: [given(isVariable, 'X=$TMPDIR')] }, { ...at, tmp: '/tmp/$&' }, 2).X, '/tmp/$&');
});

test('the words of a command arrive as they were typed', () => {
  const words = ['A=1', 'it\'s "so"', 'two  spaces ', '$HOME', '*', '', '--x=a b', '\n'].map(word);
  assert.deepEqual(wordsOf({ command: [...words, { brought: name('0/probe.sh') }, { before: word('--with=$HOME '), brought: name('0/a b.json') }] }, '/tmp/j-1'), [...words, '/tmp/j-1/brought/0/probe.sh', '--with=$HOME /tmp/j-1/brought/0/a b.json']);
});

test('nobody walks through a folder that no wanted file can lie in', () => {
  const table: readonly (readonly [readonly string[], string, boolean])[] = [
    [['report/1.html'], 'report', true], [['report/1.html'], 'node_modules', false], [['report/1.html'], 'report/deep', false],
    [['report'], 'report/deep', true], [['report/**'], 'report/a/b/c', true], [['**/*.trx'], 'a/b', true],
    [['*/out/*.txt'], 'a/out', true], [['*/out/*.txt'], 'a/in', false], [['./a/b.txt'], 'a', true],
    [['$TMPDIR/logs/*'], '$TMPDIR/logs', true], [['$TMPDIR/logs/*'], 'logs', false], [['logs/*'], '$TMPDIR/logs', false], [['$TMPDIR/logs-*/a'], '$TMPDIR/logs-1', true],
    [[], 'report', false], [['a.txt', 'b/c'], 'b', true],
  ];
  for (const [bring, folder, expected] of table) assert.equal(mayHold(bring, folder), expected, `${bring} in ${folder}`);
});

test('a copy is prepared again when anything it was prepared with is another', () => {
  const prepare: Prepare = { text: word('npm ci'), again_for: [name('package-lock.json'), name('.npmrc')] };
  const noted = preparedWith(prepare, 'v24.0.0', ['a', null]);
  assert.equal(preparedWith({ ...prepare }, 'v24.0.0', ['a', null]), noted);
  const others = [
    preparedWith({ ...prepare, text: word('npm install') }, 'v24.0.0', ['a', null]), preparedWith(prepare, 'v24.1.0', ['a', null]),
    preparedWith(prepare, 'v24.0.0', ['b', null]), preparedWith(prepare, 'v24.0.0', ['a', 'c']), preparedWith(prepare, 'v24.0.0', [null, 'a']),
  ];
  for (const [at, other] of others.entries()) assert.notEqual(other, noted, `${at}`);
});

test('each step follows the one before it, and only what the job has', () => {
  const bare: Job = { ...JOB, docker: false, code: null, packages: null, prepare: null };
  const all: Job = { ...JOB, docker: true, packages: 'a'.repeat(64) as Job['packages'] };
  const through = (job: Job) => { const out: Following[] = []; for (let next: Following = firstOf(job); typeof next === 'string' && next !== 'over'; next = after(job, next, 'done')) out.push(next); return out; };
  assert.deepEqual(through(all), ['docker', 'code', 'packages', 'lay', 'door', 'prepare', 'place', 'command', 'clear', 'pack', 'ended', 'files'], 'its door hangs only once the copy is its own');
  assert.deepEqual(through({ ...bare, docker: true, copy: null }), ['door', 'place', 'command', 'clear', 'pack', 'ended', 'files'], 'in the own folder no container has to prove Docker first');
  assert.deepEqual(through(bare), ['door', 'place', 'command', 'clear', 'pack', 'ended', 'files'], 'its command may use Docker although nobody has named it');
  const table: readonly (readonly [(typeof STEPS)[number], Came, Following])[] = [
    ['place', 'wait', 'place'], ['prepare', 'end', 'clear'], ['code', 'end', 'clear'], ['command', 'end', 'clear'], ['clear', 'end', 'pack'], ['pack', 'end', 'ended'], ['files', 'end', 'over'],
    ['code', { why: 'no-code' }, { tells: { why: 'no-code' } }], ['prepare', { why: 'did-not-prepare', exit: 2 }, { tells: { why: 'did-not-prepare', exit: 2 } }],
  ];
  for (const [step, came, expected] of table) assert.deepEqual(after(all, step, came), expected, `${step}, ${JSON.stringify(came)}`);
  for (const step of STEPS) assert.equal(after(all, step, 'leave'), 'over', step);
});

test('output is reported in its order, from the memory or from the file', () => {
  const output = outputOf(1_000);
  assert.deepEqual([output.owes(), output.next(9), output.waits()], [false, undefined, []]);
  output.add('out', bytes('one'));
  output.add('out', bytes(''));
  output.add('out', bytes('two'));
  output.add('err', bytes('three'));
  assert.deepEqual(output.next(2), { from: 'out', at: 0, size: 2, bytes: bytes('on') });
  const some = output.waits();
  assert.deepEqual(some.map((one) => text(one.bytes)), ['one', 'two', 'three']);
  output.filed(some);
  assert.deepEqual(output.waits(), []);
  assert.deepEqual(output.next(99), { from: 'out', at: 0, size: 6, inFile: 0 }, 'what lies side by side goes together');
  assert.equal(output.heard(4), true);
  assert.deepEqual(output.next(99), { from: 'out', at: 4, size: 2, inFile: 4 });
  assert.equal(output.heard(6), true);
  assert.deepEqual(output.next(3), { from: 'err', at: 6, size: 3, inFile: 6 });
  // A receiver that comes back may have kept less, and the file still has it.
  assert.equal(output.heard(1), true);
  assert.deepEqual(output.next(99), { from: 'out', at: 1, size: 5, inFile: 1 });
  assert.equal(output.heard(11), true);
  assert.equal(output.owes(), false);
  assert.equal(output.heard(12), false, 'nobody has printed that');
});

test('what was heard while the disk was full is not written later, and is not here any more', () => {
  const output = outputOf(1_000);
  output.add('out', bytes('one'));
  output.filed(output.waits());
  output.add('out', bytes('two'));
  assert.equal(output.heard(6), true);
  assert.deepEqual(output.waits(), []);
  output.add('err', bytes('six'));
  output.filed(output.waits());
  assert.deepEqual(output.next(9), { from: 'err', at: 6, size: 3, inFile: 3 }, 'the file lacks the second piece');
  assert.equal(output.heard(3), false);
  assert.equal(output.heard(1), true);
});

test('a job waits when too much of its output waits for the receiver, in memory or in the file', () => {
  const output = outputOf(4_000_000);
  const piece = new Uint8Array(1_000_000);
  for (let at = 0; at < 3; at += 1) { output.add('out', piece); assert.equal(output.isFull(), false); }
  output.add('out', piece);
  assert.equal(output.isFull(), true);
  assert.equal(output.waits().length, 1, 'a piece at a time goes to the disk');
  output.filed(output.waits());
  assert.equal(output.isFull(), true, 'it lies on the disk, and nobody has heard it');
  output.heard(1);
  assert.equal(output.isFull(), false);
});

test('two runs of one name carry different marks, and a mark is a number that a shell can set', () => {
  const [one, other] = ['/tmp/j-aaaaaa', '/tmp/j-bbbbbb'].map((tmp) => markOf('m4k2x8s1', tmp)) as [string, string];
  assert.notEqual(one, other);
  assert.notEqual(one, markOf('w7d3n5q2', '/tmp/j-aaaaaa'));
  for (const mark of [one, other]) assert.ok(Number.isSafeInteger(Number(mark)) && Number(mark) > 0 && String(Number(mark)) === mark);
});

test('what a run notes of its door counts only when all of it is there and can be true', () => {
  const now = 1_000_000;
  const [copy, other] = [{ began: 5, copy: '/srv/jobs/copies/c1', folder: null }, { began: now, copy: null, folder: given(isWholePath, '/srv/person/a "b"') }];
  const reads = (note: string) => doorIn(note, now, (path) => path === copy.copy);
  for (const door of [copy, other]) assert.deepEqual(reads(doorNote(door)), door);
  assert.deepEqual(doorNote(copy).split('').map((_, at) => reads(doorNote(copy).slice(0, at))).filter((one) => one !== null), [], 'cut off at any place');
  for (const wrong of [{ ...copy, began: now + 1 }, { ...copy, began: 0 }, { ...copy, began: 1.5 }, { ...copy, began: '5' }, { ...copy, copy: '/' }, { ...copy, folder: '/srv' }, { ...copy, copy: null }, { ...other, folder: 'srv' }, [copy], null, 5]) assert.equal(reads(JSON.stringify(wrong)), null, JSON.stringify(wrong));
});

test('a run whose programs nobody can find is taken for alive for a week after its last output', () => {
  const WEEK = 7 * 24 * 3_600_000;
  assert.deepEqual([mayStillRun(null, WEEK), mayStillRun(5, 5), mayStillRun(5, WEEK + 4), mayStillRun(5, WEEK + 5)], [false, true, true, false]);
});

test('a program is known that hands its work on to a container, also behind the program that reads it, and no other one', () => {
  const [hands, none] = [
    ['docker exec kiln npm test', '/usr/local/bin/docker run kiln', 'podman exec kiln sh', 'docker-compose up', 'devcontainer exec npm test', 'node --no-warnings /opt/bin/devcontainer exec', 'node /opt/cli/devcontainer.js exec', 'python3.13 /usr/bin/podman-compose up', 'sudo -n docker compose up'],
    ['', 'npm test', 'node', 'node test.js docker', 'bash checks.sh docker', 'vim /srv/docker', 'dockerd', 'docker-proxy -proto tcp'],
  ];
  assert.deepEqual([...hands, ...none].filter((one) => handsOn(one ? one.split(' ') : [])), hands);
});
