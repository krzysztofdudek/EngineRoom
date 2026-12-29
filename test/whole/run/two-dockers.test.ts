// The same commands on the invented Docker and on a real one that is thrown away. After each of them everybody looks what is there,
// so the invented one cannot be wrong in the same way as the code that it judges.
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { dockerOf } from '../../../sim/ports/run/docker.ts';
import type { Hands } from '../../../sim/things/dock.ts';
import { dockerOn } from '../../../src/run/adapters/docker/linux.ts';
import { invented, NO_DOCKER, onThis, throwaway, type Computer, type Job } from '../../driver/docks.ts';
import { NOT_REAL } from '../../driver/real.ts';

type Kind = 'networks' | 'volumes';
/** Whoever types it is a run, or `others` past every door. */
type Command =
  | readonly ['begins', run: string, place: string] | readonly ['ends' | 'is-killed', run: string] | readonly ['forgets', copy: string]
  | readonly ['makes', who: string, called: string, more?: { readonly develops?: string; readonly tmp?: string; readonly volume?: string; readonly network?: string; readonly joins?: string; readonly image?: string }]
  | readonly ['removes' | 'starts' | 'stops', who: string, called: string] | readonly ['adds' | 'drops', who: string, kind: Kind, name: string] | readonly ['saves', who: string, called: string, image: string] | readonly ['builds', who: string, image: string];
const OTHERS = 'others';
const PERSON = 'person';

/** Types them one after another, and writes down what each has brought and what everybody sees then. */
async function typed(at: Computer, commands: readonly Command[]): Promise<readonly string[]> {
  const live = new Map<string, { readonly job: Job; readonly hands: Hands }>();
  const placeOf = (place: string) => place === PERSON ? at.folder(PERSON) : at.copy(place);
  const handsOf = (who: string) => who === OTHERS ? at.others : live.get(who)?.hands as Hands;
  async function does(command: Command): Promise<string> {
    const [verb, who] = command;
    switch (verb) {
      case 'begins': {
        const job = await at.job(who, command[2] === PERSON ? { folder: placeOf(PERSON) } : { copy: command[2] });
        live.set(who, { job, hands: await job.opens() });
        return 'open';
      }
      case 'ends': case 'is-killed': {
        const { job } = live.get(who) as { readonly job: Job };
        const how = verb === 'ends' ? await job.docker.clear() : 'killed';
        await job.drops();
        live.delete(who);
        return how;
      }
      case 'forgets': {
        // Whoever lays a new copy asks for it, and that is a job as well.
        const job = await at.job('f0', { copy: 'c9' });
        const how = await job.docker.forget(at.copy(who));
        await job.drops();
        return how;
      }
      case 'makes': {
        const { develops, tmp, ...more } = command[3] ?? {};
        return handsOf(who).makes({ called: command[2], ...more, ...develops !== undefined && { develops: placeOf(develops) }, ...tmp !== undefined && { folder: live.get(tmp)?.job.at.tmp as string } });
      }
      case 'removes': return handsOf(who).removes(command[2]);
      case 'starts': return handsOf(who).begins(command[2]);
      case 'stops': return handsOf(who).stops(command[2]);
      case 'adds': return handsOf(who).adds(command[2], command[3]);
      case 'drops': return handsOf(who).drops(command[2], command[3]);
      case 'saves': return handsOf(who).saves(command[2], command[3]);
      case 'builds': return handsOf(who).builds(command[2]);
    }
  }
  const lines: string[] = [];
  for (const command of commands) {
    const how = await does(command);
    const seen = await Promise.all([[OTHERS, at.others] as const, ...[...live].map(([run, { hands }]) => [run, hands] as const)].map(async ([who, hands]) => `${who}: ${(await hands.sees()).join(', ')}`));
    lines.push([`${JSON.stringify(command)} ${how}`, ...seen].join('\n  '));
  }
  return lines;
}

/** Commands of a few people who know only few names, so that they often mean the same thing. The same seed gives the same ones. */
function madeUp(seed: number, count: number): readonly Command[] {
  let state = seed;
  const next = (below: number) => { state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0; return (state >>> 16) % below; };
  const one = <T>(...all: readonly T[]): T => all[next(all.length)] as T;
  const maybe = <T extends object>(times: number, some: () => T): T | object => next(times) ? {} : some();
  const live = new Map<string, string>();
  const commands: Command[] = [];
  let runs = 0;
  while (commands.length < count) {
    const free = ['c1', 'c2', PERSON].filter((place) => place === PERSON || ![...live.values()].includes(place));
    const who = one(OTHERS, ...live.keys(), ...live.keys());
    const [called, network, volume, kind] = [one('w1', 'w2', 'w3', 'w4'), one('n1', 'n2'), one('v1', 'v2', 'v3'), one<Kind>('networks', 'volumes')];
    const what = next(25);
    if (what < 3 && live.size < 3) { const [run, place] = [`r${runs += 1}`, one(...free)]; live.set(run, place); commands.push(['begins', run, place]); }
    else if (what < 5 && live.size) { const run = one(...live.keys()); live.delete(run); commands.push([one('ends', 'ends', 'is-killed'), run]); }
    else if (what === 5 && free.length > 1) commands.push(['forgets', free[0] as string]);
    else if (what < 14) commands.push(['makes', who, called, {
      ...maybe(3, () => ({ develops: who === OTHERS ? one('c1', 'c2', PERSON) : live.get(who) as string })), ...who === OTHERS && live.size ? maybe(3, () => ({ tmp: one(...live.keys()) })) : {},
      ...maybe(2, () => ({ volume })), ...maybe(3, () => ({ network })), ...maybe(5, () => ({ joins: one('w1', 'w2', 'w3', 'w4') })), ...maybe(6, () => ({ image: one('i1', 'i2') })),
    }]);
    else if (what < 18) commands.push([one('removes', 'starts', 'stops'), who, called]);
    else if (what < 22) commands.push([one('adds', 'drops'), who, kind, kind === 'networks' ? network : volume]);
    else if (what < 24) commands.push(['saves', who, called, one('i1', 'i2')]);
    else commands.push(['builds', who, one('i1', 'i2')]);
  }
  return commands;
}

