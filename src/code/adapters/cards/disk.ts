import { readdir, readFile } from 'node:fs/promises';
import { isAddress, isWholePath, type WholePath } from '../../../shared/domain/texts.ts';
import type { Cards, Written } from '../../ports/cards.ts';

/** A shorter value stands in every other file, and says nothing about a password. */
const SHORTEST = 8;
const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';
async function there<T>(ask: Promise<T>): Promise<T | 'not there' | 'could not ask'> {
  try { return await ask; } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes(codeOf(error))) return 'not there';
    if (['EACCES', 'EPERM', 'ELOOP', 'EISDIR', 'EIO'].includes(codeOf(error))) return 'could not ask';
    throw error;
  }
}
const read = async (path: string) => { const bytes = await there(readFile(path)); return typeof bytes === 'string' ? bytes : { text: bytes.toString() }; };

/** `areas` are the folders that hold the cards, and `projects` holds the settings that stand outside of their repositories, each under the address. */
export function cardsOn({ areas, projects, secrets }: { readonly areas: readonly WholePath[]; readonly projects: WholePath; readonly secrets: readonly WholePath[] }): Cards {
  return {
    async cards() {
      const out = new Map<string, Written>();
      for (const folder of areas) {
        const names = await there(readdir(folder));
        if (names === 'not there') continue;
        if (names === 'could not ask') return names;
        for (const name of names) {
          if (name.startsWith('.') || !/\.json$/i.test(name)) continue;
          const file = `${folder}/${name}`;
          const got = await read(file);
          if (!isWholePath(file)) return 'could not ask';
          // A link that leads nowhere was once a card, and nobody knows what it said.
          const text = typeof got === 'string' ? null : got.text;
          const other = out.get(name);
          out.set(name, other ? { ...other, text: other.text === text ? text : null } : { file, text });
        }
      }
      return [...out].toSorted(([a], [b]) => a < b ? -1 : 1).map(([, one]) => one);
    },
    async settings(repository) {
      const file = `${projects}/${repository}.json`;
      const got = await read(file);
      if (got === 'not there' || got === 'could not ask') return got;
      return isWholePath(file) ? { file, text: got.text } : 'could not ask';
    },
    async projects() {
      const names = await there(readdir(projects, { recursive: true }));
      return typeof names === 'string' ? names === 'not there' ? [] : names : names.map((name) => name.replaceAll('\\', '/')).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -'.json'.length)).filter(isAddress).toSorted();
    },
    async values() {
      const out: string[] = [];
      for (const path of secrets) {
        const got = await read(path);
        if (got === 'could not ask') return got;
        if (got === 'not there') continue;
        for (const [, value = ''] of got.text.matchAll(/^\s*(?:export\s+)?[A-Za-z_]\w*\s*=\s*(.*?)\s*$/gm)) out.push(value.replace(/^(['"])(.*)\1$/, '$2'));
      }
      return [...new Set(out)].filter((value) => value.length >= SHORTEST);
    },
  };
}
