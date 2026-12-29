import type { Heavy, Seen } from '../../../src/guard/offers.ts';

const same = (a: Seen, b: Seen) => a.number === b.number && a.start === b.start && a.words.join('\0') === b.words.join('\0');
/** `programs` are those of the account now. Whoever is asked to end does so, unless it `stays`; force ends everybody. Without `hears` nobody can write into the output of another program, as on a Mac. `memory`: what each number holds, in bytes. The first of its words is the file that it runs. */
export function inventedHeavy(programs: Seen[], stays: (one: Seen) => boolean = () => false, hears = true, memory: ReadonlyMap<number, number> = new Map()) {
  const [said, asked, forced]: [string[], number[], number[]] = [[], [], []];
  const heavy: Heavy = {
    look: async () => [...programs],
    files: async (those) => those.map((one) => programs.find((its) => its.number === one.number)?.words[0] ?? null),
    holds: async (those) => those.map((one) => programs.some((its) => its.number === one.number) ? memory.get(one.number) ?? 0 : null),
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