/** Two jobs at once, then the second job of one copy beside that of a person, and one that is killed. */
const USUAL: readonly Command[] = [
  ['makes', OTHERS, 'theirs', { volume: 'v1', network: 'n1' }], ['makes', OTHERS, 'project', { develops: PERSON, volume: 'v2' }],
  ['begins', 'a1', 'c1'], ['begins', 'b1', 'c2'],
  ['makes', 'a1', 'dev', { develops: 'c1', volume: 'v3', network: 'n2' }], ['makes', 'a1', 'web', { joins: 'dev' }], ['makes', 'b1', 'dev', { develops: 'c2' }], ['makes', 'b1', 'dev2', { develops: 'c2', volume: 'v3' }], ['makes', 'b1', 'dev2', { develops: 'c2', volume: 'v4' }],
  ['removes', 'b1', 'web'], ['stops', 'b1', 'theirs'], ['makes', 'b1', 'thief', { joins: 'web' }], ['makes', 'b1', 'thief', { network: 'n1' }], ['drops', 'b1', 'volumes', 'v3'], ['drops', 'a1', 'volumes', 'v3'],
  ['saves', 'b1', 'dev', 'i1'], ['saves', 'a1', 'dev', 'i1'], ['makes', OTHERS, 'saved', { image: 'i1' }], ['adds', 'a1', 'volumes', 'v5'], ['adds', 'b1', 'volumes', 'v5'], ['adds', 'a1', 'networks', 'n3'],
  ['builds', 'a1', 'i2'], ['makes', 'a1', 'built', { develops: 'c1', image: 'i2' }], ['builds', OTHERS, 'i2'],
  ['ends', 'a1'], ['begins', 'a2', 'c1'], ['starts', 'a2', 'built'], ['starts', 'a2', 'dev'], ['makes', 'a2', 'web', { volume: 'v3' }], ['begins', 'p1', PERSON], ['starts', 'p1', 'project'], ['removes', 'p1', 'project'], ['makes', 'p1', 'web2', { joins: 'project' }], ['makes', 'p1', 'left', { volume: 'v6' }], ['adds', 'p1', 'volumes', 'v7'],
  ['ends', 'b1'], ['is-killed', 'p1'], ['makes', OTHERS, 'hidden', { tmp: 'a2' }], ['removes', 'a2', 'dev'], ['begins', 'b2', 'c2'], ['ends', 'b2'], ['makes', 'a2', 'dev', { develops: 'c1', volume: 'v3' }], ['is-killed', 'a2'],
  ['begins', 'b3', 'c2'], ['ends', 'b3'], ['begins', 'a3', 'c1'], ['ends', 'a3'], ['forgets', 'c1'], ['forgets', 'c2'],
];

/** The same without those of which nobody can say what a real one does. */
async function sureOf(commands: readonly Command[]): Promise<readonly Command[]> {
  const lines = await typed(invented(dockerOf), commands);
  return commands.filter((_, at) => !lines[at]?.startsWith(`${JSON.stringify(commands[at])} unsure`));
}

async function compares(t: TestContext, all: readonly Command[]) {
  const commands = await sureOf(all);
  const own = await throwaway(true);
  const real = await onThis(t, own, dockerOn);
  t.after(() => own.ends());
  const [here, there] = [await typed(invented(dockerOf), commands), await typed(real, commands)];
  const at = here.findIndex((line, at) => line !== there[at]);
  if (at >= 0) assert.equal(here[at], there[at], `after ${here.slice(Math.max(0, at - 12), at).join('\n')}`);
}

const skip = NOT_REAL || NO_DOCKER;
test('real two dockers: two jobs at once, a second job of one copy and one that is killed leave the same in both', { skip }, (t) => compares(t, USUAL));
test('real two dockers: commands that nobody has thought of do the same in both', { skip }, async (t) => {
  // Seeds in which rare things meet: images saved past the door or built again, networks that are gone, folders taken over.
  await Promise.all([2127, 2282, 2429, 2462].map((seed) => compares(t, madeUp(seed, 100))));
});
