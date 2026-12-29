import { startInPlace } from '../../../careful/programs.ts';
import type { Runs } from '../../ports/runs.ts';

export const runsInPlace: Runs = {
  start([program = '', ...args], folder, run, prints) {
    const { ended, signal } = startInPlace(program, args, folder, run === null ? {} : { LEASE_RUN: run }, prints);
    return { ended: ended.then((how) => 'code' in how ? how.code : how.missing ? 'not found' : 'could not ask'), cut: signal };
  },
};
