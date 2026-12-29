import { runsOf, type OwnProgram, type Takes } from '../domain/own.ts';
import type { Seen } from '../domain/judge.ts';
import type { Heavy } from '../ports/heavy.ts';

/** Says what the programs of the person that run now will still take. The file of each program is asked once, as long as its words are the same. */
export function ownPrograms(heavy: Pick<Heavy, 'files' | 'holds'>): (seen: readonly Seen[], owns: readonly OwnProgram[]) => Promise<readonly Takes[] | 'could not ask'> {
  let files = new Map<string, string | null>();
  const keyOf = ({ number, start, words }: Seen) => [number, start, ...words].join('\0');
  return async (seen, owns) => {
    const isNew = seen.filter((one) => !files.has(keyOf(one)));
    const said = isNew.length ? await heavy.files(isNew) : [];
    if (said === 'could not ask') return said;
    const asked = new Map(isNew.map((one, nth) => [keyOf(one), said[nth] ?? null]));
    files = new Map(seen.map((one) => [keyOf(one), files.get(keyOf(one)) ?? asked.get(keyOf(one)) ?? null]));
    const out: Takes[] = [];
    for (const { own: { program, with: words, memory }, all } of runsOf(seen, owns, (one) => files.get(keyOf(one)) ?? null)) {
      const holds = await heavy.holds(all);
      if (holds === 'could not ask') return holds;
      // It has ended since the list was made.
      if (holds[0] == null) continue;
      const held = holds.reduce<number>((sum, one) => sum + (one ?? 0), 0);
      out.push({ program, with: words, will: Math.max(0, memory - held), held });
    }
    return out;
  };
}
