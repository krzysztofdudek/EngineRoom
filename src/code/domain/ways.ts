// The command of a way, which a project names for one system in place of what was typed.
import { fixedIn } from '../../shared/domain/named.ts';
import { isCommandWord, type CommandWord } from '../../shared/domain/texts.ts';

/** Outside of quotes a shell reads these in a way of its own, and no shell reads the command of a way. */
const OF_SHELL = /[|&;<>()$`\\*?[\]\n]/;
/** Within double quotes it still reads these. */
const IN_QUOTES = /[$`\\]/;
const PIECES = /"([^"]*)"|'([^']*)'|[^\s"']+/y;

/** The words of a command that holds nothing but words, blanks and quotes. `null`: only a shell could say what it means. */
function split(command: string): readonly string[] | null {
  const words: string[] = [];
  let at = 0;
  while (at < command.length) {
    const blank = /\s*/y;
    blank.lastIndex = at;
    at += blank.exec(command)?.[0].length ?? 0;
    if (at >= command.length) break;
    const from = at;
    let word = '';
    while (at < command.length && !/\s/.test(command[at] ?? '')) {
      PIECES.lastIndex = at;
      const piece = PIECES.exec(command);
      if (!piece) return null;
      const [all, soft, hard] = piece;
      if (soft !== undefined ? IN_QUOTES.test(soft) : hard === undefined && OF_SHELL.test(all)) return null;
      word += soft ?? hard ?? all;
      at += all.length;
    }
    const first = command[from];
    if (first === '~' || first === '#' || (words.length === 0 && /^\w+=/.test(command.slice(from, at)))) return null;
    words.push(word);
  }
  return words;
}

/** A command as a way has it: these words, and those that were typed for the star behind them. */
export type Own = { readonly words: readonly CommandWord[] };
/**
 * Reads the command of a way. `typed`: that of its entry. Both end with a star or neither does, or the words that were typed would get lost or
 * have no place. `null`: a star alone, so it runs as it was typed.
 */
export function ownCommand(text: string, typed: string): Own | null | 'needs-a-shell' | 'ends-with-star' | 'ends-without-star' {
  const [own, its] = [text.trim(), typed.trim()];
  const isOpen = (command: string) => command === '*' || /\s\*$/.test(command);
  if (isOpen(own) !== isOpen(its)) return isOpen(its) ? 'ends-with-star' : 'ends-without-star';
  if (own === '*') return null;
  const words = split(isOpen(own) ? own.slice(0, -1) : own);
  return words?.length && words[0] !== '' && words.every(isCommandWord) ? { words } : 'needs-a-shell';
}
/** What was typed for the star goes behind it word by word, each as it is. */
export const behind = <Word>({ words }: Own, typed: readonly Word[], entry: string): readonly (CommandWord | Word)[] => [...words, ...typed.slice(fixedIn(entry))];
