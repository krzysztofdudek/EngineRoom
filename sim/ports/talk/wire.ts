import type { End } from '../../../src/passage/offers.ts';
import type { Name } from '../../../src/shared/domain/texts.ts';
import { isSame, keyOf, type Key } from '../../../src/talk/domain/key.ts';
import type { KeyOf, Wire } from '../../../src/talk/ports/wire.ts';
import type { Clock } from '../../things/clock.ts';
import { knockThrough, type Ways } from '../../things/way.ts';

/** The invented network between the queue and its computers. Give each computer an end of its own with `from`, so that only its way breaks. */
export type Network = {
  /** For the queue. */
  readonly queue: Wire;
  /** For a receiver, which asks with that name and its key. With `as` it has the key of somebody else, or none at all. `ways` says what becomes of each of its connections; whole ones, when nothing is said. */
  from(of: Name, ways?: Ways, as?: { readonly key?: Key | null }): Wire;
  /** Everybody has a key of their own, always the same one. */
  keyOf(of: Name): Key;
  /** Lets in whoever has asked for an end, as a queue that knows all of them would. */
  readonly known: KeyOf;
};

export function inventedNetwork(clock: Clock, cut?: (most: number) => number): Network {
  let door: { readonly keyOf: KeyOf; readonly comes: (end: End, of: Name) => void } | undefined;
  const names: Name[] = [];
  const keyFor = (of: Name): Key => { if (!names.includes(of)) names.push(of); const key = keyOf(new Uint8Array(32).fill(names.indexOf(of) + 1)); if (!key) throw new Error('no key'); return key; };
  const wire = (of: Name, ways: Ways, { key = keyFor(of) }: { readonly key?: Key | null }): Wire => {
    let nth = 0;
    return {
      async hang(wanted, comes) {
        if (door) return 'could not ask';
        const mine = { keyOf: wanted, comes };
        door = mine;
        return () => { if (door === mine) door = undefined; };
      },
      async knock() {
        const its = door;
        const way = ways(nth++);
        const wanted = its?.keyOf(of);
        if (!key) return 'key-absent';
        if (!its) return 'could not ask';
        if (!wanted || !isSame(wanted, key)) return 'key-refused';
        return knockThrough(way, clock, (end) => its.comes(end, of), cut) ?? 'could not ask';
      },
    };
  };
  return {
    queue: wire('the queue' as Name, () => 'whole', {}), from: (of, ways = () => 'whole', as = {}) => wire(of, ways, as), keyOf: keyFor,
    known: (name) => { const its = names.find((one) => one === name); return its && keyFor(its); },
  };
}
