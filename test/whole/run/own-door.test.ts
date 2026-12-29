import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { dockerOn } from '../../../src/run/adapters/docker/linux.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import type { Clock } from '../../../src/shared/ports/clock.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { says, standsIn } from '../../driver/stand-in.ts';

const quick = (waited: number[]): Clock => ({ ...realClock, ring: (after, what) => { waited.push(after); return realClock.ring(after / 100, what); } });
/** Its hours go on only while somebody waits, a hundred times as fast. */
const waiting = (awake: () => number, passes: (after: number) => void): Clock => ({ ...realClock, awake, ring: (after, what) => realClock.ring(after / 100, () => { passes(after); what(); }) });
const opensAt = (home: string, own: Record<string, string>, said: Record<string, string>, clock: Clock = quick([]), copy: string | null = null) => dockerOn(home, clock, own)
  .door(given(isMark, 'a1'), { copy, folder: copy === null ? '/srv/person' : null, tmp: join(home, 'tmp') }, { volumes: [], stay: true }, () => {}, said);

test('real own door: a command waits only seconds for a Docker that says nothing, and never gets another one than the person has chosen', { skip: NOT_REAL }, async (t) => {
  const { home, socket, heard } = await standsIn(t, () => undefined);
  await writeFile(join(home, 'docker'), '#!/bin/sh\necho unix:///srv/gone/docker.sock\n', { mode: 0o755 });
  const opens = (own: Record<string, string>, waited: number[] = []) => opensAt(home, own, {}, quick(waited));
  const waited: number[] = [];
  assert.equal(await opens({ DOCKER_HOST: `unix://${socket}` }, waited), 'could not ask');
  assert.deepEqual([heard.length, waited.every((one) => one <= 5_000)], [1, true], waited.join());
  assert.equal(await opens({ PATH: `${home}:/usr/bin:/bin` }), 'could not ask');
});

test('real own door: a Docker that answers only whether it is there holds a command back for some seconds', { skip: NOT_REAL }, async (t) => {
  const { home, socket, heard } = await standsIn(t, ({ first }) => first.includes('/_ping') ? says(200, 'OK') : undefined);
  let now = 0;
  const clock = waiting(() => now, (after) => { now += after; });
  assert.equal(await opensAt(home, { DOCKER_HOST: `unix://${socket}` }, {}, clock), 'no door');
  assert.ok(heard.length > 1 && now <= 10_000, `${heard.length} questions, ${now} ms`);
  const silent = await standsIn(t, () => undefined);
  now = 0;
  assert.equal(await opensAt(silent.home, { DOCKER_HOST: `unix://${silent.socket}` }, {}, clock), 'no door');
  assert.ok(now <= 5_000, `${now} ms`);
});

/** Answers like a Docker in which nothing is. */
const lists = (first: string) => first.includes('/_ping') ? says(200, 'OK') : first.includes('/info') ? says(200, { SecurityOptions: [], CpuCfsQuota: true, DockerRootDir: '/srv/docker' })
  : first.includes('/containers/json') ? says(200, []) : first.includes('/networks') ? says(200, []) : first.includes('/volumes') ? says(200, { Volumes: [] }) : says(404, {});

test('real own door: a Docker that is only slow keeps its door', { skip: NOT_REAL }, async (t) => {
  let now = 0;
  const { home, socket } = await standsIn(t, ({ first }) => { now += 4_000; return lists(first); });
  const docker = dockerOn(home, waiting(() => now, () => {}), { DOCKER_HOST: `unix://${socket}` });
  const hung = await docker.door(given(isMark, 'a1'), { copy: null, folder: '/srv/person', tmp: join(home, 'tmp') }, { volumes: [], stay: true }, () => {});
  assert.deepEqual(hung, { path: join(home, 'runs', 'a1', 'docker') });
  await docker.clear();
});

test('real own door: the settings of a project choose the Docker of its command, and one that is not there is never another', { skip: NOT_REAL }, async (t) => {
  const [persons, projects] = [await standsIn(t, () => undefined), await standsIn(t, () => undefined)];
  const own = { DOCKER_HOST: `unix://${persons.socket}`, PATH: '/usr/bin:/bin' };
  assert.equal(await opensAt(persons.home, own, { DOCKER_HOST: `unix://${projects.socket}` }), 'could not ask');
  assert.deepEqual([persons.heard.length, projects.heard.length], [0, 1]);
  for (const far of ['tcp://192.0.2.1:2375', 'ssh://alice@heron.example']) assert.equal(await opensAt(persons.home, own, { DOCKER_HOST: far }), 'no door', far);
  assert.equal(await opensAt(persons.home, { PATH: own.PATH, HOME: persons.home }, { DOCKER_CONTEXT: 'gone' }), 'no door');
  // What the system does to a program that is too late.
  await writeFile(join(persons.home, 'docker'), '#!/bin/sh\nkill -9 $$\n', { mode: 0o755 });
  assert.equal(await opensAt(persons.home, { PATH: `${persons.home}:${own.PATH}`, HOME: persons.home }, {}), 'no door');
  assert.equal(persons.heard.length, 0);
});

test('real own door: a job on a copy that has not named Docker waits only seconds for one, and gets the one that its command would find', { skip: NOT_REAL }, async (t) => {
  let now = 0;
  const clock = waiting(() => now, (after) => { now += after; });
  for (const answers of [() => undefined, ({ first }: { readonly first: string }) => first.includes('/_ping') ? says(200, 'OK') : undefined]) {
    const { home, socket, heard } = await standsIn(t, answers);
    now = 0;
    assert.equal(await opensAt(home, {}, { DOCKER_HOST: `unix://${socket}` }, clock, join(home, 'copies', 'c1')), 'no door');
    assert.ok(heard.length > 0 && now <= 10_000, `${heard.length} questions, ${now} ms`);
  }
  const [others, its] = [await standsIn(t, ({ first }) => lists(first)), await standsIn(t, ({ first }) => lists(first))];
  const own = { DOCKER_HOST: `unix://${others.socket}`, PATH: '/usr/bin:/bin' };
  const copy = join(its.home, 'copies', 'c1');
  await mkdir(copy, { recursive: true });
  for (const far of [{ DOCKER_HOST: 'tcp://192.0.2.1:2375' }, { DOCKER_CONTEXT: 'gone', PATH: own.PATH, HOME: its.home }]) assert.equal(await opensAt(its.home, own, far, clock, copy), 'no door');
  const docker = dockerOn(its.home, clock, own);
  const hung = await docker.door(given(isMark, 'a1'), { copy, folder: null, tmp: join(its.home, 'tmp') }, { volumes: [], stay: true }, () => {}, { DOCKER_HOST: `unix://${its.socket}` });
  assert.deepEqual(hung, { path: `${copy}.docker` });
  await docker.clear();
  assert.deepEqual([others.heard.length, its.heard.length > 0], [0, true]);
});
