// The names for texts that may be stored or sent, each with its check. A text that has passed its check is still only a text:
// what comes from a job is believed in nothing else.

/** Control signs would move the cursor of whoever prints a name, and half of a pair of signs changes on its way as UTF-8. */
const CONTROL = /[\0-\x1f\x7f-\x9f]/;
const staysBelow = (text: string) => text.length <= 1_000 && text.isWellFormed() && !CONTROL.test(text) && !text.startsWith('/') && !text.split('/').includes('..');

/** What a run, a copy or a store is called. */
export type Mark = string & { readonly kind: 'mark' };
export const isMark = (text: string): text is Mark => /^[0-9a-z]{1,26}$/.test(text);

/** Forty hexadecimal digits that nobody has seen before. */
export type Fresh = string & { readonly kind: 'fresh' };
export const isFresh = (text: string): text is Fresh => /^[0-9a-f]{40}$/.test(text);

/** The whole number of a commit, in either of the two lengths that Git knows. */
export type CommitNumber = string & { readonly kind: 'commit' };
export const isCommitNumber = (text: string): text is CommitNumber => /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(text);

/** The sum of a lock file. */
export type Sum = string & { readonly kind: 'sum' };
export const isSum = (text: string): text is Sum => /^[0-9a-f]{64}$/.test(text);

/** One word of a command, or the one text of a preparation that a shell reads. */
export type CommandWord = string & { readonly kind: 'word' };
export const isCommandWord = (text: string): text is CommandWord => text.length <= 200_000 && !text.includes('\0');

/** A file below the copy, or what `bring` and its like say of files there: no way up and none from the root. */
export type FileName = string & { readonly kind: 'file' };
export const isFileName = (text: string): text is FileName => text !== '' && staysBelow(text);

/** A folder below the copy, empty for the copy itself. */
export type FolderName = string & { readonly kind: 'folder' };
export const isFolderName = (text: string): text is FolderName => staysBelow(text);

/** The person's own folder from the root, for a job without a copy. */
export type WholePath = string & { readonly kind: 'whole path' };
export const isWholePath = (text: string): text is WholePath => text.startsWith('/') && staysBelow(text.slice(1));

export type Variable = string & { readonly kind: 'variable' };
export const isVariable = (text: string): text is Variable => /^[A-Za-z_][A-Za-z0-9_]*=[^\0]*$/.test(text);

/** A whole file of settings, as a person or this program wrote it. It is read, and nobody prints it. */
export type SettingsText = string & { readonly kind: 'settings text' };
export const isSettingsText = (text: string): text is SettingsText => text.length <= 10_000_000 && !text.includes('\0');

/** What a person calls a computer, an area, a project or a kind of job. */
export type Name = string & { readonly kind: 'name' };
export const isName = (text: string): text is Name => text.trim() !== '' && text.length <= 200 && text.isWellFormed() && !CONTROL.test(text);

/** The key of a service that a person pays for. Nobody prints one. */
export type ServiceKey = string & { readonly kind: 'service key' };
export const isServiceKey = (text: string): text is ServiceKey => /^[!-~]{8,500}$/.test(text);

/** Where a repository lives, without a scheme, a sign-in or a port: `example.com/brook/tidebook`, in small letters. */
export type Address = string & { readonly kind: 'address' };
export const isAddress = (text: string): text is Address => text.length <= 500 && /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?:\/[a-z0-9_~+-][a-z0-9._~+-]*)+$/.test(text) && !text.includes('..');

/** The number of a container that the job made. */
export type ContainerNumber = string & { readonly kind: 'container' };
export const isContainerNumber = (text: string): text is ContainerNumber => /^[0-9a-f]{64}$/.test(text);

/** The name of a Docker volume, by the rule of Docker. The system would take no name that is much longer. */
export type VolumeName = string & { readonly kind: 'volume name' };
export const isVolumeName = (text: string): text is VolumeName => text.length <= 200 && /^[a-zA-Z0-9][a-zA-Z0-9_.-]+$/.test(text);

/** A moment for whoever reads a form, to the second and in no country's time: `2027-04-14T12:10:00Z`. */
export type Instant = string & { readonly kind: 'instant' };
export const isInstant = (text: string): text is Instant => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(text) && !Number.isNaN(Date.parse(text));

/**
 * What follows the JSON of a message, piece by piece. `gone` comes last when the bytes broke off before `size` of them were
 * there. They are read once.
 */
export type Bytes = { readonly size: number; pieces(): AsyncIterable<Uint8Array | 'gone'> };
export const isBytes = (some: Bytes): some is Bytes => Number.isSafeInteger(some.size) && some.size >= 0;
