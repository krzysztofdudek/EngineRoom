/** Built for one system: a library, or a program of its own. Another computer can do nothing with it. */
const NAMES = /\.(node|so(\.\d+)*|dylib|dll|exe|a|lib)$/i;
const BEGINNINGS = ['7f454c46', 'cffaedfe', 'cefaedfe', 'cafebabe', '4d5a'];
export const isNamedLikeBuilt = (name: string): boolean => NAMES.test(name);
export const isBuilt = (beginning: Uint8Array): boolean => { const text = Array.from(beginning.subarray(0, 4), (byte) => byte.toString(16).padStart(2, '0')).join(''); return BEGINNINGS.some((one) => text.startsWith(one)); };
/** Whether a package lies in such a folder, by the names in it. Tools keep what they have made there too, behind a point. */
export const hasPackages = (names: readonly string[]): boolean => names.some((name) => !name.startsWith('.'));
/** The folder of packages in which this file lies: what somebody else has made, whatever a project calls its own. */
const FOLDERS = /^(?:.*?\/)?(?:node_modules|\.venv|\.yarn\/cache)(?=\/|$)/;
export const packagesOf = (path: string): string | null => FOLDERS.exec(path)?.[0] ?? null;
