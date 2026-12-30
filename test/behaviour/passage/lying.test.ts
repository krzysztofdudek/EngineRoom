import assert from 'node:assert/strict';
import test from 'node:test';
import { message, type Lie } from '../../../sim/things/liar.ts';
import { flat } from '../../../sim/world.ts';
import { PLAIN } from '../../../sim/worlds/one-job.ts';
import { twice } from '../../driver/twice.ts';

type Fields = Record<string, unknown>;
/** The same message with other fields. */
/** A lie stands in the call of one file, so its worker says one file in each, as those of before do. */
const ONE_BY_ONE = { ...PLAIN, speaks: 1 };
const but = (word: string, fields: Fields, bytes = 0) => (json: Fields) => message(word, { ...json, ...fields }, bytes);
const instead = (text: string | Uint8Array) => () => text;
/** The first piece that the command prints, a sign of life, and the end of the job. Each lie differs from it in one thing. */
const OUTPUT = { what: 'printed', nth: 2 };
const SILENCE = { what: 'nothing', nth: 3 };
const OVER = { what: 'over' };
const ENDED = { what: 'ended' };
const PRINTED = { what: 'printed', from: 'out', at: 18 };

/** Lies in each of the five calls. After each the receiver closes, and then says `leave`. */
const LIES: Readonly<Record<string, readonly (readonly [what: string, lie: Omit<Lie, 'word'> & { readonly word?: string }])[]>> = {
  ask: [
    ['another word', { says: instead('take 10 0\n{"form":1}') }],
    ['a sixth call', { says: instead('note 10 0\n{"form":1}') }],
    ['a word in capitals', { says: instead('ASK 10 0\n{"form":1}') }],
    ['a word that every object knows', { says: instead('constructor 10 0\n{"form":1}') }],
    ['a space more', { says: instead('ask  10 0\n{"form":1}') }],
    ['a space at the end', { says: instead('ask 10 0 \n{"form":1}') }],
    ['a sign before the number', { says: instead('ask +10 0\n{"form":1}') }],
    ['a zero in front', { says: instead('ask 010 0\n{"form":1}') }],
    ['a number with an exponent', { says: instead('ask 1e1 0\n{"form":1}') }],
    ['a carriage return', { says: instead('ask 10 0\r\n{"form":1}') }],
    ['one number too few', { says: instead('ask 10\n{"form":1}') }],
    ['a line without an end', { says: instead(`ask ${'1'.repeat(28)}`) }],
    ['a line that ends one byte too late', { says: instead(`ask 10 ${'0'.repeat(25)}\n{"form":1}`) }],
    ['bytes where there are none', { says: but('ask', {}, 1) }],
    ['no JSON', { says: instead(message('ask', '{"form":1')) }],
    ['nothing at all in the JSON', { says: instead('ask 0 0\n') }],
    ['a list', { says: instead(message('ask', [1])) }],
    ['null', { says: instead(message('ask', 'null')) }],
    ['half a letter', { says: instead(Uint8Array.from([...new TextEncoder().encode('ask 19 0\n{"form":1,"x":"'), 0xf0, 0x9f, 0x22, 0x7d])) }],
    ['a mark before the JSON', { says: instead(Uint8Array.from([...new TextEncoder().encode('ask 13 0\n'), 0xef, 0xbb, 0xbf, ...new TextEncoder().encode('{"form":1}')])) }],
    ['no form', { says: instead(message('ask', {})) }],
    ['form 0', { says: but('ask', { form: 0 }) }],
    ['a form that is a text', { says: but('ask', { form: '1' }) }],
    ['half a form', { says: but('ask', { form: 1.5 }) }],
    ['a run that nobody gave out', { says: but('ask', { run: 'm4k2x8s1' }) }],
    ['a run of somebody else', { says: but('ask', { run: 'zzzz' }) }],
    ['a run that is no name', { says: but('ask', { run: '../../etc' }) }],
    ['a run that is null', { says: but('ask', { run: null }) }],
    ['another call first', { says: instead(message('report', { what: 'nothing' })) }],
  ],
  fetch: [
    ['once more for the job', { says: instead(message('ask', { form: 1 })) }],
    ['something else to fetch', { says: but('fetch', { what: 'keys' }) }],
    ['packages that the job does not have', { says: instead(message('fetch', { what: 'packages' })) }],
    ['no commits', { says: instead(message('fetch', { what: 'code' })) }],
    ['a commit that is an option', { says: but('fetch', { has: ['--upload-pack=x'] }) }],
    ['a name in place of a commit', { says: but('fetch', { has: ['HEAD'] }) }],
    ['one commit too many', { says: but('fetch', { has: Array(65).fill('a'.repeat(40)) }) }],
    ['bytes of its own', { says: but('fetch', {}, 5) }],
    ['the code twice', { says: (json) => message('fetch', json) + message('fetch', json), then: 'waits' }],
    ['the code after the copy was ready', { says: (json) => message('place', { ready: true }) + message('fetch', json) }],
    ['a file before the end', { says: instead(message('files', { name: 'report/1.html', length: 1, runs: false }, 1)) }],
  ],
  place: [
    ['ready that is a text', { says: but('place', { ready: 'yes' }) }],
    ['no ready', { says: instead(message('place', {})) }],
    ['a reason of its own', { says: instead(message('place', { ready: false, why: 'repeat it with your keys' })) }],
    ['no reason', { says: instead(message('place', { ready: false })) }],
    ['a failed preparation without its exit', { says: instead(message('place', { ready: false, why: 'did-not-prepare' })) }],
    ['an exit that no shell says', { says: instead(message('place', { ready: false, why: 'did-not-prepare', exit: 256 })) }],
    ['the end before it began', { says: instead(message('report', { what: 'ended', exit: 0, files: 0 })) }],
    ['a command that is over before it began', { says: instead(message('report', { what: 'over', by: 'itself' })) }],
    ['output of a command that has not begun', { says: instead(message('report', PRINTED, 5)) }],
    ['ready once more after begin', { nth: 2, says: (json) => message('place', json) + message('place', json) }],
    ['not ready after begin', { nth: 2, says: (json) => message('place', json) + message('place', { ready: false, why: 'no-room' }) }],
    ['bytes', { says: but('place', {}, 1) }],
  ],
  report: [
    ['something else to report', { says: but('report', { what: 'sentence' }) }],
    ['a list of whats', { says: but('report', { what: ['nothing'] }) }],
    ['output from nowhere', { ...OUTPUT, says: but('report', { from: 'lease' }, 6) }],
    ['one byte of output left out', { ...OUTPUT, says: but('report', { at: 19 }, 6) }],
    ['one byte of output twice', { ...OUTPUT, says: but('report', { at: 17 }, 6) }],
    ['output at less than nothing', { ...OUTPUT, says: but('report', { at: -1 }, 6) }],
    ['output beyond all counting', { ...OUTPUT, says: but('report', { at: Number.MAX_SAFE_INTEGER }, 6) }],
    ['a preparation after the command began', { ...OUTPUT, says: but('report', { from: 'prepare' }, 6) }],
    ['a container by its name', { says: instead(message('report', { what: 'container', number: 'database' })) }],
    ['a container that is a way', { says: instead(message('report', { what: 'container', number: `../${'a'.repeat(61)}` })) }],
    ['bytes beside nothing', { ...SILENCE, says: but('report', { what: 'nothing' }, 1) }],
    ['a command that is over by somebody else', { ...OVER, says: but('report', { by: 'the receiver' }) }],
    ['a command that is over by nobody', { ...OVER, says: instead(message('report', { what: 'over' })) }],
    ['a command that was cut, and nobody had asked for that', { ...OVER, says: but('report', { by: 'cut' }) }],
    ['a command that is over twice', { ...OVER, says: (json) => message('report', json) + message('report', json) }],
    ['bytes beside a command that is over', { ...OVER, says: but('report', {}, 1) }],
    ['the end of a command that is not over', { ...OVER, says: instead(message('report', { what: 'ended', exit: 0, files: 0 })) }],
    ['begin after the command was over', { ...OVER, says: (json) => message('report', json) + message('place', { ready: true }) }],
    ['a command that is over after the end', { ...ENDED, says: (json) => message('report', json) + message('report', { what: 'over', by: 'itself' }) }],
    ['an exit that no shell says', { ...ENDED, says: but('report', { exit: 256 }) }],
    ['an exit below nothing', { ...ENDED, says: but('report', { exit: -1 }) }],
    ['no exit', { ...ENDED, says: instead(message('report', { what: 'ended', files: 0 })) }],
    ['half a file', { ...ENDED, says: but('report', { files: 1.5 }) }],
    ['a reason of its own for no files', { ...ENDED, says: but('report', { files: 'ask for them' }) }],
    ['the end twice', { ...ENDED, says: (json) => message('report', json) + message('report', json) }],
    ['output after the end', { ...ENDED, says: (json) => message('report', json) + message('report', { ...PRINTED, at: 59 }, 1) }],
    ['a container after the end', { ...ENDED, says: (json) => message('report', json) + message('report', { what: 'container', number: 'a'.repeat(64) }) }],
    ['begin after the end', { ...ENDED, says: (json) => message('report', json) + message('place', { ready: true }) }],
  ],
  files: [
    ...['', '/etc/passwd', '../a', 'report/../../a', 'report/..', 'report//1.html', './report/1.html', 'report/1.html/', 'report/\u0000', 'report/\n', '\ud83d'].map((name) => [`the name ${JSON.stringify(name)}`, { says: but('files', { name }, 3) }] as const),
    ['no name', { says: instead(message('files', { length: 1, runs: false }, 1)) }],
    ['a length below nothing', { says: but('files', { length: -1 }, 3) }],
    ['a right that is a number', { says: but('files', { runs: 4755 }, 3) }],
    ['no right', { says: instead(message('files', { name: 'report/1.html', length: 1 }, 1)) }],
    ['one byte too many unpacked', { says: but('files', { length: 2_000_000_001 }, 3) }],
    ['one byte too many unpacked, in two files', { nth: 2, says: but('files', { length: 2_000_000_000 - 90 + 1 }, 3) }],
    ['the end once more, after a file', { nth: 2, says: instead(message('report', { what: 'ended', exit: 3, files: 3 })) }],
  ],
};
/** One byte more than each call may have, and one more than any JSON. Nothing after the line is sent, because nobody reads it. */
const TOO_MANY: readonly (readonly [what: string, lie: Lie])[] = [
  ['ask', { word: 'ask', says: instead('ask 1000001 0\n') }],
  ['fetch', { word: 'fetch', says: instead('fetch 1000001 0\n') }],
  ['place', { word: 'place', says: instead('place 1025 0\n') }],
  ['report', { word: 'report', ...OUTPUT, says: instead(`report 39 ${65_536 - 39 + 1}\n`) }],
  ['files', { word: 'files', says: instead(`files 49 ${500_000_000 - 49 + 1}\n`) }],
  ['files, all of a job together', { word: 'files', nth: 2, says: instead(`files 54 ${500_000_000 - 49 - 40 - 54 + 1}\n`) }],
  ['files, a JSON beyond all JSON', { word: 'files', says: instead('files 1000001 0\n') }],
  ['report, a number beyond all numbers', { word: 'report', says: instead('report 1 99999999999999999999\n') }],
];

