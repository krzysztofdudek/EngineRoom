// How much of a processor jobs may have at a moment: whether somebody is there, and the mode that follows from it or that a person has said.
import { processorOf, type Mode, type ModeOf } from './by-hand.ts';
import type { Computer } from './computer.ts';
import type { Line, Moment } from './line.ts';
import { of, on, PERSON_MINUTES, type Settings } from './tuning.ts';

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
/** `said`: the word of a person or a program, which goes before what is seen. */
export type InMode = { readonly is: Mode; readonly said: ModeOf | null; readonly person: Person };
export function modeOn(looked: Looked, all: readonly Computer[]): InMode {
  const [person, name] = [personAt(looked, all), all[0] && processorOf(all[0])];
  const said = looked.line.modes.find((one) => one.of === name) ?? null;
  return { is: said?.is ?? (person === 'no' ? 'full' : 'shared'), said, person };
}
