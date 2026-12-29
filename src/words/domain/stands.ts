// What a state of the queue says of one computer or group.
import type { Name } from '../../shared/domain/texts.ts';
import type { Status } from '../../telling/offers.ts';

/** `runs`: so many jobs run there, and nothing when nobody can tell. A computer without a name is the only one. `all`: its whole group. */
export function standsOf({ groups }: Status, of: Name | null, all: boolean): { readonly runs: number | null; readonly held: boolean } {
  const group = groups.find(({ name, computers }) => of === null || name === of || computers.some((one) => one.name === of));
  if (!group) return { runs: null, held: false };
  const isWhole = all || of === null || group.name === of || group.computers.length + group.hidden.computers === 1;
  const those = group.runs.filter(({ on }) => isWhole || on === of).length;
  return { runs: isWhole ? those + group.hidden.jobs : group.hidden.jobs ? null : those, held: !!group.held?.some(({ on }) => all || of === null || !on || on.includes(of)) };
}
