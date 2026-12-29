// A test that starts a worker which leaves a program behind, says its folder, and stays until somebody ends it by force.
import type { TestContext } from 'node:test';
import { given } from '../../sim/worlds/one-job.ts';
import { startsOn } from '../../src/run/adapters/starts/linux.ts';
import { startsOnMac } from '../../src/run/adapters/starts/macos.ts';
import { isMark } from '../../src/shared/domain/texts.ts';
import { startsHere } from './starts.ts';
import { IS_MAC } from './system.ts';

// Whoever is ended by force comes to no clean-up, so nobody keeps what it wants done afterwards.
const never = { after() {} } as unknown as TestContext;
const { again, folder } = await startsHere(never, IS_MAC ? startsOnMac : startsOn);
const end = await again().open(given(isMark, 'm4k2x8s1'), null);
if (end === 'could not ask') throw new Error('no worker');
await end.line(4_000);
await end.write(new TextEncoder().encode('leave\n'));
await end.line(4_000);
process.stdout.write(`${folder}\n`);
setInterval(() => {}, 60_000);