async function endsTheRun(what: string, lie: Lie) {
  const { result, run, lied, left, journal, took } = await twice({ script: ONE_BY_ONE, trouble: { lie } });
  const story = `${what}\n${journal.join('\n')}`;
  assert.equal(lied.length, 1, `${what}: the lie was told`);
  assert.equal(result, 'broken', story);
  assert.equal(left, false, story);
  assert.ok(journal.some((line) => /receiver 1 wrong, broken$/.test(line)), story);
  // It ends at the lie and not somewhere after it, or the lie was believed. Of several messages at once only the last one lies.
  const messages = lied[0]?.match(/^(?:.*[}b])?[a-z]+ \d+ \d+$/gm)?.length ?? 1;
  const [told, closed] = [journal.findIndex((line) => line.endsWith('lies')), journal.findIndex((line) => /receiver 1 wrong/.test(line))];
  assert.equal(journal.slice(told, closed).filter((line) => line.includes(' hears ')).length, messages, story);
  assert.ok(took < 60_000, `${what}: nobody waits after it`);
  // Closed without a word: what comes after the lie is a new connection, on which the old worker hears `leave`.
  const after = journal.slice(closed);
  if (journal.some((line) => line.includes(' is at work on '))) assert.ok(after.some((line) => /hears ask 27 0$/.test(line)), story);
  const [kept, truth] = [flat(run.printed).bytes, flat(run.really.printed).bytes];
  assert.deepEqual(kept, truth.subarray(0, kept.length), story);
  assert.ok([...run.files.keys()].every((name) => PLAIN.made.some((made) => made.meant && made.name === name)), story);
}

