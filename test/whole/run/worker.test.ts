// The worker that ships, started on a connection as the system does it, on this computer and in the account of whoever types it.
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { readdir, writeFile } from 'node:fs/promises';
import test, { after } from 'node:test';
import { receiving, type Room } from '../../driver/at-the-door.ts';
import { putAway } from '../../driver/copies.ts';
import { STAYS } from '../../driver/programs.ts';
import { asks, boxOf, NO_DOCKER, throwaway } from '../../driver/docks.ts';
import { NO_NAMESPACE, NOT_REAL } from '../../driver/real.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { APART, connectionsOf, IS_MAC, NOT_ALONE, printed } from '../../driver/system.ts';

const WORKER = 'src/programs/worker.ts';
const skip = NOT_REAL;
after(putAway);
const said = ({ kept }: Room, ...from: readonly string[]) => kept.output.filter((one) => from.includes(one.from)).map(({ text }) => text).join('');
/** Nothing of the run is left: no folder of it, and no temporary one that it has named. */
async function clean(room: Room, tmp: string) {
  assert.deepEqual(await readdir(`${room.home}/jobs/runs`), []);
  assert.match(tmp, IS_MAC ? /^\/private\/tmp\/j-\w{6}$/ : /^\/tmp\/j-\w{6}$/);
  assert.ok(!(await readdir('/tmp')).includes(tmp.slice(tmp.lastIndexOf('/') + 1)));
  assert.equal(room.neighbour(), true, 'whoever stood beside it goes on');
}
const JOB = [
  'printf "%s\\n" "$TMPDIR" "$LEASE_CORES" "$WORDS" "${SECRET_OF_THE_PERSON-none}" "${PWD##*/}" "$@"', 'cat new.ts; echo', 'git status --short', 'cat ../node_modules/prepared; test -x "$1" && cat "$1"; echo', 'echo a warning >&2',
  'mkdir -p ../report "$TMPDIR/logs-1"; echo one > ../report/1.html; echo log > "$TMPDIR/logs-1/a"; ln -s /etc/hostname ../report/link',
  `(${APART} ${STAYS['in a session of its own']} >/dev/null 2>&1 &); ${STAYS.holds} &`, 'exit 3',
].join('\n');
const WORDS = ['A=1', 'it\'s "so"  ', '$HOME *', ''];

for (const alone of [true, false]) test(`real worker: ${alone ? 'alone in its group' : 'in a group with others'} it brings a whole job, and leaves nothing behind`, { skip: skip || (alone && NOT_ALONE) }, async (t) => {
  const room = await receiving(t, {
    program: WORKER, alone, prepare: 'mkdir -p node_modules && echo ready > node_modules/prepared; echo prepares $LEASE_CORES', command: ['sh', '-c', JOB, 'sh', 'brought:0/probe.sh', '--with=brought:0/probe.sh', ...WORDS],
    bring: ['report/*', '$TMPDIR/logs-*'], variables: ['WORDS=a = "b"'],
  });
  const one = await room.opens();
  assert.deepEqual((await room.answers(one)).how, 'over');
  assert.equal(await one.ended, 0);
  const { progress, files } = room.kept;
  assert.deepEqual([progress.over, progress.by, progress.ended], ['whole', 'itself', { exit: 3, files: 2 }]);
  assert.equal(said(room, 'prepare'), 'prepares\n');
  assert.equal(said(room, 'err'), 'a warning\n');
  const [tmp = '', ...lines] = said(room, 'out').split('\n');
  assert.deepEqual(lines, ['3', 'a = "b"', 'none', 'src', `${tmp}/brought/0/probe.sh`, `--with=${tmp}/brought/0/probe.sh`, ...WORDS, 'in no commit', '?? new.ts', 'ready', 'probe', '']);
  assert.deepEqual(files, { 'report/1.html': 'one\n', '$TMPDIR/logs-1/a': 'log\n' });
  await clean(room, tmp);
});

