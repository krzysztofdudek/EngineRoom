// The program that looks through a project or packs its packages, so that whoever asks for it goes on meanwhile. Its first line of input says what
// to do, and what Git prints comes behind it. It says how far it is, and at its end what came of it, each as a line of JSON.
import { isNoRoom } from '../../../careful/files.ts';
import { joinedBytes } from '../../domain/exported.ts';
import { look, lookForValues } from '../../offers.ts';
import type { Asks, Told } from './asks.ts';
import { packs } from './packages.ts';

const LF = 10;
const says = (told: Told) => { process.stdout.write(`${JSON.stringify(told)}\n`); };
const come = process.stdin.iterator() as AsyncIterator<Buffer, undefined>;
let held: Uint8Array = new Uint8Array(0);
for (let next = await come.next(); !next.done; next = await come.next()) { held = joinedBytes([held, next.value]); if (next.value.includes(LF)) break; }
const end = held.indexOf(LF);
async function* rest(): AsyncGenerator<Uint8Array> {
  yield held.subarray(end + 1);
  for (let next = await come.next(); !next.done; next = await come.next()) yield next.value;
}
// Whoever started this program is gone, or it would have said all.
if (end < 0) process.exit(1);
// Nobody hears it any more.
process.stdout.on('error', () => process.exit(1));
const asks = JSON.parse(new TextDecoder().decode(held.subarray(0, end))) as Asks;
if (asks.do === 'look') says({ seen: await look(rest(), asks.forbidden, async (through) => says({ through })) });
else {
  const { at, top, folders, rules, values, now } = asks;
  try { says({ packed: await packs(at, top, folders, rules, () => lookForValues(values), now) }); } catch (error) { if (!isNoRoom(error)) throw error; says({ packed: 'no-room' }); }
}
