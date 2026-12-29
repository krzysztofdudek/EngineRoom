// The queue, Heron, where Alice types and nothing runs, and Anvil, which runs what others typed. On both the receiver that ships.
import { passing } from '../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../sim/things/receiving.ts';
import { inventedClock } from '../../sim/things/clock.ts';
import { chanceOf, piecesOf } from '../../sim/things/chance.ts';
import { isMark } from '../../src/shared/domain/texts.ts';
import { inventedNetwork } from '../../sim/ports/talk/wire.ts';
import { placeForQueue } from '../../sim/things/queue.ts';
import { byteAt } from '../../sim/things/bytes.ts';
import { given, PLAIN, type Script } from '../../sim/worlds/one-job.ts';
import { ANVIL, HANDED, HERON } from '../../sim/worlds/two-computers.ts';
import { job, OWN } from './way.ts';

export const COMPUTES: Computer['facts'] = { system: 'linux', arm: false, cores: 8, group: null, last: false, of_others: null, areas: [OWN] };
/** It runs nothing, so that whatever is typed there goes elsewhere. */
const LAPTOP: Computer['facts'] = { ...COMPUTES, cores: 0 };
/** A job without packages of its own, because nobody brings those yet. */
export const SCRIPT: Script = { ...PLAIN, packages: 0 };
/** The same as Alice types it. */
export const typed = (mark: string) => job(mark, { same: given(isMark, `s${mark}`), needs: { ...HANDED.found.needs, programs: [] }, job: { ...HANDED.found.job, bring: SCRIPT.job.bring } });
/** What lies where a file came home. */
export const packedOf = (script: Script, nth: number) => Array.from({ length: script.made[nth]?.packed ?? 0 }, (_, at) => byteAt(10 + nth, at)).join(' ');
export const printedBy = (script: Script) => `${script.prepares.prints}${script.steps.flatMap((step) => 'print' in step ? [step.text] : []).join('')}`;

export async function two({ script = SCRIPT, heron = {}, anvil = {}, seed }: { readonly script?: Script; readonly heron?: Partial<Computer>; readonly anvil?: Partial<Computer>; readonly seed?: number } = {}) {
  const clock = inventedClock();
  const dice = seed === undefined ? undefined : chanceOf(seed);
  const place = placeForQueue(clock, { expects: [HERON, ANVIL], ...dice && { cut: piecesOf(dice) } });
  const queue = await place.begin();
  if (typeof queue === 'string') throw new Error(queue);
  return { clock, place, queue, heron: computerIn(place, clock, HERON, { facts: LAPTOP, script, ...heron }), anvil: computerIn(place, clock, ANVIL, { facts: COMPUTES, script, ...anvil }) };
}

/** What the status says of a computer: how much of it work beside the jobs takes. */
export async function loadOf(clock: Parameters<typeof passing>[0], asks: { status(): Promise<unknown> }, name: string): Promise<number | null> {
  const said = await passing(clock, asks.status());
  if (typeof said !== 'object' || !said || !('form' in said)) throw new Error(JSON.stringify(said));
  const { groups } = JSON.parse(new TextDecoder().decode(said.form as Uint8Array)) as { readonly groups: readonly { readonly computers: readonly { readonly name: string; readonly load_percent: number | null }[] }[] };
  return groups.flatMap(({ computers }) => computers).find((one) => one.name === name)?.load_percent ?? null;
}
/** A computer that is in no queue knocks nowhere. */
export const networkless: Parameters<typeof computerIn>[0] = { net: inventedNetwork(inventedClock()) };
/** The jobs as the queue has kept them. */
export const its = (place: { readonly state: { readonly rows: ReadonlyMap<string, string> } }) => [...place.state.rows].filter(([name]) => name.startsWith('job ')).map(([, text]) => JSON.parse(text));
