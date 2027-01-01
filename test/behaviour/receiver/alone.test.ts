import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { ANVIL, HANDED, name } from '../../../sim/worlds/two-computers.ts';
import type { Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { COMPUTES, its, networkless, printedBy, SCRIPT, two, typed as typedJob } from '../../driver/two.ts';

const folderOf = (number: string) => `/home/alice/.oma/engine-room/cache/results/${number}`;
function alone(more: Partial<Computer> = {}) {
  const clock = inventedClock();
  return { clock, anvil: computerIn(networkless, clock, ANVIL, { facts: { ...COMPUTES, areas: null }, script: SCRIPT, alone: true, ...more }) };
}
type Typed = ReturnType<ReturnType<typeof alone>['anvil']['types']>;
type Job = { readonly number: number };
type Really = ReturnType<typeof alone>['anvil'];
function isWhole({ really, groups, stopped }: Really, typed: Typed, over: Over | Refusal | Unsure | 'no answer', number: string, said = '') {
  assert.ok(typeof over === 'object' && 'what' in over, `${said}: ${JSON.stringify(over)}`);
  assert.deepEqual([over.number, over.how, over.exit, over.on, over.elsewhere, over.files], [number, 'ran', 3, ANVIL, false, { count: 2, folder: folderOf(number) }], said);
  const began = [...really].filter(([, one]) => one.began > 0);
  assert.deepEqual([began.length, began[0]?.[1].began, groups.size, stopped], [1, 1, 0, []], `${said}: it began once, and nothing is left`);
  assert.equal(typed.text(began[0]?.[0] as never), printedBy(SCRIPT), said);
}

test('a computer without a queue runs what is typed there, and writes it down', async () => {
  const { clock, anvil } = alone();
  const typed = anvil.types(typedJob('a1'));
  isWhole(anvil, typed, await passing(clock, typed.over), '1');
  assert.deepEqual(typed.states(), ['given', 'begun']);
  await passes(clock, 10_000);
  assert.deepEqual((await anvil.record.since(0)).map(({ job }) => job), [1]);
  const read = (form: { readonly form: Uint8Array } | object | string) => typeof form === 'object' && 'form' in form ? JSON.parse(new TextDecoder().decode(form.form as Uint8Array)) : form;
  const status = read(await passing(clock, anvil.command.status()));
  assert.deepEqual(status.groups.map(({ name, cores, given }: Record<string, unknown>) => [name, cores, given]), [['Anvil', 8, 0]]);
  assert.equal(read(await passing(clock, anvil.command.report(0))).job, 1);
});

test('a computer that decides alone takes an hour back that has passed, and nobody has to ask', async () => {
  // The job in front takes longer than the five before it.
  let long = 60_000;
  const { clock, anvil } = alone({ facts: { ...COMPUTES, cores: 1, areas: null }, script: { ...SCRIPT, exit: 0, get steps() { return [{ rest: long }]; } } });
  for (const mark of ['a1', 'a2', 'a3', 'a4', 'a5']) await passing(clock, anvil.types({ ...typedJob(mark), same: null } as never).over);
  long = 900_000;
  anvil.types(typedJob('b1'));
  await passes(clock, 20_000);
  const next = anvil.types(typedJob('b2'));
  const hours = () => next.said.flatMap((one) => one.what === 'waits' ? [one.starts?.at ?? null] : []);
  await passes(clock, 10_000);
  assert.notEqual(hours().at(-1), null, JSON.stringify(next.said));
  await passes(clock, 120_000);
  assert.equal(hours().at(-1), null);
});

test('a computer without a card shows the job that runs there and the one that waits', async () => {
  const { clock, anvil } = alone({ facts: { ...COMPUTES, cores: 1, areas: null } });
  const ofNobody = (mark: string) => { const { found, picture, ...rest } = typedJob(mark); return { ...rest, found: { ...found, area: null, may_go: 'home' as const, seen_outside: 'counts' as const }, picture: picture && { ...picture, may_go: 'home' as const } }; };
  const [first, second] = [anvil.types(ofNobody('a1')), anvil.types(ofNobody('a2'))];
  while (!first.states().includes('begun') || !second.states().includes('waits')) await passes(clock, 100);
  const said = await passing(clock, anvil.command.status());
  assert.ok(typeof said === 'object' && 'form' in said);
  const { groups: [group], waiting, waiting_hidden } = JSON.parse(new TextDecoder().decode(said.form));
  assert.deepEqual([group.runs.map(({ number }: Job) => number), group.hidden.jobs, waiting.map(({ number }: Job) => number), waiting_hidden], [[1], 0, [2], 0]);
  assert.deepEqual(said.own.map(({ number, state }) => [number, state]), [['1', 'runs'], ['2', 'waits']]);
  // The id is the one that the job's programs have, and both lists name the run by it.
  assert.deepEqual(said.own.map(({ run, session }) => [run, session]), [[group.runs[0].run, HANDED.typed.session], [null, HANDED.typed.session]]);
  assert.ok(group.runs[0].run);
});

test('a second job of one folder waits for the first where there is room for one copy, and runs once', async () => {
  const LONG = { ...SCRIPT, oneCopy: true, steps: [...SCRIPT.steps, { rest: 120_000 }] };
  for (const [other, isLed] of [[false, false], [true, false], [false, true]] as const) {
    const led = isLed && await two({ script: LONG, heron: { suffers: 'disturbed' } });
    const { clock, anvil } = led || alone({ script: LONG, suffers: 'disturbed' });
    const person = led ? led.heron : anvil;
    if (led) await passes(clock, 5_000);
    const job = (mark: string, copy: string) => { const one = typedJob(mark); return { ...one, found: { ...one.found, copy: given(isMark, copy) } }; };
    const first = person.types(job('a1', 'c07be1d4'));
    await passes(clock, 40_000);
    const [third, second] = [person.types(job('a3', 'e29d03f6')), person.types(job('a2', other ? 'd18cf2e5' : 'c07be1d4'))];
    await passes(clock, 60_000);
    const said = await passing(clock, person.command.status());
    assert.ok(typeof said === 'object' && 'form' in said);
    const { waiting } = JSON.parse(new TextDecoder().decode(said.form));
    assert.deepEqual(waiting.map(({ reasons }: { readonly reasons: readonly { readonly why: string }[] }) => reasons.map(({ why }) => why).filter((why) => why !== 'no-jobs')), other ? [] : [['copy-in-use']]);
    const overs = [await passing(clock, first.over)];
    if (!other) { await passes(clock, 15_000); assert.deepEqual([second.states().at(-1), third.states().at(-1), third.states().length], ['begun', 'begun', 2], 'it waits for no job of another folder'); }
    overs.push(await passing(clock, second.over));
    await passing(clock, third.over);
    assert.deepEqual(overs.map((over) => typeof over === 'object' && 'how' in over && over.how), ['ran', 'ran']);
    assert.deepEqual(second.states().filter((what) => what === 'back'), other ? [] : ['back']);
    assert.deepEqual([...anvil.really.values()].map(({ began }) => began).sort(), other ? [1, 1, 1] : [0, 1, 1, 1]);
    assert.ok(other || second.said.some((one) => 'what' in one && one.what === 'back' && one.why === 'copy-in-use'));
  }
});

test('its receiver may vanish at any step: the job runs once, and all of its result is there', async () => {
  const whole = alone();
  await passing(whole.clock, whole.anvil.types(typedJob('a1')).over);
  const steps = whole.anvil.receivers[0]?.moments() ?? [];
  assert.ok(steps.length > 40, `only ${steps.length} steps`);
  for (const step of steps) {
    const { clock, anvil } = alone({ vanishes: [step] });
    const typed = anvil.types(typedJob('a1'));
    isWhole(anvil, typed, await passing(clock, typed.over), '1', `vanishes at ${step}`);
  }
});

test('files of an earlier job under the same number stay as they are, and are never handed over as those of this one', async () => {
  const OLD = { text: 'of another job', runs: false };
  const whole = alone();
  whole.anvil.disk.set(`${folderOf('1')}/report/1.html`, OLD);
  await passing(whole.clock, whole.anvil.types(typedJob('a1')).over);
  const steps = whole.anvil.receivers[0]?.steps() ?? 0;
  for (const name of ['report/1.html', 'report/of-last-week.html']) for (const vanishes of [[], ...Array.from({ length: 12 }, (_, nth) => [steps - nth])]) {
    const said = `${name}, vanishes at ${vanishes}`;
    const { clock, anvil } = alone({ vanishes });
    anvil.disk.set(`${folderOf('1')}/${name}`, OLD);
    const over = await passing(clock, anvil.types(typedJob('a1')).over);
    assert.ok(typeof over === 'object' && 'what' in over, said);
    const folder = `${folderOf('1')}-a1`;
    assert.deepEqual([over.how, over.files], ['ran', { count: 2, folder }], said);
    assert.deepEqual([...anvil.disk.keys()], [`${folderOf('1')}/${name}`, `${folder}/report/1.html`, `${folder}/logs-1/deep/.trace`], said);
    assert.equal(anvil.disk.get(`${folderOf('1')}/${name}`), OLD, said);
  }
});

test('a job that is withdrawn there ends, and its place is free for the next one', async () => {
  for (const after of [0, 3_000, 9_000]) {
    const { clock, anvil } = alone({ facts: { ...COMPUTES, cores: 1, areas: null } });
    const job = typedJob('a1');
    const typed = anvil.types(job);
    while (typed.said[0]?.what !== 'kept') await passes(clock, 1);
    await passes(clock, after);
    const next = anvil.types(typedJob('a2'));
    assert.equal(await passing(clock, anvil.command.order({ do: 'cancel', which: { mark: job.mark } })), 'done');
    const over = await passing(clock, typed.over);
    assert.ok(typeof over === 'object' && 'what' in over && over.how === 'withdrawn', `after ${after}: ${JSON.stringify(over)}`);
    const second = await passing(clock, next.over);
    assert.ok(typeof second === 'object' && 'what' in second && second.how === 'ran', `after ${after}: ${JSON.stringify(second)}`);
    assert.equal(anvil.groups.size, 0);
  }
});


test('while the queue is silent a computer runs what is typed there, and the queue hears of it afterwards', async () => {
  const { clock, place, queue, heron, anvil } = await two();
  await passes(clock, 5_000);
  await queue.close();
  const [typed, far] = [anvil.types(typedJob('a1')), heron.types(typedJob('h1'))];
  isWhole(anvil, typed, await passing(clock, typed.over), 'Anvil-1');
  assert.ok(clock.now() > 30_000 && clock.now() < 70_000, `it began after half a minute: ${clock.now()}`);
  assert.equal(heron.really.size, 0, 'what cannot run where it was typed waits');
  await place.begin();
  const over = await passing(clock, far.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran' && over.on === ANVIL, JSON.stringify(over));
  await passes(clock, 60_000);
  assert.deepEqual(its(place).map(({ asks, number, over: end, run }) => [asks.mark, number, end?.how, run?.gone]).sort(), [['a1', 'Anvil-1', 'ran', true], ['h1', '2', 'ran', true]]);
  assert.deepEqual([...anvil.really.values()].map(({ began }) => began), [1, 1]);
});

test('of a job that stays at home the queue learns only numbers, also when it was silent', async () => {
  const { clock, place, queue, anvil } = await two();
  await queue.close();
  const { found, picture, ...rest } = typedJob('a1');
  const typed = anvil.types({ ...rest, found: { ...found, may_go: 'home' }, picture: picture && { ...picture, may_go: 'home' } });
  while (!typed.states().includes('begun')) await passes(clock, 1_000);
  await place.begin();
  await passing(clock, typed.over);
  await passes(clock, 30_000);
  assert.deepEqual(its(place).map(({ number, over }) => [number, over?.how]), [['Anvil-1', 'ran']]);
  const all = [...place.state.rows.values()].join();
  for (const name of [HANDED.found.project, HANDED.typed.title, 'npm test', HANDED.typed.folder]) assert.ok(name && !all.includes(name), `${name} reached the queue`);
});

test('whenever the queue goes and however long it stays away, a job runs once and its result comes home', async () => {
  for (const which of ['heron', 'anvil'] as const) for (const goes of [1, 400, 6_000, 12_000, 20_000]) for (const away of [2_000, 20_000, 45_000, 300_000]) {
    const said = `typed on ${which}, goes after ${goes}, away for ${away}`;
    const { clock, place, queue, ...both } = await two();
    const typed = both[which].types(typedJob('j1'));
    while (typed.said[0]?.what !== 'kept') await passes(clock, 1);
    await passes(clock, goes);
    await queue.close();
    const back = clock.now() + away;
    clock.ring(back, () => void place.begin());
    const over = await passing(clock, typed.over);
    assert.ok(typeof over === 'object' && 'what' in over, `${said}: ${JSON.stringify(over)}`);
    assert.deepEqual([over.how, over.exit, over.on, over.files !== null && 'count' in over.files && over.files.count], ['ran', 3, ANVIL, 2], said);
    const run = [...both.anvil.really].filter(([, { began }]) => began > 0);
    assert.deepEqual([run.length, run[0]?.[1].began], [1, 1], `${said}: it began once`);
    assert.equal(typed.text(run[0]?.[0] as never), printedBy(SCRIPT), said);
    await passes(clock, Math.max(0, back - clock.now()) + 90_000);
    assert.deepEqual([both.anvil.groups.size, its(place).map(({ over: end }) => end?.how)], [0, ['ran']], said);
  }
});

const RESTS = { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 20_000 }] };
for (const [what, takes] of [['to measure itself', { measures: 700 }], ['to keep what it is told', { keepsIn: 300 }]] as const) test(`a job runs once, however long its computer takes ${what} while the job comes`, async () => {
  const wrong: string[] = [];
  for (let at = 5_000; at <= 8_000; at += 150) {
    const { clock, anvil } = alone({ script: RESTS, ...takes });
    await passes(clock, at);
    const over = await passing(clock, anvil.types(typedJob('a1')).over);
    if (typeof over !== 'object' || !('how' in over) || over.how !== 'ran' || anvil.really.size !== 1) wrong.push(`${at}: ${JSON.stringify(over)}, ${anvil.really.size} runs`);
  }
  assert.deepEqual(wrong, []);
});

