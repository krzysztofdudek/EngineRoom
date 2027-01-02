// Of an area that never leaves its computer the queue has no name: not in its state, its files or its record, at no moment.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { placeForQueue } from '../../../sim/things/queue.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { SEVERAL, types } from '../../../sim/things/typing.ts';
import type { Script } from '../../../sim/worlds/one-job.ts';
import { ANVIL, HERON, KETTLE, name } from '../../../sim/worlds/two-computers.ts';
import { toOwnQueue, type HandIn, type Order, type SettingOrder } from '../../../src/talk/offers.ts';
import { sumsOf } from '../../driver/sums.ts';
import { COMPUTES, SCRIPT, two, typed } from '../../driver/two.ts';
import { CLIENT, OWN } from '../../driver/typing.ts';

const FERRIES = name('Osprey Ferries');
/** Each says in which field it stood. */
const SPIES = { project: 'spy-project', title: 'spy-title', what: 'spy-what', pair: 'spy-pair', program: 'spy-program', path: '/srv/spy-path/tool', missing: 'spy-missing', area: FERRIES } as const;
const LACKS: Script = { ...SCRIPT, steps: [{ print: 'err', text: `sh: 1: ${SPIES.missing}: not found\n` }], exit: 127, made: [] };
const spied = (mark: string) => {
  const job = typed(mark);
  const { found } = job;
  return {
    ...job, picture: job.picture && { ...job.picture, may_go: 'home' as const }, typed: { ...job.typed, title: name(SPIES.title), what: name(SPIES.what), pair: name(SPIES.pair) },
    found: { ...found, project: name(SPIES.project), area: FERRIES, may_go: 'home' as const, needs: { ...found.needs, programs: [{ name: name(SPIES.program), least: name('3') }, { name: name(SPIES.path), least: null }] } },
  };
};

for (const isSilent of [false, true]) test(`the queue never has a name of what stays on its computer${isSilent ? ', also after it was silent for a while' : ''}`, async () => {
  let isAway = false;
  const has = new Map([[SPIES.program, '3.1'], [SPIES.path, '1']]);
  const { clock, place, heron } = await two({ heron: { facts: { ...COMPUTES, areas: [FERRIES] }, only_here: [FERRIES], script: LACKS, programs: has, suffers: 'loss', ways: () => isAway ? 'nobody' : 'whole' } });
  const seen = new Set<string>();
  const goesOn = async (ms: number) => { for (const until = clock.now() + ms; clock.now() < until;) { await passes(clock, 500); for (const [row, text] of place.state.rows) seen.add(`${row} ${text}`); } };
  await goesOn(5_000);
  isAway = isSilent;
  await goesOn(isSilent ? 40_000 : 0);
  const job = heron.types(spied('a1'));
  await goesOn(20_000);
  isAway = false;
  await goesOn(60_000);
  const over = await job.over;
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  assert.deepEqual([over.how, over.on, over.missing], ['ran', HERON, SPIES.missing]);
  const all = [...seen, ...place.shelf.names(), JSON.stringify(await place.record.since(0))].join('\n');
  assert.deepEqual(Object.values(SPIES).filter((spy) => all.includes(spy)), [], [...seen].filter((one) => one.includes('spy-') || one.includes(FERRIES)).slice(0, 3).join('\n').slice(0, 3_000));
});

const missing = async (vanishes: readonly number[], more: Partial<Computer> = {}) => {
  const world = await two({ heron: { facts: { ...COMPUTES, areas: [FERRIES] }, only_here: [FERRIES], script: LACKS, suffers: 'loss', vanishes, ...more } });
  const job = world.heron.types(spied('a1'));
  const over = await passing(world.clock, job.over);
  return { ...world, job, over };
};
test('whoever sits there reads the names, also after the receiver has begun again at any step', async () => {
  const { clock, heron, job, over, place } = await missing([]);
  const said = await passing(clock, heron.command.status());
  assert.ok(typeof said === 'object' && 'form' in said);
  assert.doesNotMatch(JSON.stringify([job.said, over]) + new TextDecoder().decode(said.form), /unnamed-/);
  assert.match([...place.state.rows].join(), /unnamed-[0-9a-z]{20}/, 'and the queue has a mark');
  const steps = heron.receivers[0]?.steps() ?? 0;
  assert.ok(steps > 40, `${steps}`);
  for (let at = 5; at < steps; at += Math.ceil(steps / 12)) {
    const again = await missing([at]);
    assert.ok(typeof again.over === 'object' && 'what' in again.over, `${at}: ${JSON.stringify(again.over)}`);
    assert.doesNotMatch(JSON.stringify([again.job.said, again.over]), /unnamed-/, `${at}`);
    assert.ok(![...again.place.state.rows].join().includes(SPIES.missing), `${at}`);
  }
});

