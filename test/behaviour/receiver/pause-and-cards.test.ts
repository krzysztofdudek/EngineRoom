// Of a pause the queue hears the words and the name only when the cards of the computer let its jobs go elsewhere, and they can change at any time.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { name } from '../../../sim/worlds/two-computers.ts';
import { two } from '../../driver/two.ts';
import { CLIENT, OWN } from '../../driver/typing.ts';

const { heavy_on: _, ...SILENT } = CLIENT as typeof CLIENT & { readonly heavy_on?: unknown };
const GOES = { ...CLIENT, heavy_on: ['Heron', 'Anvil'] };
const LIES = JSON.stringify({ form: 1, cores: 8, server: { address: 'kettle.example.com:4600' } });
const [AS, BECAUSE] = [name('spy-as'), name('spy-because')];
async function world(...first: readonly (object | string)[]) {
  const cards: string[] = [];
  const lays = (...all: readonly (object | string)[]) => { cards.splice(0, cards.length, ...all.map((one) => typeof one === 'string' ? one : JSON.stringify(one))); };
  lays(...first);
  const { clock, place, heron } = await two({ heron: { lies: () => LIES, cards, suffers: 'loss' } });
  await passes(clock, 5_000);
  const ofQueue = () => JSON.parse(place.state.rows.get('computer Heron') ?? '') as { readonly facts: { readonly areas: readonly string[] }; readonly outs: readonly { readonly as: string; readonly because: string }[] };
  return {
    clock, heron, lays, areas: () => ofQueue().facts.areas, outs: () => ofQueue().outs.map(({ as, because }) => [as, because]), said: () => [...place.state.rows].join(),
    out: () => passing(clock, heron.command.order({ do: 'out', of: null, until: null, as: AS, because: BECAUSE })),
    ends: () => passing(clock, heron.command.order({ do: 'in', of: null, as: AS })),
  };
}

test('in doubt the words of a pause stay on the computer, and with them the name of whoever began it', async () => {
  for (const [what, cards, tells] of [
    ['lets jobs go', [GOES], true], ['two let jobs go', [GOES, { ...OWN, heavy_on: ['Anvil'] }], true], ['names no computer', [SILENT], false], ['names only this one', [{ ...CLIENT, heavy_on: ['Heron'] }], false], ['no card', [], false], ['a broken one', ['{'], false], ['a broken one beside a good one', [GOES, '{'], false],
    ['two that name none', [SILENT, { ...OWN, heavy_on: undefined }], false], ['one of two stays at home', [GOES, { ...OWN, heavy_on: ['Heron'] }], false], ['keeps all its code', [{ ...GOES, stays: ['*'] }], false], ['nobody can read what it keeps', [{ ...GOES, stays: 5 }], false],
  ] as const) {
    const { out, outs, said } = await world(...cards);
    await out();
    assert.equal(outs().length, 1, what);
    assert.equal(/spy-/.test(said()), tells, `${what}: ${outs()}`);
  }
});

test('an area that keeps all its code is not named, also when its card names another computer', async () => {
  const { areas } = await world({ ...GOES, stays: ['*'] });
  assert.match(areas().join(), /^unnamed-[0-9a-z]{20}$/);
});

test('a card that changes counts without a new start, for the area and for the next pause', async () => {
  for (const [before, after] of [[[GOES], [SILENT]], [[], [SILENT]], [[SILENT], [GOES]]] as const) {
    const { clock, lays, areas, out, said, outs } = await world(...before);
    lays(...after);
    const isTold = after[0] === GOES;
    await out();
    assert.deepEqual([outs().length, /spy-/.test(said())], [1, isTold]);
    await passes(clock, 60_000);
    assert.deepEqual(areas().map((one) => one.replace(/^unnamed-.*/, 'a mark')), [isTold ? CLIENT.name : 'a mark']);
  }
});

test('a program ends its pause whatever the cards say by then, and can begin another one at once', async () => {
  for (const [before, after] of [[[GOES], [SILENT]], [[SILENT], [GOES]], [[], [GOES]], [[GOES], []]] as const) for (const isAnew of [false, true]) {
    const said = JSON.stringify([before.length, after.length, isAnew]);
    const { clock, heron, lays, out, ends, outs } = await world(...before);
    await out();
    lays(...after);
    if (isAnew) heron.receivers.at(-1)?.end();
    await passes(clock, 30_000);
    // Without an end it begins under its other name too, and both are its own.
    if (isAnew) { await out(); assert.equal(outs().length, 2, said); }
    assert.equal(await ends(), 'done', said);
    assert.deepEqual(outs(), [], said);
    assert.deepEqual([await out(), outs().length], ['done', 1], said);
  }
});

test('a pause that an earlier version has told by its name ends too', async () => {
  const { clock, heron, lays, out, ends, outs } = await world(GOES);
  await out();
  heron.receivers.at(-1)?.end();
  const rows = heron.state.rows as Map<string, string>;
  assert.ok(rows.delete('beside unnamed'));
  lays(SILENT);
  await passes(clock, 30_000);
  await ends();
  assert.deepEqual(outs(), []);
});

test('a name that the queue knew of a pause that is over is not told again', async () => {
  const { clock, lays, out, ends, said } = await world(GOES);
  await out();
  assert.ok(said().includes(AS));
  await ends();
  assert.ok(!/spy-/.test(said()));
  lays(SILENT);
  await passes(clock, 30_000);
  await out();
  await ends();
  assert.ok(!/spy-/.test(said()), said());
});
