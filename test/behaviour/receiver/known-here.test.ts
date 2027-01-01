// A job with `--here` whose code may be known elsewhere: it runs where it was typed, and the status and the record name it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import type { Computer } from '../../../sim/things/receiving.ts';
import { given, type Script } from '../../../sim/worlds/one-job.ts';
import { HANDED, HERON, name } from '../../../sim/worlds/two-computers.ts';
import { asked, hand } from '../../../sim/things/queued.ts';
import { isCommandWord } from '../../../src/shared/domain/texts.ts';
import { readHanded, readMeanwhile } from '../../../src/line/offers.ts';
import { asksOf, forQueue, type HandIn } from '../../../src/talk/offers.ts';
import { readHandIn, readHandUp, writeHandUp } from '../../../src/talk/domain/handed.ts';
import { readTyped, writtenTyped } from '../../../src/talk/forms/typed.ts';
import { COMPUTES, its, SCRIPT, two, typed as typedJob } from '../../driver/two.ts';

const IN_FOLDER: Script = { ...SCRIPT, job: { ...SCRIPT.job, code: null, packages: null, prepare: null }, steps: [{ rest: 20_000 }], made: [] };
const KNOWN_AS = { project: name('brook/tidebook'), area: name('Own work'), command: given(isCommandWord, 'npm test'), title: name('Tides page'), what: name('Unit tests'), seen_outside: 'nothing', programs: [name('node')] } as const;
const FERRIES = name('Osprey Ferries');
function typed(mark: string, more: Partial<HandIn> = { known_as: KNOWN_AS }): HandIn {
  const { found, ...rest } = typedJob(mark);
  return { ...rest, typed: { ...rest.typed, no_job: true }, found: { ...found, may_go: 'home', runs: 'asked', job: { ...found.job, command: ['npm', 'test'].map((one) => given(isCommandWord, one)), prepare: null, keep: [], folder: HANDED.typed.folder } }, picture: null, ...more };
}
const json = (bytes: unknown) => JSON.parse(new TextDecoder().decode((bytes as { readonly form: Uint8Array }).form));
const reported = (bytes: unknown) => new TextDecoder().decode((bytes as { readonly form: Uint8Array }).form).split('\n').filter(Boolean).map((line) => JSON.parse(line));

async function evening(job: HandIn, anvil: Partial<Computer> = {}) {
  const world = await two({ script: IN_FOLDER, heron: { facts: COMPUTES }, anvil });
  await passes(world.clock, 5_000);
  const one = world.heron.types(job);
  while (!one.states().includes('begun')) await passes(world.clock, 100);
  const during = json(await passing(world.clock, world.anvil.command.status()));
  const over = await passing(world.clock, one.over);
  await passes(world.clock, 5_000);
  const after = reported(await passing(world.clock, world.anvil.command.report(0)));
  return { ...world, during, over, after };
}
const shown = (status: { readonly groups: readonly { readonly runs: readonly Record<string, unknown>[]; readonly hidden: { readonly jobs: number } }[] }) => [status.groups.flatMap(({ runs }) => runs.map(({ project, title, on }) => [project, title, on])), status.groups.reduce((sum, { hidden }) => sum + hidden.jobs, 0)];

test('whoever may see its area reads the names and the run, and it never leaves its computer', async () => {
  const { during, over, after, place, anvil } = await evening(typed('a1'));
  assert.ok(typeof over === 'object' && 'what' in over && over.on === HERON, JSON.stringify(over));
  assert.deepEqual(shown(during), [[['brook/tidebook', 'Tides page', HERON]], 0]);
  const [known] = after;
  assert.deepEqual([known.area, known.project, known.command, known.what, known.title, known.stays, known.runs.length], ['Own work', 'brook/tidebook', 'npm test', 'Unit tests', 'Tides page', 'here', 1], JSON.stringify(known));
  assert.equal(known.runs[0].run, its(place)[0].run.run);
  assert.deepEqual([anvil.taken, [...place.state.rows].filter(([row]) => row.startsWith('known'))], [[], []], 'nothing ran there, and the queue learns nothing by its words');
  assert.ok(![...place.state.rows].join().includes('/home/alice'));
});
test('without that it is only counted, as before, and so it is for an older computer on either side', async () => {
  const { during, over, after } = await evening(typed('a1', {}));
  assert.ok(typeof over === 'object' && 'what' in over && over.on === HERON);
  assert.deepEqual(shown(during), [[], 1]);
  assert.ok(!JSON.stringify(after).includes('tidebook'));
});
test('whoever may not see its area hears as much of it as of any other job of that area', async () => {
  const see = async (seen_outside: 'nothing' | 'counts' | 'all') => { const { during, after } = await evening(typed('a1', { known_as: { ...KNOWN_AS, seen_outside } }), { facts: { ...COMPUTES, areas: [FERRIES] } }); return [shown(during)[1], JSON.stringify([during, after]).includes('tidebook')]; };
  assert.deepEqual([await see('nothing'), await see('counts'), await see('all')], [[0, false], [1, false], [0, true]]);
});

