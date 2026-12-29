import type { Mark } from '../../../src/shared/domain/texts.ts';
import type { Cut, Runs } from '../../../src/words/offers.ts';

/** Longer than any system takes. */
const TOO_LONG = 2_100_000;
/** What an invented command does: what it prints, and how it ends. A command that is not in the list is not found. */
export type Does = { readonly prints?: readonly (readonly ['out' | 'err', string])[]; readonly exit?: number; /** It goes on until somebody cuts it, and ends with this. */ readonly whenCut?: number };
export function inventedRuns(knows: (words: readonly string[], run: Mark | null) => Does | undefined): Runs & { readonly started: readonly (readonly string[])[]; readonly runs: readonly (Mark | null)[] } {
  const [started, runs]: [(readonly string[])[], (Mark | null)[]] = [[], []];
  return {
    started, runs,
    start(words, _folder, run, prints) {
      started.push(words);
      runs.push(run);
      const does = knows(words, run);
      const cut = Promise.withResolvers<Cut>();
      const all = async () => {
        await Promise.resolve();
        if (words.some((word) => word.length >= TOO_LONG)) return 'could not ask' as const;
        if (!does) return 'not found' as const;
        for (const [from, text] of does.prints ?? []) await prints(from, new TextEncoder().encode(text));
        if (does.whenCut === undefined) return does.exit ?? 0;
        await cut.promise;
        return does.whenCut;
      };
      return { ended: all(), cut: cut.resolve };
    },
  };
}
