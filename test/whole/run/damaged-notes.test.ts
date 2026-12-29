// The clearing that ships, on a dead run whose notes are damaged, in front of an invented Docker that writes down what it is told to delete.
// This test stands in `/` as a worker does: Node takes a path without a letter for that folder, and everything lies in it.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { clearing } from '../../../src/run/offers.ts';
import { copiesIn } from '../../../src/run/adapters/copy/git.ts';
import { dockerOn } from '../../../src/run/adapters/docker/linux.ts';
import { programsOn } from '../../../src/run/adapters/programs/linux.ts';
import { LABELS } from '../../../src/run/domain/boxes.ts';
import { realClock as clock } from '../../../src/shared/adapters/clock/node.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { IS_MAC } from '../../driver/system.ts';

const RUN = given(isMark, 'w7d3n5q2');
const [MINUTE, MONTH] = [60_000, 30 * 24 * 3_600_000];

test('real way: of a dead run whose notes are not whole only what carries its name goes, and nothing of a stranger ever', { skip: NOT_REAL || (IS_MAC && 'a Mac has no Docker for jobs') }, async (t) => {
  const [stood, base] = [process.cwd(), await realpath(await mkdtemp(join(tmpdir(), 'jobs-')))];
  const tmp = await realpath(await mkdtemp('/tmp/j-'));
  const [jobs, socket, now] = [`${base}/jobs`, `${base}/docker.sock`, clock.now()];
  const copy = `${jobs}/copies/c07be1d4`;
  let boxes: readonly { readonly Id: string }[] = [];
  const deleted: string[] = [];
  const docker = createServer((asked, answer) => {
    const path = (asked.url ?? '').replace(/^\/v[\d.]+/, '');
    const named = boxes.find(({ Id }) => path.startsWith(`/containers/${Id}`))?.Id;
    if (asked.method !== 'GET') {
      if (asked.method === 'DELETE') { deleted.push(named ?? path); boxes = boxes.filter(({ Id }) => Id !== named); }
      answer.writeHead(204).end();
      return;
    }
    const said = path.startsWith('/containers/json') ? boxes : path.startsWith('/networks') ? [] : path.startsWith('/volumes') ? { Volumes: [] } : path.startsWith('/version') ? { ApiVersion: '1.47' } : {};
    answer.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(said));
  });
  await new Promise<void>((done) => { docker.listen(socket, done); });
  t.after(async () => { process.chdir(stood); docker.close(); docker.closeAllConnections(); for (const path of [base, tmp]) await rm(path, { recursive: true, force: true }); });

  const box = (Id: string, ago: number, folder: string | null, Labels: object = {}) => ({ Id, Image: 'db', ImageID: 'sha256:1', Created: Math.floor((now - ago) / 1_000), State: 'running', Labels, Mounts: folder === null ? [] : [{ Type: 'bind', Source: folder }], NetworkSettings: { Networks: {} } });
  const all = [
    box('a-month-old', MONTH, '/srv/data'), box('newer', 0, '/srv/somebody'), box('in-the-temporary-folder', 0, '/tmp/theirs'), box('in-that-of-another-run', 0, '/tmp/j-another'), box('of-all', 0, '/'), box('without-a-folder', 0, null),
    box('past-the-door', 0, `${tmp}/a`), box('past-the-door-in-the-copy', 0, `${copy}/a`), box('by-its-name', 0, null, { [LABELS.run]: RUN, [LABELS.runs]: `${jobs}/runs`, [LABELS.copy]: '', [LABELS.image]: 'sha256:1' }),
  ];
  const began = now - MINUTE;
  const door = (more: object) => JSON.stringify({ began, copy, folder: null, ...more });
  const [ITS, NAMED, NOBODY] = [['by-its-name', 'past-the-door', 'past-the-door-in-the-copy'], ['by-its-name'], []];
  const cases: readonly (readonly [what: string, tmp: string | null, door: string | null, goes: readonly string[]])[] = [
    ['both whole', tmp, door({}), ITS], ['in the folder of a person', tmp, door({ copy: null, folder: '/srv/somebody' }), ITS.slice(0, 2)],
    ['tmp empty', '', door({}), NAMED], ['tmp missing', null, door({}), NAMED], ['tmp cut off', tmp.slice(0, -1), door({}), NAMED], ['tmp is that of all', '/tmp', door({}), NAMED], ['tmp is everything', '/', door({}), NAMED],
    ['the other empty', tmp, '', NAMED], ['cut off', tmp, door({}).slice(0, -9), NAMED], ['as another version might write it', tmp, `${began}\n${copy}\n`, NAMED],
    ['began empty', tmp, door({ began: '' }), NAMED], ['began missing', tmp, door({ began: undefined }), NAMED], ['began is no number', tmp, door({ began: 'never' }), NAMED], ['began is nothing', tmp, door({ began: 0 }), NAMED], ['began in the future', tmp, door({ began: now + MONTH }), NAMED],
    ['the copy is everything', tmp, door({ copy: '/' }), NAMED], ['the copy is all of them', tmp, door({ copy: `${jobs}/copies` }), NAMED], ['the copy leads up', tmp, door({ copy: `${jobs}/copies/..` }), NAMED], ['neither a copy nor a folder', tmp, door({ copy: null }), NAMED], ['both of them', tmp, door({ folder: '/srv' }), NAMED],
    ['both empty', '', '', NAMED],
    // A run notes this before it asks Docker for the first time.
    ['both missing', null, null, NOBODY], ['only the other missing', tmp, null, NOBODY],
  ];
  process.chdir('/');
  const clears = async (saysTmp: string | null, saysDoor: string | null) => {
    await rm(`${jobs}/runs`, { recursive: true, force: true });
    await mkdir(`${jobs}/runs/${RUN}`, { recursive: true, mode: 0o700 });
    for (const [name, text] of [['git', ''], ['tmp', saysTmp], ['asks-docker', saysDoor]] as const) if (text !== null) await writeFile(`${jobs}/runs/${RUN}/${name}`, text, { mode: 0o600 });
    [boxes, deleted.length] = [all, 0];
    const said = await clearing({ copy: copiesIn(jobs, clock), docker: dockerOn(jobs, clock, { DOCKER_HOST: `unix://${socket}` }), programs: programsOn(jobs, clock), clock })();
    return [said, deleted.toSorted()];
  };
  for (const [what, saysTmp, saysDoor, goes] of cases) {
    await mkdir(tmp, { recursive: true, mode: 0o700 });
    assert.deepEqual(await clears(saysTmp, saysDoor), ['cleared', goes], what);
  }
  await rm(tmp, { recursive: true, force: true });
  await symlink('/', tmp);
  await mkdir(`${jobs}/copies`, { recursive: true });
  await symlink('/', copy);
  assert.deepEqual(await clears(tmp, door({})), ['cleared', NAMED], 'links to everything stand in the place of both');
});
