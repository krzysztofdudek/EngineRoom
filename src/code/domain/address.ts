import { isAddress, type Address } from '../../shared/domain/texts.ts';

/** `git@example.com:brook/tidebook.git`, and the same with a scheme, a sign-in or a port. */
const WITH_SCHEME = /^(?:https?|ssh|git|git\+ssh|ssh\+git):\/\/(?:[^/@]*@)?([^/:@]+)(?::\d*)?\/+(.*)$/i;
const SHORT = /^(?:[^/@:]*@)?([^/:@]+):(?!\/\/)\/?(.*)$/;

/**
 * Where a repository lives. Nothing for a path on a disk, and for whatever cannot be read without a guess: a repository
 * without an address belongs to nobody, so its code stays.
 */
export function addressOf(said: string): Address | null {
  const [, host, path] = WITH_SCHEME.exec(said) ?? SHORT.exec(said) ?? [];
  // One letter before a colon is a disk of Windows.
  if (!host || !path || host.length === 1) return null;
  const text = `${host}/${path.replace(/\/$/, '').replace(/\.git$/i, '')}`.toLowerCase();
  return isAddress(text) ? text : null;
}

/** What Git takes for a path on this disk. */
const isFolder = (said: string) => said !== '' && addressOf(said) === null && (/^file:\/\//i.test(said) || !/^[^/]*:/.test(said));
/**
 * The address under which the settings of a repository stand, out of its remotes, the one that counts first in front. Behind a clone of a
 * folder that is the only other one, and nothing when there is none or a second one. It names settings and nothing else: whose code it is
 * and where it may go is asked of the first one alone.
 */
export function settingsAddress([first = '', ...others]: readonly string[]): { readonly address: Address | null; readonly behind_folder: boolean } {
  if (!isFolder(first)) return { address: addressOf(first), behind_folder: false };
  const [one, ...more] = new Set(others.map(addressOf).filter((its) => its !== null));
  return { address: one !== undefined && !more.length ? one : null, behind_folder: true };
}

const lastOf = (path: string) => path.replace(/[\\/]+$/, '').replace(/[\\/]?\.git$/i, '').split(/[\\/]/).at(-1)?.toLowerCase();
/** Whether one of these projects can be the repository behind a clone of a folder: by the address of another remote, and without any by the name of either folder. */
export function canBeBehind([first = '', ...others]: readonly string[], folder: string, projects: readonly Address[]): boolean {
  const theirs = others.map(addressOf).filter((its) => its !== null);
  return projects.some((one) => theirs.length ? theirs.includes(one) : [first, folder].some((path) => lastOf(path) === lastOf(one)));
}

const NAME = /^[a-z0-9._~+*-]+$/;
/** What a card names: `example.com/brook/*`, one repository, or `*` for all. Nothing when nobody could tell what it means. */
export function patternOf(said: string): string | null {
  if (said === '*') return said;
  const plain = addressOf(said) ?? said.toLowerCase().replace(/\/$/, '').replace(/\.git$/, '');
  const names = plain.split('/');
  return names.length > 1 && names.every((name) => NAME.test(name) && !/^\.+$/.test(name)) ? plain : null;
}

const nameFits = (pattern: string, name: string) => {
  const [first = '', ...parts] = pattern.split('*');
  if (!parts.length) return pattern === name;
  const last = parts.pop() as string;
  if (!name.startsWith(first) || name.length < first.length + last.length || !name.endsWith(last)) return false;
  let at = first.length;
  for (const part of parts) {
    const found = name.indexOf(part, at);
    if (found < 0 || found + part.length > name.length - last.length) return false;
    at = found + part.length;
  }
  return true;
};
const isHost = (name: string) => name.includes('.') || name === 'localhost';
/**
 * Whether a pattern of a card means exactly this repository. A star stands for one name. This one lets code out, so `brook/*` means
 * nothing here: nobody has said on which host.
 */
export function means(pattern: string, address: string): boolean {
  if (pattern === '*') return true;
  const [patterns, names] = [pattern.split('/'), address.split('/')];
  return patterns.length === names.length && (patterns.length > 2 || isHost(patterns[0] as string)) && patterns.every((one, at) => nameFits(one, names[at] as string));
}

/** What a pattern can mean without its host. A first name without a dot can be a host or an owner, so both count. */
const withoutHost = (pattern: string): readonly string[] => {
  const [first = '', ...rest] = pattern.split('/');
  return isHost(first) ? [rest.join('/')] : [pattern, ...rest.length > 1 ? [rest.join('/')] : []];
};
/**
 * Whether a pattern can mean this repository in any way. This one keeps code at home, so `brook/letters` is that repository on every
 * host, and `example.com/brook` is all that lies below. `address` can also be `brook/letters`, or only the name of a folder.
 */
export function canMean(pattern: string, address: string): boolean {
  if (pattern === '*') return true;
  const names = address.toLowerCase().split('/');
  const last = pattern.split('/').at(-1) as string;
  if (names.length === 1) return !/^\*+$/.test(last) && nameFits(last, names[0] as string);
  const isClear = isHost(pattern.split('/')[0] as string) && isHost(names[0] as string);
  return (isClear ? [pattern] : withoutHost(pattern)).some((one) => {
    const patterns = one.split('/');
    return names.some((_, from) => {
      const shared = Math.min(patterns.length, names.length - from);
      return shared > 1 && patterns.slice(0, shared).every((name, at) => nameFits(name, names[from + at] as string));
    });
  });
}
/** `brook/letters` out of a pattern that names one repository: what a text says that names it, on whichever host. */
export const namesIn = (pattern: string): readonly string[] => pattern.includes('*') ? [] : withoutHost(pattern);
/** Each name in a pattern, without its host. Of one with a star it is what stands around the star, and nothing of a star alone. */
export const partsNamed = (pattern: string): readonly string[] => withoutHost(pattern).flatMap((one) => one.split('/')).filter((one) => one !== '*' && one !== '');

/** The host of an address that goes over SSH. Only that can be a name out of somebody's settings. */
export function hostOf(url: string): string | null {
  const host = /^(?:ssh|git\+ssh|ssh\+git):\/\//i.test(url) ? WITH_SCHEME.exec(url)?.[1] : url.includes('://') ? undefined : SHORT.exec(url)?.[1];
  return host && host.length > 1 && !host.startsWith('-') ? host : null;
}
/** Only the host goes, and not a sign-in of the same name in front of it. */
export const withHost = (url: string, host: string): string => hostOf(url) === null ? url : url.replace(/^((?:[a-z+]+:\/\/)?(?:[^/@:]*@)?)[^/:@]+/i, (_, before: string) => `${before}${host}`);