test('while it waits for the program the status names that too, and its version is nobody else\'s business', async () => {
  const { clock, heron, place } = await two({ heron: { facts: { ...COMPUTES, areas: [FERRIES] }, only_here: [FERRIES], script: LACKS, suffers: 'loss', programs: new Map([[SPIES.missing, 'spy-version']]) }, anvil: { measures: 3_000 } });
  const job = heron.types(spied('a1'));
  let isOver = false;
  void job.over.then(() => { isOver = true; });
  const [shown, titles]: [string[], Set<string | null>] = [[], new Set()];
  while (!isOver) { const said = await passing(clock, heron.command.status()); if (typeof said === 'object' && 'form' in said) { shown.push(new TextDecoder().decode(said.form)); for (const { title } of said.own) titles.add(title); } await passes(clock, 100); }
  await passes(clock, 5_000);
  assert.ok(shown.some((one) => one.includes(SPIES.missing)), 'it has waited');
  assert.deepEqual([...titles], [SPIES.title], 'the queue never hears it, and whoever asks here does');
  assert.ok(shown.every((one) => !one.includes('unnamed-')));
  const { facts } = JSON.parse(place.state.rows.get('computer Heron') ?? '');
  assert.deepEqual(facts.programs.map(({ version }: { version: string }) => version), ['some']);
});

