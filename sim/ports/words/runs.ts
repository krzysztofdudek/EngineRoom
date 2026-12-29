import type { Mark } from '../../../src/shared/domain/texts.ts';
import type { Cut, Runs } from '../../../src/words/offers.ts';

/** Longer than any system takes. */
const TOO_LONG = 2_100_000;
/** What an invented command does: what it prints, and how it ends. A command that is not in the list is not found. */
export type Does = { readonly prints?: readonly (readonly ['out' | 'err', string])[]; readonly exit?: number; /** It goes on until somebody cuts it, and ends with this. */ readonly whenCut?: number };
/** What a program answers that is asked: a text, that it could not, or nothing for as long as nobody ends it. */
export type Tells = string | 'could not ask' | 'never';
type Seen = { readonly started: readonly (readonly string[])[]; readonly runs: readonly (Mark | null)[]; /** The programs that were asked, and how many of them somebody has ended before they answered. */ readonly asked: readonly (readonly string[])[]; readonly cutShort: () => number };
export function inventedRuns(knows: (words: readonly string[], run: Mark | null) => Does | undefined, tells: (words: readonly string[]) => Tells = () => 'could not ask'): Runs & Seen {
  const [started, runs, asked]: [(readonly string[])[], (Mark | null)[], (readonly string[])[]] = [[], [], []];
  let short = 0;
  return {
    started, runs, asked, cutShort: () => short,
    asks(words) {
      asked.push(words);
      const [said, does] = [Promise.withResolvers<{ readonly text: string } | 'could not ask'>(), tells(words)];
      let isOver = does !== 'never';
      if (isOver) said.resolve(does === 'could not ask' ? does : { text: does });
      return { said: said.promise, end() { if (isOver) return; isOver = true; short += 1; said.resolve('could not ask'); } };
    },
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
