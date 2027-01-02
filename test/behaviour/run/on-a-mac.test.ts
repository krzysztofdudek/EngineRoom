import assert from 'node:assert/strict';
import test from 'node:test';
import { imagesIn, imagesOf, isServiceOf, mountedIn, servicesIn } from '../../../src/run/domain/holds.ts';
import { kinOf, letGo, mayBeOurs, SYSTEM, writesInto, type Told } from '../../../src/run/domain/kin.ts';

const [TMP, COPY] = ['/private/tmp/j-abc123', '/srv/jobs/copies/c07be1d4'];
/** The number that a process has and the one that the system gives it only once are the same here, plus a thousand. */
const told = (start: number, by: number, more: Partial<Told> = {}): Told => ({
  number: start + 1_000, start, by, parent: by + 1_000, words: ['x'], coalition: 7, processes: start + 1_000, session: start + 1_000, file: '/bin/x', folder: '/', tmpdir: '', terminal: false, ...more,
});
const worker = told(50, 40);
const around = [told(SYSTEM, 0), told(40, SYSTEM), worker];
const job = { known: new Set<number>(), noted: [] as { number: number; start: number }[], folders: [TMP, COPY], tmpdirs: ['/tmp/j-abc123', TMP] };
const orphan = (more: Partial<Told> = {}) => told(70, SYSTEM, more);

test('on a Mac the line of a program decides, and signs only where that line is broken', () => {
  const table: readonly (readonly [what: string, one: Told, expected: boolean, more?: { others?: readonly Told[]; unseen?: readonly { start: number; by: number }[]; job?: Partial<typeof job> }])[] = [
    ['a child', told(60, 50), true],
    ['the child of a child', told(70, 60), true, { others: [told(60, 50)] }],
    ['a child through a program of another account', told(70, 60), true, { unseen: [{ start: 60, by: 50 }] }],
    ['a child of one that is known and has gone', told(70, 60), true, { job: { known: new Set([60]) } }],
    ['one that was seen before and has lost its parent', orphan(), true, { job: { known: new Set([70]) } }],
    ['a stranger', told(70, 40), false],
    ['a stranger that works in the folder of the job, with its temporary folder and in its group', told(70, 40, { folder: COPY, tmpdir: TMP, processes: 1_060 }), false, { job: { noted: [{ number: 1_060, start: 0 }] } }],
    ['the child of such a stranger', told(70, 60, { folder: COPY }), false, { others: [told(60, 40)] }],
    ['one of a stranger that has gone', told(70, 30, { folder: COPY }), false],
    ['one that was there before the worker', told(30, SYSTEM, { folder: COPY, tmpdir: TMP }), false],
    ['the one that started the worker, with every sign', told(40, SYSTEM, { folder: COPY, tmpdir: TMP }), false],
    ['one that has lost its parent, without a sign', orphan(), false],
    ['one whose parent has gone unseen, without a sign', told(70, 60), false],
    ['one that works in the copy', orphan({ folder: `${COPY}/src` }), true],
    ['one that works in the temporary folder', orphan({ folder: TMP }), true],
    ['a shell at a terminal that stands there', orphan({ folder: TMP, terminal: true }), false],
    ['one that works in a folder with a longer name', orphan({ folder: `${COPY}5/src` }), false],
    ['one whose file lies there', orphan({ file: `${TMP}/tool` }), true],
    ['one that has our temporary folder in its variables, by its short name', orphan({ tmpdir: '/tmp/j-abc123' }), true],
    ['one that has the temporary folder of another run', orphan({ tmpdir: '/tmp/j-abc124' }), false],
    ['one of another service that works in the copy', orphan({ folder: COPY, coalition: 8 }), false],
    ['one whose coalition nobody knows', orphan({ folder: COPY, coalition: 0 }), false],
    ['one in the group of a program that the worker has started and that has gone', orphan({ processes: 1_060 }), true, { job: { noted: [{ number: 1_060, start: 0 }] } }],
    ['one in its session', orphan({ session: 1_060 }), true, { job: { noted: [{ number: 1_060, start: 0 }] } }],
    ['one in a group whose number belongs to a stranger now', orphan({ processes: 1_060 }), false, { others: [told(60, 40)], job: { noted: [{ number: 1_060, start: 0 }] } }],
    ['the child of one that only a sign has shown', told(80, 70), true, { others: [orphan({ folder: TMP })] }],
  ];
  for (const [what, one, expected, { others = [], unseen = [], job: more = {} } = {}] of table) {
    const all = [...around.filter(({ start }) => start !== one.start), ...others, one];
    const own = kinOf(all, [...all, ...unseen], worker, { ...job, ...more });
    assert.equal(own.includes(one), expected, what);
    assert.ok(own.every(({ start }) => start > worker.start), what);
  }
  assert.deepEqual(kinOf([told(60, 50)], [told(60, 50)], worker, job), [], 'the worker itself is not in the answer, so nobody knows anything');
  const strange = [...around.slice(0, 2), told(51, 40, { number: worker.number }), told(60, 50), told(62, 51)];
  assert.deepEqual(kinOf(strange, strange, worker, job), [], 'its number belongs to another one, which has a child too');
});

