/** Built for one system: a library, or a program of its own. Another computer can do nothing with it. */
const NAMES = /\.(node|so(\.\d+)*|dylib|dll|exe|a|lib)$/i;
const BEGINNINGS = ['7f454c46', 'cffaedfe', 'cefaedfe', 'cafebabe', '4d5a'];
export const isNamedLikeBuilt = (name: string): boolean => NAMES.test(name);
export const isBuilt = (beginning: Uint8Array): boolean => { const text = Array.from(beginning.subarray(0, 4), (byte) => byte.toString(16).padStart(2, '0')).join(''); return BEGINNINGS.some((one) => text.startsWith(one)); };
