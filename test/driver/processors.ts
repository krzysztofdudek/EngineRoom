// Says how many processors this computer has, as a receiver would. A test holds it to one of them.
import { tmpdir } from 'node:os';
import { realClock } from '../../src/shared/adapters/clock/node.ts';
import { machineOn } from '../../src/shared/adapters/machine/linux.ts';

const now = await machineOn(tmpdir(), { PATH: '/usr/bin:/bin', HOME: tmpdir() }, realClock).now();
console.log(typeof now === 'object' ? now.processors : now);