test('an older queue passes over the names and reads the same job, and a newer one reads a job that has none', () => {
  const up = (job: HandIn) => writeHandUp(forQueue(job, asksOf(job, HERON, 1_000, null)));
  const [named, nameless] = [up(typed('a1')), up(typed('a1', {}))];
  assert.ok('home' in named && 'home' in nameless);
  assert.deepEqual([named.home, 'known_as' in nameless], [nameless.home, false], 'an older one knows `home` alone');
  assert.deepEqual([readHandUp(named)?.asks.known_as, readHandUp(nameless)?.asks.known_as], [KNOWN_AS, undefined]);
});
test('names that nobody can read, or of a job that stays for another reason, are left out, and the job is taken all the same', () => {
  const wrong = [null, 7, {}, { ...KNOWN_AS, area: null }, { ...KNOWN_AS, project: 'a\nb' }, { ...KNOWN_AS, seen_outside: 'some' }, { ...KNOWN_AS, programs: undefined }];
  for (const known_as of wrong) {
    const job = readHandIn({ ...typed('a1'), known_as });
    assert.ok(job && !('known_as' in job), JSON.stringify(known_as));
    const up = readHandUp({ ...writeHandUp(forQueue(typed('a1'), asksOf(typed('a1'), HERON, 1_000, null))), known_as });
    assert.ok(up && !('known_as' in up.asks));
    const asks = readHanded({ ...asked('a1'), known_as });
    assert.ok(asks && !('known_as' in asks));
  }
  const copy = typedJob('a1');
  const card = { ...typed('a1'), found: { ...typed('a1').found, runs: 'card' as const } };
  for (const job of [{ ...copy, known_as: KNOWN_AS }, { ...card, known_as: KNOWN_AS }]) {
    assert.ok(!('known_as' in (readHandIn(job) ?? { known_as: 1 })));
    assert.ok(!('known_as' in asksOf(job, HERON, 1_000, null)));
  }
});
test('the names are kept with the job, where it was typed, at the queue, and when it began while the queue was silent', () => {
  const job = typed('a1');
  const row = { job, typed_at: 1_000, number: null, withdrawn: false, over: null, over_at: null, refused: null, result: null };
  assert.deepEqual(readTyped(JSON.parse(JSON.stringify(writtenTyped(row as never))))?.job.known_as, KNOWN_AS);
  const { asks } = forQueue(job, asksOf(job, HERON, 1_000, null));
  assert.deepEqual(readHanded(JSON.parse(JSON.stringify(asks))), asks);
  const line = hand();
  line.begins('Heron'); line.says('Heron'); line.hands('a1');
  assert.deepEqual(readMeanwhile(JSON.parse(JSON.stringify({ number: 'Heron-1', asks, run: line.runOf('a1') })))?.asks.known_as, KNOWN_AS);
});
test('the line decides the same for a job with these names and for one without', () => {
  const plays = (known_as: object) => {
    const line = hand();
    line.begins('Heron', 'Anvil'); line.says('Heron'); line.says('Anvil');
    // The queue knows this command well, from jobs that may go anywhere.
    for (const mark of ['a', 'b', 'c']) { line.hands(mark, { area: KNOWN_AS.area }); line.starts(mark); line.pass(300); line.ends(mark, undefined, { core_seconds: 1_800, memory_mb: 9_000 }); line.says('Heron'); line.says('Anvil'); }
    const own = { project: null, command: null as never, may_go: 'home', runs: 'asked', no_job: true, seen_outside: 'nothing', measured: { cores: 2, memory_mb: 512, seconds: 60 }, ...known_as } as const;
    for (const mark of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) line.hands(mark, own);
    const began = line.stands('Heron');
    line.starts('h1'); line.pass(60); line.ends('h1', undefined, { core_seconds: 100, memory_mb: 400 });
    return JSON.parse(JSON.stringify([began, line.stands('Heron'), line.stands('Anvil'), line.state], (key, value) => key === 'known_as' ? undefined : value));
  };
  assert.deepEqual(plays({ known_as: KNOWN_AS }), plays({}));
});
