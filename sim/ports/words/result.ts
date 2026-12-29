import type { ResultFile } from '../../../src/words/offers.ts';

/** What lies on an invented disk, and the folders that are there. */
export function inventedResults(isThere: (folder: string) => boolean = () => true): ResultFile & { readonly lies: Map<string, string> } {
  const lies = new Map<string, string>();
  return {
    lies,
    async put(path, text) {
      if (!isThere(path.slice(0, path.lastIndexOf('/')))) return 'could not ask';
      lies.set(path, text);
      return 'put';
    },
  };
}