test('on a Mac only a program that its starter has let go of is asked what it writes, and never one that is surely somebody else\'s', () => {
  const table: readonly (readonly [what: string, one: Told, expected: boolean, others?: readonly Told[]])[] = [
    ['one whose starter has gone unseen', told(70, 60), true],
    ['one that the system names as started by itself', orphan(), true],
    ['one whose starter was there before the worker', told(70, 30), false],
    ['one that was there before the worker', told(30, SYSTEM), false],
    ['one that still has whoever started it', told(70, 60), false, [told(60, 55)]],
    ['one of the line of the worker, which needs no sign', told(70, 60), false, [told(60, 50)]],
    ['one at a terminal', told(70, 60, { terminal: true }), false],
    ['one that shows the temporary folder of somebody else', told(70, 60, { tmpdir: '/tmp/theirs' }), false],
    ['one of another coalition', told(70, 60, { coalition: 8 }), false],
  ];
  const words = ['browser', `--user-data-dir=${TMP}/profile`];
  for (const [what, plain, expected, others = []] of table) {
    const one = { ...plain, words };
    const all = [...around, ...others, one];
    assert.equal(mayBeOurs(all, all, worker, job).includes(one), expected, what);
  }
  for (const [said, expected] of [
    [[TMP], true], [['/tmp/j-abc123/x'], true], [['-c', 'echo >/tmp/j-abc123; wait'], true], [[`${TMP}:/bin`], true], [[`--a=/srv${TMP}`, TMP], true],
    [[], false], [['browser', '--user-data-dir=/tmp/theirs'], false], [[`${TMP}4/x`], false], [[`${TMP}.old`], false], [[`/srv/ada${TMP}/x`], false], [['j-abc123'], false],
  ] as const) {
    const one = told(70, 60, { words: said });
    assert.equal(mayBeOurs([...around, one], [...around, one], worker, job).includes(one), expected, said.join(' '));
  }
  const one = told(70, 60, { words });
  assert.deepEqual(mayBeOurs([...around, one], [...around, one], worker, { ...job, known: new Set([70]) }), [], 'it is known already');
  assert.deepEqual(letGo([...around, one, told(71, 40)], [...around, one]).map(({ start }) => start), [1, 40, 70], 'nobody knows a worker that has gone, so only the starter counts');
});

test('on a Mac a file that is open for writing in the temporary folder shows a program of the run, and the swap file of Vim does not', () => {
  const tmpdirs = ['/tmp/j-abc123', TMP];
  for (const [files, expected] of [
    [[`${TMP}/profile/LOG`], true], [['/dev/null', '/tmp/j-abc123/out'], true], [[`${TMP}/.out.swp`, `${TMP}/out`], true],
    [[], false], [[`${TMP}4/out`], false], [[`/srv/ada${TMP}/out`], false], [[`${TMP}/.out.swp`], false], [[`${TMP}/deep/.out.swo`], false],
  ] as const) assert.equal(writesInto(files, tmpdirs), expected, files.join());
  assert.equal(writesInto([`${TMP}/out`], []), false);
});

