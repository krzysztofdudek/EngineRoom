// What `computers.json` says of a computer as a whole goes before what the computer says of itself: inside which other one it runs, and whether it is the last one.
import type { Name } from '../../shared/domain/texts.ts';
import type { Computer, Facts, Group } from './computer.ts';
import type { Handed } from './job.ts';
import { isRentedName } from './rents.ts';
import type { Places, Settings } from './tuning.ts';

type Known = readonly Pick<Computer, 'name' | 'facts'>[];
/** The group of all that run inside `head`, and of that one. As long as one of them itself still tells of one with it at its head, the name and the cores of that hold. */
function groupOf(head: Name, name: Name, own: Facts, all: Known): Group {
  const tells = ({ group }: Facts) => group?.alone === head && !group.placed;
  if (own.group && tells(own)) return own.group;
  const told = all.find(({ facts }) => tells(facts))?.facts.group;
  const around = name === head ? own : all.find((one) => one.name === head)?.facts ?? own;
  return { ...told ?? { name: head, cores: around.processors, alone: head }, placed: true };
}
export function placedFacts(name: Name, facts: Facts, all: Known, { places, computers }: Settings): Facts {
  const last = computers.get(name)?.last ?? facts.last;
  const head = places?.inside.get(name) ?? (places && [...places.inside.values()].includes(name) ? name : undefined);
  const group = head === undefined ? facts.group : groupOf(head, name, facts, all);
  const isSame = group === facts.group || (group !== null && facts.group !== null && group.name === facts.group.name && group.cores === facts.group.cores && group.alone === facts.group.alone && group.placed === facts.group.placed);
  return isSame && last === facts.last ? facts : { ...facts, group: isSame ? facts.group : group, last };
}
/** The same computers when nothing of it is new, so that whoever compares two moments sees that they are equal. */
export function placed<All extends { readonly computers: readonly Computer[] }>(line: All, settings: Settings): All {
  if (!settings.places?.inside.size && settings.computers.size === 0) return line;
  let isNew = false;
  const computers = line.computers.map((one) => { const facts = placedFacts(one.name, one.facts, line.computers, settings); if (facts === one.facts) return one; isNew = true; return { ...one, facts }; });
  return isNew ? { ...line, computers } : line;
}
/** Since when nothing may begin there, because what is said of it is wrong. */
export const shutSince = ({ places }: Settings, name: Name): number | null => !places ? null : places.all_shut ?? (places.shut.size === 0 ? null : places.shut.get(name) ?? (isRentedName(name) ? rentedShut(places) : null));
/** The same of the rented ones, which have one entry together. */
export const rentedShut = (places: Places | undefined): number | null => places?.all_shut ?? (places?.rented != null ? places.shut.get(places.rented) ?? null : null);
/** It works for some areas alone, and code of this job is of another one. Asked for each job and computer at every decision, so a file that says none of it costs nothing. */
export function isForOthers({ places }: Settings, name: Name, { area, known_as, also }: Handed): boolean {
  const those = places?.only_for.get(name);
  return those !== undefined && [area ?? known_as?.area ?? null, ...also ?? []].some((one) => one === null || !those.includes(one));
}
