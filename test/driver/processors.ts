// Says how many processors this computer has, as a receiver would. A test holds it to one of them.
import { tmpdir } from 'node:os';
import { machineOn } from '../../src/shared/adapters/machine/linux.ts';

const now = await machineOn(tmpdir(), { PATH: '/usr/bin:/bin', HOME: tmpdir() }).now();
console.log(typeof now === 'object' ? now.processors : now);