test('an area that may go to other computers is told by its name, and so is a program that its job needs', async () => {
  const has = new Map([['node', '24.1']]);
  const { clock, place, heron } = await two({ heron: { facts: { ...COMPUTES, areas: [FERRIES, name('Own work')] }, only_here: [FERRIES], programs: has }, anvil: { programs: has } });
  const job = typed('a1');
  const over = await passing(clock, heron.types({ ...job, found: { ...job.found, needs: { ...job.found.needs, programs: [{ name: name('node'), least: name('24') }] } } }).over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
  const { facts } = JSON.parse(place.state.rows.get('computer Heron') ?? '');
  assert.deepEqual([facts.areas.map((one: string) => one.replace(/[0-9a-z]{20}$/, '')), facts.programs], [['unnamed-', 'Own work'], [{ name: 'node', version: '24.1' }]]);
});

test('its cards say which areas those are', async () => {
  const cards = [OWN, { ...CLIENT, heavy_on: ['heron'] }].map((one) => JSON.stringify(one));
  const { clock, place } = await two({ heron: { lies: () => JSON.stringify({ form: 1, cores: 8, server: { address: 'kettle.example.com:4600' } }), cards } });
  await passes(clock, 5_000);
  const { facts } = JSON.parse(place.state.rows.get('computer Heron') ?? '');
  assert.deepEqual(facts.areas.map((one: string) => one.replace(/[0-9a-z]{20}$/, '')), ['Own work', 'unnamed-']);
});

/**
 * Every field that a person or a project can fill, each with an invented name. A field with nothing invented in it has to stand in
 * `PLAIN`, so a new one is red until somebody has said which of the two it is.
 */
const spy = (what: string) => `spy-${what}` as never;
const everything = (mark: string): HandIn => {
  const { typed: how, found, picture, ...job } = typed(mark);
  return {
    ...job,
    typed: { ...how, folder: '/srv/spy-folder' as never, whole: spy('whole'), title: spy('title'), what: spy('what'), pair: spy('pair'), session: spy('session') },
    found: {
      ...found, project: spy('project'), repository: 'example.com/spy-repository' as never, area: spy('area'), may_go: 'home', needs: { ...found.needs, programs: [{ name: spy('program'), least: spy('least') }, { name: '/srv/spy-path/tool' as never, least: null }] },
      kind: { command: spy('command'), name: spy('kind') },
      job: { ...found.job, prepare: { text: spy('prepare'), again_for: [spy('again-for')] }, keep: [spy('keep')], command: [spy('word'), { before: spy('before'), brought: spy('brought') }], folder: spy('inside'), variables: ['SPY=spy-variable' as never, 'LEASE_VOLUMES=spy-volume' as never], bring: [spy('bring')] },
    },
    picture: picture && { ...picture, may_go: 'home', branch: spy('branch'), branches: [{ name: spy('other-branch'), commit: picture.head }], along: [{ name: spy('along'), number: picture.head }] },
  };
};
const PAUSE: Order = { do: 'out', of: null, until: null, as: spy('as'), because: spy('because') };
/** The end of a pause that never began. The queue keeps it, in case the beginning is still on its way. */
const END: Order = { do: 'in', of: null, as: spy('as-of-nobody') };
const PLAIN: Readonly<Record<string, string>> = {
  'mark typed.agent found.same found.copy picture.mark picture.store picture.exactly': 'made up here', 'picture.work picture.head picture.brought picture.packages picture.commit picture.tree picture.branches.*.commit picture.along.*.number': 'the number of a content',
  'typed.resource typed.landing typed.short typed.alone typed.again typed.now typed.no_job found.of_client found.in_repository found.may_go found.seen_outside found.runs found.system found.needs.arm found.needs.memory found.needs.docker found.remember found.rent found.job.docker picture.may_go do': 'one of a few words',
  'found.needs.programs.*.least': 'none for a path', of: 'a computer',
  'found.limits.minutes found.limits.quiet_minutes found.gap picture.changed picture.at until': 'a number',
};
const leaves = (value: unknown, at = ''): readonly (readonly [at: string, value: unknown])[] =>
  value !== null && typeof value === 'object' ? Object.entries(value).flatMap(([key, one]) => leaves(one, `${at}${at && '.'}${Array.isArray(value) ? '*' : key}`)) : [[at, value]];
const FIELDS = [...leaves(everything('a1')), ...leaves(PAUSE), ...leaves(END)];
const NAMES = [...FIELDS.flatMap(([, value]) => /spy-[a-z-]+/.exec(String(value)) ?? []), 'spy-has', 'spy-missing', 'spy-made', 'spy-printed'];
/** Whoever has a checksum of a name can try likely names until one fits. */
const SUMS = [...new Set([...NAMES, ...FIELDS.map(([, value]) => String(value)).filter((value) => value.includes('spy-'))])].flatMap(sumsOf);

test('of a computer whose jobs never leave it others hear only how much runs there, and no name that anybody has typed or written there', async () => {
  const plain = Object.keys(PLAIN).flatMap((some) => some.split(' '));
  assert.deepEqual(FIELDS.filter(([at, value]) => !String(value).includes('spy-') && !plain.includes(at)), [], 'a new field: may the queue have it?');

  const clock = inventedClock();
  const place = placeForQueue(clock, { expects: [ANVIL, HERON, KETTLE], self: ANVIL });
  assert.equal(typeof await place.begin(), 'object');
  const group = { name: name('Desk'), cores: 8, alone: ANVIL };
  const [area, quiet]: [typeof FERRIES, Script] = [spy('area'), { ...SCRIPT, steps: [] }];
  const script: Script = { ...SCRIPT, steps: [{ rest: 20_000 }, { print: 'out', text: 'spy-printed\n' }, { print: 'err', text: 'sh: 1: spy-missing: not found\n' }], exit: 127, made: [{ ...SCRIPT.made[0], name: 'report/spy-made.html' } as never] };
  const computers = {
    [ANVIL]: computerIn(place, clock, ANVIL, { facts: { ...COMPUTES, group }, script: quiet }),
    [HERON]: computerIn(place, clock, HERON, { facts: { ...COMPUTES, group, areas: [area] }, only_here: [area], script, suffers: 'loss', programs: new Map([['spy-program', 'spy-has'], ['/srv/spy-path/tool', 'spy-has']]) }),
    [KETTLE]: computerIn(place, clock, KETTLE, { facts: { ...COMPUTES, cores: 0 }, script: quiet }),
  };
  const heron = computers[HERON] as (typeof computers)[string];
  const heard: Record<string, string[]> = { [ANVIL]: [], [KETTLE]: [], [HERON]: [] };
  const shown: Record<string, string> = {};
  const asks = async () => {
    for (const [who, one] of Object.entries(computers)) for (const ask of [one.command.status(), one.command.report(0)]) {
      const said = await passing(clock, ask);
      assert.ok(typeof said === 'object' && 'form' in said, JSON.stringify(said));
      const form = new TextDecoder().decode(said.form);
      heard[who]?.push(form);
      if ('own' in said) { const { screen } = await types(['status'], { mine: { ...SEVERAL, name: name(who) }, form }); shown[who] = screen.shown; heard[who]?.push(screen.shown); }
    }
  };
  const goesOn = async (ms: number) => { for (const until = clock.now() + ms; clock.now() < until;) { await passes(clock, 1_000); heard[ANVIL]?.push(...[...place.state.rows].map((row) => row.join(' '))); } };
  const heldAt = (who: string) => JSON.parse(heard[who]?.findLast((one) => one.includes('"groups"')) ?? '').groups.flatMap((one: { readonly held: unknown }) => one.held);

  await goesOn(5_000);
  const first = heron.types(everything('a1'));
  await goesOn(15_000);
  assert.ok(first.states().includes('begun'), JSON.stringify(first.said));
  await asks();
  assert.ok(typeof await passing(clock, heron.command.order({ ...PAUSE, until: clock.now() + 600_000 } as Order)) !== 'undefined');
  const second = heron.types(everything('a2'));
  const third = heron.types(everything('a3'));
  await goesOn(40_000);
  await asks();
  assert.match(heard[HERON]?.join() ?? '', /spy-because/, 'whoever sits there reads the own words');
  assert.deepEqual([ANVIL, KETTLE].map((who) => heldAt(who).map(({ by, why, until }: Record<string, unknown>) => [by, why, typeof until])), [[['program', null, 'string']], [['program', null, 'string']]], shown[ANVIL]);
  assert.equal(await passing(clock, heron.command.order({ do: 'cancel', which: { mark: everything('a3').mark } })), 'done');
  const back = await passing(clock, heron.command.order({ do: 'in', of: null, as: spy('as') }));
  assert.ok(back === 'done' || (typeof back === 'object' && 'whom' in back), `it finds its pause: ${JSON.stringify(back)}`);
  await passing(clock, heron.command.order(END));
  await goesOn(5_000);
  assert.equal(JSON.parse(place.state.rows.get('computer Heron') ?? '').ended.length, 1, 'the queue keeps an end without a beginning');
  await asks();
  assert.deepEqual(heldAt(HERON), []);
  await goesOn(90_000);
  for (const { over } of [first, second, third]) assert.ok(typeof await over === 'object');
  await passing(clock, (computers[ANVIL] as typeof heron).command.order({ do: 'out', of: null, until: null, as: null, because: name('transcription') }));
  await asks();
  assert.deepEqual(heldAt(HERON).map(({ why }: Record<string, unknown>) => why), ['transcription'], 'a pause that another computer begins for the group keeps its words');

  const all = [...heard[ANVIL] ?? [], ...heard[KETTLE] ?? [], ...place.shelf.names(), JSON.stringify(await place.record.since(0))];
  assert.deepEqual(NAMES.filter((one) => all.some((text) => text.includes(one))), [], all.find((text) => text.includes('spy-'))?.slice(0, 2_000));
  const once = [...new Set(all)].join('\n');
  assert.deepEqual(SUMS.filter((one) => once.includes(one)), [], 'a mark is made at random');
});

test('a program ends its own pause there also after a silence and in a new receiver, and its words are told only when no area there stays at home', async () => {
  for (const areas of [[FERRIES], [FERRIES, name('Own work')], [name('Own work')]]) for (const isSilent of [false, true]) {
    const said = `${areas}, ${isSilent ? 'typed in a silence' : 'the queue answers'}`;
    let isAway = false;
    const { clock, place, heron } = await two({ heron: { facts: { ...COMPUTES, areas }, only_here: areas.filter((one) => one === FERRIES), suffers: 'loss', ways: () => isAway ? 'nobody' : 'whole' } });
    const outs = (): readonly { readonly as: string; readonly because: string }[] => JSON.parse(place.state.rows.get('computer Heron') ?? '').outs;
    await passes(clock, 5_000);
    isAway = isSilent;
    await passes(clock, isSilent ? 40_000 : 0);
    assert.ok(typeof await passing(clock, heron.command.order({ ...PAUSE, until: clock.now() + 3_600_000 } as Order)) !== 'undefined');
    isAway = false;
    await passes(clock, 20_000);
    const isHidden = areas.includes(FERRIES);
    assert.deepEqual(outs().map(({ as, because }) => [as, because].map((one) => one.replace(/^unnamed-.*/, 'a mark'))), [isHidden ? ['a mark', 'a mark'] : ['spy-as', 'spy-because']], said);
    heron.receivers.at(-1)?.end();
    await passes(clock, 20_000);
    await passing(clock, heron.command.order({ do: 'in', of: null, as: spy('as') }));
    assert.deepEqual(outs(), [], said);
  }
});

/** The queue on Anvil, where nobody works for the area of Heron, which never leaves that one. */
async function apart() {
  const clock = inventedClock();
  const place = placeForQueue(clock, { expects: [ANVIL, HERON], self: ANVIL });
  assert.equal(typeof await place.begin(), 'object');
  const anvil = computerIn(place, clock, ANVIL, { facts: COMPUTES, script: SCRIPT });
  const heron = computerIn(place, clock, HERON, { facts: { ...COMPUTES, areas: [FERRIES] }, only_here: [FERRIES], script: LACKS, suffers: 'loss' });
  await passes(clock, 5_000);
  const mark = /unnamed-[0-9a-z]{20}/.exec([...place.state.rows].join())?.[0];
  assert.ok(mark, 'the queue has a mark');
  return { clock, place, anvil, heron, mark: name(mark), own: toOwnQueue(place.here, place.port) };
}
const MARK = /unnamed-[0-9a-z]{20}/;
const textOf = (said: unknown): string => { assert.ok(typeof said === 'object' && said && 'form' in said, JSON.stringify(said)); return new TextDecoder().decode(said.form as Uint8Array); };
const sets = (of: string, more: Partial<SettingOrder> = {}): SettingOrder => ({ id: name('rented'), of: name(of), value: true, until: null, was: null, tries: false, through: null, ...more });
const areasIn = (form: string) => JSON.parse(form).settings.filter(({ of }: { readonly of: { readonly kind: string } }) => of.kind === 'area').map(({ of, value }: { readonly of: { readonly name: string }; readonly value: unknown }) => [of.name, value]);

test('the settings name an area that never leaves its computer on that computer, also for a change, and the queue does not hear the name', async () => {
  const { clock, place, heron } = await apart();
  const form = textOf(await passing(clock, heron.command.settings(null)));
  assert.deepEqual(areasIn(form), [[FERRIES, false]]);
  const { refused, setting } = JSON.parse(textOf(await passing(clock, heron.command.settings(sets(FERRIES)))));
  assert.deepEqual([refused, setting?.of], ['card-says-no', { kind: 'area', name: FERRIES }]);
  assert.ok(![...place.state.rows].join().includes(FERRIES));
});

test('where nobody works for such an area the settings only count it, also on the computer that keeps the queue', async () => {
  const { clock, anvil, own, mark } = await apart();
  for (const asks of [(order: SettingOrder | null): Promise<unknown> => anvil.command.settings(order), (order: SettingOrder | null): Promise<unknown> => own.settings(order)]) {
    const form = textOf(await passing(clock, asks(null)));
    assert.doesNotMatch(form, MARK);
    assert.deepEqual([areasIn(form), JSON.parse(form).hidden], [[[COMPUTES.areas?.[0], false]], 1]);
    const { form: _, ...said } = JSON.parse(textOf(await passing(clock, asks(sets(mark)))));
    assert.deepEqual(said, { refused: 'unknown-setting' });
  }
});

test('no answer about the queue shows a mark in place of a name, on any computer and in any form', async () => {
  const { clock, place, anvil, heron, own, mark } = await apart();
  const shown: (readonly [what: string, text: string])[] = [];
  const asks = async (when: string) => {
    for (const [who, { command }] of [[ANVIL, anvil], [HERON, heron]] as const) {
      const [status, report, settings] = [textOf(await passing(clock, command.status())), textOf(await passing(clock, command.report(0))), await passing(clock, command.settings(null))];
      shown.push([`${when}: status on ${who}`, status], [`${when}: report on ${who}`, report], [`${when}: settings on ${who}`, textOf(settings)]);
      const evening = { mine: { ...SEVERAL, name: who }, form: status, settings: [settings as { readonly form: Uint8Array }] };
      for (const line of [['status'], ['status', '--all'], ['status', '--json'], ['settings'], ['settings', '--json']]) shown.push([`${when}: lease ${line.join(' ')} on ${who}`, (await types(line, evening)).screen.shown]);
      for (const called of [FERRIES, mark, who]) for (const order of [sets(called), sets(called, { id: name('in_queue'), tries: true })]) shown.push([`${when}: set ${order.id} on ${who}`, textOf(await passing(clock, command.settings(order)))]);
    }
    shown.push([`${when}: settings of the queue itself`, textOf(await passing(clock, own.settings(null)))]);
  };
  await asks('at rest');
  await passing(clock, heron.command.order({ ...PAUSE, until: clock.now() + 600_000 } as Order));
  const job = heron.types(spied('a1'));
  await passes(clock, 3_000);
  await asks('while it waits');
  await passing(clock, heron.command.order({ do: 'in', of: null, as: spy('as') }));
  await passing(clock, job.over);
  await asks('at the end');
  assert.match([...place.state.rows].join(), MARK);
  assert.ok(shown.length > 60, `${shown.length}`);
  assert.deepEqual(shown.filter(([, text]) => MARK.test(text)).map(([what]) => what), []);
});
