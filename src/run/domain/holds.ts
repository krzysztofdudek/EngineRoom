// What macOS itself runs or holds for a job, beside the programs of the job. Each is judged by the place of its file, never by its
// name: a job can give a service any name, and in a person's account most of them are the person's.

const isBelow = (path: string, folders: readonly string[]) => folders.some((folder) => path.startsWith(`${folder}/`));

/** The services in a list of `launchctl print`, each by its label. */
export function servicesIn(said: string): readonly string[] {
  const [, list = ''] = /^\tservices = \{\n([^]*?)^\t\}/m.exec(said) ?? [];
  return [...list.matchAll(/^\s+\d+\s+\S+\s+(\S.*)$/gm)].map(([, label]) => label as string);
}
/** The file from which a service was read, by what `launchctl print` says of this one. Of one without a file it says something in brackets. */
export const fileOf = (said: string): string | null => /^\tpath = (\/.*)$/m.exec(said)?.[1] ?? null;
export const isServiceOf = (folders: readonly string[], said: string): boolean => { const file = fileOf(said); return file !== null && isBelow(file, folders); };

/** A disk image that somebody has opened. */
export type Image = { readonly file: string; readonly disk: string; readonly places: readonly string[] };
/** The images in what `hdiutil info` says: a block for each, which names its file, and then its disk with all parts of it. */
export function imagesIn(said: string): readonly Image[] {
  return said.split(/^=+$/m).slice(1).flatMap((block) => {
    const file = /^image-path\s*: (.*)$/m.exec(block)?.[1];
    const parts = [...block.matchAll(/^(\/dev\/disk\d+)(?:s\d+)*\t[^\t\n]*\t?(.*)$/gm)];
    const disk = parts[0]?.[1];
    return file === undefined || disk === undefined ? [] : [{ file, disk, places: parts.map(([, , place]) => place as string).filter(Boolean) }];
  });
}
/** Those of the job: its file or its place lies in a folder of the job, and it was not there before the job. */
export const imagesOf = (folders: readonly string[], now: readonly Image[], before: readonly Image[]): readonly Image[] =>
  now.filter(({ file, disk, places }) => !before.some((one) => one.file === file && one.disk === disk) && [file, ...places].some((path) => isBelow(path, folders)));

/** The places in a folder of the job at which something else is mounted, such as a disk of the network. The innermost come first. */
export const mountedIn = (folders: readonly string[], said: string): readonly string[] =>
  [...said.matchAll(/^.+? on (\/.*) \([^()]*\)$/gm)].map(([, place]) => place as string).filter((place) => isBelow(place, folders)).toSorted((one, other) => other.length - one.length);
