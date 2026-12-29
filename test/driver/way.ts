// The queue with Heron, where Alice types, and Anvil, which runs what others typed.
import { NOTHING_KNOWN, type Facts } from '../../src/line/offers.ts';
import { isFileName, isMark } from '../../src/shared/domain/texts.ts';
import type { HandIn } from '../../src/talk/offers.ts';
import { given } from '../../sim/worlds/one-job.ts';
import { ANVIL, HANDED, HERON, KETTLE, name } from '../../sim/worlds/two-computers.ts';
import { inventedClock } from '../../sim/things/clock.ts';
import { chanceOf, piecesOf } from '../../sim/things/chance.ts';
import { placeForQueue, plainComputer, type Does } from '../../sim/things/queue.ts';
import type { Ways } from '../../sim/things/way.ts';

export const OWN = name('Own work');
export const FACTS: Facts = { ...NOTHING_KNOWN, cores: 8, processors: 12, docker: true, areas: [OWN], memory_mb: 32_000, memory_free_mb: 20_000, disk_free_mb: 200_000, programs: [{ name: name('node'), version: name('24.1') }] };
/** It runs nothing, so that whatever is typed there goes elsewhere. */
export const LAPTOP: Facts = { ...FACTS, cores: 0 };
export const text = (some: string) => new TextEncoder().encode(some);
export const read = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);
export const REPORT = [given(isFileName, 'report/all.txt'), text('all green')] as const;
export const DOES: Does = { steps: ['one\n', 2_000, 'two\n', 30_000, 'three\n'], files: [REPORT], exit: 0 };
/** The same job on other commits. */
export const on = (one: HandIn, code: Partial<NonNullable<HandIn['picture']>>): HandIn => ({ ...one, picture: one.picture && { ...one.picture, ...code } });
/** A job of Alice's that needs no packages of its own. */
export const job = (called: string, more: Partial<HandIn['found']> = {}, typed: Partial<HandIn['typed']> = {}): HandIn =>
  ({ ...HANDED, mark: given(isMark, called), typed: { ...HANDED.typed, ...typed }, found: { ...HANDED.found, remember: false, ...more }, picture: HANDED.picture && { ...HANDED.picture, packages: null, ...more.may_go && { may_go: more.may_go } } });

export async function begun({ ways = {}, does = DOES, seed, self = null, anvil = {} }: { ways?: { heron?: Ways; anvil?: Ways }; does?: Does; seed?: number; self?: typeof HERON | null; anvil?: Partial<Facts> } = {}) {
  const clock = inventedClock();
  const dice = seed === undefined ? undefined : chanceOf(seed);
  const place = placeForQueue(clock, { expects: [HERON, ANVIL], self, ...dice && { cut: piecesOf(dice) } });
  const queue = await place.begin();
  if (typeof queue === 'string') throw new Error(queue);
  const computer = (of: typeof HERON, facts: Facts, its?: Ways) => plainComputer(place, clock, of, { facts, does, ...its && { ways: its }, seed: of.length });
  return { clock, place, queue, heron: computer(HERON, LAPTOP, ways.heron), anvil: computer(ANVIL, { ...FACTS, ...anvil }, ways.anvil), more: (of: typeof KETTLE, facts: Facts) => computer(of, facts) };
}
