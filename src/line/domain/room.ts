// How much of a processor jobs may have at a moment: whether somebody is there, and the mode that follows from it or that a person has said.
import { processorOf, type Mode, type ModeOf } from './by-hand.ts';
import type { Computer } from './computer.ts';
import type { Line, Moment } from './line.ts';
import type { Name } from '../../shared/domain/texts.ts';
import { isRentedName } from './rents.ts';
import { GIVES, of, on, PERSON_MINUTES, type Settings } from './tuning.ts';

/** Whether somebody is there. `unknown` counts as somebody, wherever it comes from. */
export type Person = 'yes' | 'no' | 'unknown';
export type Looked = { readonly line: Pick<Line, 'computers' | 'modes' | 'listens'>; readonly now: Moment; readonly settings: Settings };

export const isSilent = ({ line, now, settings }: Looked, computer: Computer) =>
  computer.facts.asleep || (computer.heard === null ? line.listens === null : now.awake - computer.heard > on(settings, computer.name).silentSeconds * 1000);
/** The one that stands for all that share its processor: nobody sits at a system inside it. */
export const headOf = (all: readonly Computer[]): Computer | undefined => all.find(({ name, facts }) => facts.group === null || facts.group.alone === name);

/** Whether somebody is at that processor, by the one that stands for it. */
export function personAt(looked: Looked, all: readonly Computer[]): Person {
  const head = headOf(all);
  if (!head) return 'unknown';
  const { person = PERSON_MINUTES } = of(looked.settings, head.name);
  if (person === 'never') return 'no';
  const { untouched_minutes: untouched } = head.facts;
  return head.heard === null || isSilent(looked, head) || untouched === null ? 'unknown' : untouched >= person ? 'no' : 'yes';
}
/** After so many minutes nobody is there, for the computer that says so itself: it then says no more than whether they have passed. 0: nobody ever asks. */
export function nobodyAfter(settings: Settings, name: Name): number {
  const { person = PERSON_MINUTES } = of(settings, name);
  return person === 'never' ? 0 : person;
}
/** `said`: the word of a person or a program, which goes before what is seen. */
export type InMode = { readonly is: Mode; readonly said: ModeOf | null; readonly person: Person };
export function modeOn(looked: Looked, all: readonly Computer[]): InMode {
  const [person, name] = [personAt(looked, all), all[0] && processorOf(all[0])];
  const said = looked.line.modes.find((one) => one.of === name) ?? null;
  return { is: said?.is ?? (person === 'no' ? 'full' : 'shared'), said, person };
}

/**
 * What jobs may have of a processor where what is really used decides: `of` so many cores, of which `spare` stay free whatever happens, and
 * jobs together count for no more than `most`.
 */
export type Room = { readonly of: number; readonly spare: number; readonly most: number; readonly mode: InMode };
function roomOf(looked: Looked, all: readonly Computer[]): Room {
  const processors = Math.max(...all.map(({ facts }) => facts.processors));
  const mode = modeOn(looked, all);
  const { gives } = of(looked.settings, (headOf(all) ?? all[0])?.name ?? '' as Name);
  return { of: processors, spare: Math.min(processors - 1, Math.max(1, Math.round(processors / 10))), most: Math.max(1, Math.round(processors * (gives?.[mode.is] ?? GIVES[mode.is]) / 100)), mode };
}
/** What is said for one of these alone goes before what holds everywhere. One processor has one rule, and the old one when they say both. */
function isByUse({ some, everywhere }: Settings, all: readonly Computer[]): boolean {
  const said = all.flatMap(({ name }) => some.get(name)?.room ?? []);
  return said.length > 0 ? said.every((one) => one === 'by-use') : everywhere.room === 'by-use';
}
/** The settings with the room of each computer where what is really used decides. Whoever looks at a line looks with these. A rented one is there for jobs alone, and keeps its limits. */
export function withRooms(looked: Looked): Settings {
  const { line: { computers }, settings } = looked;
  const rooms = new Map<Name, Room>();
  if (settings.everywhere.room === 'by-use' || settings.some.size > 0) for (const all of Map.groupBy(computers.filter(({ name }) => !isRentedName(name)), processorOf).values()) {
    if (!isByUse(settings, all)) continue;
    const room = roomOf(looked, all);
    for (const { name } of all) rooms.set(name, room);
  }
  if (rooms.size > 0) return { ...settings, rooms };
  if (!settings.rooms) return settings;
  const { rooms: _, ...byLimits } = settings;
  return byLimits;
}