const SERVICES = `user/610 = {
	type = user
	services = {
		    1305      - 	com.example.sounds
		       0     78 	com.example.waits
		       0   (pe) 	com.apple.not-really
	}

	unmanaged processes = {
		com.example.none = {
	}
	endpoints = {
		 0x1a03    M   A   com.example.door
	}
}
`;
test('a service is judged by the file from which it was read, and never by its name', () => {
  assert.deepEqual(servicesIn(SERVICES), ['com.example.sounds', 'com.example.waits', 'com.apple.not-really']);
  for (const nothing of ['', 'Bad request.\n', 'user/610 = {\n\tservices = {\n\t}\n}\n']) assert.deepEqual(servicesIn(nothing), []);
  const says = (path: string) => `user/610/com.apple.x = {\n\tactive count = 1\n\tpath = ${path}\n\ttype = LaunchAgent\n\tprogram = ${TMP}/tool\n}\n`;
  const table: readonly (readonly [string, boolean])[] = [
    [`${TMP}/x.plist`, true], [`${COPY}/deep/x.plist`, true],
    [`${COPY}5/x.plist`, false], ['/Library/LaunchAgents/x.plist', false], [`/srv/ada/Library/LaunchAgents${TMP}/x.plist`, false],
    ['(submitted by somebody.417)', false], [`(submitted by ${TMP}/x)`, false], ['', false],
  ];
  for (const [path, expected] of table) assert.equal(isServiceOf([TMP, COPY], says(path)), expected, path);
  assert.equal(isServiceOf([], says(`${TMP}/x.plist`)), false);
});

const image = (file: string, disk: number, place: string) => `================================================
image-path      : ${file}
image-alias     : ${file}
writeable       : TRUE
process ID      : 313
/dev/disk${disk}\tGUID_partition_scheme\t
/dev/disk${disk}s1\t48465300-0000-11AA-AA11-00306543ECAC\t${place}
`;
test('a disk is that of the job when its file or its place lies in a folder of the job', () => {
  const said = ['framework       : 710\ndriver          : 710\n', image(`${COPY}/dist/one two.dmg`, 4, '/media/One Two'), image('/srv/ada/Downloads/theirs.dmg', 5, '/media/Theirs'), image('in memory', 16, `${TMP}/m`)].join('');
  const [one, theirs, third] = imagesIn(said) as [ReturnType<typeof imagesIn>[number], ReturnType<typeof imagesIn>[number], ReturnType<typeof imagesIn>[number]];
  assert.deepEqual(one, { file: `${COPY}/dist/one two.dmg`, disk: '/dev/disk4', places: ['/media/One Two'] });
  assert.deepEqual([theirs.disk, third.disk, third.places], ['/dev/disk5', '/dev/disk16', [`${TMP}/m`]]);
  assert.deepEqual(imagesIn('framework       : 710\n'), []);
  assert.deepEqual(imagesOf([TMP, COPY], [one, theirs, third], []), [one, third]);
  assert.deepEqual(imagesOf([TMP, COPY], [one, theirs, third], [one]), [third], 'one was there before the job');
  assert.deepEqual(imagesOf([TMP, COPY], [{ ...one, disk: '/dev/disk9' }], [one]), [{ ...one, disk: '/dev/disk9' }], 'the job has opened it anew');
  assert.deepEqual(mountedIn([TMP, COPY], [
    '/dev/disk3s1s1 on / (apfs, sealed, local, read-only, journaled)', `/dev/disk4s1 on ${TMP}/m (hfs, local, nobrowse, mounted by ada)`, `//ada@example.com/a on ${TMP}/m/in (it) (smbfs, nodev, mounted by ada)`,
    '/dev/disk5s1 on /media/Theirs (hfs, local, mounted by ada)', `/dev/disk6s1 on ${COPY} (hfs, local, mounted by ada)`,
  ].join('\n')), [`${TMP}/m/in (it)`, `${TMP}/m`], 'the innermost first, and never the folder of the copy itself');
});
