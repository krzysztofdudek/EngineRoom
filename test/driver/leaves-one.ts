// Stands where a worker does. It says `here` when it has started, starts one program that stays when it hears `leave` and goes only by force, and goes at `go`.
// With a door as its argument it waits there, as a worker does that a command has started.
import { spawn } from 'node:child_process';
import { ownInput, waitsAt } from '../../src/passage/adapters/end/wire.ts';
import type { End } from '../../src/passage/offers.ts';

const door = process.argv[2];
const came: End[] = [];
let wake = () => {};
const shuts = door === undefined ? () => {} : await waitsAt(door)((end) => { came.push(end); wake(); });
if (typeof shuts === 'string') process.exit(1);
async function next(): Promise<End> { while (!came.length) await new Promise<void>((resolve) => { wake = resolve; }); return came.shift() as End; }

for (;;) {
  const end = door === undefined ? ownInput() : await next();
  const say = (text: string) => end.write(new TextEncoder().encode(`${text}\n`));
  await say(`here ${Object.keys(process.env).sort().join(' ')}`);
  let heard = await end.line(32);
  if (typeof heard !== 'object' && door !== undefined) continue;
  shuts();
  for (; typeof heard === 'object' && heard.line !== 'go'; heard = await end.line(32)) {
    // It speaks when it is deaf already and becomes no other program any more: a Mac forgets who has started it when it does that without its parent.
    const stays = spawn('perl', ['-e', '$SIG{TERM} = "IGNORE"; $| = 1; print "here"; sleep 1013'], { stdio: ['ignore', 'pipe', 'ignore'], detached: true });
    await new Promise((resolve) => { stays.stdout.once('data', resolve); });
    await say('left one');
  }
  process.exit(0);
}
