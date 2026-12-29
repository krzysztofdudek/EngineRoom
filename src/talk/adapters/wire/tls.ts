import { doorAcross, wireAcross, type Wire as Socket } from '../../../careful/wires.ts';
import type { End } from '../../../passage/offers.ts';
import type { Name } from '../../../shared/domain/texts.ts';
import type { Chance } from '../../../shared/ports/chance.ts';
import { troubleOf, type Key, type NoKey } from '../../domain/key.ts';
import { isPrivate } from '../../domain/private.ts';
import type { Wire } from '../../ports/wire.ts';

export type Place = {
  readonly host: string; readonly port: number;
  /** What the passage makes of an open connection. The program hands it in. */
  readonly endOf: (socket: Socket) => End;
  /** Who knocks, and with which key. It is asked at each knock, so a new key counts at once. The queue knocks nowhere and has none. */
  readonly own?: () => Promise<{ readonly name: Name; readonly key: Key } | NoKey>;
  readonly chance: Chance;
  /** Hears where the door hangs. An address of this computer alone means that no other one can knock. */
  readonly hangs?: (at: { readonly address: string; readonly port: number }) => void;
  /** So many milliseconds somebody has to prove its key. */
  readonly proves?: number;
};
/** A connection that both ends open with one key, without certificates. It goes to private addresses and comes from them, and nowhere else. */
export const keyedWire = ({ host, port, endOf, own = async () => 'absent', chance, hangs = () => {}, proves = 10_000 }: Place): Wire => ({
  async hang(keyOf, comes) {
    // A name that nobody has is held against a key that nobody has. So it ends in the same way as a wrong key.
    const nobodys = new TextEncoder().encode(chance.key());
    const door = await doorAcross({ host, port, may: isPrivate, proves, nobodys, keyOf: (name) => keyOf(name)?.bytes() }, (socket, name) => comes(endOf(socket), name as Name));
    if (!door) return 'could not ask';
    hangs(door);
    return door.close;
  },
  async knock() {
    const mine = await own();
    if (typeof mine === 'string') return troubleOf(mine);
    const socket = await wireAcross({ host, port, may: isPrivate, proves, name: mine.name, key: mine.key.bytes() });
    return socket === 'refused' ? 'key-refused' : socket ? endOf(socket) : 'could not ask';
  },
});
