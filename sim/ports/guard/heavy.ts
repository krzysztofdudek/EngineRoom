import type { Heavy, Seen } from '../../../src/guard/offers.ts';

const same = (a: Seen, b: Seen) => a.number === b.number && a.start === b.start && a.words.join('\0') === b.words.join('\0');
/** `programs` are those of the account now. Whoever is asked to end does so, unless it `stays`; force ends everybody. Without `hears` nobody can write into the output of another program, as on a Mac. */
export function inventedHeavy(programs: Seen[], stays: (one: Seen) => boolean = () => false, hears = true) {
  const [said, asked, forced]: [string[], number[], number[]] = [[], [], []];
  const heavy: Heavy = {
    look: async () => [...programs],
    async end(one, how) {
      const at = programs.findIndex((its) => same(its, one));
      if (at < 0) return;
      (how === 'ask' ? asked : forced).push(one.number);
      if (how === 'force' || !stays(one)) programs.splice(at, 1);
    },
    async says(one, text) { const goes = hears && programs.some((its) => same(its, one)); if (goes) said.push(text); return goes; },
  };
  return { heavy, said, asked, forced };
}