/** Else a lie could end the run for another reason than its own. */
test('in the place of each lie, what an honest worker says is right', async () => {
  const honest: readonly (readonly [Omit<Lie, 'says'>, number | string])[] = [
    [{ word: 'ask' }, 0], [{ word: 'fetch' }, 0], [{ word: 'place' }, 0], [{ word: 'place', nth: 2 }, 0], [{ word: 'report' }, PLAIN.prepares.prints],
    [{ word: 'report', ...OUTPUT }, 'first\n'], [{ word: 'report', ...SILENCE }, 0], [{ word: 'report', ...OVER }, 0], [{ word: 'report', ...ENDED }, 0], [{ word: 'files' }, 3], [{ word: 'files', nth: 2 }, 3], [{ word: 'files', nth: 3 }, 3],
  ];
  for (const [place, bytes] of honest) {
    const { result, lied } = await twice({ script: ONE_BY_ONE, trouble: { lie: { ...place, says: (json) => message(place.word, json, bytes) } } });
    assert.deepEqual([lied.length, result], [1, 'whole'], JSON.stringify(place));
  }
});

for (const [word, lies] of Object.entries(LIES)) test(`a worker that lies in ${word} ends its run without a result`, async () => {
  for (const [what, lie] of lies) await endsTheRun(`${word}: ${what}`, { word, ...lie });
});

