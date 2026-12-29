// What a command makes with Docker in the person's own folder is noted, and nothing else changes for it. For a job on a copy that has not named Docker the same holds.
import assert from 'node:assert/strict';
import test from 'node:test';
import { liveAtWork } from '../../../sim/at-work.ts';
import { given, JOB, PLAIN, type Script } from '../../../sim/worlds/one-job.ts';
import { DEVELOPS, labelsOf } from '../../../src/run/domain/boxes.ts';
import { notedBox, withLabels } from '../../../src/run/domain/noted.ts';
import { isCommandWord, isMark } from '../../../src/shared/domain/texts.ts';
import { whole } from '../../driver/at-work.ts';

const LABELS = labelsOf({ run: given(isMark, 'a1'), runs: '/srv/jobs/runs', copy: null });
const AT = { sockets: ['/run/docker.sock', '/var/run/docker.sock'], door: '/srv/jobs/runs/a1/docker/door' };

test('a container gets the labels of its command, and all else stays as it was typed', () => {
  const typed = { Image: 'a', Labels: { theirs: 'yes', 'engine-room.run': 'invented' }, HostConfig: { Privileged: true, Binds: ['/etc:/x', 'data:/y'] }, Env: ['A=b'] };
  assert.deepEqual(notedBox(typed, LABELS, AT), { ...typed, Labels: { theirs: 'yes', [DEVELOPS]: '', ...LABELS } });
  assert.deepEqual(notedBox({ Image: 'a' }, LABELS, AT), { Image: 'a', Labels: { [DEVELOPS]: '', ...LABELS } });
  assert.deepEqual(withLabels({ Name: 'n', Labels: null }, LABELS), { Name: 'n', Labels: LABELS });
});

test('what a container starts belongs to the command too, but a development container stays when the door is gone', () => {
  const HostConfig = { Binds: ['/var/run/docker.sock:/run/docker.sock:ro', '/run/docker.socket:/a', '/run/docker.sock'], Mounts: [{ Type: 'bind', Source: '/run/docker.sock', Target: '/b' }, { Type: 'volume', Source: '/run/docker.sock', Target: '/c' }] };
  assert.deepEqual(notedBox({ HostConfig }, LABELS, AT).HostConfig, { Binds: [`${AT.door}:/run/docker.sock:ro`, '/run/docker.socket:/a', '/run/docker.sock'], Mounts: [{ Type: 'bind', Source: AT.door, Target: '/b' }, HostConfig.Mounts[1]] });
  const develops = notedBox({ HostConfig, Labels: { [DEVELOPS]: '/srv/person/web' } }, LABELS, AT);
  assert.deepEqual(develops, { HostConfig, Labels: { [DEVELOPS]: '/srv/person/web', ...LABELS } });
  const ofCopy = notedBox({ HostConfig, Labels: { [DEVELOPS]: '/srv/jobs/copies/c1' } }, labelsOf({ run: given(isMark, 'a1'), runs: '/srv/jobs/runs', copy: '/srv/jobs/copies/c1' }), AT);
  assert.deepEqual(ofCopy.HostConfig, notedBox({ HostConfig }, LABELS, AT).HostConfig, 'the door of a copy hangs at one place for all of its jobs');
});

test('a command in the folder of a person has a door whatever its settings say, and runs without one where there is no Docker', async () => {
  const job = { ...JOB, copy: null, code: null, prepare: null, folder: '/srv/project' as never, command: [given(isCommandWord, 'make')] };
  const doors: (string | undefined)[] = [];
  for (const docker of ['yes', 'no', 'could not ask'] as const) {
    const script: Script = { ...PLAIN, code: 0, made: docker === 'yes' ? PLAIN.made.slice(2) : [], job: { ...job, docker: false } };
    const told = await liveAtWork({ script, shared: true, waits: true, docker });
    if (docker === 'yes') whole(told, script, docker);
    assert.equal(told.run.progress?.ended?.exit, PLAIN.exit, docker);
    if (docker === 'yes') assert.equal(told.system.dock.containers.size, 0);
    doors.push(told.given[0]?.variables.DOCKER_HOST);
  }
  assert.deepEqual(doors, ['unix:///srv/jobs/runs/m4k2x8s1/docker', undefined, undefined]);
  const told = await liveAtWork({ script: { ...PLAIN, code: 0, made: [], job: { ...job, docker: true } }, shared: true, waits: true, docker: 'no' });
  assert.deepEqual([told.given.length, told.run.progress?.notReady?.why], [0, 'no-docker'], 'one that names Docker needs it');
});
