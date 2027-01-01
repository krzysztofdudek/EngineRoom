// lease pause, go on, full and shared: what is asked, what a person reads, and what a program gets.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LONE, nameOf, onDay, types, type Evening } from '../../../sim/things/typing.ts';

const at = (time: string) => new Date(onDay(time)).toISOString();
type Group = { readonly name: string; readonly held?: readonly object[]; readonly mode?: object | null; readonly computers?: readonly object[]; readonly ceiling?: number; readonly processors?: number };
const formOf = (groups: readonly Group[], more: object = {}) => JSON.stringify({
  form: 1, waiting: [], waiting_hidden: 0, unusual: [], rented: null, groups: groups.map((one) => ({ held: [], limits: [], runs: [], given: 0, cores: 8, processors: 12, ceiling: 8, mode: null, computers: [{ name: one.name, state: 'free', since: null, gpu: null }], hidden: { jobs: 0, cores: 0, computers: 0 }, ...one })), ...more,
});
const HELD = { by: 'person', why: 'lunch', until: at('18:00'), on: null };
const PAUSED = { pause: { on: true, by: 'person', since: at('10:12'), until: at('18:00'), running: 3, reaches: { computers: 5, hidden: 1 } }, state: { is: 'paused', paused: { until: at('18:00') } } };
const says = async (words: readonly string[], evening: Evening = {}) => { const { exit, orders, screen } = await types(words, evening); return [exit, orders, screen.shown] as const; };

