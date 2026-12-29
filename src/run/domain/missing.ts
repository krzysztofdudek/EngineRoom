import { isName, type Name } from '../../shared/domain/texts.ts';

/** What a shell says when a program is not there. */
export const NOT_FOUND = 127;
const COLOUR = /\x1b\[[0-9;]*m/g;
/**
 * Shells of Linux and of a Mac, and the programs that start another one. A path is the project's own, and no other computer would have it.
 * Many a program says of its own things that they are not found, so before a plain "not found" stands the line of a script or the name of a shell.
 */
const SAYS = [
  /^.+: (?:line )?\d+: (?:(?:exec|eval): )?([^\s:]+): not found$/,
  /^.+: ([^\s:]+): command not found$/,
  /^-?(?:\S*\/)?(?:ba|da|a|k|mk|z)?sh(?:\[\d+\])?: (?:(?:exec|eval): )?([^\s:]+): not found$/,
  /^.*\bcommand not found: (\S+)$/,
  /^(?:\S*\/)?(?:env|nice|nohup|setsid|stdbuf|time|xargs): ['‘"]?([^\s:'’"]+)['’"]?: No such file or directory(?: \(os error 2\))?$/,
  /^fish: Unknown command: (\S+)$/,
];
const looksLikeOne = (text: string) => /^[A-Za-z0-9_][A-Za-z0-9_.+-]{0,99}$/.test(text);

/** The program that the end of an output says is not there, the last one when it names several. */
export function missingIn(printed: string): Name | null {
  for (const line of printed.replace(COLOUR, '').split(/\r?\n/).reverse()) {
    const said = SAYS.map((says) => says.exec(line.trimEnd())?.[1]).find((one) => one !== undefined);
    if (said !== undefined && looksLikeOne(said) && isName(said)) return said;
  }
  return null;
}
