// A receiver that only keeps what it hears in memory, started as a command starts one. Its arguments: the folder, and `hangs` for
// one that opens and never says a word.
import { endOf } from '../../src/passage/adapters/end/wire.ts';
import { realClock } from '../../src/shared/adapters/clock/node.ts';
import { hereIn } from '../../src/talk/adapters/here/socket.ts';
import { openHere } from '../../src/talk/offers.ts';
import { beganHere } from './system.ts';

const [folder = '', how] = process.argv.slice(2);
const here = hereIn({ folder, endOf, began: beganHere, own: process.pid });
if (how === 'hangs') await here.hang(() => {});
else await openHere(here, realClock, {
  handIn: async () => ({ number: null }), follow: async () => ({ refused: 'unknown-job' }), order: async () => 'done', rent: async () => ({ refused: 'may-not-steer' }), settings: async () => ({ refused: 'may-not-steer' }), guard: async () => ({ refused: 'other' }),
  status: async () => ({ form: new TextEncoder().encode(String(process.pid)), own: [], trouble: null, waits_to_change: false }), report: async () => ({ refused: 'other' }), red: async () => ({ refused: 'other' }), guardEnded: async () => ({ refused: 'other' }), makeWay: async () => ({ refused: 'other' }),
});