test('a job runs once when its end could not be kept at first', async () => {
  const wrong: string[] = [];
  for (let lasts = 500; lasts <= 6_500; lasts += 1_500) {
    const { clock, anvil } = alone({ script: RESTS });
    const job = anvil.types(typedJob('a1'));
    while (!job.states().includes('begun')) await passes(clock, 100);
    anvil.state.lacksRoomFor('job ');
    while (![...anvil.state.rows].some(([name, text]) => name.includes('taken/') && JSON.parse(text).over)) await passes(clock, 100);
    await passes(clock, lasts);
    anvil.state.lacksRoomFor(null);
    const over = await passing(clock, job.over);
    if (typeof over !== 'object' || !('how' in over) || over.how !== 'ran' || anvil.really.size !== 1) wrong.push(`${lasts}: ${JSON.stringify(over)}, ${anvil.really.size} runs`);
  }
  assert.deepEqual(wrong, []);
});

test('a computer without a queue pauses its own line, and the job begins when the hour is over', async () => {
  const { clock, anvil } = alone();
  assert.equal(await passing(clock, anvil.command.order({ do: 'pause', until: clock.now() + 600_000, because: null })), 'done');
  const typed = anvil.types(typedJob('a1'));
  await passes(clock, 590_000);
  assert.equal(typed.states().includes('begun'), false);
  isWhole(anvil, typed, await passing(clock, typed.over), '1');
});
test('a computer without a queue lets a project go first in its own line, and says whose place it takes', async () => {
  const { clock, anvil } = alone();
  const first = (project: string, ends = false) => passing(clock, anvil.command.order({ do: 'project-first', project: name(project), until: null, ends, lies_here: false }));
  assert.deepEqual([await first('brook/harbour'), await first('brook/tidebook'), await first('brook/tidebook', true)], ['done', { whom: [], instead: 'brook/harbour' }, 'done']);
});
