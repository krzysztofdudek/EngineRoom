// Who may see what. Everything that is told goes through here, so that a new field cannot get round it.
import type { Name } from '../../shared/domain/texts.ts';
import type { Computer, Group, Money, OfProject, Stands, Whose } from './stands.ts';

/** What a key says of whoever holds it. `self` is the computer itself, and nobody for a program. */
export type Sees = { readonly self: Name | null; readonly areas: 'all' | readonly Name[]; readonly steers: boolean };

export const seesArea = ({ areas }: Sees, area: Name | null): boolean => area !== null && (areas === 'all' || areas.includes(area));

/** `counted`: that there is a job, and its cores. `untold`: only the cores, among those that are given. */
export type Seen = 'whole' | 'counted' | 'untold';
/** Work without an area never leaves its computer, so whoever asks elsewhere only hears that it is there. */
export function seen(sees: Sees, { area, outside }: Whose): Seen {
  if (area === null) return 'counted';
  if (seesArea(sees, area) || outside === 'all') return 'whole';
  return outside === 'counts' ? 'counted' : 'untold';
}

/** What was typed on a computer is no secret there, whatever a card says. Only for the status: a line of the record also names computers of the area. */
export const seenJob = (sees: Sees, job: Whose & { readonly typedOn: Name | null }): Seen => job.typedOn !== null && job.typedOn === sees.self ? 'whole' : seen(sees, job);

/** The name of a project that somebody has said a word about. Whoever has said it knows the name. */
export const seesProject = (sees: Sees, one: Pick<OfProject, 'area' | 'outside' | 'typedOn'>): boolean => sees.steers || seenJob(sees, one) === 'whole';

/** One that works for several areas is named to whoever may see one of them. */
export const seesComputer = (sees: Sees, { name, areas }: Pick<Computer, 'name' | 'areas'>): boolean => name === sees.self || areas.some((area) => seesArea(sees, area));

/** The name of a group goes to whoever sees one of its computers, or may take it out. */
export const seesGroup = (sees: Sees, { computers }: Group): boolean => sees.steers || computers.some((one) => seesComputer(sees, one));

export const seesMoney = (sees: Sees, money: Pick<Money, 'areas'>): boolean => sees.steers || money.areas.some((area) => seesArea(sees, area));

/** How a computer may be called to somebody: a hidden one only when it is a group by itself, and he may take that out. */
export function calls(sees: Sees, { groups }: Stands, name: Name): boolean {
  const group = groups.find(({ computers }) => computers.some((one) => one.name === name));
  const computer = group?.computers.find((one) => one.name === name);
  return !!group && !!computer && (seesComputer(sees, computer) || (sees.steers && group.name === name));
}