test('real worker: it holds three connections and no other, and one that comes back finds it at its door', { skip }, async (t) => {
  // A Docker far away gets no door. With one here this job would have one more, as the job of the next test has.
  const room = await receiving(t, { program: WORKER, alone: !IS_MAC, variables: ['DOCKER_HOST=tcp://192.0.2.1:2375'], command: ['sh', '-c', 'echo "$TMPDIR"; echo first; mkfifo "$TMPDIR/go"; cat "$TMPDIR/go"; echo last'] });
  const first = await room.opens();
  const cut = room.answers(first);
  await room.until(() => said(room, 'out').includes('first'));
  const tmp = said(room, 'out').split('\n')[0] as string;
  const number = await first.number();
  const all = await connectionsOf(number);
  assert.deepEqual(all.filter((line) => line.startsWith('listens')), [`listens at ${room.home}/jobs/runs/${room.job.run}/door`]);
  // The receiver of this test has opened the socket. Beside it stand only the ends of what the worker reads from its own program.
  const others = all.filter((line) => !line.startsWith('listens') && !line.includes(`${room.home}/system`));
  assert.equal(all.length - others.length, 2, all.join('\n'));
  for (const line of others) assert.match(line, /^\* to users:\(\("(sh|cat|mkfifo|Python)"/, all.join('\n'));
  first.end.close();
  assert.equal((await cut).how, 'gone');
  const second = await room.opens();
  const back = room.answers(second);
  await room.until(async () => (await connectionsOf(number)).some((line) => line.includes('/door to')));
  await writeFile(`${tmp}/go`, '');
  assert.equal((await back).how, 'over');
  assert.deepEqual([await first.ended, await second.ended], [0, 0]);
  assert.equal(room.kept.progress.over, 'whole');
  assert.equal(said(room, 'out'), `${tmp}\nfirst\nlast\n`);
  await clean(room, tmp);
});

test('real worker: a job with Docker has one more door, behind it only its own containers, and one more connection leads to the Docker of its account', { skip: skip || (IS_MAC && 'a Mac has no Docker for jobs') || NO_DOCKER }, async (t) => {
  const own = await throwaway(true);
  t.after(() => own.ends());
  const direct = asks(own.socket);
  assert.equal((await direct('POST', '/containers/create?name=theirs', boxOf(['sleep', '1100']))).status, 201);
  const inside = `docker run -i --name mine --network none ${boxOf([]).HostConfig.Mounts.map(({ Source }) => `-v ${Source}:${Source}:ro`).join(' ')} -v "$PWD:/w" engine-room:small sh -c 'cat /w/new.ts; cat; echo inside'`;
  const room = await receiving(t, { program: WORKER, alone: true, docker: own.socket, command: ['sh', '-c', `echo "$TMPDIR"; docker ps -a --format '{{.Names}}'; mkfifo "$TMPDIR/go"; cat "$TMPDIR/go" | ${inside}; docker ps -a --format '{{.Names}}'`] });
  const one = await room.opens();
  const answers = room.answers(one);
  await room.until(() => said(room, 'out').includes('no commit'));
  const tmp = said(room, 'out').split('\n')[0] as string;
  const all = await connectionsOf(await one.number());
  const [mine, dockers] = [all.filter((line) => line.startsWith('listens')), all.filter((line) => /^\* to users:\(\("dockerd"/.test(line))];
  assert.deepEqual(mine, [`copies/${room.job.copy}.docker`, `runs/${room.job.run}/door`].map((name) => `listens at ${room.home}/jobs/${name}`));
  assert.ok(dockers.length, all.join('\n'));
  // Whoever has come to one of its two doors from the job, and the ends of what it reads from its own program.
  const others = all.filter((line) => !mine.includes(line) && !dockers.includes(line) && !line.includes(`${room.home}/system`) && !line.startsWith(`${room.home}/jobs/copies/${room.job.copy}.docker to users:(("docker"`));
  for (const line of others) assert.match(line, /^\* to users:\(\("(sh|cat|docker)"/, all.join('\n'));
  await writeFile(`${tmp}/go`, 'through\n');
  assert.equal((await answers).how, 'over');
  assert.equal(await one.ended, 0);
  assert.equal(room.kept.progress.over, 'whole');
  assert.equal(said(room, 'out'), `${tmp}\nin no committhrough\ninside\nmine\n`);
  assert.equal(room.kept.containers.length, 1);
  assert.deepEqual((await direct('GET', '/containers/json?all=1')).json.map(({ Names }: { Names: string[] }) => Names), [['/theirs']]);
  await clean(room, tmp);
});

test('real worker: on a full disk the output still arrives, and the files say why they do not', { skip: skip || NO_NAMESPACE }, async (t) => {
  const room = await receiving(t, { program: WORKER, alone: false, small: 700, command: ['sh', '-c', 'echo "$TMPDIR"; head -c 2000000 /dev/zero | tr "\\0" x; head -c 900000 /dev/urandom > "$TMPDIR/large"'], bring: ['$TMPDIR/large'] });
  const one = await room.opens();
  const { progress } = await room.answers(one);
  assert.deepEqual([progress.over, progress.ended], ['whole', { exit: 0, files: 'no-room' }]);
  assert.equal(said(room, 'out').length, said(room, 'out').indexOf('\n') + 1 + 2_000_000);
  assert.equal(await one.ended, 0);
  assert.equal(room.neighbour(), true);
});

test('real worker: a disk that is full at any place while the copy is laid is said to be full', { skip: skip || NO_NAMESPACE }, async (t) => {
  const sizes = [20, 45, 60, 80, 110, 130, 140, 150, 160, 170, 400];
  const ends = await Promise.all(sizes.map(async (small) => {
    const room = await receiving(t, { program: WORKER, alone: false, small, command: ['true'] });
    const one = await room.opens();
    const { progress } = await room.answers(one);
    return [small, progress.over, progress.notReady?.why, await one.ended];
  }));
  assert.deepEqual(ends, sizes.map((small) => small < 400 ? [small, 'not-ready', 'no-room', 0] : [small, 'whole', undefined, 0]));
});

test('real worker: on a small disk a second job of one folder gives its place back at once, and the first one goes on', { skip: skip || NO_NAMESPACE }, async (t) => {
  const room = await receiving(t, { program: WORKER, alone: false, small: 16_000, prepare: 'head -c 3000000 /dev/urandom > large', command: ['wc', '-c', '../large'] });
  const [has, goesOn] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  const first = await room.opens();
  const whole = room.answers(first, { place: async () => { has.resolve(); await goesOn.promise; return { do: 'begin', processes: 3 }; } });
  await has.promise;
  const second = await room.opens(first);
  const { progress } = await room.answers(second, {}, given(isMark, 'w7d3n5q2'));
  assert.deepEqual([progress.over, progress.notReady, await second.ended], ['not-ready', { why: 'no-room', taken: true }, 0]);
  goesOn.resolve();
  assert.equal((await whole).progress.over, 'whole');
  // On a Mac `wc` puts spaces before the number.
  assert.deepEqual([said(room, 'out').trimStart(), await first.ended], ['3000000 ../large\n', 0]);
});

test('real worker: a job whose code is not here is not ready', { skip }, async (t) => {
  const room = await receiving(t, { program: WORKER, alone: false, command: ['true'] });
  const one = await room.opens();
  assert.deepEqual((await room.answers(one, { fetched: async () => ({ do: 'go-on', bytes: { size: 0, async *pieces() {} } }) })).progress.notReady, { why: 'no-code' });
  assert.equal(await one.ended, 0);
  assert.deepEqual(await readdir(`${room.home}/jobs/runs`), []);
});

test('real worker: a job that prints without a pause hears its end, and no more waits for the receiver than a hundred megabytes', { skip }, async (t) => {
  const room = await receiving(t, { program: WORKER, alone: false, command: ['yes'] });
  const one = await room.opens();
  let [size, atEnd, most] = [0, 0, 0];
  const file = `${room.home}/jobs/runs/${room.job.run}/output`;
  const heard = await room.answers(one, {
    async output({ bytes }) { size += bytes.length; most = Math.max(most, statSync(file).size - size); return 'kept'; },
    goesOn() { if (size < 5_000_000) return 'go-on'; atEnd ||= size; return 'end'; },
  });
  assert.deepEqual([heard.how, heard.progress.over, heard.progress.ended], ['over', 'whole', { exit: 143, files: 0 }]);
  assert.ok(most < 102_000_000, `${most} bytes waited for the receiver`);
  // A Mac takes longer to say what runs, and as long the job prints on into the room that gets free.
  if (!IS_MAC) assert.ok(size - atEnd < 102_000_000, `${size - atEnd} bytes were still owed when it heard the end`);
  assert.equal(await one.ended, 0);
  assert.deepEqual(await readdir(`${room.home}/jobs/runs`), []);
});

test('real worker: a file whose name is no text costs the job nothing, and is named', { skip: skip || (IS_MAC && 'the disk of a Mac takes no such name') }, async (t) => {
  const room = await receiving(t, { program: WORKER, alone: false, command: ['sh', '-c', 'mkdir ../report; echo good > ../report/good; echo x > "$(printf "../report/caf\\351")"; exit 4'], bring: ['report/*'] });
  const one = await room.opens();
  const { progress } = await room.answers(one);
  assert.deepEqual([progress.over, progress.ended, room.kept.files], ['whole', { exit: 4, files: 1 }, { 'report/good': 'good\n' }]);
  assert.equal(said(room, 'files'), Buffer.from('report/caf\u{fffd}\n').toString('latin1'));
  assert.equal(await one.ended, 0);
});

test('real worker: on a Mac a job that needs Docker hears that there is none', { skip: skip || (!IS_MAC && 'only a Mac has none') }, async (t) => {
  const room = await receiving(t, { program: WORKER, alone: false, docker: '/nowhere/docker.sock', command: ['true'] });
  const one = await room.opens();
  assert.deepEqual((await room.answers(one)).progress.notReady, { why: 'no-docker' });
  assert.equal(await one.ended, 0);
  assert.deepEqual(await readdir(`${room.home}/jobs/runs`), []);
});

test('real worker: on a Mac a disk that a job has left goes with the job, and so does its folder', { skip: skip || (!IS_MAC && 'only a Mac lets a job mount one') }, async (t) => {
  const room = await receiving(t, { program: WORKER, alone: false, command: ['sh', '-c', 'echo "$TMPDIR"; hdiutil create -quiet -size 1m -fs HFS+ -volname jobs "$TMPDIR/a.dmg" && hdiutil attach -nobrowse -mountpoint "$TMPDIR/m" "$TMPDIR/a.dmg" >/dev/null 2>&1'] });
  const one = await room.opens();
  assert.deepEqual((await room.answers(one)).progress.ended, { exit: 0, files: 0 });
  assert.equal(await one.ended, 0);
  const tmp = said(room, 'out').trim();
  assert.equal((await printed('/sbin/mount')).includes(tmp), false);
  await clean(room, tmp);
});
