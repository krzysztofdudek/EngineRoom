import type { Heavy, Seen } from '../../../src/guard/offers.ts';

const same = (a: Seen, b: Seen) => a.number === b.number && a.start === b.start && a.words.join('\0') === b.words.join('\0');
/** `programs` are those of the account now. Whoever is asked to end does so, unless it `stays`; force ends everybody. */
export function inventedHeavy(programs: Seen[], stays: (one: Seen) => boolean = () => false) {
  const [said, asked, forced]: [string[], number[], number[]] = [[], [], []];
  const heavy: Heavy = {
    look: async () => [...programs],
    async end(one, how) {
      const at = programs.findIndex((its) => same(its, one));
      if (at < 0) return;
      (how === 'ask' ? asked : forced).push(one.number);
      if (how === 'force' || !stays(one)) programs.splice(at, 1);
    },
    async says(one, text) { if (programs.some((its) => same(its, one))) said.push(text); },
  };
  return { heavy, said, asked, forced };
}
