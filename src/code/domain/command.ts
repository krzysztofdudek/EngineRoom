import { isMeant, unquoted, wordsIn } from '../../shared/domain/named.ts';
import type { Asked, System } from './found.ts';
import { joined, nameOf } from './paths.ts';
import type { Named } from './settings.ts';

/** A new command begins here: at the start, after another one, or behind a program that starts it. */
const BEGINS = String.raw`(?:^|[;&|({\n])\s*(?:(?:\w+=\S*|(?:\S*\/)?(?:ba|z|da)?sh|(?:\S*\/)?(?:node|deno|python3?|env|sudo|time|exec|npx|bunx)|(?:uv|poetry|deno|bun)\s+run|(?:pnpm|yarn)\s+(?:dlx|exec))\s+(?:-\S*\s+)*)*`;
const TASKS = String.raw`(?:(?:npm|pnpm|yarn|bun)(?:\s+run(?:-script)?)?|make|just|task|rake)\s+(?:-\S*\s+)*`;
/** Whether the next word after these is the name of a task. All that follows `make` are names. */
export const isTask = (before: readonly string[]): boolean => new RegExp(String.raw`^(?:make|just|task|rake)\s|(?:^|\s)${TASKS}$`).test(`${before.join(' ')} `);
const NAMES = '(?:deploy|publish|release)';
const OUTSIDE = [
  /(?:^|\s)(git\s+push|(?:npm|pnpm|yarn|cargo)\s+publish|gh\s+(?:pr|release|issue|api|workflow|repo)|docker\s+push|twine\s+upload)(?=\s|$)/i,
  new RegExp(String.raw`${BEGINS}(vercel|netlify|wrangler|scp|sftp|(?:\S*\/)?${NAMES}(?:\.\w+)?)(?=[\s;&|)]|$)`, 'i'),
  new RegExp(String.raw`${BEGINS}${TASKS}(${NAMES}(?::(?!(?:check|test|dry|build|notes)\b)\S+)?)(?=[\s;&|)]|$)`, 'i'),
];
/**
 * What acts on the outside never waits in a line. Gives back the words that say so. `release` counts as the program or as the task that
 * is started. In a path or in a longer name, such as `test:release`, it says what is tested.
 */
export const actsOutside = (text: string): string | null => OUTSIDE.map((one) => one.exec(text)?.[1]).find((words) => words !== undefined) ?? null;

/** It works in a container that somebody has started, so no copy and no other computer has it. */
export const isInContainer = (words: readonly string[]): boolean => /(?:^|\s)(?:\S*\/)?(?:(?:docker|podman)\s+(?:container\s+|compose\s+(?:-\S+\s+\S+\s+)*)?|docker-compose\s+|devcontainer\s+)exec\s/.test(`${words.join(' ')} `);

/** The entry for every command that no other one names. It says nothing about what such a command does. */
export const isForRest = ({ command }: Pick<Named, 'command'>): boolean => command.trim() === '*';
/** The first job of the settings that these words are. */
export const namedBy = (jobs: readonly Named[], words: readonly string[]): Named | undefined => jobs.find((one) => !isForRest(one) && isMeant(one.command, words)) ?? jobs.find(isForRest);

/** One command after the other, each with the folder in which it begins, as far as `cd` says so. A word that is a script of its own, such as the one behind `sh -c`, counts beside the command in which it stands. */
function commandsIn(words: readonly string[], folder: string): readonly { readonly folder: string; readonly words: readonly string[] }[] {
  const scripts = words.filter((word) => /[\s;&|()`]/.test(word)).flatMap((script) => {
    let at = folder;
    const all: string[][] = [[]];
    for (const one of script.match(/(?:"[^"]*"|'[^']*'|\\[\s\S]|[^\s;&|()`"'\\])+|[;&|()`\n]/g) ?? []) if (/^[;&|()`\n]$/.test(one)) all.push([]); else all.at(-1)?.push(unquoted(one));
    return all.flatMap((its) => {
      const inner = its.some((word) => word !== script) ? commandsIn(its, at) : [];
      if (its[0] === 'cd' && its[1] !== undefined) at = joined(at, its[1]);
      return inner;
    });
  });
  return [{ folder, words }, ...scripts];
}
/** Whether the words of an entry stand in these, in their order. A path is the same from whichever folder it is named, and a program also by its whole path. */
function standsIn(command: string, top: string, typed: ReturnType<typeof commandsIn>[number]): boolean {
  const wanted = wordsIn(command).map(unquoted);
  if (wanted.length > 1 && wanted.at(-1) === '*') wanted.pop();
  let at = 0;
  for (const word of typed.words) {
    const next = wanted[at];
    if (next !== undefined && (word === next || joined(typed.folder, word) === joined(top, next) || (word.startsWith('/') && nameOf(word) === next))) at += 1;
  }
  return at === wanted.length;
}
/** Whether an entry that cannot work on a rented computer is in what was typed, in whichever folder of the project and also behind a shell. An entry for all the rest names no command, so it says nothing of one. */
export const isShutOut = (jobs: readonly Named[], words: readonly string[], top: string, folder: string): boolean => jobs.some((one) => one.rent === 'no' && !isForRest(one) && commandsIn(words, folder).some((typed) => standsIn(one.command, top, typed)));

/** Which system a job needs. A person may make it narrower than the settings say, and never wider or another. */
export function systemOf(asked: Asked['system'], named: System | undefined, several: boolean): System | 'no-system' | 'another-system' {
  if (named === undefined) return asked ?? (several ? 'no-system' : 'any');
  if (asked === undefined || asked === 'any' || asked === named) return named;
  return named === 'any' ? asked : 'another-system';
}

/** How a project without a preparation of its own is prepared on another computer, by the lock file in its root. The first that is there counts. */
export const LOCKS = [
  { file: 'package-lock.json', text: 'npm ci', keep: 'node_modules' },
  { file: 'npm-shrinkwrap.json', text: 'npm ci', keep: 'node_modules' },
  { file: 'pnpm-lock.yaml', text: 'pnpm install --frozen-lockfile', keep: 'node_modules' },
  { file: 'yarn.lock', text: 'yarn install --frozen-lockfile', keep: 'node_modules' },
  { file: 'uv.lock', text: 'uv sync --frozen', keep: '.venv' },
] as const;

/** What the passage takes: a system starts no program with a longer word, and beside the words the rest of a job needs room in its message. */
const [WORD_MOST, WORDS_MOST] = [120_000, 900_000];
const bytesOf = (text: string) => new TextEncoder().encode(text).length;
export const areTooLong = (words: readonly string[]): boolean => words.some((word) => bytesOf(word) > WORD_MOST) || bytesOf(JSON.stringify(words)) > WORDS_MOST;