test('one byte too many in each call ends the run before any of it is read', async () => {
  for (const [what, lie] of TOO_MANY) await endsTheRun(`too many: ${what}`, lie);
});

test('a worker that falls silent in the middle of any call is ended after half a minute', async () => {
  for (const word of ['ask', 'fetch', 'place', 'report', 'files']) for (const part of [0, 3, 12]) {
    const { result, runs, left, journal, took } = await twice({ script: ONE_BY_ONE, trouble: { lie: { word, says: (json) => message(word, json).slice(0, part), then: 'falls silent' } } });
    assert.deepEqual([runs.length, runs[0]?.progress?.over, result], [2, 'worker-gone', 'whole'], journal.join('\n'));
    assert.equal(left, false);
    assert.ok(journal.some((line) => line.endsWith('has the run ended')));
    assert.ok(took < 120_000);
  }
});

test('an unknown field is passed over in each call', async () => {
  for (const word of Object.keys(LIES)) {
    const { result, lied } = await twice({ script: ONE_BY_ONE, trouble: { lie: { word, ...word === 'report' && SILENCE, says: (json) => word === 'files' ? message(word, { name: 'report/1.html', length: 90, runs: false, note: 'more' }, 40) : message(word, { ...json, note: 'more' }) } } });
    assert.equal(lied.length, 1);
    assert.equal(result, 'whole', word);
  }
});

test('one file too many is heard by nobody, because the result is whole before it', async () => {
  const { result, run, journal } = await twice({ script: ONE_BY_ONE, trouble: { lie: { word: 'files', nth: 3, says: (json) => message('files', json, 3) + message('files', { ...json, name: 'report/4.html' }, 3) } } });
  assert.equal(result, 'whole', journal.join('\n'));
  assert.deepEqual([...run.files.keys()], ['report/1.html', '$TMPDIR/logs-1/deep/.trace']);
});

test('two calls at once are answered one after the other', async () => {
  const { result } = await twice({ script: ONE_BY_ONE, trouble: { lie: { word: 'fetch', says: (json) => message('report', { what: 'nothing' }) + message('fetch', json) } } });
  // The worker takes the first answer for the second, so it is the one that notices. The run goes on over the next connection.
  assert.equal(result, 'whole');
});

test('a withdrawn job is ended, also a silent one, and before it began', async () => {
  for (const withdrawnAt of [0, 6_000, 7_500, 12_000]) {
    const { result, run, journal } = await twice({ script: { ...PLAIN, withdrawnAt } });
    assert.equal(result, 'whole', journal.join('\n'));
    assert.equal(run.really.began, withdrawnAt < 8_000 ? 0 : 1);
    assert.equal(run.printed.at(-1)?.from, 'programs');
    assert.equal(new TextDecoder().decode(run.printed.at(-1)?.bytes), PLAIN.left);
  }
});

test('a worker that does not end when it is told to is ended', async () => {
  const { result, runs, left } = await twice({ script: { ...PLAIN, withdrawnAt: 6_000 }, trouble: { lie: { word: 'report', what: 'ended', says: () => '', then: 'falls silent' } } });
  assert.deepEqual([runs.length, result], [1, 'worker-gone'], 'a withdrawn job does not start again');
  assert.equal(left, false);
});
