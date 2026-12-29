// A program that starts a receiver as a command does, says its number once it has answered, and stays until somebody ends it.
// Its arguments: the folder of the receiver, and `watched` when all of it shall end with this program.
import { fileURLToPath } from 'node:url';
import { endOf } from '../../src/passage/adapters/end/wire.ts';
import { realClock } from '../../src/shared/adapters/clock/node.ts';
import { elsewhere } from '../../src/talk/adapters/here/linux.ts';
import { hereIn } from '../../src/talk/adapters/here/socket.ts';
import { toReceiver } from '../../src/talk/offers.ts';
import { beganHere, endsWithMe, IS_MAC } from './system.ts';

const [folder = '', how] = process.argv.slice(2);
if (how === 'watched') await endsWithMe(folder);
const receiver = { program: process.execPath, args: [fileURLToPath(new URL('receiver-apart.ts', import.meta.url)), folder], variables: {} };
const said = await toReceiver(hereIn({ folder, endOf, began: beganHere, own: process.pid, receiver: IS_MAC ? receiver : elsewhere(receiver, process.getuid?.() ?? 0) }), realClock).status();
process.stdout.write(typeof said === 'object' && 'form' in said ? `${new TextDecoder().decode(said.form)}\n` : 'no receiver\n');
setInterval(() => {}, 60_000);
