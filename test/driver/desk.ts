// The queue without a connection: whoever asks calls its answers, and each computer says what the test wants it to say.
import type { Facts, There } from '../../src/line/offers.ts';
import type { Name } from '../../src/shared/domain/texts.ts';
import { asksOf, forQueue, type Ended, type HandIn, type Look, type ToComputer } from '../../src/talk/offers.ts';
import { inventedClock } from '../../sim/things/clock.ts';
import { passes } from '../../sim/things/passing.ts';
import { placeForQueue } from '../../sim/things/queue.ts';
import { inPieces } from '../../sim/things/talking.ts';
import { ANVIL, HERON } from '../../sim/worlds/two-computers.ts';
import type { Status } from '../../src/telling/offers.ts';
import { FACTS, LAPTOP, read, text } from './way.ts';

export type Start = Extract<ToComputer, { tell: 'start' }>;
export const CODE = text('some code');

/** Whoever is `silent` has not spoken yet, until a test takes it out of `quiet`. */
export async function desk({ self = null, computers = [[HERON, LAPTOP], [ANVIL, FACTS]], tuning, real, silent = [], service, hands = (job) => job }: { /** What is done with a job on its way into the queue. */ readonly hands?: (job: ReturnType<typeof forQueue>) => ReturnType<typeof forQueue>; /** Another renting service than the one that answers at once. */ readonly service?: (now: () => number) => NonNullable<NonNullable<Parameters<typeof placeForQueue>[1]>['service']>; readonly real?: NonNullable<Parameters<typeof placeForQueue>[1]>['real']; readonly silent?: readonly Name[]; readonly self?: Name | null; readonly computers?: readonly (readonly [Name, Facts])[]; readonly tuning?: string } = {}) {
  const clock = inventedClock();
  const facts = new Map(computers);
  const there = new Map<Name, There[]>(computers.map(([name]) => [name, []]));
  const place = placeForQueue(clock, { expects: [...facts.keys()], self, ...real && { real }, ...service && { service: service(clock.now) } });
  if (tuning) place.tunes(tuning);
  const stirred: (readonly [Name, 'tells' | 'output'])[] = [];
  const quiet = new Set<Name>(silent);
  let held = await place.holds((of, what) => stirred.push([of, what]));
  const one = {
    clock, place, stirred, facts, there, quiet,
    get asks() { return held.answers; },
    says: (of: Name, more: Partial<Look> = {}) => held.answers.said(of, { facts: facts.get(of) ?? FACTS, there: there.get(of) ?? [], open: null, highest: 0, knows: [], changes: null, had: null, meanwhile: [], ended: [], ...more }),
    async speak() { for (const who of facts.keys()) if (!quiet.has(who)) await one.says(who); },
    /** All computers speak, and the queue looks at the time, at once after so many milliseconds. */
    async later(ms: number) { await passes(clock, ms); await one.speak(); return held.tick(); },
    async tells(of: Name) { const all = await held.answers.standing(of); if ('refused' in all) throw new Error(all.refused); return all; },
    /** Hands a job in with its code, and says what the queue has answered. */
    async types(of: Name, job: HandIn, code: Uint8Array | null = CODE) {
      const kept = await held.answers.handIn(of, hands(forQueue(job, asksOf(job, of, clock.now(), null))));
      if (code && !('refused' in kept)) for (const what of kept.wants) await held.answers.codeUp(of, { mark: job.mark, what }, inPieces(code));
      return kept;
    },
    /** Begins whatever it was told to start. */
    async begins(of: Name): Promise<readonly Start[]> {
      const starts = (await one.tells(of)).filter((tell) => tell.tell === 'start');
      for (const { run, mark, cores } of starts) if (!there.get(of)?.some((its) => its.run === run)) there.get(of)?.push({ run, mark, begun: true, cores, alone: false, gpu: false, most_seconds: 1_800, core_seconds: null, memory_mb: null });
      await one.says(of);
      return starts;
    },
    async prints(of: Name, { mark, run }: Pick<Start, 'mark' | 'run'>, some: string, at = 0) { return held.answers.outputUp(of, { mark, run, from: 'out', at }, text(some)); },
    async ends(of: Name, { run }: Pick<Start, 'run'>, printed = 0, more: Partial<Ended> = {}) {
      const left = there.get(of)?.filter((its) => its.run !== run) ?? [];
      const said = await one.says(of, { there: left, ended: [{ run, end: { how: 'ran', exit: 0 }, used: null, printed, files: null, ...more }] });
      if (said === 'kept') there.set(of, left);
      return said;
    },
    async status(of: Name): Promise<Status> { const said = await held.answers.status(of); if ('refused' in said) throw new Error(said.refused); return JSON.parse(read(said.form)); },
    async report(of: Name): Promise<readonly Record<string, unknown>[]> { const said = await held.answers.report(of, 0); if ('refused' in said) throw new Error(said.refused); return read(said.form).split('\n').filter(Boolean).map((line) => JSON.parse(line)); },
    /** The program goes, and the next one begins on what it has kept. */
    async again() { await held.close(); held = await place.holds((of, what) => stirred.push([of, what])); },
    tick: () => held.tick(),
  };
  await one.speak();
  return one;
}
