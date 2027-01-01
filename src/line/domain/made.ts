// Makes the text of `computers.json` from what stood in `tuning.json`, in the `computer.json` of each computer, and in the state of renting. What
// it decides stays as it was at every moment from now on.
import type { CommandWord, Name, SettingsText } from '../../shared/domain/texts.ts';
import type { Computer } from './computer.ts';
import { DEFAULTS, GIVES, LIMITS, PERSON_MINUTES, settingsAt, type Entry, type Gone, type OnComputer, type Settings, type Tuned } from './tuning.ts';

type Value = Entry['value'];
/** Names of fields, of computers and of projects, and commands. */
type Way = readonly (Name | CommandWord)[];
/** One thing that was written, by its way in the new file, and where it was said before. */
export type Wrote = { readonly path: Way; readonly from: 'tuning' | 'computer' | 'renting' };
/** One thing that stood in `tuning.json` and was left behind. `gone`: it has no meaning any more. `default`: it says what holds without it. `later`: a command has set another number since. */
export type Dropped = { readonly path: Way; readonly why: 'gone' | 'default' | 'wrong' | 'later' };
export type Old = {
  readonly tuned: Tuned;
  /** The file itself, for the reasons that people wrote into it. */
  readonly written: unknown;
  readonly gone: readonly { readonly path: Way; readonly name: Gone }[];
  /** Ways to values that were none. */
  readonly wrong: readonly Way[];
  readonly computers: readonly Pick<Computer, 'name' | 'facts'>[];
  /** Dollars. `null`: nobody has said it. */
  readonly rent: { readonly most: number | null; readonly day: number | null; readonly month: number | null; readonly empty_minutes: number | null; readonly wait_seconds: number | null };
};
export type Made = { /** As it goes onto the disk. */ readonly text: SettingsText; readonly wrote: readonly Wrote[]; readonly dropped: readonly Dropped[] };

/** What holds from each moment on, and `null` where nothing is said. */
type Course = readonly { readonly from: number; readonly value: Value | null }[];
const isSame = (one: Course, other: Course) => one.length === other.length && one.every(({ from, value }, at) => other[at]?.from === from && other[at].value === value);
const joined = (all: Course): Course => all.filter(({ value }, at) => at === 0 || value !== all[at - 1]?.value);
const says = (course: Course) => course.some(({ value }) => value !== null);
const shown = (at: number) => new Date(at).toISOString().replace('.000Z', 'Z');
/** As a person would write it. */
function asWritten([first, next, ...rest]: Course, because?: string): unknown {
  const value = first?.value ?? null;
  if (!next) return because === undefined ? value : { value, because };
  return { value, until: shown(next.from), then: asWritten([next, ...rest]), ...because !== undefined && { because } };
}
const at = (some: unknown, path: readonly string[]): unknown => path.reduce<unknown>((inner, name) => typeof inner === 'object' && inner !== null && Object.hasOwn(inner, name) ? (inner as Record<string, unknown>)[name] : undefined, some);

const ORDER = ['form', 'all', 'computers', 'inside', 'takes', 'only_for', 'gives', 'person', 'cores', 'own_programs', 'rented', 'room', 'last_resort', 'limits', 'older'];
const placeOf = (name: string) => { const place = ORDER.indexOf(name); return place < 0 ? ORDER.length : place; };
const isMany = (some: unknown): some is Record<string, unknown> => typeof some === 'object' && some !== null && !Array.isArray(some);
/** What a person looks for first stands first. The names of computers and projects stay in their order. */
function inOrder(all: Record<string, unknown>): Record<string, unknown> {
  const sorted = (some: Record<string, unknown>) => Object.fromEntries(Object.entries(some).toSorted(([one], [other]) => placeOf(one) - placeOf(other)));
  const { computers } = all;
  return { ...sorted(all), ...isMany(all.all) && { all: sorted(all.all) }, ...isMany(computers) && { computers: Object.fromEntries(Object.entries(computers).map(([name, its]) => [name, isMany(its) ? sorted(its) : its])) } };
}
/** So many are rented at once while nobody says it. `TUNING` of `rent` has it too, which `line` does not know. */
const RENT_MOST = 3;
/** What fits into a line stands in one. */
const LINE = 100;
function laidOut(some: unknown, indent = ''): string {
  if (!isMany(some)) return JSON.stringify(some);
  const fields = Object.entries(some).map(([name, its]) => `${JSON.stringify(name)}: ${laidOut(its, `${indent}  `)}`);
  const short = `{ ${fields.join(', ')} }`;
  return indent !== '' && short.length <= LINE && !short.includes('\n') ? short : fields.length === 0 ? '{}' : `{\n${fields.map((one) => `${indent}  ${one}`).join(',\n')}\n${indent}}`;
}

