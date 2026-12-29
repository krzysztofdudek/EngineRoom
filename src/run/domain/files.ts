import { brings } from '../../passage/offers.ts';

/** What `bring` calls the temporary folder of a job. */
export const IN_TMPDIR = '$TMPDIR/';

/** Whether a name is one of these, or lies in a folder that is. */
export const isBelow = (names: readonly string[], name: string): boolean => names.some((one) => name === one.replace(/\/+$/, '') || name.startsWith(`${one.replace(/\/+$/, '')}/`));

/** Whether a file that `bring` means can lie below this folder, so that nobody walks through all that a job has fetched. */
export const mayHold = (bring: readonly string[], folder: string): boolean => bring.some((said) => {
  if (said.startsWith(IN_TMPDIR) !== folder.startsWith(IN_TMPDIR)) return false;
  const path = (text: string) => text.startsWith(IN_TMPDIR) ? text.slice(IN_TMPDIR.length) : text;
  const names = path(said).split('/').filter((name) => name !== '' && name !== '.');
  const deep = path(folder).split('/').length;
  if (names.slice(0, deep).includes('**') || brings([said], folder)) return true;
  return names.length > deep && brings([`${said.startsWith(IN_TMPDIR) ? IN_TMPDIR : ''}${names.slice(0, deep).join('/')}`], folder);
});
