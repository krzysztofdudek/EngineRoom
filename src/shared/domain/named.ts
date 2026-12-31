/** The script of a project is the same with `./` before it or not. */
const program = (word: string) => word.replace(/^\.\/(?=.*\/)/, '');

/** Split as a shell does it, so that a path with a space in it is one word in quotes. */
export const wordsIn = (command: string): string[] => command.match(/(?:"[^"]*"|'[^']*'|\\.|\S)+/g) ?? [];
export const unquoted = (word: string) => word.replace(/"([^"]*)"|'([^']*)'|\\(.)/g, '$1$2$3');

/** Whether a command as a person wrote it into a file means these words. A star as its last word stands for whatever follows. The words are compared one by one, so nobody guesses where a quote was. */
export function isMeant(command: string, words: readonly string[]): boolean {
  const wanted = wordsIn(command);
  const open = wanted.length > 1 && wanted.at(-1) === '*';
  if (open) wanted.pop();
  return (open || words.length === wanted.length) && wanted.every((one, at) => [one, unquoted(one)].some((word) => at === 0 ? program(word) === program(words[0] ?? '') : word === words[at]));
}