export function made({ tuned, written, gone, wrong, computers, rent }: Old, now: number): Made {
  const hours = (some: Pick<Entry, 'until' | 'later'>): readonly number[] => [...some.until === null ? [] : [some.until], ...some.later ? hours(some.later) : []];
  const moments = [now, ...[...new Set(tuned.entries.flatMap(hours))].filter((hour) => hour > now).toSorted((a, b) => a - b)];
  const then = moments.map((moment) => ({ from: moment, holds: settingsAt(tuned, moment) }));
  const courseOf = (asks: (settings: Settings) => Value | null | undefined): Course => joined(then.map(({ from, holds }) => ({ from, value: asks(holds) ?? null })));
  const without = (course: Course, usual: Course): Course => isSame(course, usual) ? [{ from: now, value: null }] : course;

  // A project may be called by any name, also one that every object has.
  const bare = (): Record<string, unknown> => Object.create(null) as Record<string, unknown>;
  const file = bare();
  file.form = 1;
  const [wrote, kept]: [Wrote[], Set<string>] = [[], new Set()];
  const put = (path: readonly string[], value: unknown, from: Wrote['from'] = 'tuning') => {
    let inner = file;
    for (const name of path.slice(0, -1)) inner = (inner[name] ??= bare()) as Record<string, unknown>;
    inner[path.at(-1) ?? ''] = value;
    wrote.push({ path: path as Way, from });
  };
  /** `was`: its ways in the old file, for the reason that stood beside it and so that it is not called left behind. */
  const puts = (path: readonly string[], course: Course, ...was: readonly (readonly string[])[]) => {
    if (!says(course)) return;
    const reasons = was.flatMap((one) => { const its = at(written, [...one, 'because']); return typeof its === 'string' ? [its] : []; });
    for (const one of was) kept.add(one.join('\n'));
    put(path, asWritten(course, reasons[0]));
  };
  const group = (name: string) => (LIMITS as readonly string[]).includes(name) ? 'limits' : 'older';

  // For all of them.
  const everywhere = new Map<keyof OnComputer, Course>();
  for (const name of Object.keys(DEFAULTS.everywhere) as (keyof OnComputer)[]) {
    const course = courseOf((settings) => settings.everywhere[name]);
    everywhere.set(name, course);
    const isUsual = isSame(course, [{ from: now, value: DEFAULTS.everywhere[name] }]);
    if (name === 'lastMemoryGb' && isSame(course, [{ from: now, value: 0 }])) { put(['all', 'last_resort'], false); kept.add(name); continue; }
    if (!isUsual) puts(name === 'room' ? ['all', name] : ['all', group(name), name], course, [name]);
  }
  for (const name of ['agedMinutes', 'unknownSeconds', 'fillSeconds'] as const) {
    const course = courseOf((settings) => settings[name]);
    if (!isSame(course, [{ from: now, value: DEFAULTS[name] }])) puts(['all', 'older', name], course, [name]);
  }
  // The first that fits counts, so they stay in their order.
  for (const entry of tuned.entries.filter(({ path }) => path[0] === 'setAside')) {
    const course = courseOf((settings) => settings.setAside.find(({ project, command }) => project === entry.path[1] && command === entry.path[2])?.cores);
    if (!says(course)) continue;
    const its = asWritten(course);
    const because = at(written, [...entry.path, 'because']);
    const long = { ...typeof its === 'object' ? its : { value: its }, ...entry.on && { on: entry.on }, ...typeof because === 'string' && { because } };
    kept.add(entry.path.join('\n'));
    put(['all', 'limits', ...entry.path], Object.keys(long).length > 1 ? long : its);
  }
  if (rent.wait_seconds !== null) { put(['all', 'older', 'waitSeconds'], rent.wait_seconds); kept.add('rent\nwaitSeconds'); }

  // For each of them.
  const named = new Set<Name>([...computers.map(({ name }) => name), ...then.flatMap(({ holds }) => [...holds.some.keys(), ...holds.computers.keys()])]);
  for (const name of named) {
    const [its, facts] = [(...rest: readonly string[]) => ['computers', name, ...rest], computers.find((one) => one.name === name)?.facts];
    const alone = facts?.group?.alone;
    const around = computers.find((one) => one.name === alone)?.facts.group?.alone;
    if (alone !== undefined && alone !== name && (around === undefined || around === alone)) put(its('inside'), alone, 'computer');
    for (const mode of ['shared', 'full'] as const) {
      const course = courseOf((settings) => settings.computers.get(name)?.gives?.[mode]);
      puts(its('gives', mode), without(course, [{ from: now, value: GIVES[mode] }]), its('gives', mode));
    }
    puts(its('person'), without(courseOf((settings) => settings.computers.get(name)?.person), [{ from: now, value: PERSON_MINUTES }]), its('person'));

    const takes = without(courseOf((settings) => settings.computers.get(name)?.takes), [{ from: now, value: 'all' }]);
    const isBound = takes.some(({ value }) => value === 'bound');
    if (isBound) puts(its('older', 'takes'), takes, its('takes'));
    const open = facts?.last ? joined((isBound ? [{ from: now, value: null }] : takes).map(({ from, value }) => ({ from, value: value === 'own' ? value : 'last' }))) : takes;
    if (facts?.last) { if (!isBound) kept.add(its('takes').join('\n')); put(its('takes'), asWritten(open), 'computer'); } else if (!isBound) puts(its('takes'), open, its('takes'));

    const cores = courseOf((settings) => settings.computers.get(name)?.cores);
    const [first, next] = cores;
    if (first?.value === 0) {
      puts(its('cores'), next ? [first, { from: next.from, value: null }] : cores, its('cores'));
      puts(its('limits', 'cores'), cores.slice(1), its('cores'));
    } else puts(its('limits', 'cores'), cores, its('cores'));
    puts(its('limits', 'jobs'), courseOf((settings) => settings.computers.get(name)?.jobs), its('jobs'));
    puts(its('older', 'told'), courseOf((settings) => settings.computers.get(name)?.told), its('told'));

    for (const [field, usual] of everywhere) {
      const own = courseOf((settings) => settings.some.get(name)?.[field]);
      if (!says(own)) continue;
      const was = [its(field), ...tuned.entries.some(({ path, on }) => path[0] === field && on?.includes(name)) ? [[field]] : []];
      // One that says the older rule by itself holds it for all with its processor, whatever is said for all.
      if (field === 'room') puts(its(field), own, ...was);
      else if (!isSame(joined(own.map(({ from, value }) => ({ from, value: value ?? [...usual].findLast((one) => one.from <= from)?.value ?? null }))), usual)) puts(its(group(field), field), own, ...was);
    }
  }

  const { most, day, month, empty_minutes } = rent;
  if (most !== null || day !== null || empty_minutes !== null) {
    const name = named.has('Rented' as Name) ? 'Rented ones' : 'Rented';
    put(['computers', name, 'rented', 'service'], 'boat', 'renting');
    for (const [field, value] of Object.entries({ most, day, month, empty_minutes })) if (value !== null) put(['computers', name, 'rented', field], value, 'renting');
  }
  const old = at(written, ['rent', 'most']);
  const leftOfRent: readonly Dropped[] = [
    ...typeof old === 'number' && old !== most ? [{ path: ['rent', 'most'] as readonly string[] as Way, why: most === null && old === RENT_MOST ? 'default' as const : 'later' as const }] : [],
    ...at(written, ['rent', 'waitSeconds']) !== undefined && rent.wait_seconds === null ? [{ path: ['rent', 'waitSeconds'] as readonly string[] as Way, why: 'default' as const }] : [],
  ].filter(({ path }) => !wrong.some((one) => one.join('\n') === path.join('\n')));
  const dropped: readonly Dropped[] = [
    ...gone.map(({ path }) => ({ path, why: 'gone' as const })), ...wrong.map((path) => ({ path, why: 'wrong' as const })),
    ...tuned.entries.flatMap(({ path }) => kept.has(path.join('\n')) ? [] : [{ path, why: 'default' as const }]),
    ...leftOfRent,
  ];
  return { text: `${laidOut(inOrder(file))}\n` as SettingsText, wrote, dropped };
}
