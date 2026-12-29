/** The files of a piece of code as they are now, with Git's numbers, and the numbers of the commits behind it. */
export type Held = { readonly files: readonly { readonly name: string; readonly number: string; readonly bytes: number }[]; readonly commits: readonly string[] };

/** Reads what `git ls-tree -r -l -z` prints. A repository inside this one has no files there. */
export const filesIn = (printed: string): Held['files'] => printed.split('\0').flatMap((line) => {
  const [, number, bytes, name] = /^\d+ blob (\S+) +(\d+)\t([\s\S]+)$/.exec(line) ?? [];
  return number === undefined || name === undefined ? [] : [{ name, number, bytes: Number(bytes) }];
});
