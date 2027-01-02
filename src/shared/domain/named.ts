/** The script of a project is the same with `./` before it or not. */
const program = (word: string) => word.replace(/^\.\/(?=.*\/)/, '');

/** Split as a shell does it, so that a path with a space in it is one word in quotes. */
const wordsIn = (command: string): string[] => command.match(/(?:"[^"]*"|'[^']*'|\\.|\S)+/g) ?? [];
const unquoted = (word: string) => word.replace(/"([^"]*)"|'([^']*)'|\\(.)/g, '$1$2$3');

/** Whether a command as a person wrote it into a file means these words. A star as its last word stands for whatever follows. The words are compared one by one, so nobody guesses where a quote was. */
export function isMeant(command: string, words: readonly string[]): boolean {
  const wanted = wordsIn(command);
  const open = wanted.length > 1 && wanted.at(-1) === '*';
  if (open) wanted.pop();
  return (open || words.length === wanted.length) && wanted.every((one, at) => [one, unquoted(one)].some((word) => at === 0 ? program(word) === program(words[0] ?? '') : word === words[at]));
}

/** How many words a command in a file has before its star. Whatever was typed behind so many stands for the star. */
export const fixedIn = (command: string): number => wordsIn(command).filter((word, at, all) => word !== '*' || at < all.length - 1).length;

/** Whether the command as it was typed names a share already. */
export function namesShare(words: string, command: readonly string[]): boolean {
  const wanted = words.split(/\s+/).filter((one) => one !== '' && one !== '--');
  const signs = /[\\^$.*+?()[\]{}|]/g;
  const fits = wanted.map((one) => new RegExp(`^${one.split(/\{[kn]\}/).map((part) => part.replace(signs, '\\$&')).join('\\d+')}$`));
  return command.some((_, at) => fits.every((fit, nth) => fit.test(command[at + nth] ?? '')));
}
