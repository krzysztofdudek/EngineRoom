import assert from 'node:assert/strict';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { fileFor, labelOf, runOf, serviceIn } from '../../../src/run/domain/services.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';

const RUN = given(isMark, 'm4k2x8s1');
const mine = { kind: 'engine-room.worker', part: 'a1b2c3' };

test('a service is found again by its name, and only by the receiver whose it is', () => {
  const label = labelOf({ ...mine, run: RUN, name: 'x7' });
  const table: readonly (readonly [what: string, label: string, run: string | undefined])[] = [
    ['its own', label, RUN],
    ['that of another receiver', labelOf({ ...mine, part: 'a1b2c4', run: RUN, name: 'x7' }), undefined],
    ['that of a receiver whose part begins in the same way', labelOf({ ...mine, part: 'a1b2c3d', run: RUN, name: 'x7' }), undefined],
    ['that of a trial', labelOf({ ...mine, kind: 'engine-room-trial', run: RUN, name: 'x7' }), undefined],
    ['one with something behind it', `${label}.more`, undefined],
    ['one without a name of its own', `engine-room.worker.a1b2c3.${RUN}`, undefined],
    ['one with an empty name', `engine-room.worker.a1b2c3.${RUN}.`, undefined],
    ['one whose run is no mark', 'engine-room.worker.a1b2c3.No Mark.x7', undefined],
    ['one that only holds the name', `com.example.${label}`, undefined],
    ['the receiver', 'engine-room.receiver', undefined],
  ];
  for (const [what, one, run] of table) assert.equal(runOf(one, mine), run, what);
});

const says = (state: string, runs: number, coalition = 2078, more = '') => `gui/610/engine-room.worker.a1b2c3.m4k2x8s1.x7 = {
	active count = 1
	state = ${state}

	arguments = {
		state = not running
	}

	runs = ${runs}
	last exit code = 0
${more}
	resource coalition = {
		ID = ${coalition}
		type = resource
		state = active
	}

	jetsam coalition = {
		ID = 9
		type = jetsam
	}
}
`;
test('a service is over when its worker has run and gone, and not before it began', () => {
  const table: readonly (readonly [what: string, said: string, expected: ReturnType<typeof serviceIn>])[] = [
    ['one that runs', says('running', 1), { coalition: 2078, isOver: false }],
    ['one whose worker has gone', says('not running', 1), { coalition: 2078, isOver: true }],
    ['one that launchd has not started yet', says('not running', 0), { coalition: 2078, isOver: false }],
    ['one that is about to start', says('spawn scheduled', 0), { coalition: 2078, isOver: false }],
    ['one without a coalition', says('not running', 0).replace(/^\tresource coalition[^]*?^\t\}\n/m, ''), { coalition: null, isOver: false }],
    ['one whose coalition has no number yet', says('not running', 0, 0), { coalition: null, isOver: false }],
    ['nothing', '', { coalition: null, isOver: false }],
  ];
  for (const [what, said, expected] of table) assert.deepEqual(serviceIn(said), expected, what);
});

test('the file for a service holds every word and variable as it is, and starts it once in a session of its own', () => {
  const file = fileFor({ label: 'a.b', words: ['/x/node', 'a & b', '<c>', '&amp;'], variables: { PATH: '/bin:/a&b', LANG: 'caf\u{e9}', ODD: 'a\u0001b' }, log: '/srv/log' });
  assert.match(file, /<key>ProgramArguments<\/key><array><string>\/x\/node<\/string><string>a &amp; b<\/string><string>&lt;c&gt;<\/string><string>&amp;amp;<\/string><\/array>/);
  assert.match(file, /<dict><key>PATH<\/key><string>\/bin:\/a&amp;b<\/string><key>LANG<\/key><string>caf\u{e9}<\/string><\/dict>/u);
  for (const one of ['RunAtLoad', 'SessionCreate', 'AbandonProcessGroup']) assert.ok(file.includes(`<key>${one}</key><true/>`), one);
  assert.ok(!file.includes('KeepAlive'), 'launchd would start a worker again that has ended');
});