test('a pause says how long it lasts, what runs on, and how it ends', async () => {
  const form = formOf([{ name: 'Anvil', held: [HELD] }], PAUSED);
  assert.deepEqual(await says(['pause', '--until', '18:00', '--because', 'lunch'], { form }), [0, [{ do: 'pause', until: onDay('18:00'), because: 'lunch' }],
    'all work is paused until 18:00 ("lunch"): no new job begins on any of the 5 computers, and the 3 jobs that run go on to their end. It ends earlier with: lease go on\n']);
  assert.deepEqual(await says(['pause'], { mine: LONE, form: formOf([{ name: 'here' }], { pause: { on: true, running: 0, reaches: { computers: 1, hidden: 0 } } }) }), [0, [{ do: 'pause', until: null, because: null }], 'all work is paused: no new job begins. It ends with: lease go on\n']);
});
test('said once more without an end, a pause and a mode say which end stays and how to change it', async () => {
  const form = formOf([{ name: 'Anvil', held: [HELD] }], PAUSED);
  assert.equal((await says(['pause'], { form }))[2], 'all work is paused already, until 18:00 ("lunch"). To change the end: lease pause --until <hour>\n');
  const endless = formOf([{ name: 'Anvil', held: [{ ...HELD, until: null }] }], { pause: { ...PAUSED.pause, until: null, running: 0 }, state: { is: 'paused', paused: { until: null } } });
  assert.equal((await says(['pause'], { form: endless }))[2], 'all work is paused ("lunch"): no new job begins on any of the 5 computers. It ends with: lease go on\n');
  const full = formOf([{ name: 'Anvil', mode: { is: 'full', by: 'person', since: at('10:12'), until: at('18:00') }, ceiling: 11 }]);
  assert.equal((await says(['full', 'Anvil'], { form: full }))[2], 'Anvil is full already, until 18:00: jobs may use up to 11 of its 12 cores. To change the end: lease full "Anvil" --until <hour>\n');
});
test('an hour that is over today is that of tomorrow, and a day of the week begins at midnight', async () => {
  const until = async (word: string) => { const [, [order]] = await says(['full', 'Heron', '--until', word], { form: formOf([]) }); return order?.do === 'mode' && order.until; };
  const day = (days: number, hours = 0) => new Date(2027, 3, 14 + days, hours).getTime();
  assert.equal(await until('9'), day(1, 9));
  // The fourteenth is a Wednesday.
  assert.deepEqual([await until('saturday'), await until('Thursday'), await until('wednesday')], [day(3), day(1), day(7)]);
});
test('going on names what stays out by a word of its own', async () => {
  assert.deepEqual(await says(['go', 'on'], { form: formOf([{ name: 'Anvil' }]) }), [0, [{ do: 'go-on' }], 'work goes on\n']);
  assert.equal((await says(['go', 'on'], { form: formOf([{ name: 'Anvil', held: [HELD] }, { name: 'Heron' }]) }))[2], 'work goes on. Still out of the queue, by a word of its own: Anvil\n');
});
test('a mode says how many cores jobs may use and until when, and names all that share the processor', async () => {
  const full = { is: 'full', by: 'person', until: at('22:12'), since: at('10:12') };
  assert.deepEqual(await says(['full', 'Anvil'], { form: formOf([{ name: 'Anvil', mode: full, ceiling: 10 }]) }), [0, [{ do: 'mode', of: 'Anvil', is: 'full', until: null }], 'Anvil is full until 22:12: jobs may use up to 10 of its 12 cores\n']);
  const desk = { name: 'Desk', mode: { ...full, is: 'shared' }, computers: ['Heron', 'Skiff'].map((name) => ({ name })) };
  assert.equal((await says(['shared', 'Skiff', '--until', '22:12'], { order: { whom: [nameOf('Heron'), nameOf('Skiff')] }, form: formOf([desk]) }))[2], 'Heron and Skiff are shared until 22:12: jobs may use up to 8 of the 12 cores of the processor that they share\n');
  assert.deepEqual(await says(['full', 'Anvil', '--end'], { form: formOf([{ name: 'Anvil' }]) }), [0, [{ do: 'mode', of: 'Anvil', is: null, until: null }], 'Anvil is as the settings say again: jobs may use up to 8 of its 12 cores\n']);
});
const LED = { project: 'brook/harbour', by: 'person', typed_on: 'Heron', since: at('10:12'), until: at('12:12') };
const order = (more: object = {}) => ({ do: 'project-first', project: 'brook/harbour', until: null, ends: false, lies_here: false, ...more });
test('a project that goes first says until when, whose place it takes, whether any of its jobs waits, and how it ends', async () => {
  const words = ['first', '--project', 'brook/harbour'];
  const tail = 'its jobs have their turn before those of all other projects, and only after landings and jobs that have waited for long';
  const ends = 'It ends earlier with: lease first --project "brook/harbour" --end\n';
  const form = formOf([], { may_steer: true, first: LED });
  assert.deepEqual(await says(words, { form }), [0, [order()], `brook/harbour goes first until 12:12: ${tail}. None of its jobs waits now. ${ends}`]);
  const waiting = formOf([], { may_steer: true, first: LED, waiting: [{ project: 'brook/harbour' }] });
  assert.equal((await says(words, { form: waiting, order: { whom: [], instead: nameOf('brook/tidebook') } }))[2], `brook/harbour goes first until 12:12: ${tail}. It takes the place of brook/tidebook. ${ends}`);
  assert.equal((await says(words, { form: formOf([], { first: LED }), order: { whom: [], instead: null } }))[2], `brook/harbour goes first until 12:12: ${tail}. It takes the place of another project. ${ends}`, 'whoever may not see all is not told that none waits');
  const said = { ...LED, until: at('18:00') };
  assert.equal((await says(words, { form: formOf([], { first: said }) }))[2], 'brook/harbour goes first already, until 18:00. To change the end: lease first --project "brook/harbour" --until <hour>\n');
  assert.deepEqual(await says([...words, '--end'], { form: formOf([]) }), [0, [order({ ends: true })], 'brook/harbour does not go first any more\n']);
  assert.deepEqual((await says(['first', '--project', 'brook/tidebook', '--until', '18:00'], { form }))[1], [order({ project: 'brook/tidebook', until: onDay('18:00'), lies_here: true })], 'it is typed in the folder of that project');
  assert.deepEqual(await says(words, { order: { refused: 'may-not-steer' } }), [1, [order()], 'lease: a computer says this only for a project whose code lies on it. Type it in the folder of brook/harbour, or on the computer that keeps the queue. Nothing changed\n']);
  assert.equal((await types([...words, '--json'], { order: { refused: 'may-not-steer' } })).screen.out, '{"form":1,"refused":"may-not-steer"}\n');
  assert.deepEqual(JSON.parse((await types([...words, '--json'], { form })).screen.out).first, LED);
});
test('lease status says which project goes first, and no name to whoever may not see it', async () => {
  const shows = async (first: object, ...more: readonly string[]) => (await types(['status', ...more], { form: formOf([{ name: 'Anvil' }], { first }) })).screen.out;
  assert.match(await shows(LED), /^first: brook\/harbour until 12:12$/m);
  assert.match(await shows(LED, '--all'), /^first: brook\/harbour until 12:12, said on Heron at 10:12$/m);
  assert.match(await shows({ ...LED, project: null, typed_on: null }, '--all'), /^first: another project until 12:12, said at 10:12$/m);
});
const OFF = { project: 'brook/harbour', on: 'Anvil', by: 'person', typed_on: 'Heron', why: 'harbour release', since: at('10:12'), until: at('18:00') };
const AVOID = ['avoid', 'Anvil', '--project', 'brook/harbour'];
const WORDS = [...AVOID, '--until', '18:00', '--because', 'harbour release'];
const avoids = (more: object = {}) => ({ do: 'avoid', of: 'Anvil', project: 'brook/harbour', until: onDay('18:00'), because: 'harbour release', anyway: false, lies_here: false, ...more });
test('a project that keeps off a computer says until when, what still runs there and how it ends', async () => {
  const run = { project: 'brook/harbour', on: 'Anvil' };
  const ends = 'It ends earlier with: lease avoid "Anvil" --project "brook/harbour" --end\n';
  assert.deepEqual(await says(WORDS, { form: formOf([{ name: 'Anvil', runs: [] } as never], { avoids: [OFF] }) }), [0, [avoids()], `brook/harbour keeps off Anvil until 18:00 ("harbour release"): no job of it begins there. ${ends}`]);
  assert.equal((await says(WORDS, { form: formOf([{ name: 'Anvil', runs: [run, run, { ...run, project: 'brook/other' }] } as never], { avoids: [OFF] }) }))[2], `brook/harbour keeps off Anvil until 18:00 ("harbour release"): no job of it begins there, and the 2 that run there go on to their end. ${ends}`);
  assert.match((await says(WORDS, { form: formOf([{ name: 'Anvil', runs: [{ ...run, state: 'starts' }, { ...run, state: 'runs' }] } as never], { avoids: [OFF] }) }))[2], /, and the one that runs there goes on to its end\./, 'one that has not begun does not run');
  assert.deepEqual(await says([...AVOID, '--end'], { form: formOf([]) }), [0, [{ do: 'avoid-ends', of: 'Anvil', project: 'brook/harbour', lies_here: false }], 'brook/harbour does not keep off Anvil any more\n']);
  assert.deepEqual((await says([...WORDS, '--anyway'], { form: formOf([]) }))[1], [avoids({ anyway: true })]);
});
test('when no other computer could run its jobs, that is said before the word holds', async () => {
  const order = { refused: 'no-other-computer' } as const;
  assert.deepEqual(await says(WORDS, { order }), [1, [avoids()], 'lease: jobs of brook/harbour would then wait until 18:00, because no other computer that is there can run them. Nothing changed. To say it all the same, add --anyway\n']);
  assert.equal((await types([...WORDS, '--json'], { order })).screen.out, '{"form":1,"refused":"no-other-computer","can":"anyway"}\n');
  assert.match((await says(WORDS, { order: { refused: 'may-not-steer' } }))[2], /^lease: a computer says this only for a project whose code lies on it\./);
});
test('lease status says which project keeps off which computer, and only how many of those that it may not name', async () => {
  const shows = async (more: object, ...words: readonly string[]) => (await types(['status', ...words], { form: formOf([{ name: 'Anvil' }], more) })).screen.out;
  assert.match(await shows({ avoids: [OFF], avoids_hidden: 1 }), /^kept off: brook\/harbour keeps off Anvil until 18:00 \("harbour release"\)\nkept off: 1 more project keeps off a computer, without a name here$/m);
  assert.match(await shows({ avoids: [OFF], avoids_hidden: 2 }, '--all'), /^kept off: brook\/harbour keeps off Anvil until 18:00 \("harbour release"\), said on Heron at 10:12\nkept off: 2 more projects keep off a computer, without a name here$/m);
  const waits = { number: 418, project: 'brook/harbour', title: null, typed_on: 'Heron', since: at('10:12'), why: 'nobody-takes-work', on: null, ahead: 0, not_rented: null, starts_about: null, system: 'any', gpu: false, landing: false, reasons: [{ on: 'Anvil', why: 'kept-off', program: null, until: at('18:00'), because: 'harbour release' }] };
  assert.match(await shows({ waiting: [waits] }, '--all'), /Anvil takes no job of its project until 18:00 \("harbour release"\)/);
});
test('a refusal is a sentence for a person, and a code for a program', async () => {
  const refused = async (words: readonly string[], order: NonNullable<Evening['order']>) => { const { exit, screen } = await types(words, { order }); return [exit, screen.out, screen.err]; };
  assert.deepEqual(await refused(['pause'], { refused: 'may-not-steer' }), [1, '', 'lease: only somebody at the computer that keeps the queue can say this. Type it there. Nothing changed\n']);
  assert.deepEqual(await refused(['full', 'Anvil'], { refused: 'gives-no-cores' }), [1, '', 'lease: that computer runs one job at a time and gives no cores, so there is nothing to raise. Nothing changed\n']);
  const codes = [['may-not-steer', 'may-not-steer'], ['connection-ended', 'connection-ended'], ['unknown-computer', 'unknown-group'], ['gives-no-cores', 'unknown-group'], ['not-kept', 'connection-ended']] as const;
  for (const [refusal, code] of codes) assert.deepEqual(await refused(['full', 'Anvil', '--json'], { refused: refusal }), [1, `${JSON.stringify({ form: 1, refused: code })}\n`, ''], refusal);
  for (const order of ['no answer', 'never'] as const) assert.deepEqual(await refused(['pause', '--json'], order), [1, '{"form":1,"refused":"connection-ended"}\n', ''], order);
});
test('a program gets the new state', async () => {
  const { exit, screen } = await types(['pause', '--json'], { form: formOf([{ name: 'Anvil', held: [HELD] }], PAUSED) });
  assert.deepEqual([exit, JSON.parse(screen.out).pause], [0, PAUSED.pause]);
  assert.deepEqual([(await types(['go', 'on', '--json'], { form: 'no answer' })).screen.out], ['{"form":1}\n'], 'it is done, and only the state is missing');
});
const OFFS = 'lease avoid "<computer>" --project "<project>" --until <18:00 or saturday> --because "<why>" [--anyway], or the same with --end in place of all behind the project';
const FIRST = 'lease first --project "<project>" [--until <18:00 or saturday>|--end]';
test('words that do not fit are said, and nothing is asked', async () => {
  for (const [words, usage] of [
    [['pause', '--until', 'soon'], 'lease pause [--until 18:00] [--because "<why>"]'], [['pause', 'Anvil'], 'lease pause [--until 18:00] [--because "<why>"]'], [['go'], 'lease go on'], [['go', 'on', 'now'], 'lease go on'],
    [['full'], 'lease full "<computer>" [--until <18:00 or saturday>|--end]'], [['first', '--project', 'brook/a', '--end', '--until', '9'], FIRST], [['first', '--until', '9'], FIRST], [['avoid', '--project', 'brook/a', '--until', '9', '--because', 'x'], OFFS], [['avoid', 'Anvil', '--project', 'brook/a', '--until', '9'], OFFS], [['avoid', 'Anvil', '--project', 'brook/a', '--end', '--because', 'x'], OFFS], [['shared', 'Anvil', '--end', '--until', '9'], 'lease shared "<computer>" [--until <18:00 or saturday>|--end]'],
  ] as const) assert.deepEqual(await says(words), [2, [], `lease: ${usage}. Nothing ran\n`], words.join(' '));
});
test('lease status says the pause once, and each mode with its end', async () => {
  const mode = { is: 'full', by: 'person', until: at('18:00'), since: at('10:12') };
  const form = formOf([{ name: 'Anvil', held: [HELD, { ...HELD, until: null, why: null, on: ['Anvil'] }], mode }, { name: 'Heron', held: [HELD] }], PAUSED);
  const [short, whole] = [(await types(['status'], { form })).screen.out, (await types(['status', '--all'], { form })).screen.out];
  assert.match(short, /^paused: no new job begins on any computer until 18:00 \("lunch"\)\. It ends with: lease go on\n/);
  assert.match(short, /\nAnvil is out of the queue · Anvil is full until 18:00\n/);
  assert.match(whole, /^paused: .*\nwaiting: nothing\nAnvil cpu: Anvil out of the queue and full until 18:00\nHeron cpu: free/);
});
test('whoever may not end the pause reads of it too, without its reason, also when something is broken', async () => {
  const held = [{ ...HELD, why: null }];
  const form = formOf([{ name: 'Anvil', held }, { name: 'Heron', held }], { state: { is: 'broken', paused: { until: at('18:00') } } });
  for (const words of [['status'], ['status', '--all']]) {
    const { out } = (await types(words, { form })).screen;
    assert.match(out, /^paused: no new job begins on any computer until 18:00\n/);
    assert.doesNotMatch(out, /out of the queue/);
  }
});
