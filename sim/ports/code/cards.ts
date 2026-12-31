import type { Cards } from '../../../src/code/ports/cards.ts';
import { isAddress, isWholePath } from '../../../src/shared/domain/texts.ts';
import type { Person } from '../../things/person.ts';
import { given } from '../../worlds/one-job.ts';

const SHORTEST = 8;
const nameOf = (text: string) => text.slice(text.lastIndexOf('/') + 1);

/** `isShut`: a folder of the cards does not open. */
export function cardsIn(person: Person, places: { readonly areas: readonly string[]; readonly projects: string; readonly secrets: readonly string[]; readonly isShut?: boolean }): Cards {
  return {
    async cards() {
      if (places.isShut) return 'could not ask';
      const all = [...person.files].filter(([file]) => places.areas.includes(file.slice(0, file.lastIndexOf('/'))) && nameOf(file).endsWith('.json') && !nameOf(file).startsWith('.'))
        .map(([file, { text, shut, leads }]) => ({ file: given(isWholePath, file), text: shut || leads !== undefined ? null : text }));
      const first = (name: string) => places.areas.map((folder) => all.find(({ file }) => file === `${folder}/${name}`)).find((one) => one !== undefined);
      return [...new Set(all.map(({ file }) => nameOf(file)))].toSorted().flatMap((name) => {
        const one = first(name);
        return one ? [{ ...one, text: all.every(({ file, text }) => nameOf(file) !== name || text === one.text) ? one.text : null }] : [];
      });
    },
    async settings(repository) {
      const file = given(isWholePath, `${places.projects}/${repository}.json`);
      const thing = person.files.get(file);
      return !thing ? 'not there' : thing.shut ? 'could not ask' : { file, text: thing.text };
    },
    async projects() {
      const below = `${places.projects}/`;
      return [...person.files.keys()].filter((file) => file.startsWith(below) && file.endsWith('.json')).map((file) => file.slice(below.length, -'.json'.length)).filter(isAddress).toSorted();
    },
    async values() {
      const all = places.secrets.map((file) => person.files.get(file)).filter((thing) => thing !== undefined);
      if (all.some(({ shut }) => shut)) return 'could not ask';
      return [...new Set(all.flatMap(({ text }) => text.split('\n').map((line) => /^(?:export )?\w+=(['"]?)(.*)\1$/.exec(line)?.[2] ?? '')))].filter((value) => value.length >= SHORTEST);
    },
  };
}
