// Runs one job for whoever stands at its own input. Another folder than the usual one for its copies comes as an argument, and behind it
// the door at which it waits when a command has started it.
import { waiting, worker } from '../apps/worker.ts';
import { doorsIn, ownInput, waitsAt } from '../passage/adapters/end/wire.ts';
import { copiesIn } from '../run/adapters/copy/git.ts';
import { dockerOn } from '../run/adapters/docker/linux.ts';
import { noDocker } from '../run/adapters/docker/macos.ts';
import { programsOn } from '../run/adapters/programs/linux.ts';
import { programsOnMac } from '../run/adapters/programs/macos.ts';
import { clockThatRests } from '../shared/adapters/clock/macos.ts';
import { realClock } from '../shared/adapters/clock/node.ts';

const own = Object.fromEntries(Object.entries(process.env).flatMap(([name, value]) => value === undefined ? [] : [[name, value]]));
const home = own.HOME ?? '/';
const folder = process.argv[2] ?? `${home}/.oma/engine-room/cache/jobs`;
const onMac = process.platform === 'darwin';
const clock = onMac ? clockThatRests() : realClock;
const system = onMac ? { programs: programsOnMac(folder, clock), docker: noDocker } : { programs: programsOn(folder, clock), docker: dockerOn(folder, clock, own) };

const door = process.argv[3];
const around = {
  clock, doors: doorsIn(`${folder}/runs`),
  copy: copiesIn(folder, clock), ...system,
  own, home, node: process.version,
};
await (door === undefined ? worker(ownInput(), around) : waiting(waitsAt(door), around));
// A door or an alarm that is still there would keep it.
process.exit(0);
