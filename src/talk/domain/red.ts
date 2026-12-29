import { isVariable, type Variable } from '../../shared/domain/texts.ts';

/** What a runner of tests prints for each red one, on a line of its own. */
const SAYS = /^LEASE_RED: ?(.+)$/gm;
/** Colours, and whatever else a terminal takes for an order. */
const ORDERS = /\x1b\[[\d;]*[A-Za-z]|[\0-\x08\x0b-\x1f\x7f]/g;
const [MOST, LONG] = [200, 300];
/** The system starts no program with a variable much longer than this. */
const HOLDS = 100_000;

/** What the next run of the same command finds, one name on each line. A name that was cut is none, so one that is too long is left out. */
export function redIn(printed: readonly string[]): Variable | null {
  const said = printed.flatMap((side) => [...side.replace(/\r\n?/g, '\n').matchAll(SAYS)]).map(([, name = '']) => name.replace(ORDERS, '').trim());
  const names: string[] = [];
  let holds = 0;
  for (const name of new Set(said)) {
    if (name === '' || name.length > LONG) continue;
    holds += new TextEncoder().encode(name).length + 1;
    if (names.length === MOST || holds > HOLDS) break;
    names.push(name);
  }
  const variable = `LEASE_RED_LAST=${names.join('\n')}`;
  return names.length && isVariable(variable) ? variable : null;
}
