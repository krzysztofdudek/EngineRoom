// Alice types a command, on whichever of her two computers a test gives her: her cards, her settings, and what became of it.
import assert from 'node:assert/strict';
import { chanceOf } from '../../sim/things/chance.ts';
import { keysFrom } from '../../sim/ports/shared/chance.ts';
import { given } from '../../sim/worlds/one-job.ts';
import { codeOf, type Around, type Code, type Here } from '../../src/code/offers.ts';
import type { Asked, Found, Picture, Refused, Stays } from '../../src/code/offers.ts';
import { isName } from '../../src/shared/domain/texts.ts';
import type { Computer, Lies } from './people.ts';

export const URL = 'git@example.com:brook/tidebook.git';
export const NOW = 1_792_000_000_000;
export const OWN = { area: 1, name: 'Own work', kind: 'own', recognise: { repositories: ['example.com/brook/*'] }, heavy_on: ['Anvil', 'Heron'] };
export const CLIENT = { area: 1, name: 'Osprey', kind: 'client', recognise: { repositories: ['example.com/osprey/*'] } };
export const SETTINGS = { form: 1, jobs: [{ command: 'npm test *', system: 'linux', prepare: 'npm ci', prepareAgainFor: ['package-lock.json'], keep: ['node_modules'], rent: true }] };
/** In two parts, so that no text here has the shape of a real one. */
export const KEY = `gh${'p_'}${'Ab3'.repeat(12)}`;

export const hereOf = (computer: Computer, more: Partial<Here> = {}): Here => ({ name: given(isName, 'Heron'), system: 'linux', several: false, gives_cores: true, home: computer.path(''), temporary: [computer.path('/tmp')], ...more });
/** A clock on which nothing ever comes to its time. */
export const STILL: Around['clock'] = { now: () => NOW, awake: () => NOW, ring: () => () => {} };
export type Typing = { readonly code: Code; readonly around: Around; at: { now: number } };
export function typing(computer: Computer, more: Partial<Here> = {}, swaps: Partial<Around> = {}): Typing {
  const at = { now: NOW };
  const around: Around = { folder: computer.folder, cards: computer.cards, clock: { now: () => at.now, awake: () => at.now, ring: () => () => {} }, chance: keysFrom(chanceOf(7)), here: hereOf(computer, more), ...swaps };
  return { around, code: codeOf(around), at };
}

export const lays = (computer: Computer, cards: Readonly<Record<string, unknown>>) => computer.puts(Object.fromEntries(Object.entries(cards).map(([name, card]) => [`config/areas/${name}.json`, typeof card === 'string' ? card : JSON.stringify(card)])));
/** A committed project of hers with a card and settings. */
export async function tidebook(computer: Computer, files: Lies = {}, cards: Readonly<Record<string, unknown>> = { own: OWN }): Promise<void> {
  await lays(computer, cards);
  await computer.repository('tidebook', { origin: URL });
  await computer.puts({ 'tidebook/lease.json': JSON.stringify(SETTINGS), 'tidebook/a.ts': 'a', ...Object.fromEntries(Object.entries(files).map(([name, text]) => [`tidebook/${name}`, text])) });
  await computer.commits('tidebook');
}

export async function finds({ code }: Typing, computer: Computer, words: readonly string[] = ['npm', 'test'], at = 'tidebook', asked: Asked = {}): Promise<Found> {
  const found = await code.find(computer.path(at), words, asked);
  assert.ok(!('refused' in found), JSON.stringify(found));
  return found;
}
export async function pictures(typed: Typing, computer: Computer, words?: readonly string[], at?: string): Promise<{ readonly found: Found; readonly picture: Picture }> {
  const found = await finds(typed, computer, words, at);
  const picture = await typed.code.picture(found);
  assert.ok(!('refused' in picture), JSON.stringify(picture));
  return { found, picture };
}
export async function bundled({ code }: Typing, picture: Picture, goes: 'here' | 'away' = 'away'): Promise<string> {
  const made = await code.bundle(picture, [], goes);
  assert.ok(!('refused' in made), JSON.stringify(made));
  assert.ok(made.bytes > 0);
  return made.file;
}
/** Nothing of it can be had for another computer, whatever is asked, and a worker on this one still gets it. */
export async function staysHome(typed: Typing, computer: Computer, words?: readonly string[], at?: string): Promise<Stays> {
  const { picture } = await pictures(typed, computer, words, at);
  assert.equal(picture.may_go, 'home');
  assert.deepEqual(await typed.code.bundle(picture, [], 'away'), { refused: 'stays' });
  await bundled(typed, picture, 'here');
  assert.ok(picture.stays);
  return picture.stays;
}
export async function refusal({ code }: Typing, computer: Computer, words: readonly string[] = ['npm', 'test'], at = 'tidebook', asked: Asked = {}): Promise<Refused> {
  const found = await code.find(computer.path(at), words, asked);
  if ('refused' in found) return found;
  const picture = await code.picture(found);
  assert.ok('refused' in picture, JSON.stringify(picture));
  return picture;
}
